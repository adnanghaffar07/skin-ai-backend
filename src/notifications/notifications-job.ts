import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { FcmSender, PushMessage } from './fcm-sender.js';

/** The market the shop sells in today (the app's DEFAULT_MARKET). */
export const MARKET = 'US';
/** At most this many pushes (one per phone) go out in one run; the rest wait for the next run. */
export const MAX_PUSHES_PER_RUN = 500;
/** Wishlisted products rechecked with the store per run. */
export const STOCK_RECHECKS_PER_RUN = 50;
/** Pushes go out only between these local hours (09:00 to 20:59 on the phone's clock). */
export const WAKING_HOURS = { from: 9, until: 21 } as const;
/** Cart reminder n is due this long after the cart last changed. */
export const CART_REMINDER_AFTER_MS = [60 * 60 * 1000, 24 * 60 * 60 * 1000, 72 * 60 * 60 * 1000] as const;
const USERS_PER_QUERY = 500;
/** Users handled at once, so a run fits in the function's time limit. */
const CONCURRENCY = 10;

export type Device = { token: string; time_zone: string | null };
export type CartRow = { user_id: string; stage: number; cart_changed_at: Date; changed_key: string; items: number; first_name: string | null; devices: Device[] };
export type StockProduct = { product_id: string; name: string; brand: string };
export type StockRow = { user_id: string; products: StockProduct[]; devices: Device[] };

export type NotificationsResult = {
  enabled: boolean;
  stock_rechecked: number;
  watches_added: number;
  watches_removed: number;
  cart_reminders: number;
  back_in_stock: number;
  pushes: number;
  invalid_tokens: number;
  failed: number;
  quiet_hours: number;
  capped: boolean;
};

/** The hour (0-23) on the phone's clock. An unknown or broken time zone counts as UTC. */
export function localHour(timeZone: string | null | undefined, at: Date): number {
  const hour = (zone: string) =>
    Number(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).formatToParts(at).find(part => part.type === 'hour')?.value) % 24;
  try {
    return hour(timeZone || 'UTC');
  } catch {
    return hour('UTC');
  }
}

export function inWakingHours(timeZone: string | null | undefined, at: Date): boolean {
  const hour = localHour(timeZone, at);
  return hour >= WAKING_HOURS.from && hour < WAKING_HOURS.until;
}

/**
 * The reminder the cart is due for now (1 to 3), from how long ago it last changed; 0 when none is due yet. A reminder
 * held back (quiet hours, no phone yet) is replaced by the later one when that is due too, so they never come in a burst.
 */
export function dueCartStage(sinceChangeMs: number): number {
  return CART_REMINDER_AFTER_MS.filter(after => sinceChangeMs >= after).length;
}

/** Honest copy: what is in the cart and that it is saved. No discounts, no made-up scarcity. */
export function cartMessage(stage: number, firstName: string | null, items: number): PushMessage {
  const data = { type: 'cart' };
  if (stage <= 1) {
    const name = firstName?.trim() || 'Your pick';
    const subject = items > 1 ? `${name} and ${items - 1} more are` : `${name} is`;
    return { title: 'Your picks are waiting', body: `${subject} still in your cart. Ready when you are.`, data };
  }
  if (stage === 2) {
    return { title: 'Still thinking it over?', body: 'Your cart is saved. Checking out takes less than a minute.', data };
  }
  return { title: 'Your cart is still here', body: 'Store stock changes often, so complete your order while your picks are available.', data };
}

/** One push per person: about the product, or a count when several came back at once. */
export function stockMessage(products: StockProduct[]): PushMessage {
  if (products.length === 1) {
    const [product] = products;
    return {
      title: 'Back in stock',
      body: `${[product.brand, product.name].filter(Boolean).join(' ')} from your wishlist is available again.`,
      data: { type: 'stock', product_id: product.product_id },
    };
  }
  return { title: 'Back in stock', body: `${products.length} wishlist products are back in stock.`, data: { type: 'stock' } };
}

/** Users who switched shopping notifications off are left out; a profile row that does not exist yet counts as on. */
const OPTED_IN = `coalesce((select pr.shopping_notifications from public.user_profiles pr where pr.user_id = %s), true)`;
const HAS_DEVICE = `exists (select 1 from public.push_devices d where d.user_id = %s)`;
const DEVICES = `coalesce((select json_agg(json_build_object('token', d.token, 'time_zone', d.time_zone)) from public.push_devices d where d.user_id = %s), '[]')`;
const IN_STOCK = `(select bool_or(o.in_stock) from public.product_offers o where o.product_id = %s and o.market_code = $1)`;
const sql = (template: string, column: string) => template.replace('%s', column);

@Injectable()
export class NotificationsRepository {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Carts due for a reminder: not empty, changed at least an hour ago, not all reminders sent, the person opted in and
   * has a phone, and no order placed since the cart last changed. Oldest first.
   */
  dueCarts(limit = USERS_PER_QUERY): Promise<CartRow[]> {
    return this.database.query<CartRow>(
      `select l.user_id, l.cart_reminder_stage as stage, l.cart_changed_at, l.cart_changed_at::text as changed_key,
         jsonb_array_length(l.cart) as items,
         (select p.name from public.products p where p.id = (l.cart->0->>'product_id')::uuid) as first_name,
         ${sql(DEVICES, 'l.user_id')} as devices
       from public.user_saved_lists l
       where jsonb_array_length(l.cart) > 0 and l.cart_changed_at is not null and l.cart_reminder_stage < 3
         and l.cart_changed_at <= now() - case l.cart_reminder_stage
           when 0 then interval '1 hour' when 1 then interval '24 hours' else interval '72 hours' end
         and ${sql(OPTED_IN, 'l.user_id')} and ${sql(HAS_DEVICE, 'l.user_id')}
         and not exists (select 1 from public.orders o where o.user_id = l.user_id and o.created_at > l.cart_changed_at)
       order by l.cart_changed_at limit $1`,
      [limit],
    );
  }

  /** Records the reminder sent, unless the cart changed meanwhile (which restarted the reminders). */
  async advanceCart(userId: string, stage: number, changedKey: string): Promise<void> {
    await this.database.query(
      `update public.user_saved_lists set cart_reminder_stage = $2
       where user_id = $1 and cart_reminder_stage < $2 and cart_changed_at = $3::timestamptz`,
      [userId, stage, changedKey],
    );
  }

  /** Wishlisted products that are out of stock for someone who would be told, least recently checked first. */
  async outOfStockWishlisted(limit: number): Promise<string[]> {
    const rows = await this.database.query<{ product_id: string }>(
      `select x.id as product_id
       from (select distinct w.id from public.user_saved_lists l cross join lateral jsonb_array_elements_text(l.wishlist) w(id)
             where ${sql(OPTED_IN, 'l.user_id')} and ${sql(HAS_DEVICE, 'l.user_id')}) x
       join lateral (select bool_or(o.in_stock) as in_stock, max(o.checked_at) as checked_at
                     from public.product_offers o where o.product_id = x.id::uuid and o.market_code = $1) s on true
       where s.in_stock = false
       order by s.checked_at limit $2`,
      [MARKET, limit],
    );
    return rows.map(row => row.product_id);
  }

  /** Forgets watched products that are no longer on the person's wishlist. */
  async removeUnwishedWatches(): Promise<number> {
    const rows = await this.database.query(
      `delete from public.wishlist_stock_watch w
       where not exists (select 1 from public.user_saved_lists l where l.user_id = w.user_id and l.wishlist ? w.product_id::text)
       returning 1`,
    );
    return rows.length;
  }

  /** Starts watching every wishlisted product that is out of stock (store offers on record, none in stock), for people who opted in. */
  async watchOutOfStock(): Promise<number> {
    const rows = await this.database.query(
      `insert into public.wishlist_stock_watch (user_id, product_id)
       select l.user_id, p.id
       from public.user_saved_lists l
       cross join lateral jsonb_array_elements_text(l.wishlist) w(id)
       join public.products p on p.id = w.id::uuid
       where ${sql(OPTED_IN, 'l.user_id')} and ${sql(IN_STOCK, 'p.id')} = false
       on conflict do nothing
       returning 1`,
      [MARKET],
    );
    return rows.length;
  }

  /** Per person (opted in, with a phone): the watched products that are in stock again, longest-waiting first. */
  backInStock(limit = USERS_PER_QUERY): Promise<StockRow[]> {
    return this.database.query<StockRow>(
      `select w.user_id,
         json_agg(json_build_object('product_id', p.id, 'name', p.name, 'brand', b.name) order by w.out_since) as products,
         ${sql(DEVICES, 'w.user_id')} as devices
       from public.wishlist_stock_watch w
       join public.products p on p.id = w.product_id and p.status = 'active' and p.deleted_at is null
       join public.brands b on b.id = p.brand_id
       where ${sql(IN_STOCK, 'w.product_id')} and ${sql(OPTED_IN, 'w.user_id')} and ${sql(HAS_DEVICE, 'w.user_id')}
       group by w.user_id
       order by min(w.out_since)
       limit $2`,
      [MARKET, limit],
    );
  }

  async clearWatches(userId: string, productIds: string[]): Promise<void> {
    await this.database.query('delete from public.wishlist_stock_watch where user_id = $1 and product_id = any($2::uuid[])', [userId, productIds]);
  }
}

/**
 * The shopping push job (GET /api/v1/cron/notifications, every 15 minutes, and once more in the daily job):
 *   1. wishlist watch: forget products taken off wishlists, watch wishlisted products that are out of stock, and
 *      recheck the store for up to 50 of them (skipped when the AI service or markup is not set up);
 *   2. cart reminders 1 h, 24 h and 72 h after the cart last changed, until an order is placed or the cart changes;
 *   3. one back-in-stock push per person for watched products that are in stock again.
 * Only to phones where it is 09:00-21:00; a person whose phones are all outside that waits for a later run. At most
 * 500 pushes per run. Without FIREBASE_SERVICE_ACCOUNT nothing runs. Logs counts only.
 */
@Injectable()
export class NotificationsJob {
  private readonly logger = new Logger('Notifications');
  /** Replaced in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly repo: NotificationsRepository,
    private readonly sender: FcmSender,
    private readonly orders: OrdersService,
  ) {}

  async run(): Promise<NotificationsResult> {
    const result: NotificationsResult = {
      enabled: this.sender.enabled,
      stock_rechecked: 0,
      watches_added: 0,
      watches_removed: 0,
      cart_reminders: 0,
      back_in_stock: 0,
      pushes: 0,
      invalid_tokens: 0,
      failed: 0,
      quiet_hours: 0,
      capped: false,
    };
    if (!this.sender.enabled) {
      // Watching without sending would save up a burst of old news for the day push is switched on.
      return result;
    }
    const now = this.now();
    let budget = MAX_PUSHES_PER_RUN;

    /** Sends to the phones that are in waking hours. True when at least one took it. */
    const deliver = async (devices: Device[], message: PushMessage): Promise<boolean | 'quiet' | 'capped'> => {
      const awake = devices.filter(device => inWakingHours(device.time_zone, now));
      if (awake.length === 0) {
        result.quiet_hours += 1;
        return 'quiet';
      }
      if (budget <= 0) {
        result.capped = true;
        return 'capped';
      }
      // Reserved before any await, so users handled at the same time cannot go over the cap together.
      const batch = awake.slice(0, budget);
      budget -= batch.length;
      if (batch.length < awake.length) {
        result.capped = true;
      }
      let delivered = false;
      for (const device of batch) {
        const outcome = await this.sender.send(device.token, message);
        result.pushes += 1;
        if (outcome === 'sent') {
          delivered = true;
        } else if (outcome === 'invalid') {
          result.invalid_tokens += 1;
        } else {
          result.failed += 1;
        }
      }
      return delivered;
    };

    // 1. Wishlist watch, before the recheck, so a product that comes back during this run is noticed.
    result.watches_removed = await this.repo.removeUnwishedWatches();
    result.watches_added = await this.repo.watchOutOfStock();
    const stale = await this.repo.outOfStockWishlisted(STOCK_RECHECKS_PER_RUN);
    if (stale.length > 0) {
      try {
        const check = await this.orders.checkStock(stale, MARKET);
        result.stock_rechecked = check.checked ? stale.length : 0;
      } catch (error) {
        this.logger.warn(`wishlist stock recheck failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    // 2. Cart reminders.
    const carts = await this.repo.dueCarts();
    await inGroups(carts, async cart => {
      const stage = dueCartStage(now.getTime() - new Date(cart.cart_changed_at).getTime());
      if (stage <= cart.stage) {
        return;
      }
      if ((await deliver(cart.devices, cartMessage(stage, cart.first_name, cart.items))) === true) {
        await this.repo.advanceCart(cart.user_id, stage, cart.changed_key);
        result.cart_reminders += 1;
      }
    });

    // 3. Back in stock.
    const comebacks = budget > 0 ? await this.repo.backInStock() : [];
    await inGroups(comebacks, async row => {
      if ((await deliver(row.devices, stockMessage(row.products))) === true) {
        await this.repo.clearWatches(row.user_id, row.products.map(product => product.product_id));
        result.back_in_stock += 1;
      }
    });

    this.logger.log(`notifications run: ${JSON.stringify(result)}`);
    return result;
  }
}

async function inGroups<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  for (let start = 0; start < items.length; start += CONCURRENCY) {
    await Promise.all(items.slice(start, start + CONCURRENCY).map(work));
  }
}

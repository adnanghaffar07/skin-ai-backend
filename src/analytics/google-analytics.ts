import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service.js';
import { teamAccounts } from './team-accounts.js';

/**
 * An optional copy of shopping and general app use for Google Analytics (GA4, Measurement Protocol). Off until
 * GA4_MEASUREMENT_ID and GA4_API_SECRET are set. Clara's own Activity page stays the complete record.
 *
 * Google is a third party and Clara knows things about people's skin, so only what is listed here is ever sent. Never:
 * names, emails, account or phone ids, IP addresses, the questionnaire, scans, routine, diary, search words, or which
 * product someone looked at or bought (a product for acne says something about their health).
 *
 * Google asks that people are told and can say no. Only phones whose app has the switch, with it on, are included, and
 * nobody in countries where the law asks for a yes first.
 */
const ENDPOINT = 'https://www.google-analytics.com/mp/collect';
const TIMEOUT_MS = 1500;
/** Google's limits: 25 events in one request, and nothing older than 72 hours. */
const PER_REQUEST = 25;
const MAX_AGE_MS = 71 * 3_600_000;

/** The EU, the EEA, the UK and Switzerland: analytics by a third party needs a yes first there. */
const ASK_FIRST = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH GF GP MQ RE YT MF AX GI JE GG IM'.split(' '),
);

/** Screens by the name Google sees. Any other screen (scan, questionnaire, diary, routine, reports...) is not sent. */
const SCREENS: Record<string, string> = {
  Welcome: 'Welcome',
  SignIn: 'Sign in',
  SignUp: 'Sign up',
  Home: 'Home',
  ScanResult: 'Shop',
  ProductDetail: 'Product',
  Wishlist: 'Wishlist',
  CartHome: 'Cart',
  Checkout: 'Checkout',
  PaymentSelect: 'Payment method',
  ReviewOrder: 'Review order',
  OrderPlaced: 'Order placed',
  MyOrders: 'My orders',
  TrackOrder: 'Track order',
  ProfileHome: 'Profile',
};

export interface SavedEvent {
  name: string;
  occurred_at: Date | string;
  properties: Record<string, string>;
}

export interface Phone {
  anonymousId: string;
  sessionId: number | null;
  platform: string | null;
  osVersion: string | null;
  appVersion: string | null;
  device: string | null;
  locale: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
}

export interface PaidOrder {
  number: string | number;
  currency_code: string;
  subtotal_amount: string;
  shipping_amount: string;
}

type Params = Record<string, unknown>;

/** Clara's event as Google's, or null for one Google must not get. Google's own names fill its built-in reports. */
export function toGoogle(event: SavedEvent, order: PaidOrder | null): { name: string; params: Params } | null {
  const { method, quantity, results, result, screen, seconds } = event.properties;
  switch (event.name) {
    case 'app_opened':
    case 'onboarding_started':
    case 'guest_continued':
      return { name: event.name, params: {} };
    case 'app_left':
      return { name: 'app_left', params: { engagement_time_msec: Number(seconds ?? 0) * 1000 } };
    case 'screen_viewed': {
      const title = SCREENS[screen ?? ''];
      return title ? { name: 'page_view', params: { page_title: title, page_location: `https://app.claraskin.ai/${title.toLowerCase().replace(/ /g, '-')}` } } : null;
    }
    case 'registration_completed':
      return { name: 'sign_up', params: { method: method ?? 'email' } };
    case 'product_viewed':
      return { name: 'view_item', params: {} };
    case 'search_used':
      return { name: 'shop_search', params: { results: Number(results ?? 0) } };
    case 'wishlist_added':
      return { name: 'add_to_wishlist', params: {} };
    case 'cart_added':
      return { name: 'add_to_cart', params: { quantity: Number(quantity ?? 1) } };
    case 'cart_removed':
      return { name: 'remove_from_cart', params: {} };
    case 'checkout_started':
      return { name: 'begin_checkout', params: {} };
    case 'payment_started':
      return { name: 'add_payment_info', params: { payment_type: method ?? 'new_card' } };
    case 'payment_failed':
      return { name: 'payment_failed', params: { reason: result ?? 'failed' } };
    case 'order_paid':
      return order
        ? {
            name: 'purchase',
            params: {
              transaction_id: String(order.number),
              currency: order.currency_code,
              value: Number(order.subtotal_amount),
              shipping: Number(order.shipping_amount),
              // Google wants at least one item; which products they were is not shared.
              items: [{ item_id: 'clara_order', item_name: 'Clara order', price: Number(order.subtotal_amount), quantity: 1 }],
            },
          }
        : null;
    default:
      return null;
  }
}

/** A steady id for one phone in Google's "number.number" form, made so it cannot be matched with Clara's own ids. */
export function clientId(anonymousId: string, secret: string): string {
  const hash = createHash('sha256').update(`${secret}:${anonymousId}`).digest();
  return `${hash.readUInt32BE(0)}.${hash.readUInt32BE(4)}`;
}

/** The request bodies for one batch, at most 25 events each. Empty when nothing in it may be sent. */
export function googleRequests(events: SavedEvent[], phone: Phone, order: PaidOrder | null, secret: string, now = new Date()): Params[] {
  const hits = events.flatMap((event) => {
    const at = new Date(event.occurred_at).getTime();
    const hit = at >= now.getTime() - MAX_AGE_MS ? toGoogle(event, order) : null;
    if (!hit) {
      return [];
    }
    const session = phone.sessionId ? { session_id: String(phone.sessionId) } : {};
    return [{ name: hit.name, timestamp_micros: Math.min(at, now.getTime()) * 1000, params: { engagement_time_msec: 1, ...session, ...hit.params } }];
  });
  const [brand, ...model] = (phone.platform === 'android' ? phone.device ?? '' : '').split(' ');
  const web = phone.platform === 'web';
  // The website sends "Safari on iPhone" as its device and "iOS" as its system.
  const webCategory = /iPad|tablet/i.test(phone.device ?? '') ? 'tablet' : ['iOS', 'Android'].includes(phone.osVersion ?? '') ? 'mobile' : 'desktop';
  const language = phone.locale?.split('-')[0]?.toLowerCase();
  const shared = {
    client_id: clientId(phone.anonymousId, secret),
    consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
    // Google refuses a US place without its state, so an incomplete one is left out.
    ...(phone.country === 'US' && !phone.region
      ? {}
      : {
          user_location: {
            country_id: phone.country,
            ...(phone.region ? { region_id: `${phone.country}-${phone.region}` } : {}),
            ...(phone.city ? { city: phone.city } : {}),
          },
        }),
    device: {
      category: web ? webCategory : phone.device === 'iPad' ? 'tablet' : 'mobile',
      // Google requires a browser; the app and its version stand in for it, which also shows versions in its reports.
      browser: web ? phone.device?.split(' on ')[0] || 'Browser' : 'Clara app',
      ...(!web && phone.appVersion ? { browser_version: phone.appVersion } : {}),
      operating_system: web ? phone.osVersion ?? 'Unknown' : phone.platform === 'ios' ? 'iOS' : 'Android',
      ...(!web && phone.osVersion ? { operating_system_version: phone.osVersion } : {}),
      ...(language ? { language } : {}),
      ...(phone.platform === 'ios' ? { brand: 'Apple', model: phone.device ?? 'iPhone' } : brand ? { brand, model: model.join(' ') || brand } : {}),
    },
  };
  const requests: Params[] = [];
  for (let i = 0; i < hits.length; i += PER_REQUEST) {
    requests.push({ ...shared, events: hits.slice(i, i + PER_REQUEST) });
  }
  return requests;
}

/** Whether this phone is a tester's (see activity.ts), and the order just paid: the app's event does not carry it. */
const CONTEXT_SQL = `
with testers as (
  select u.id from public.users u
  where u.role::text = 'admin' or lower(u.email::text) = any($4::text[]) or split_part(lower(u.email::text), '@', 2) = any($3::text[])
  union select id from public.analytics_test_marks where kind = 'user'
)
select
  $2::uuid in (select id from testers) is true
    or exists (select 1 from public.analytics_test_marks where kind = 'phone' and id = $1::uuid)
    or exists (select 1 from public.analytics_events e where e.anonymous_id = $1::uuid and e.user_id in (select id from testers)) as is_test,
  (select json_build_object('number', o.number, 'currency_code', o.currency_code, 'subtotal_amount', o.subtotal_amount, 'shipping_amount', o.shipping_amount)
   from public.orders o where o.user_id = $2::uuid and o.paid_at > now() - interval '3 days' order by o.paid_at desc limit 1) as paid_order`;

@Injectable()
export class GoogleAnalyticsService {
  private readonly logger = new Logger('GoogleAnalytics');
  private readonly measurementId: string;
  private readonly secret: string;

  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService,
  ) {
    this.measurementId = this.config.get<string>('GA4_MEASUREMENT_ID')?.trim() ?? '';
    this.secret = this.config.get<string>('GA4_API_SECRET')?.trim() ?? '';
  }

  /** Never throws and gives up quickly: Google being slow or down must not lose or delay Clara's own record. */
  async share(events: SavedEvent[], phone: Phone, userId: string | null): Promise<void> {
    if (!/^G-[A-Z0-9]+$/.test(this.measurementId) || !this.secret) {
      return;
    }
    // An unknown country could be one where people must be asked first.
    if (!phone.country || ASK_FIRST.has(phone.country) || !events.some((event) => event.name === 'order_paid' || toGoogle(event, null))) {
      return;
    }
    try {
      const team = teamAccounts(this.config.get<string>('TEAM_ACCOUNTS'));
      const [context] = await this.database.query<{ is_test: boolean; paid_order: PaidOrder | null }>(CONTEXT_SQL, [phone.anonymousId, userId, team.domains, team.emails]);
      if (!context || context.is_test) {
        return;
      }
      const url = `${ENDPOINT}?measurement_id=${this.measurementId}&api_secret=${encodeURIComponent(this.secret)}`;
      await Promise.all(
        googleRequests(events, phone, context.paid_order, this.secret).map((body) =>
          fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) }),
        ),
      );
    } catch (error) {
      // Only the kind of error: a message could hold the address, which has the secret in it.
      this.logger.warn(`not sent: ${error instanceof Error ? error.name : 'unknown'}`);
    }
  }
}

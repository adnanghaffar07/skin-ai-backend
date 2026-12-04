import { Injectable, Logger } from '@nestjs/common';
import { countryName, deliveryLabel } from './delivery.js';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service.js';
import { EmailError, EmailService } from '../email/email.service.js';
import { EMAIL_COLORS, escapeHtml, RenderedEmail, renderEmail, safeUrl } from '../email/layout.js';
import type { AdminItemRow, OrderRow } from './orders.repository.js';
import { OrdersRepository } from './orders.repository.js';

/**
 * One email per order status the customer sees. "preparing" is sent when the team moves an order back to confirmed
 * (a step was marked by mistake); "paid" is the order confirmation after payment.
 */
export const ORDER_EMAIL_KINDS = ['paid', 'preparing', 'shipped', 'delivered', 'refunded', 'cancelled'] as const;
export type OrderEmailKind = (typeof ORDER_EMAIL_KINDS)[number];


/** Tracking pages of the common US carriers; any other carrier gets the number only. */
export function trackingUrl(carrier: string | null, number: string | null): string | null {
  if (!carrier || !number) {
    return null;
  }
  const code = encodeURIComponent(number.trim());
  const name = carrier.toLowerCase();
  if (name.includes('usps')) return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${code}`;
  if (name.includes('ups')) return `https://www.ups.com/track?tracknum=${code}`;
  if (name.includes('fedex')) return `https://www.fedex.com/fedextrack/?trknbr=${code}`;
  if (name.includes('dhl')) return `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${code}`;
  if (name.includes('amazon')) return `https://track.amazon.com/tracking/${code}`;
  return null;
}

export function money(amount: string, currency: string): string {
  return currency === 'USD' ? `$${amount}` : `${amount} ${currency}`;
}

/**
 * A product photo address for an email: only https links (mail apps block others), and store CDNs asked for a small
 * copy, so a 64px thumbnail does not download a multi-megabyte packshot.
 */
export function emailImageUrl(url: string | null | undefined): string | null {
  if (!url || !/^https:\/\//i.test(url)) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'cdn.shopify.com' || parsed.hostname.endsWith('.myshopify.com')) {
      parsed.searchParams.set('width', '160');
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/** The items, totals and delivery address, as an email table and as plain text. */
/** The status the customer sees in each email's order summary. */
const STATUS_LABEL: Record<OrderEmailKind, string> = {
  paid: 'Confirmed',
  preparing: 'Being prepared',
  shipped: 'On its way',
  delivered: 'Delivered',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

const placedOn = (order: OrderRow) =>
  new Date(order.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function orderBlock(order: OrderRow, items: AdminItemRow[], kind: OrderEmailKind): { html: string; text: string } {
  const cell = `padding:8px 0;font-size:14px;line-height:20px;color:${EMAIL_COLORS.text};border-bottom:1px solid ${EMAIL_COLORS.line}`;
  // Each product with its photo (64px, the store's own image; an item without one shows a plain tile), name and price.
  const rows = items
    .map((item) => {
      const image = emailImageUrl(item.image_url);
      const photo = image
        ? `<img src="${escapeHtml(image)}" width="64" height="64" alt="${escapeHtml(item.product_name)}" style="display:block;width:64px;height:64px;object-fit:contain;border-radius:10px;background:#FFFFFF;border:1px solid ${EMAIL_COLORS.line}">`
        : `<div style="width:64px;height:64px;border-radius:10px;background:${EMAIL_COLORS.line}"></div>`;
      return (
        `<tr><td width="76" style="${cell};width:76px;vertical-align:middle">${photo}</td>` +
        `<td style="${cell};vertical-align:middle"><span style="display:block;font-size:12px;line-height:16px;color:${EMAIL_COLORS.muted}">${escapeHtml(item.brand_name)}</span>` +
        `${escapeHtml(item.product_name)}<span style="color:${EMAIL_COLORS.muted}"> &times; ${item.quantity}</span></td>` +
        `<td align="right" style="${cell};white-space:nowrap;vertical-align:middle">${escapeHtml(money(item.line_amount, order.currency_code))}</td></tr>`
      );
    })
    .join('');
  const total = (label: string, value: string, bold = false) =>
    `<tr><td colspan="2" style="padding:6px 0 0;font-size:14px;color:${bold ? EMAIL_COLORS.text : EMAIL_COLORS.muted}${bold ? ';font-weight:600' : ''}">${escapeHtml(label)}</td>` +
    `<td align="right" style="padding:6px 0 0;font-size:14px;color:${EMAIL_COLORS.text}${bold ? ';font-weight:600' : ''}">${escapeHtml(value)}</td></tr>`;
  const delivery = deliveryLabel(order.shipping_option);
  // Which order this is and where it stands, above the products.
  const summary =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;background:${EMAIL_COLORS.page};border-radius:12px">` +
    `<tr><td style="padding:12px 14px;font-size:13px;line-height:19px;color:${EMAIL_COLORS.muted}">Order <strong style="color:${EMAIL_COLORS.text}">#${order.number}</strong><br>Placed ${escapeHtml(placedOn(order))}</td>` +
    `<td align="right" style="padding:12px 14px;font-size:13px;line-height:19px;color:${EMAIL_COLORS.muted}">Status<br><strong style="color:${EMAIL_COLORS.brand}">${STATUS_LABEL[kind]}</strong></td></tr></table>`;
  const html =
    summary +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 6px">${rows}` +
    total('Items', money(order.subtotal_amount, order.currency_code)) +
    total(delivery, Number(order.shipping_amount) === 0 ? 'Free' : money(order.shipping_amount, order.currency_code)) +
    total('Total', money(order.total_amount, order.currency_code), true) +
    `</table><p style="margin:16px 0 0;font-size:13px;line-height:19px;color:${EMAIL_COLORS.muted}">Delivering to<br>` +
    `<span style="color:${EMAIL_COLORS.text}">${escapeHtml(order.contact_name)}<br>${escapeHtml(order.shipping_address)}<br>${escapeHtml(countryName(order.shipping_country))}</span></p>`;
  const text = [
    `Order #${order.number}, placed ${placedOn(order)}. Status: ${STATUS_LABEL[kind]}`,
    '',
    ...items.map((item) => `${item.brand_name} ${item.product_name} x ${item.quantity}  ${money(item.line_amount, order.currency_code)}`),
    `Items: ${money(order.subtotal_amount, order.currency_code)}`,
    `${delivery}: ${Number(order.shipping_amount) === 0 ? 'Free' : money(order.shipping_amount, order.currency_code)}`,
    `Total: ${money(order.total_amount, order.currency_code)}`,
    '',
    `Delivering to: ${order.contact_name}, ${order.shipping_address}, ${countryName(order.shipping_country)}`,
  ].join('\n');
  return { html, text };
}

/** The email for one step of an order. Exported so it can be tested and previewed. */
export function orderEmail(kind: OrderEmailKind, order: OrderRow, items: AdminItemRow[]): RenderedEmail {
  const first = order.contact_name.trim().split(/\s+/)[0];
  const hello = first ? `Hi ${first},` : 'Hi,';
  const number = `#${order.number}`;
  const footnote = 'Questions about your order? Reply to this email and the Clara team will help.';
  switch (kind) {
    case 'paid':
      return renderEmail({
        subject: `Your Clara order ${number} is confirmed`,
        preheader: `We received your payment of ${money(order.total_amount, order.currency_code)}.`,
        heading: 'Thank you for your order',
        paragraphs: [hello, `We received your payment for order ${number}. We are getting your products ready and will email you as soon as they ship.`],
        block: orderBlock(order, items, kind),
        footnote,
      });
    case 'shipped':
      // Status only: Clara is not linked to a courier, so no carrier, tracking number or tracking link is sent.
      return renderEmail({
        subject: `Your Clara order ${number} is on its way`,
        preheader: `Order ${number} has shipped.`,
        heading: 'Your order is on its way',
        paragraphs: [
          hello,
          `Good news: order ${number} has shipped and is on its way to you.`,
          'You can follow its status in the Clara app, under Profile, My Orders.',
        ],
        block: orderBlock(order, items, kind),
        footnote,
      });
    case 'delivered':
      return renderEmail({
        subject: `Your Clara order ${number} was delivered`,
        preheader: 'Your skincare has arrived.',
        heading: 'Your order has arrived',
        paragraphs: [
          hello,
          `Order ${number} was delivered. We hope you enjoy it.`,
          'Try new products one at a time, and note how your skin feels in the Clara diary so you can see what works for you.',
        ],
        block: orderBlock(order, items, kind),
        footnote,
      });
    case 'refunded':
      return renderEmail({
        subject: `Refund for your Clara order ${number}`,
        preheader: `${money(order.total_amount, order.currency_code)} is on its way back to you.`,
        heading: 'Your refund is on its way',
        paragraphs: [
          hello,
          `We refunded ${money(order.total_amount, order.currency_code)} for order ${number} to the card you paid with.`,
          'Banks usually show it within 5 to 10 business days.',
        ],
        block: orderBlock(order, items, kind),
        footnote,
      });
    case 'preparing':
      return renderEmail({
        subject: `Update on your Clara order ${number}`,
        preheader: `Order ${number} is being prepared.`,
        heading: 'Your order is being prepared',
        paragraphs: [
          hello,
          `A quick update on order ${number}: it is being prepared and has not shipped yet. We will email you as soon as it is on its way.`,
          'You can follow its status in the Clara app, under Profile, My Orders.',
        ],
        block: orderBlock(order, items, kind),
        footnote,
      });
    case 'cancelled':
      return renderEmail({
        subject: `Your Clara order ${number} was cancelled`,
        preheader: `Order ${number} was cancelled.`,
        heading: 'Your order was cancelled',
        paragraphs: [hello, `Order ${number} was cancelled and nothing was charged for it.`, 'If you still want these products, you can order them again in the Clara app.'],
        block: orderBlock(order, items, kind),
        footnote,
      });
  }
}

/** The kind stored in order_emails for the team's "new paid order" email (one row per order, so it goes out once). */
export const TEAM_PAID_KIND = 'team_paid';
const TEAM_EMAIL = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/;

/**
 * The team's email when an order is paid: what to buy, where, and where to send it. Unlike the customer's emails it
 * shows the store link, the store's item number and the store's price, so the order can be placed straight away.
 */
export function teamOrderEmail(order: OrderRow, items: AdminItemRow[]): RenderedEmail {
  const number = `#${order.number}`;
  const amount = money(order.total_amount, order.currency_code);
  const cell = `padding:10px 0;font-size:14px;line-height:20px;color:${EMAIL_COLORS.text};border-bottom:1px solid ${EMAIL_COLORS.line};vertical-align:top`;
  const muted = `font-size:12px;line-height:18px;color:${EMAIL_COLORS.muted}`;
  const link = (url: string | null) =>
    url && safeUrl(url) !== '#' ? `<br><a href="${escapeHtml(url)}" style="font-size:13px;color:${EMAIL_COLORS.brand}">Open in store</a>` : '';
  const rows = items
    .map((item) => {
      const store = [item.retailer_name, item.retailer_external_id ? `item ${item.retailer_external_id}` : null].filter(Boolean).join(' · ');
      const storePrice = item.store_unit_amount ? `store price ${money(item.store_unit_amount, order.currency_code)} each` : 'store price unknown';
      return (
        `<tr><td style="${cell}"><strong>${escapeHtml(item.brand_name)} ${escapeHtml(item.product_name)}</strong> &times; ${item.quantity}` +
        `<br><span style="${muted}">${escapeHtml(store || 'Store not recorded')} · ${escapeHtml(storePrice)}</span>${link(item.retailer_url)}</td>` +
        `<td align="right" style="${cell};white-space:nowrap">${escapeHtml(money(item.line_amount, order.currency_code))}</td></tr>`
      );
    })
    .join('');
  const line = (label: string, value: string) =>
    `<tr><td style="padding:4px 12px 4px 0;${muted};white-space:nowrap;vertical-align:top">${escapeHtml(label)}</td>` +
    `<td style="padding:4px 0;font-size:14px;line-height:20px;color:${EMAIL_COLORS.text}">${escapeHtml(value)}</td></tr>`;
  const delivery = deliveryLabel(order.shipping_option);
  const customer: [string, string][] = [
    ['Name', order.contact_name],
    ['Email', order.contact_email],
    ['Phone', order.contact_phone],
    ['Ship to', `${order.shipping_address}, ${countryName(order.shipping_country)}`],
    ['Delivery', `${delivery} (${Number(order.shipping_amount) === 0 ? 'free' : money(order.shipping_amount, order.currency_code)})`],
    ...(order.delivery_note?.trim() ? ([['Note', order.delivery_note.trim()]] as [string, string][]) : []),
  ];
  const html =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 6px">${rows}` +
    `<tr><td style="padding:8px 0 0;font-size:14px;font-weight:600;color:${EMAIL_COLORS.text}">Paid by the customer</td>` +
    `<td align="right" style="padding:8px 0 0;font-size:14px;font-weight:600;color:${EMAIL_COLORS.text}">${escapeHtml(amount)}</td></tr></table>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0 0">${customer.map(([label, value]) => line(label, value)).join('')}</table>`;
  const text = [
    ...items.map((item) => {
      const store = [item.retailer_name, item.retailer_external_id ? `item ${item.retailer_external_id}` : null].filter(Boolean).join(', ');
      return [
        `${item.brand_name} ${item.product_name} x ${item.quantity}  ${money(item.line_amount, order.currency_code)}`,
        `  ${store || 'Store not recorded'}; store price ${item.store_unit_amount ? money(item.store_unit_amount, order.currency_code) : 'unknown'} each`,
        ...(item.retailer_url ? [`  ${item.retailer_url}`] : []),
      ].join('\n');
    }),
    `Paid by the customer: ${amount}`,
    '',
    ...customer.map(([label, value]) => `${label}: ${value}`),
  ].join('\n');
  return renderEmail({
    subject: `New paid order ${number} - ${amount}`,
    preheader: `${order.contact_name} paid ${amount}. Buy the items from the store and ship them.`,
    heading: `New order ${number}`,
    paragraphs: [
      `${order.contact_name} paid ${amount} for order ${number}. Buy these items from the store and have them shipped to the address below.`,
    ],
    block: { html, text },
    footnote: 'Sent to the Clara team for every paid order. It has the customer\u2019s private details, so please do not forward it.',
  });
}

export interface OrderEmailRow {
  kind: string;
  status: string;
  recipient: string;
  error: string | null;
  attempts: number;
  updated_at: Date;
}

/** Sends the customer an email when their order moves on. Never throws: a failed email must not undo a payment or a status change. */
@Injectable()
export class OrderEmailsService {
  private readonly logger = new Logger(OrderEmailsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly orders: OrdersRepository,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  /** Where the team's order emails go: ORDER_ALERT_EMAIL, one address or several separated by commas. */
  private get teamRecipients(): string[] {
    return (this.config.get<string>('ORDER_ALERT_EMAIL') ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => TEAM_EMAIL.test(value));
  }

  /**
   * Tells the team that an order was paid, so they buy the items from the store and ship them. Once per order (a repeat
   * from Stripe or the payment check does not send it again). Nothing is sent without ORDER_ALERT_EMAIL. Never throws.
   */
  async notifyTeam(orderId: string): Promise<string | null> {
    const recipients = this.teamRecipients;
    if (recipients.length === 0) {
      return null;
    }
    try {
      const order = await this.orders.adminFind(orderId);
      if (!order) {
        return null;
      }
      const claimed = await this.database.query<{ attempts: number }>(
        `
        insert into public.order_emails (order_id, kind, recipient) values ($1, $2, $3)
        on conflict (order_id, kind) do update
          set status = 'sending', attempts = public.order_emails.attempts + 1, recipient = excluded.recipient,
              error = null, updated_at = now()
          where public.order_emails.status = 'failed'
        returning attempts
        `,
        [orderId, TEAM_PAID_KIND, recipients.join(', ').slice(0, 320)],
      );
      if (claimed.length === 0) {
        return 'already_sent';
      }
      if (!this.email.enabled) {
        await this.finish(orderId, TEAM_PAID_KIND, 'skipped', null, 'Email sending is turned off (EMAIL_MODE=off).');
        return 'skipped';
      }
      const message = teamOrderEmail(order, await this.orders.adminItems([orderId]));
      const ids: string[] = [];
      for (const [index, to] of recipients.entries()) {
        const id = await this.email.send({
          to,
          ...message,
          idempotencyKey: `order-${orderId}-${TEAM_PAID_KIND}-${claimed[0]!.attempts}-${index}`,
          tags: { kind: 'order_team_paid' },
        });
        if (id) {
          ids.push(id);
        }
      }
      await this.finish(orderId, TEAM_PAID_KIND, 'sent', ids.join(',').slice(0, 128) || null, null);
      return 'sent';
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`Order ${orderId} team email failed: ${reason}`);
      await this.finish(orderId, TEAM_PAID_KIND, 'failed', null, reason).catch(() => {});
      return 'failed';
    }
  }

  /**
   * Sends one kind of email for an order, once. `again` sends it even if it went out before (the team's resend button).
   * Returns the stored status, or null when there was nothing to send.
   */
  async send(orderId: string, kind: OrderEmailKind, again = false): Promise<string | null> {
    try {
      const order = await this.orders.adminFind(orderId);
      if (!order?.contact_email) {
        return null;
      }
      const claimed = await this.database.query<{ attempts: number }>(
        `
        insert into public.order_emails (order_id, kind, recipient) values ($1, $2, $3)
        on conflict (order_id, kind) do update
          set status = 'sending', attempts = public.order_emails.attempts + 1, recipient = excluded.recipient,
              error = null, updated_at = now()
          where $4::boolean or public.order_emails.status = 'failed'
        returning attempts
        `,
        [orderId, kind, order.contact_email, again],
      );
      if (claimed.length === 0) {
        return 'already_sent';
      }
      if (!this.email.enabled) {
        await this.finish(orderId, kind, 'skipped', null, 'Email sending is turned off (EMAIL_MODE=off).');
        return 'skipped';
      }
      const items = await this.orders.adminItems([orderId]);
      const message = orderEmail(kind, order, items);
      const id = await this.email.send({
        to: order.contact_email,
        ...message,
        idempotencyKey: `order-${orderId}-${kind}-${claimed[0]!.attempts}`,
        tags: { kind: `order_${kind}` },
      });
      await this.finish(orderId, kind, 'sent', id, null);
      return 'sent';
    } catch (error) {
      const reason = error instanceof EmailError ? error.message : error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`Order ${orderId} ${kind} email failed: ${reason}`);
      await this.finish(orderId, kind, 'failed', null, reason).catch(() => {});
      return 'failed';
    }
  }

  list(orderId: string): Promise<OrderEmailRow[]> {
    return this.database.query<OrderEmailRow>(
      `select kind, status::text as status, recipient, error, attempts, updated_at
       from public.order_emails where order_id = $1 order by created_at`,
      [orderId],
    );
  }

  private async finish(orderId: string, kind: string, status: string, messageId: string | null, error: string | null) {
    await this.database.query(
      `update public.order_emails set status = $3::public.order_email_status, provider_message_id = $4,
         error = left($5, 500), updated_at = now() where order_id = $1 and kind = $2`,
      [orderId, kind, status, messageId, error],
    );
  }
}

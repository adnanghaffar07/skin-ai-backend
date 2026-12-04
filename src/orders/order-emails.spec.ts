import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import { EmailError, type EmailService } from '../email/email.service.js';
import type { ConfigService } from '@nestjs/config';
import { emailImageUrl, OrderEmailsService, orderEmail, teamOrderEmail, trackingUrl } from './order-emails.js';
import { writeFileSync } from 'node:fs';
import type { AdminItemRow, OrderRow, OrdersRepository } from './orders.repository.js';

const order = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: 'o1',
  number: '100001',
  status: 'paid',
  market_code: 'US',
  currency_code: 'USD',
  subtotal_amount: '30.38',
  shipping_option: 'express',
  shipping_amount: '12.95',
  total_amount: '43.33',
  contact_name: 'Jane <Doe>',
  contact_email: 'jane@example.com',
  contact_phone: '+1 555 010 0100',
  shipping_address: '1 Main St, Springfield, IL 62701',
  shipping_country: 'US',
  delivery_note: null,
  payment_session_id: 'cs_1',
  payment_session_url: null,
  carrier: 'USPS',
  tracking_number: '9400 1118',
  paid_at: new Date('2026-11-21T10:05:00Z'),
  ordered_from_store_at: null,
  shipped_at: null,
  delivered_at: null,
  cancelled_at: null,
  refunded_at: null,
  created_at: new Date('2026-11-21T10:00:00Z'),
  ...over,
});

const items: AdminItemRow[] = [
  {
    order_id: 'o1',
    product_id: 'p1',
    product_name: 'Hydrating Cleanser',
    brand_name: 'CeraVe',
    image_url: null,
    quantity: 2,
    unit_amount: '15.19',
    line_amount: '30.38',
    retailer_name: 'Target',
    retailer_url: 'https://www.target.com/p/-/A-1',
    retailer_external_id: '1',
    store_unit_amount: '14.00',
  },
];

describe('order email content', () => {
  it('shows each product with its photo, a small copy from store CDNs', () => {
    const withPhoto = [{ ...items[0], image_url: 'https://cdn.shopify.com/s/files/1/x/products/cream.jpg?v=1' }];
    const email = orderEmail('shipped', order(), withPhoto);
    expect(email.html).toContain('<img src="https://cdn.shopify.com/s/files/1/x/products/cream.jpg?v=1&amp;width=160"');
    expect(email.html).toContain('width="64" height="64"');
    // A product without a photo gets a plain tile, and the text version is unchanged.
    expect(orderEmail('paid', order(), items).html).not.toContain('width="64" height="64"');
    // Every email starts with the Clara logo and shows the order's status above its products.
    expect(email.html).toContain('/api/v1/brand/logo.png');
    expect(email.html).toContain('On its way');
    expect(email.text).toContain('Status: On its way');
    if (process.env.EMAIL_OUT) {
      writeFileSync(process.env.EMAIL_OUT, email.html);
    }
  });

  it('has an email for every status, each with the order details', () => {
    for (const kind of ['paid', 'preparing', 'shipped', 'delivered', 'refunded', 'cancelled'] as const) {
      const email = orderEmail(kind, order(), items);
      expect(email.text).toContain('Order #100001');
      expect(email.html).toContain('Hydrating Cleanser');
    }
  });

  it('only uses https image links', () => {
    expect(emailImageUrl('http://example.com/a.jpg')).toBeNull();
    expect(emailImageUrl(null)).toBeNull();
    expect(emailImageUrl('https://target.scene7.com/is/image/a?wid=800')).toBe('https://target.scene7.com/is/image/a?wid=800');
  });

  it('confirms payment with the items, totals and address, and escapes names', () => {
    const email = orderEmail('paid', order(), items);
    expect(email.subject).toBe('Your Clara order #100001 is confirmed');
    expect(email.text).toContain('CeraVe Hydrating Cleanser x 2  $30.38');
    expect(email.text).toContain('Express delivery (2-3 business days): $12.95');
    expect(email.text).toContain('Total: $43.33');
    expect(email.html).toContain('Jane &lt;Doe&gt;');
    expect(email.html).not.toContain('Jane <Doe>');
    // The store's price and link are for the team only.
    expect(email.html).not.toContain('target.com');
    expect(email.html).not.toContain('14.00');
  });

  it('says the order shipped, without a carrier or tracking number', () => {
    const email = orderEmail('shipped', order(), items);
    expect(email.text).toContain('has shipped and is on its way to you');
    expect(email.text).toContain('Profile, My Orders');
    expect(email.text).not.toContain('Tracking number');
    expect(email.text).not.toContain('Track my parcel');
    expect(email.html).not.toContain('9400 1118');
    expect(trackingUrl('Local courier', '1')).toBeNull();
    expect(trackingUrl('UPS', '1Z')).toBe('https://www.ups.com/track?tracknum=1Z');
  });

  it('states the refunded amount', () => {
    expect(orderEmail('refunded', order(), items).text).toContain('We refunded $43.33 for order #100001');
  });
});

function build({ claimed = [{ attempts: 1 }], enabled = true, send = vi.fn().mockResolvedValue('msg_1'), team = '' } = {}) {
  const query = vi.fn().mockImplementation((sql: string) => Promise.resolve(sql.includes('insert into public.order_emails') ? claimed : []));
  const repo = { adminFind: vi.fn().mockResolvedValue(order()), adminItems: vi.fn().mockResolvedValue(items) };
  const email = { enabled, send };
  const service = new OrderEmailsService(
    { query } as unknown as DatabaseService,
    repo as unknown as OrdersRepository,
    email as unknown as EmailService,
    { get: vi.fn().mockReturnValue(team) } as unknown as ConfigService,
  );
  const finalStatus = () => query.mock.calls.filter(([sql]) => String(sql).startsWith('update'))[0]?.[1][2];
  return { service, query, send, finalStatus };
}

describe('team email for a paid order', () => {
  it('lists what to buy with the store link, item number and store price, and where to ship it', () => {
    const email = teamOrderEmail(order({ delivery_note: 'Leave at the door' }), items);
    expect(email.subject).toBe('New paid order #100001 - $43.33');
    expect(email.text).toContain('CeraVe Hydrating Cleanser x 2  $30.38');
    expect(email.text).toContain('Target, item 1; store price $14.00 each');
    expect(email.text).toContain('https://www.target.com/p/-/A-1');
    expect(email.text).toContain('Phone: +1 555 010 0100');
    expect(email.text).toContain('Ship to: 1 Main St, Springfield, IL 62701, United States');
    expect(email.text).toContain('Delivery: Express delivery (2-3 business days) ($12.95)');
    expect(email.text).toContain('Note: Leave at the door');
    expect(email.html).toContain('href="https://www.target.com/p/-/A-1"');
    expect(email.html).toContain('Jane &lt;Doe&gt;');
    expect(email.html).not.toContain('Jane <Doe>');
  });

  it('leaves out a store link that is not https', () => {
    const email = teamOrderEmail(order(), [{ ...items[0]!, retailer_url: 'javascript:alert(1)' }]);
    expect(email.html).not.toContain('javascript:');
  });
});

describe('OrderEmailsService.notifyTeam', () => {
  it('sends nothing without ORDER_ALERT_EMAIL', async () => {
    const { service, send, query } = build();
    await expect(service.notifyTeam('o1')).resolves.toBeNull();
    expect(send).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it('emails every team address once, and records it', async () => {
    const { service, send, finalStatus } = build({ team: 'owner@clara.test, ops@clara.test, not-an-email' });
    await expect(service.notifyTeam('o1')).resolves.toBe('sent');
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@clara.test', subject: 'New paid order #100001 - $43.33', idempotencyKey: 'order-o1-team_paid-1-0' }));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'ops@clara.test', idempotencyKey: 'order-o1-team_paid-1-1' }));
    expect(finalStatus()).toBe('sent');
  });

  it('does not email the team twice for the same order', async () => {
    const { service, send } = build({ team: 'owner@clara.test', claimed: [] });
    await expect(service.notifyTeam('o1')).resolves.toBe('already_sent');
    expect(send).not.toHaveBeenCalled();
  });

  it('records a failure instead of throwing', async () => {
    const { service, finalStatus } = build({ team: 'owner@clara.test', send: vi.fn().mockRejectedValue(new EmailError('Resend 500', 500)) });
    await expect(service.notifyTeam('o1')).resolves.toBe('failed');
    expect(finalStatus()).toBe('failed');
  });
});

describe('OrderEmailsService', () => {
  it('sends once, with a key per attempt, and records it as sent', async () => {
    const { service, send, finalStatus } = build();
    await expect(service.send('o1', 'shipped')).resolves.toBe('sent');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'jane@example.com', idempotencyKey: 'order-o1-shipped-1' }));
    expect(finalStatus()).toBe('sent');
  });

  it('does not send again when it already went out', async () => {
    const { service, send } = build({ claimed: [] });
    await expect(service.send('o1', 'paid')).resolves.toBe('already_sent');
    expect(send).not.toHaveBeenCalled();
  });

  it('records a failure instead of throwing', async () => {
    const { service, finalStatus } = build({ send: vi.fn().mockRejectedValue(new EmailError('Resend 403: Domain not verified', 403)) });
    await expect(service.send('o1', 'paid')).resolves.toBe('failed');
    expect(finalStatus()).toBe('failed');
  });

  it('marks it skipped while email sending is off', async () => {
    const { service, send, finalStatus } = build({ enabled: false });
    await expect(service.send('o1', 'paid')).resolves.toBe('skipped');
    expect(send).not.toHaveBeenCalled();
    expect(finalStatus()).toBe('skipped');
  });
});

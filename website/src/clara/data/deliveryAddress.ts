/**
 * The address the order is delivered to, as one line for the order ("12 Main St, Apt 4, Toronto, Ontario M5V 2T6"). The
 * country travels separately. QA #15: checkout had one free-text box, so addresses arrived without a city or postal code.
 */
export const deliveryAddress = (parts: { street: string; unit: string; city: string; region: string; postal: string }) =>
  [parts.street, parts.unit, parts.city, [parts.region, parts.postal].map(part => part.trim()).filter(Boolean).join(' ')]
    .map(part => part.trim())
    .filter(Boolean)
    .join(', ');

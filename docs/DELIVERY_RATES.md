# Delivery rates (set 2 Dec 2026)

Clara is based in the USA and Canada. Delivery inside the USA/Canada is "domestic"; everywhere else is "international".
The rates live in `src/orders/delivery.ts` (the server charges these; the app shows what the server sends).

| Region | Option | Fee (USD) | Free on orders over | Time |
|---|---|---|---|---|
| USA & Canada | Standard | $5.99 | $50 | 3-7 business days |
| USA & Canada | Express | $12.95 | never | 2-3 business days |
| USA & Canada | Next day | $24.95 | never | 1 business day |
| International | Standard (weekly combined shipments) | $9.99 | $75 | 8-12 weeks |
| International | Fast | $45.00 | never | 1-2 weeks |

"Free on orders over" compares against the items total, before delivery.

## Why these numbers

Checked on 2 Dec 2026 against the retailers' own shipping pages (some read through search-engine excerpts because the
pages block automated reading). Check a live checkout before relying on a single figure.

**USA** (Sephora, Ulta, Dermstore, Paula's Choice, Glossier, Kiehl's, Clinique, SkinCeuticals, Credo, Bluemercury, Target)
- Standard: $5.95-$8, most often about $6; free over $50 (most common) or $35; 3-7 business days plus 1-3 days processing.
- 2-day: about $13-15. Overnight: about $23-25.
- Nobody charges per item: a flat fee per order with a free-shipping minimum. Loyalty members often ship free.

**Canada** (Sephora Canada, Shoppers Drug Mart, The Ordinary/DECIEM, Well.ca, Indigo, Simons)
- Standard: about C$8 (C$4.99-9.95); free over about C$50 (C$25-75); 2-5 business days.
- Express: about C$17, 1-3 days. Priority: about C$25, 1-2 days.

**International** (rare among these retailers)
- The Ordinary/DECIEM: flat US$38, free over US$100, 4-27 business days, duties paid by the buyer.
- Paula's Choice: flat US$55, 5-7 days, duties paid by the buyer.
- Most others (Sephora, Ulta, Dermstore, Target, Clinique, Shoppers, Well.ca, Indigo) do not ship outside the USA/Canada.

Clara's international standard is cheaper than these ($9.99, free over $75) because orders are bought in the US and sent
together once a week (8-12 weeks). International fast ($45, 1-2 weeks) sits between DECIEM and Paula's Choice.

Sources: sephora.com/beauty/shipping-information, sephora.com/ca/en/beauty/canada-shipping-information,
ulta.com/guestservices, dermstore.com/info/delivery-information.list, helpcenter.paulaschoice.com,
glossier.com/policies/shipping-policy, kiehls.com/customer-service/shipping-and-returns.html,
clinique.com/customer-care/shipping, skinceuticals.com/customer-service-shipping-and-returns.html,
credobeauty.com/pages/credo-faq, bluemercury.com/pages/shipping-returns-exchanges,
target.com/help/articles/delivery-options/ship-to-home, beauty.shoppersdrugmart.ca/shipping, niod.com/faq,
well.ca/shipping-and-returns, indigo.ca/pages/shipping-returns, simons.ca/en/information/faq--a12932.

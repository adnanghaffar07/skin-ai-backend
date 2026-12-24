# Clara Skin AI: web design system

The visual language of the signed-in web app (`app/(app)/`). It follows the mobile app, and the desktop shell the owner approved.

- **Where it lives:** [`src/web/styles/tokens.css`](src/web/styles/tokens.css) holds the tokens. [`src/web/styles/app.css`](src/web/styles/app.css) and `src/web/styles/screens/*.css` hold the components and screens. [`src/web/ui/kit.tsx`](src/web/ui/kit.tsx) and [`src/web/ui/cards.tsx`](src/web/ui/cards.tsx) hold the shared React components.
- **Reference page:** `/design-system/` on the local dev server shows the tokens and components with their real classes. It is not linked from the app, renders nothing in a production build, and is marked noindex.
- **Scope:** everything is scoped under `.c-app`, so the marketing site keeps its own styles.

## 1. Principles

- **Follow the app.** Colours, fonts and the order of content come from the mobile app's theme files (`src/clara/theme/colors.ts`, `typography.ts`) and its screens. The web adds layout for wide screens. It adds no new identity and no new features.
- **Phones keep the app's look.** Desktop rules sit inside `@media (min-width: 1024px)`.
- **One white work area.** This was the owner's choice. Signed-in pages sit on a white panel, cards are white with a hairline, and blush is used for emphasis, not as a page background.
- **Name by role, not by look.** Use `--color-text-secondary`, never `#71636a`. The older `--c-*` variables are aliases of the tokens, so existing code and new code read the same values.
- **Calm, not decorated.** Use hairlines rather than shadows, one accent colour, and subtle motion. Do not nest cards.
- **No all-caps text.** This applies anywhere in the product: no `text-transform: uppercase` and no capitalised labels.

## 2. Colour

| Token | Value | Use |
|---|---|---|
| `--color-brand-primary` | `#9C6470` | Clara rose: primary buttons, links, active and selected states |
| `--color-brand-primary-hover` / `-active` | `#8A5762` / `#7A4C57` | Hover and pressed states of primary |
| `--color-brand-primary-subtle` | rose at 10% | Hover fill of outline and ghost buttons and of icon buttons |
| `--color-brand-primary-muted` | rose at 20% | Disabled primary, tonal hover |
| `--color-brand-secondary` | `#936670` | Eyebrows and kickers |
| `--color-brand-deep` | `#9D5469` | Totals |
| `--color-brand-plum` | `#2A2125` | Desktop frame and sidebar |
| `--color-background-page` | `#FDFDFD` | The white work area |
| `--color-surface` | `#FFFFFF` | Cards, inputs, dialogs |
| `--color-surface-raised` | `#FFFDFC` | Metric and plan cards (app) |
| `--color-surface-cream` | `#FEF8F5` | Quiet panels: purchase box, order footer, hover rows |
| `--color-surface-blush` / `-blush-soft` | `#FBEDED` / `#FBEEED` | Emphasis panels, icon badges, selected chips |
| `--color-surface-morning` / `-evening` | `#FBEEE9` / `#F9EAE8` | Routine cards |
| `--color-text-primary` | `#342B30` | Body text |
| `--color-text-title` | `#362F33` | Headings and titles |
| `--color-text-heading` | `#121E33` | The app's navy headings (home, scan, diary) |
| `--color-text-secondary` | `#71636A` | Supporting text |
| `--color-text-muted` | `#706E80` | Metadata |
| `--color-text-placeholder` | `#878392` | Placeholders |
| `--color-text-disabled` | `#AEAEAE` | Disabled text, struck prices |
| `--color-text-label` | `#4C5157` | Form labels |
| `--color-border-default` | `#E9DDD4` | Card hairline |
| `--color-border-subtle` | divider at 40% | Dividers inside cards |
| `--color-border-strong` | `#D8C7B9` | Hover edge of inputs and chips |
| `--color-border-input` | `#D8DADC` | Input edge |
| `--color-status-success` / `warning` / `error` / `info` | `#3F945A` / `#CD7707` / `#B3261E` / `#5E6F80` | Status colours, each with a `-subtle` fill; `-text` variants of success and warning for small text |
| `--color-status-badge` | `#E9204B` | Count badges and unread dots in the sidebar |
| `--color-overlay` | plum at 45% | Behind dialogs |

**Contrast** (checked against WCAG 2 on white):
- Rose `#9C6470` is 4.7:1 (AA for text and controls), and 4.2:1 on blush, so small rose text on blush uses `--color-brand-primary-hover` `#8A5762` on a computer.
- Secondary text `#71636A` is 5.7:1.
- Placeholder `#878392` is 3.7:1, for hints only, never as the label.
- The app's success green `#3F945A` (3.8:1) and warning `#CD7707` (3.4:1) are for icons and large text. Small status text uses `--color-status-success-text` `#2F7346` and `--color-status-warning-text` `#985705`, both AA.

## 3. Typography

| Family | Token | Use |
|---|---|---|
| Bodoni Moda | `--font-brand` | Wordmark only |
| Abhaya Libre 700 | `--font-heading` | Expressive headings: page titles, section headings, card headlines |
| GFS Didot | `--font-subheading` | The app's sub headings (onboarding) |
| Inter 400, 500, 600 | `--font-body` | Every functional element: body, labels, buttons, prices, forms |

Sizes adjust to the screen. On a computer each style grows smoothly between a 1280px and a 1920px window; on phones it keeps the app's size.

| Style | Token | Phone | Desktop, 1280 to 1920 | Weight | Use |
|---|---|---|---|---|---|
| Display | `--text-display` | 36 | 44 to 56 | Abhaya 700 | Full-screen scan and onboarding headlines only |
| Page title | `--text-page` | 28 | 28 to 32 | Abhaya 700 | The one h1 of a page |
| Section | `--text-section` | 24 | 20 to 24 | Abhaya 700 | Section headings |
| Heading | `--text-heading` | 20 | 18 to 20 | Abhaya 700 | Headings inside cards, empty states |
| Card title | `--text-card` | 18 | 16 to 18 | Inter 600 | Card and dialog titles |
| Body large | `--text-body-lg` | 16 | 16 to 17 | Inter 400 | Inputs, lead text |
| Body medium | `--text-body-md` | 15 | 15 to 16 | Inter 400, 500 | Sidebar, list titles, chips |
| Body | `--text-body` | 14 | 14 to 16 | Inter 400 | Default text |
| Body small | `--text-body-sm` | 13 | 13 to 14 | Inter 400 | Secondary lines |
| Label | `--text-label` | 13 | 13 to 14 | Inter 500 | Form labels, eyebrows |
| Caption | `--text-caption` | 12 | 12 to 13 | Inter 400 | Dates, metadata. Nothing on a computer is smaller. |
| Button | `--text-button` / `-sm` | 15 / 14 | 15 to 16 / 14 to 15 | Inter 600 | Buttons |
| Price | `--text-price` / `-lg` | 16 / 24 | 16 to 18 / 24 to 28 | Inter 600, tabular figures | Prices and totals |

- Line heights are ratios (`--text-…-lh`), so they follow the size.
- Long paragraphs stop at `--layout-measure` (72 characters).
- Never write a pixel font size in page CSS. Inter is never heavier than 600.

Use sentence case everywhere. **Never all caps**, in copy, in CSS or from store data: product names and text from the API go through `calmCaps`, which keeps only real abbreviations (SPF, AHA, UVA). Letter spacing is 0, except the display style at -0.02em.

## 4. Space and layout

Half steps of 6, 10 and 14 are allowed only inside controls (chips, badges, inputs). The scale uses a 4px base: `--space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-8` 32, `-10` 40, `-12` 48.

| Rule | Token | Value |
|---|---|---|
| Icon to label | `--space-inline` | 8 |
| Heading to its content | `--space-stack` | 12 |
| Inside a card | `--space-card` | 20 |
| Inside a large panel card | `--space-card-lg` | 24 |
| Between cards | `--space-grid` | 16 |
| Between sections | `--space-section` | 24 |
| Between form fields | `--space-field` | 16 |

**Desktop shell (≥1024px)**
- Plum frame.
- Sidebar `--layout-sidebar` 248px, inset 10px.
- A fixed white panel 10px from every edge, which scrolls inside itself.
- Panel padding `--layout-panel-pad` 16px.

**Breakpoints**
- Phone: under 768px. This is the app's look.
- Tablet: 768px and up. One column, wider cards.
- Desktop: 1024px and up. Shell and two-column pages.
- Wide: 1200px and up. Four-up tiles.

**Page patterns**
- **Page header (`<PageHead>`):** the same on every page, as on Home and Scan: a small rose line (`.c-eyebrow`), then the page's name, both left aligned. On a page opened from another one the small line names that page ("Profile", "My Orders"). On a page in the side bar it is a few words about it ("Your purchases"). Actions sit at the right, centred. Full-screen scan and sign-up steps and the order confirmation keep their own layout.
- **Back arrow:** only on pages opened from another page. Pages in the side bar have none on desktop (`<PageHead back="phone">`); phones keep it where the page is not in the tab bar.
- **Section heading with an action:** the heading and its line of text on the left, the action on the right of the same row, centred (a link such as "View all", or a small outlined button). Never a full-width button under the section.
- **Dashboard (Home):** a 12-column grid of cards with section headings above them.
- **Two-column pages (`.c-two`):** main content on the left, a sticky aside on the right (summary, history, delivery details).
- **Product listing:** an auto-fill product grid. Cards are equal height, with the action at the bottom.
- **Product detail:** two equal columns. The gallery stays in view, the heart sits on the photo, and a purchase box holds quantity, Add to cart and Buy now.
- **Cart:** rows on the left (photo, name, quantity, price, remove) and a 380px sticky order summary on the right.
- **Notifications:** opening the page marks everything read and clears the count in the sidebar and the bell. Rows have one look; there is no read or unread styling.
- **Order page:** the title "Your order", then number, badge and date. Progress and items take 62%, delivery and payment 38%. Below 1200px they stack, with delivery and payment side by side down to 768px. Progress shows only what the order system records (placed, confirmed, processing, shipped, delivered) and turns vertical on phones. Cancel order, Complete payment and Buy again follow the same rules as My Orders. The help card appears once `contactEmail` in `src/config/site.ts` is set.
- **Orders:** one row per order on a computer, in fixed columns so every row lines up: number and date, product photos and names, status, total, actions. Tabs switch between All, Pending payment, Confirmed, Delivered and Cancelled (shown only when there are any). Pending payment opens first when something needs paying. All groups the orders by type. Every order card is the same white card; only the status pill shows the type. The main action is on the right: Complete payment (with Cancel order), Track order, or Buy again (with View details). "N items" opens the products under the row. Below 1440px the row folds onto two lines. Phones keep the app's cards.
- **Wishlist:** one row per product on a computer: photo, brand and name, price, Add to cart, remove. Phones keep the app's product cards.
- **Profile:** menu groups on the left and the account summary on the right, starting level with the first menu card.
- **Report and scan comparison:** full-width sections. Previous and latest photos are 190×253 (3:4), with "What changed" beside them.

## 5. Radius, borders, elevation

| Radius | Value | Use |
|---|---|---|
| `--radius-xs` | 6 | Tags |
| `--radius-sm` | 10 | Inputs (the app's), thumbnails, sidebar items |
| `--radius-md` | 12 | Images inside cards, icon tiles |
| `--radius-lg` | 16 | Cards |
| `--radius-xl` | 20 | Large panels, dialogs, page-level cards |
| `--radius-pill` | 999 | Buttons, chips, badges, steppers |

**Borders**
- `--border-default`: the card hairline.
- `--border-subtle`: dividers inside cards.
- `--border-strong`: hover edges.
- `--border-input`: inputs.
- `--border-focus`: 2px rose.
- `--border-selected`: 1.5px rose.

Every card on the white panel has the default hairline. Do not draw a border inside a bordered card. Separate with dividers instead.

**Elevation.** Shadows are rare and rose-tinted. Use them only for things that float:
- `--shadow-card` for the barely-there resting card.
- `--shadow-card-hover`.
- `--shadow-dropdown`.
- `--shadow-sticky`.
- `--shadow-modal`.
- `--shadow-floating` for the cart fly animation and floating actions.

## 6. Icons

- **Stroke icons:** 24px viewBox, 1.6 stroke, round caps and joins (`<Icon>` and `ICONS` in `kit.tsx`). Sizes are `--icon-sm` 16, `--icon-md` 20 and `--icon-lg` 24.
- **App icons:** the app's own PNG icons (`images.profileIcons`) are used where the app uses them, such as the profile menu and notifications. Do not mix them with stroke icons in the same row.
- **Icon containers:** a round blush badge (40–56px) for empty states and glance tiles, or a 44px rounded tile (`--radius-md`) for list rows.
- **States:** inactive icons are secondary text colour. Active and hover icons are rose. In the sidebar, the active icon is `--color-sidebar-icon-active`.

## 7. Components

**Buttons (`<Button>`, `.c-btn`)**
- Heights:
  - md is 56px on phones (the app's) and 48px on desktop.
  - sm is 40px.
  - xs is 32px.
- All buttons are pills.

| Variant | Class | Use |
|---|---|---|
| Primary | `c-btn--primary` | The one main action of a view |
| Outline (secondary) | `c-btn--outline` | The second action: Buy now, Add my products |
| Soft (tonal) | `c-btn--soft` | A clear action that should not compete with the primary |
| Ghost / text | `c-btn--ghost`, `.c-link` | Low-emphasis actions inside content |
| Danger outline | `c-btn--danger-outline` | A destructive choice beside a main button, such as Cancel order |
| Danger | `c-btn--danger` | Confirmed destructive actions. Delete links use the error colour as text. |
| Icon only | `.c-icon-btn` | 40px round, always with an `aria-label` |
| Loading | `loading` prop, `aria-busy="true"` | The label keeps its width and a ring turns |
| Disabled | `disabled` | Rose at 20%. Not clickable. |

Put a card's actions in `.c-card__actions`: one row at the bottom right, with the primary action last.

**Forms**
- `<Field>` (`.c-field`) has a label above and a 48px box on desktop (52px on phones), with a 10px radius.
- Hover gives a strong edge. Focus gives a rose edge with a 3px selection ring.
- An error gives a red edge plus a message below. Never rely on colour alone.
- Textareas use the same rules.
- Chips (`.c-chip`) are 36px pills. Selected chips are rose.
- The stepper (`<Stepper>`) is a 40px pill on desktop.

**Cards**
- `.c-card` has a white surface, a hairline, a 16px radius and 20px padding.
- Large panels use `--radius-xl` and 24px padding.
- Specialised cards follow the same rules. These include the product card, order card, notification row, profile summary, skin analysis card, progress card and routine card.

**Badges and tags**
- **Saved addresses (`.c-addrcard`):** white cards on the payment cards' grid, with a blush label badge (house, briefcase or pin), the default badge or "Set as default", the address, then Edit and Remove as round outlined icon buttons (pencil, bin). The last tile is the dashed "Add a new address". Adding and editing share one page (`.c-addrpage`): the fields in a card on the left, and the label, default, Save and Cancel in a sticky card on the right. Checkout shares its fields (`AddressFields`). At checkout the addresses are a `Dropdown`, like delivery and payment, and "Add a new address" opens the form in a card right under it (`.c-addr-new`), never in a dialog.
- **Free delivery note (`.c-freeship`):** blush panel with a round white icon, a bold line, a supporting line, a thin rose bar and a small outline button on the right. On phones the button goes full width underneath. Once delivery is free it shows a tick, with no bar or button.
- Status badges are `.c-badge`: a 26px pill with a dot, in `--info`, `--brand`, `--success`, `--warning`, `--error` or `--muted`. Add `--icon` to show a 16px line icon in place of the dot. Order statuses each have their own (`STATUS_ICONS` in `src/web/ui/orders.tsx`), used in the pill and on the progress line: clock, check badge, box, truck, box with a tick, circled cross, return arrow.
- Order status maps as follows:
  - pending payment is warning, with a clock
  - confirmed and shipped are brand, with a truck
  - delivered is success, with a tick
  - cancelled and refunded are muted, with a cross
- Small labels such as "For you" are `.c-tag`.

**Navigation**
- **Sidebar:** groups with caption-size labels and 40px items. Hover is white at 6%, active is white at 10% with a pink icon. Counts are red badges.
- **Back:** the `<PageHead back>` chevron, top left.
- **Filters:** chips.
- **Accordion (`Accordion`):** collapsible sections on the product page and the routine step. One open at a time, the first open on arrival. Status notices, such as On your shelf and ingredient cautions, stay visible above it.
- **Tabs (`.c-tabs`):** the shared tab bar for views of one list, such as the order types. One full-width white bar, 48px tall, with a thin border, a 16px radius and equal 36px segments inside. The chosen segment is filled in rose with white text and a very soft shadow. The rest are plain grey text with a light hover. Text is 14px medium, with a small plain count after the label. Arrow keys move between tabs, the choice is kept in the address, and on phones the segments scroll sideways inside the bar.
- **Form beside a list (Skin diary):** the form sets the height, and the list scrolls inside its own card with its heading fixed. On tablets and phones both stack with no inner scroll.

**Feedback**
- `<EmptyState>` is for a page with nothing to list: a 56px blush circle with the state's icon, a heading, one line, and an optional action. Wishlist, cart, checkout, orders, notifications, payment methods, shelf (with two actions), consultation notes, scan, skin report and AI skin detail use it. Where other content sits above it (shop search with no results, reviews), the `compact` prop centres it in a shorter block (380px on desktop, 300px on phones).
  - The block is centred both ways in the space under the page header. On desktop that space is the white panel minus its padding and the header, at least 360px. On phones it is the viewport above the tab bar, at least 320px.
  - There is no card around it.
  - Card-level empty states inside dashboard cards (`.c-emptycard`) stay top-aligned in their card.
- `<Spinner>` shows loading.
- Dialogs and confirmations go through `showAlert`, which draws a modal at `--radius-xl` with `--shadow-modal` over `--color-overlay`.
- Banners (`.c-banner`) carry status lines.

**Commerce**
- The product card has a photo, a heart, name, price, rating, and its action at the bottom.
- When a product is saved, the heart's label reads "Remove from wishlist". An out-of-stock card's button reads "Remove from wishlist" or "Add to wishlist".
- Prices use tabular figures.
- Totals use `--color-brand-deep`.

**Skincare**
- **Glance tiles:** an icon in a blush circle, the area, its reading, and the change since the last scan.
- **Scan comparison:** equal 3:4 photos with dates, and "What changed" beside them.
- **Morning and Evening:** the routine colours, side by side on desktop.
- **Diary:** one form card, chips per question, and Save at the bottom right with Delete to its left.

## 8. Interaction and motion

| Token | Value | Use |
|---|---|---|
| `--motion-fast` | 120ms | Hover fills, colour changes |
| `--motion-base` | 180ms | Buttons, borders |
| `--motion-slow` | 280ms | Panels, accordions |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Entrances |

- **Hover:** a tint or edge change. Nothing moves except a 2px nudge on menu chevrons.
- **Press:** scale 0.985.
- **Focus:** a 2px rose outline with a 3px offset, shown for the keyboard only and following the element's shape. Inputs show focus on their box.
- **Selected:** a rose edge with a blush fill.
- **Disabled:** reduced colour, not-allowed cursor, no hover.
- **Reduced motion:** with `prefers-reduced-motion`, every animation and transition is cut to near zero.

## 9. Adding to the system

1. Reach for a token first. If a value is missing, add a token with a role name to `tokens.css` and document it here.
2. Reuse a shared component (`kit.tsx`, `cards.tsx`) before writing page CSS. Fix shared components at the source.
3. Put desktop rules inside `@media (min-width: 1024px)` so phones keep the app's look.
4. Check at 1920, 1440, 1280, 1024, 768 and 390. No sideways scroll and no clipped text.
5. Check with no data, normal data and a lot of data. `/design-system/` has a button for each (development only; they do nothing on the live site).
6. A colour set on a button or link needs two classes (`.c-app .c-name`), because `.c-app button` sets one.

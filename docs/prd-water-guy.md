# Water Guy: Product Requirements (PRD)

Status: updated 2026-12-28 from the current build (WaterGuy-2.0, latest push c8cbc63). Items marked **Confirm** need the owner's decision.

## 1. Summary
Water Guy is a delivery app for bags of drinking water in Mairuwa, Onyemiri and Olomi (Lagos, Nigeria). It matches customers who need water with suppliers who deliver it, and records the handover with a PIN. Payment is cash to the supplier at handover. The app does not handle money.

## 2. Users
- **Customer:** requests bags to their home address, pays cash at handover, sees request history, tracks daily water intake, rates suppliers.
- **Supplier:** goes online, accepts requests, drives to the customer, enters the handover PIN, sees sales, rates customers.
- **Admin:** one admin account (`/admin`). Monitors requests and cancellations, follows up on conflicts.

## 3. Goals (pilot)
1. Customers can request a bag delivery without calling a middleman.
2. Each delivery has a verified handover (6-digit PIN, customer-held).
3. Cancellations and disputes leave a record the admin can follow up.
4. Customers are reminded to buy water before they run out, and to drink enough water each day.

## 4. Non-goals (for now)
- In-app payment, payment proof or payment status.
- Paid email or SMS while the budget is zero (free tiers only).
- Public ratings or a supplier blacklist.

## 5. Core flow
1. Customer signs up (account, about you, terms). Account uses email and password. Email codes are off.
2. Customer requests bags. Minimum 5 bags at ₦400 a bag. Quick picks 5, 10 and 20. A box labelled "input number of bag here" takes any count from 5 up to the maximum. Adds landmark, access note and optionally drops a pin at the door. Can request for someone else with a saved address.
3. Request is listed to suppliers who are online.
4. Supplier accepts → ACCEPTED. Customer is notified. Other suppliers see the request as taken for 10 minutes.
5. Supplier starts the trip → EN_ROUTE. Customer is notified. Supplier can open the customer's location in Maps.
6. Supplier arrives → ARRIVED.
7. Supplier enters the 6-digit PIN from the customer → DELIVERED. Cash paid at handover.
8. Either side can cancel with a reason. The reason is required. Cancel is a secondary text action, not a primary button. Supplier can cancel an accepted or en-route trip. Cancelled trips are logged for admin follow-up.
9. Both sides rate each other within 7 days of delivery.

## 6. Requirements

### 6.1 Accounts and access
- Password sign-in for all roles. Admin signs in at `/admin` with username `admin` and an admin password.
- Admin can change the admin password from the admin page.
- Supplier and customer sign-up use separate forms.
- Row-level security on all tables. Client never gets the service key.
- Auth screens (sign-in, sign-up, recover) always use light colours and white inputs, so system dark mode does not invert them.

### 6.2 Requests (orders)
- States: REQUESTED, ACCEPTED, EN_ROUTE, ARRIVED, DELIVERED, CANCELLED. In the UI, use "request" (not "order").
- Pricing comes from the database (`pricing()`), not the client.
- Customer can cancel while REQUESTED. Confirmation reads "Your request is cancelled. Suppliers stop seeing it."
- Supplier can cancel a trip after accepting (reason required). The request goes back to REQUESTED (re-listed).
- Customer can share their pin from the status screen.
- Request history for customers, on its own page reached from the menu. Dashboard totals (bags, spend, deliveries, last 7 days) for customers and suppliers.
- Empty dashboard states say what to do next (customers: link to request water; suppliers: accepted requests show up here).
- On the request form, the card title "Request water" sits inside its card, centred. The "Bags" label is removed; the price per bag sits on the right.

### 6.3 Handover PIN
- 6 digits, shown to the customer, entered by the supplier at delivery.
- Lock after 5 failed attempts. Admin can reset a lock. The attempts left are shown to the supplier.
- The customer cannot regenerate the PIN. The same PIN carries over to the request.

### 6.4 Alerts and reminders
- In-app alerts with a bell and unread count (badge shows "9+" above 9). Opening the panel marks items read. Read alerts can be cleared. Alerts are shown as cards.
- Alerts turn on when the app opens.
- Alert kinds: ACCEPTED, EN_ROUTE, ARRIVED, DELIVERED, CANCELLED, RELISTED, REMINDER, HYDRATION.
- Full-screen alerts page.
- Drink-water reminders: the alarm icon sits in the water card, at the right of the count line. Default is the fixed daily schedule (recommended) at 07:00, 08:00, 10:00, 13:00, 15:30, 19:00 and 21:00 Lagos time. Customer can switch to every 2, 3, 4, 6 or 12 hours, or Off. A small tooltip note shows the choice on focus, hover or tap, stays inside the card, and hides after 3 seconds. The prompt asks "Did you drink water?" and opens the tracker. Sent by a scheduled job every 15 minutes.
- Buy reminders are based on bags delivered (supply lasts about 0.8 days per bag). One prompt per Lagos day.
- Browser notification while the app is open (if permitted).
- **Not built yet:** alerts when the app is closed (see §8).

### 6.5 Supplier
- Online/offline switch (sticky while scrolling).
- Sees open requests with distance. Shows "Turn on location to see distance" when location is off.
- Sees taken requests (accepted by another supplier) for 10 minutes.
- Sees the active trip, with Open in Maps.
- Sales dashboard, with today's total.
- Empty board says "You're online" and that nearby requests will appear there.

### 6.6 Ratings
- Each side rates the other after delivery. Window is 7 days.
- Ratings are final once sent. No comments.
- Stars 1 to 5. Rater chooses stars, then taps Send rating.
- Supplier's average is shown after 5 ratings.
- Supplier rates customers on their home screen. Customer's rating is in the side menu. Customer rates supplier on the delivered screen.

### 6.7 Install, loading and display
- Installable web app (manifest, service worker, install button). iPhone uses Add to Home Screen.
- Desktop shows the app in a phone-sized frame (390×844). Phones use the full screen. Admin uses full width on desktop.
- Light and dark themes. Customer pages use blue and white from the app icon. Supplier pages keep the teal palette.
- Intro slides on first visit. The intro footer fits short screens (checked at 390×844, 390×700 and 360×640). While the intro is loading, its second screen (logo, "Feel the ease") shows with no controls.
- Loading: one full-screen splash on signed-in pages (customer, supplier, history, alerts, water). It shows only while data is loading and leaves when nothing is loading. Reduced motion is respected.
- Soft refresh: if a background refresh fails, the last update stays on screen with a note saying so.

### 6.8 Admin
- Dashboard and request list. Cancel log for follow-up.
- Admin can cancel, reassign and mark follow-up done on requests. Actions use an in-app confirm sheet.

### 6.9 Visual design (luxury minimalist)
Direction: calm, quiet, premium. The product is a practical service, so the interface should feel considered, not decorated.

- **Colour (customer):** blue and white taken from the app icon. Ink `#0b1f3a`, blue `#1565d8`, water `#3aa8ef`, hairline `#d9e5f5`, muted text `#5a6b84`, background `#f5f9ff`, tint `#e6f0fe`. Dark mode: ink `#eaf3ff`, blue `#5ea9ff`, background `#06101e`, surface `#0d1a2e`. Primary button text uses `--wg-on-blue` (`#04101f` in dark mode), with a white fallback in light mode. No gradients, no tinted header bands.
- **Colour (supplier):** same structure, with the teal accent (`#0f5f5a`) in place of blue.
- **Intro:** CTA is green (`#3fd68a` to `#1f9d5c`). Intro logo has no card background.
- **Contrast:** must meet WCAG AA in both themes.
- **Type:** one sans-serif family for the app, weights 400 and 600 only. Sentence case everywhere. No uppercase labels. Sizes: 14 (body and labels), 16 (inputs), 20 (section titles), 28 to 36 (screen titles). Water card labels are smaller where space is tight (reminder label 13px bold). Line height 1.5 for body text.
- **Space:** 4px grid. 24px screen gutter on phones. Sections separated by space and hairline dividers, not boxes. Paired fields sit side by side where they fit (name|phone, house|street).
- **Shape:** corner radius 14px for controls (inputs, buttons, chips, steppers); 16px for cards. Cards only where grouping is needed. Pills reserved for status.
- **Depth:** soft layered shadows on cards, buttons, chips, steppers, the water bottle and the day tiles in both themes, with a press-down state on buttons. Alerts panel and menu drawer keep their shadows.
- **Glass (cards and drawer):** cards and the menu drawer use a light frosted glass frame (translucent, with backdrop blur) around a solid inner panel that holds the content. Solid surface is the fallback, used when the device or the user's settings (reduced transparency) ask for it. Buttons, inputs and chips stay solid.
- **Buttons:** one primary per screen, full width at the bottom. Primary buttons are flat on working screens. Secondary actions are text links or outline buttons. Cancel and destructive actions are quiet text, never a red primary.
- **Icons:** thin 1.5px stroke, 24px, one set throughout. Header icons are 44px tap targets on phones.
- **Motion:** 200ms ease for panels and state changes. Only in response to a user action. Respect reduced motion. The goal-met celebration is the one exception and is skipped under reduced motion.
- **Logo:** small, in the header and intro only. No logo in the content area.
- **Imagery:** none on working screens. The intro may use one soft water texture.
- **Copy:** short, plain, and calm. One term per concept (request, supplier, history, drink).

### 6.10 Water tracker (customer)
- Shown only on the customer home step, above the "Request water" card. It is an add-on that encourages regular use; request water is the main product. Not shown on "Where do we bring it?" or on the active-request screen.
- Card layout: "Drink water" title at the top, centred. Below it, the bottle (fills with each drink; goal line at 3), the count "N/8 drinks today" (bottle holds 8 drinks; goal stays at 3) with the alarm reminder on the same line at the right, the streak, then the 7-day day tiles and "Water details".
- Entry: a prompt asks "Did you drink water?" with Yes and Not yet. Yes adds a drink and hides the prompt until the next reminder. Not yet hides it for 15 minutes. The prompt shows again after that, or at the next reminder.
- The home card has no "+1 drink" button. "+1 drink" is on the `/water` page.
- Celebration: every drink at or above the minimum (3) shows a celebration with confetti. The first drink that reaches the minimum gets the goal-met message (or a streak message at a milestone). Later drinks show "N drinks today!".
- Streak milestones (3, 7, 14, 30, 60, 100 days) add a longer message.
- The card re-reads every minute while the tab is visible.
- "Water details" opens the water tracker page (`/water`): today's count with "+1 drink", streak, days met this week and in the last 30 days, a 7-day bar chart, and a short note on the target rule.
- Target is 3 drinks a day. A day at or above the target counts as met. The streak counts back from yesterday until today reaches the target.
- **Not built yet:** a longer history (30-day chart, longest-ever streak) on `/water`. It needs a new database function (see §8).

## 7. Legal and content
- Terms and FAQ are placeholders. Contact address is `support@waterguy.example` and must be replaced.
- Terms still say "order" in places. Update with the legal review.
- Terms need legal review before launch.
- Privacy notice needed for a live pilot. Nigeria Data Protection Act 2023 applies; confirm the scope with a lawyer.
- The water tracker records daily drink counts per customer. Add it to the privacy notice.

## 8. Known gaps and open items
| Item | Status | Owner |
|---|---|---|
| Email codes and confirmation email | Off. Resend free tier only delivers to the owner's address | Owner: needs a verified domain and budget |
| Real support address and FAQ/terms text | Placeholder | Owner |
| Legal review of terms and privacy notice | Not started | Owner + lawyer |
| Push alerts when the app is closed | Firebase Cloud Messaging (free tier). Setup approved; not yet built | Owner approved |
| Water intake log, streak and hydration question | Migration 0020 written. Confirm it has been run in Supabase. Confirm the backend resets the prompt flag when a new reminder fires | Owner |
| Longer water history on /water (30-day chart, longest streak) | Not built. Needs a new database function | Owner to approve |
| Clear read alerts | Migration 0009 written. Confirm it has been run in Supabase | Owner |
| Taken-request cards, drop-pin, share-pin | Migration 0015 written. Confirm it has been run in Supabase | Owner |
| Supplier distance on acceptance cards | Migration 0014 applied. Freshness and request coordinate checks pending | Backend |
| Restyle to §6.9 | Core restyle pushed. Phone check of logged-in screens pending | Owner |
| Phone testing of logged-in screens | Not done: water card (layout, tooltip, count line), request card, /water, history, alerts, menu, progress steps, taken cards, drop-pin, ratings, above-20 box, admin confirm sheet, loading splash | Owner |
| Active-order status band | Not started. Needs a layout decision | Owner |
| Dark-mode contrast of logged-in screens | Only supplier teal calculated | Claude |
| Admin dashboard at desktop width | Login screen checked. Signed-in dashboard not checked | Owner |
| Older public repo security issues | Not yet addressed. Repo visibility change is a manual GitHub step | Owner |

## 9. Success measures (pilot)
- Requests completed as DELIVERED vs cancelled, per week.
- Median time from REQUESTED to DELIVERED.
- Share of deliveries that used the PIN handover.
- Number of cancellations by reason, and how many were followed up.
- Customers who reorder within 14 days.
- Average rating per supplier and per customer.
- Share of customers who meet the daily water goal (3 drinks) on at least 4 of 7 days.

## 10. Decisions
1. Supplier cancel re-lists the request (status back to REQUESTED).
2. PIN: 5 attempts then lock, admin can reset. Customer cannot regenerate; the PIN carries over.
3. Admin can cancel, reassign and mark follow-up done on requests.
4. Hydration reminders: default is the fixed daily schedule (recommended); customer may choose an interval or Off. The alarm sits in the water card.
5. Firebase push setup for closed-app alerts is approved. Not yet built.
6. Visual style: luxury minimalist (§6.9), with soft depth on cards and controls. Customer colours follow the app icon (blue and white).
7. Cancel is a secondary text action and requires a reason (both sides).
8. UI wording: request, supplier, history. Not "order".
9. Water tracker: daily target of 3 drinks, Yes-then-count entry, shown on the home step only. Detail page at `/water`. Celebration on every drink at or above the target.

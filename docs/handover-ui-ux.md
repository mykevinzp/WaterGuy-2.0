# Handover: UI and UX work (WaterGuy)

Repo: mykevinzp/WaterGuy-2.0 (origin is https://github.com/mykevinzp/WaterGuy-2.0.git; the old waterguy-2.0 address redirects). Local clone: /home/claude/wg2-work (web app in web/). Latest commit on origin/main: c8cbc63 (updated 2026-12-28).

## Done and pushed
- Audit fixes (2026-12-28): danger button contrast in dark mode (aaba6de); layout transitions removed (9fb91f5); colours moved to tokens (b2c9033, c50144c, aa6d7dc); explicit disabled colours instead of opacity (7a800b0); no circle behind alert icons and no border or wide shadow on the auth sheet (f4c2fa4); explicit text colour on panels (fa14d99); spacing on a 4px grid and radius 14px for controls (c8cbc63).
- Glass frame with a solid inner panel on all cards, the drink water card (single frame, 309c181) and the menu drawer (a2896d8, 1fc3185, 0df48ef).
- Request card: Next button pinned to the bottom of its card while scrolling (a71357d); request card shortened (6c694f7).
- Home order: drink water card above the request card, which is the main product (reverted 6c1bd32 by 60509cb, kept as is).
- Header icons (menu, alerts, theme): circles removed, icons thicker (ad8eaba).
- Menu close and back buttons: circles removed, glyph bolder (f9322f7).
- Supplier rating panel styled like customer rating; comment box removed (6149aca, 9c329e3).
- Bag quick picks 5/10/20 on request form (4d5396c).
- Alerts turn on automatically when the app opens; duplicate menu card removed (7f89f55).
- Demo pages removed; demo video made (c563c35).
- next/image for plain img tags (8b63542).
- Lint: set-state-in-effect errors cleared (29b7a0e). Mount-only reads use a reasoned eslint-disable.
- "Open in Maps" button on supplier accepted orders, using stored customer coordinates (07615a9).
- Luxury-minimalist palette and weights (66eaa3b). Customer palette later switched to blue and white from the app icon (0dfa506). Supplier keeps teal.
- Flat primary buttons on working screens; intro CTA keeps its gloss (a637056).
- Reminder bell/alarm: header alarm icon with dropdown (default schedule recommended / off / every 2, 3, 4, 6, 12 hours). Moved into the water card (b92fe62).
- Rating moved from customer home into the side menu. Customer rating uses stars plus a Send rating button (54789e5, 0154ac5).
- Admin page full width on desktop (ea15ee5).
- Menu rating boundary spacing (0154ac5).
- Auth screens (sign-in, sign-up, recover, supplier sign-up) forced light with white inputs, so Android/incognito dark mode no longer inverts them (0154ac5).
- Intro: logo card background removed; footer fits short screens (100dvh; checked at 390x844, 390x700, 360x640) (0154ac5, fd9a174). Intro words screen shows while loading; Skip only after loading settles; auto-advance skipped under reduced motion (172f529).
- Intro CTA is green. Android force-dark was making it black (fd9a174).
- Paired fields (name|phone, house|street, name|house number) align; checkbox rows centred (b6a3538).
- Dark-mode primary button text contrast fixed with --wg-on-blue (faa3979). Public pages pass contrast in both themes.
- Depth (3D feel) on cards, buttons, chips and steppers in light and dark, with press-down state (2f777d6 and earlier).
- Cancel as secondary action with a required reason; request, supplier and history wording (4382d60).
- FAQ: "request" wording, PIN rule (5 tries then lock, no regeneration) (d1ae17c).
- Admin: in-app confirm sheet replaces window.prompt/confirm.
- Above-20 bag box can be cleared while typing (9f9d943).
- Notification cards redesigned in the project palette (ed24c7e).
- One signed-in loading splash for the whole app (BusyOverlay with a busy counter in lib/busy.ts). It shows only on signed-in paths and leaves when nothing is loading (3d6b46e, 172f529). Loading screens show plain "Loading…" text under it.
- Soft refresh notice: when a background refresh fails, the screen keeps the last update and says "Can't refresh right now. Showing the last update." (172f529).
- Supplier empty board says "You're online" and what will appear there (172f529).
- Water tracker: prompt hides after Yes until the next reminder; "Not yet" hides it for 15 minutes; the card re-reads every minute and pauses while the tab is hidden (69d73a6).
- Water card layout (a7585d7): "Drink water" title at the top, centred. "2/3 drinks today" count (no "goal" text, no "2/7" count). Every drink at or above the minimum shows a celebration (confetti); the first one that reaches the minimum gets the goal-met or streak message, later ones "N drinks today!".
- Reminder tooltip stays inside the card and wraps its text (53edbee, bcdca73).
- Request card (b2ba101): "Bags" label removed, price shown right-aligned. Custom box labelled "input number of bag here". It accepts any count from the 5-bag minimum up to the maximum (the 20-bag floor is gone).
- Water card on phone (799c69c): "Set reminder:" label is 13px bold; the count stays on one line. An earlier attempt to keep desktop sizes on phone (61a8781) was reverted (21fb2dd) and not kept.
- Water tracker shows only on the home step, not on "Where do we bring it?" or on the active-request screen (0a336cc).
- "Where do we bring it?" title moved inside its card and centred (0a336cc).
- New /water page: today's count with "+1 drink", streak, days met this week and in the last 30 days, 7-day bar chart, target note. Linked from "Water details" under the tracker (0a336cc).

## Open UI items
- Phone check (done 2026-12-28): water card, request card, glass frames on all cards and the menu drawer, /water page, and the other logged-in screens were confirmed good by the owner. Logged-in screens cannot be rendered in the sandbox, so any new visual change still needs a phone check.
- Customer screen overflows sideways on a phone (earlier finding). Source not found in this repo; may be another build. Next step: Chrome console filter for elements wider than innerWidth, or confirm which branch the live site builds from.
- Dark-mode contrast on logged-in screens: only calculated for the supplier teal so far. Check the water card and /water page in dark mode.
- Admin still says "Orders" (kept by choice). Terms text still says "order" (legal review pending).
- Offered, not answered: on the supplier acceptance card, show "Turn on location to see distance" when distance is missing. (Copy exists in the code; confirm the card shows it.)
- Offered, not answered: a longer water history (30-day chart, longest streak) on /water needs a new database function (backend).
- Active-order status band ("what now" sticky band on the live-order screen): not started; needs a layout decision.
- Header: the theme toggle is still in the header (alarm moved into the water card). Decide whether to cap the header at three icons.
- Token cleanup and menu focus trap: not started.
- Backend check: confirm the backend resets promptAnswered when a new reminder fires, otherwise the Yes prompt does not come back.

## Backend (tracked in the backend chat, not here)
- Migration 0020 (water intake log, streak and stats, hydration question, bag-based buy reminders) written; confirm it has been run in Supabase.
- Supplier distance not showing on acceptance cards. Migration 0014 applied. Pending: supplier profile loc_at freshness and order lat/lng checks.
- Migrations 0009 (clear read alerts) and 0015 (taken cards, drop-pin, share-pin) written; confirm they were run in Supabase.
- Firebase push for closed-app alerts: approved, not built.

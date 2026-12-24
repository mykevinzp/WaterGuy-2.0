# Handover: UI and UX work (WaterGuy)

Repo: mykevinzp/WaterGuy-2.0 (origin is https://github.com/mykevinzp/WaterGuy-2.0.git; the old waterguy-2.0 address redirects). Local clone: /home/claude/wg2-work (web app in web/). Latest commit on origin/main: 0a336cc (updated 2026-12-24).

## Done and pushed
- Header icons (menu, alerts, theme): circles removed, icons thicker (ad8eaba).
- Menu close and back buttons: circles removed, glyph bolder (f9322f7).
- Supplier rating panel styled like customer rating; comment box removed (6149aca, 9c329e3).
- Bag quick picks 5/10/20 on request form (4d5396c).
- Alerts turn on automatically when the app opens; duplicate menu card removed (7f89f55).
- Demo pages removed; demo video made (c563c35).
- next/image for plain img tags (8b63542).
- Lint: set-state-in-effect errors cleared (29b7a0e). Mount-only reads use a reasoned eslint-disable.
- "Open in Maps" button on supplier accepted orders, using stored customer coordinates (07615a9).
- Luxury-minimalist palette and weights (66eaa3b).
- Reminder bell/alarm: header alarm icon with dropdown (default schedule recommended / off / every 2, 3, 4, 6, 12 hours). Tooltip note hides after 3 seconds, compact bubble with caret (c434151, 3da0f73).
- Rating moved from customer home into the side menu. Customer rating uses stars plus a Send rating button (54789e5, 0154ac5).
- Admin page full width on desktop (ea15ee5).
- Menu rating boundary spacing (0154ac5).
- Auth screens (sign-in, sign-up, recover, supplier sign-up) forced light with white inputs, so Android/incognito dark mode no longer inverts them (0154ac5).
- Intro: logo card background removed; footer fits short screens (100dvh; checked at 390x844, 390x700, 360x640) (0154ac5, fd9a174).
- Intro CTA is green. Android force-dark was making it black (fd9a174).
- Paired fields (name|phone, house|street, name|house number) align; checkbox rows centred (b6a3538).
- Dark-mode primary button text contrast fixed with --wg-on-blue (faa3979). Public pages pass contrast in both themes.
- Depth (3D feel) on cards, buttons, chips and steppers in light and dark, with press-down state (2f777d6 and earlier).
- Cancel as secondary action with a required reason; request, supplier and history wording (4382d60).
- FAQ: "request" wording, PIN rule (5 tries then lock, no regeneration) (d1ae17c).
- Admin: in-app confirm sheet replaces window.prompt/confirm.
- Above-20 bag box can be cleared while typing (9f9d943).
- Water tracker (yes, then count) on the home step: bottle that fills per drink, goal marked at 3, streak, days met this week, 7-day day tiles, goal-met celebration, "+1 drink" button (028233c, 85407e0, c0be73e).
- Water tracker UI: button text readable in light mode (fallback colour on --wg-on-blue); day tiles use two-letter labels (Su, Mo, Tu...) (ac2039f).
- Water tracker uses the request card's panel and primary button styles (ab733ca).
- Depth on the bottle and day tiles; "Request water" title moved inside its card and centred (a15e86c).
- Water tracker shows only on the home step, not on "Where do we bring it?" or on the active-request screen (0a336cc).
- "Where do we bring it?" title moved inside its card and centred (0a336cc).
- New /water page: today's count with "+1 drink", streak, days met this week and in the last 30 days, 7-day bar chart, target note. Linked from "Water details" under the tracker (0a336cc).

## Open UI items
- Verify on a phone (logged-in screens cannot be rendered in the sandbox): water tracker on home (bottle and day-tile depth, button text, title), /water page (layout, bars, +1 drink), header icons, menu, history, alerts, ratings, reminder bubble, drop-pin and share-pin, taken-request cards, progress steps, bag chips and stepper depth, above-20 box, account address form alignment, admin confirm sheet, supplier sign-up in incognito.
- Customer screen overflows sideways on a phone (earlier finding). Source not found in this repo; may be another build. Next step: Chrome console filter for elements wider than innerWidth, or confirm which branch the live site builds from.
- Dark-mode contrast on logged-in screens: only calculated for the supplier teal so far. Check the water tracker and /water page in dark mode.
- Admin still says "Orders" (kept by choice). Terms text still says "order" (legal review pending).
- Offered, not answered: on the supplier acceptance card, show "Turn on location to see distance" when distance is missing.
- Offered, not answered: a longer water history (30-day chart, longest streak) on /water needs a new database function (backend).

## Backend (tracked in the backend chat, not here)
- Migration 0020 (water intake log, streak and stats, hydration question, bag-based buy reminders) written; confirm it has been run in Supabase.
- Supplier distance not showing on acceptance cards. Migration 0014 applied. Pending: supplier profile loc_at freshness and order lat/lng checks.
- Migrations 0009 (clear read alerts) and 0015 (taken cards, drop-pin, share-pin) written; confirm they were run in Supabase.
- Firebase push for closed-app alerts: approved, not built.

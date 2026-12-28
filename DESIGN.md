---
world: water-guy-calm-utility
---

# Water Guy design direction

Water Guy is a mobile-first operating utility. The visual world is quiet confidence: clean white working surfaces, near-black ink, and one deep water accent. Customers see blue and white taken from the app icon; suppliers see teal on the same structure. The product should feel trustworthy at the gate, not like a marketplace or a game.

## Direction contract

**THESIS:** A delivery request should read like a calm handoff, not a checkout funnel. The interface keeps the next useful action in reach and lets status carry the story.

**OWN-WORLD:** Paper-white surfaces, hairline rules (cool blue for customer, warm grey for supplier), deep water blue for customer action and teal for supplier action. One radius family, crisp line icons, soft offset elevation. Cards and the menu drawer use light frosted glass: a translucent frame with a solid inner panel for text and controls. Buttons, inputs and chips stay flat and solid.

**STORY:** The customer sees what to do now, how many bags they are requesting, and where the request stands. The supplier sees whether they are available, what is nearby, and the next handover step. Every state ends with a clear recovery or continuation.

**FIRST VIEWPORT:** A compact header anchors navigation, alerts and the reminder. On the customer home screen the drink water card comes first, then the request card. The request card's Next button is pinned to the bottom of its card while scrolling, so the primary action stays reachable. The request card stays below the drink water card by decision: request water is the main product, and the drink water card is an add-on that encourages regular opening. Supplier: online status and live work come first. Supporting metrics stay secondary and do not compete with the primary action.

**FORM:** Operate, code-first, preserving the existing routes and data-driven components. Refine the incumbent structure rather than introducing a new product metaphor.

**MOTION:** Use short ease-out transitions for state changes and pressed controls only. Keep celebration motion limited to the water goal (confetti on each drink at or above the minimum) and remove motion under reduced-motion preferences.

## Tokens

- Customer accent: `#1565d8` (dark mode `#5ea9ff`)
- Customer water: `#3aa8ef`
- Customer ink: `#0b1f3a` (dark mode `#eaf3ff`)
- Customer background: `#f5f9ff` (dark mode `#06101e`)
- Customer hairline: `#d9e5f5`
- Customer muted text: `#5a6b84`
- Supplier accent: `#0f5f5a`
- Surface: `#ffffff` (dark mode `#0d1a2e`)
- Ink: `#1c1b19` (supplier and shared)
- Hairline (supplier): `#e7e2d9`
- Glass frame (light): blue-tinted translucent white, border `rgba(21, 101, 216, .42)`; inner panel is the solid surface
- Glass frame (dark): white at 4–14%, border `rgba(255, 255, 255, .18)`
- Radius: `14px` for controls (buttons, inputs, chips, steppers); `16px` for cards
- Spacing: 4px grid
- Screen gutter: `24px` on phones (PRD §6.9)
- Disabled controls: explicit grey background, ink and border (`--wg-disabled-*`), not opacity
- Alert icons: no background circle

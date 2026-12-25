---
world: water-guy-calm-utility
---

# Water Guy design direction

Water Guy is a mobile-first operating utility. The visual world is quiet confidence: warm stone surrounds, clean white working surfaces, near-black ink, and one deep water accent. The product should feel trustworthy at the gate, not like a marketplace or a game.

## Direction contract

**THESIS:** A delivery request should read like a calm handoff, not a checkout funnel. The interface keeps the next useful action in reach and lets status carry the story.

**OWN-WORLD:** Warm stone, paper-white surfaces, hairline warm-grey rules, deep water blue for customer action and teal for supplier action. One radius family, crisp line icons, soft offset elevation, and no decorative gradients on working screens.

**STORY:** The customer sees what to do now, how many bags they are requesting, and where the request stands. The supplier sees whether they are available, what is nearby, and the next handover step. Every state ends with a clear recovery or continuation.

**FIRST VIEWPORT:** A compact header anchors navigation and alerts. The first meaningful card owns the screen: request quantity for a customer, online status and live work for a supplier. Supporting metrics stay secondary and do not compete with the primary action.

**FORM:** Operate, code-first, preserving the existing routes and data-driven components. Refine the incumbent structure rather than introducing a new product metaphor.

**MOTION:** Use short ease-out transitions for state changes and pressed controls only. Keep celebration motion limited to the water goal and remove motion under reduced-motion preferences.

## Tokens

- Customer accent: `#1d4f6e`
- Supplier accent: `#0f5f5a`
- Background: `#f7f5f1`
- Surface: `#ffffff`
- Ink: `#1c1b19`
- Hairline: `#e7e2d9`
- Radius: `14px`
- Screen gutter: `18px` on narrow screens

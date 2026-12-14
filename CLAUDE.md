# Chefin Figma screen standard

Read this before any Figma screen work. The plan is `.cursor/plans/figma_screen_flows_0c58e09a.plan.md`. Draw one screen, then stop for review.

File: Chefin Design System, `oqtR3lFroKcNtXDb4S3eBq`. Customer and cook screens go on **Mobile App**, numbered sections (`01 Sign in`, `02 Home`, `03 Area picker`). Admin goes on **Admin Portal** later. Do not build a component library. Do not edit or delete the old **Components** page. Use **Foundations** for color, type, and spacing.

## Screen chrome

Phone frames are 393×852. Include the iPhone status bar (9:41, signal, Wi-Fi, battery) and the black home indicator. Content stays clear of both. The status bar and the header behind it share one background, white `#FFFFFF` on Home.

## Padding

Screen padding is **16px** from the left and right edges. Every page’s content starts there: headers, search, forms, titles, filters, lists, and cards.

The app’s mix of 10px, 16px, and 20px is wrong. Do not copy it. 18, 20, and 24 are not the screen padding.

Padding inside a card, the gap between chips, and an icon’s own size are not screen padding. Those can differ. The status bar keeps the iPhone inset.

## Icons

Use the exact Ionicons glyph the screen uses: same name, size, and color. Take the path from `node_modules/@expo/vector-icons` (glyph map plus `Ionicons.ttf`). Do not draw a lookalike.

The same kind of icon is the same on every screen. Distance uses the location pin (`location-outline` on cards, filled `location` only where the code uses the filled pin). Do not put a navigation arrow on some cards and a pin on others.

## When the app disagrees with itself

Follow the app when it is coherent. If it is inconsistent or illogical, correct the design and keep that correction everywhere.

The app bar is one standard on every screen that has a back arrow: back button with Ionicons `arrow-back` at 24, no filled circle behind it, title centered in Montserrat SemiBold 18 `#333333`, and the same divider. Do not copy a one-off bar from a screen that uses a chevron, a gray circle, or a left-aligned title.

If a new screen would make the app bar, an icon, a control, or any repeated element look different from that standard, stop and ask before drawing it. Do not invent the difference from the POC.

## Icons must be the exact glyph

Never shorten or rebuild an Ionicons path. A shortened path draws the wrong shape. Use the full path from `Ionicons.ttf`.

Already decided:

- One disclaimer, on Login only. Links are underlined in action green `#237A3B`.
- Distance is written once, such as “Less than 1 km away”, not “away away”.
- Lists, filters, titles, and cards share the 16px edge.
- Type is Montserrat. Primary `#4CAF50`. Action green `#237A3B`. Surface `#FFFFFF`. Page background under the home header is `#F8F9FA`.

Sample content is the mock data: Aisha Rahman, Bangsar, the sample kitchens and orders. If a photo cannot be fetched, ask for it instead of leaving a gray box.

# AGIIT. website concept

An unofficial website concept for AGIIT., a bagel, coffee and matcha café at 3956 W 6th St, Koreatown, Los Angeles. Lumera Creative made it as a pitch and study piece. AGIIT did not make it, ask for it or approve it. The page is marked `noindex`, carries a disclosure bar, and its ordering is a demo that sends nothing.

## What's in it

- **Grand-opening pop-up.** It appears on load with the Sat 12.12 buy-one-get-one bagel offer.
- **Build your half.** Tap ingredients in the bottom rail and they fade onto the bagel. The ticket names your build. **Order now** then suggests drinks that pair with it.
- **The house halves.** The six documented halves sit on a tap-to-pick stage. The section changes color for each one.
- **Something to sip.** Eight real drinks on a shelf. Picking one changes the cup and the section color.
- **Come by**: address, hours, curbside and a demo crowd estimate.
- **What the soft opening said.** Short excerpts from public Google Maps reviews and Corner, credited and linked, collected Dec 9, 2026.

## Versions

- **v2** (this folder, the live site): toned down after team feedback. Toppings fade onto the bagel instead of flying in, the house halves slide in with the same small bounce as the drink cup, nothing tilts, and the generated interior photo is gone from Come by because it didn't match the real café.
- **v1** is kept as-is in [`v1/`](v1/) (served at `/v1/`), on the `v1` branch, and as the `v1` tag.

## Run it

Plain HTML, CSS and JS with no build step. Serve the folder, for example:

```bash
python3 -m http.server 4188
```

Then open http://localhost:4188/. Add `?nopop` to the address to skip the pop-up. Add `?crowd=quiet|steady|busy` to preview the crowd meter.

## Stack

GSAP 3.12 with ScrollTrigger, loaded from CDNs. Scrolling is the browser's own (native) scroller so it stays smooth on a busy machine; Lenis is used only for animated jumps from the nav links. The hero drift is a CSS scroll-driven animation, which runs on the compositor.

## Images

The food and drink images were generated with Higgsfield (GPT Image 2.6) and are labeled "Concept image". They are not photos of AGIIT's food. The menu items and drinks follow AGIIT's public menu as reported by The Infatuation, Korea Daily, Corner and Instagram.

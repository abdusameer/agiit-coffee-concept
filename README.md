# AGIIT. website concept

An unofficial website concept for AGIIT., a bagel, coffee and matcha café at 3956 W 6th St, Koreatown, Los Angeles. Lumera Creative made it as a pitch and study piece. AGIIT did not make it, ask for it or approve it. The page is marked `noindex`, carries a disclosure bar, and online payment stays in Square test mode until the owner connects their account.

## What's in it

- **Grand-opening pop-up.** It appears on load with the Sat 12.12 buy-one-get-one bagel offer.
- **Build your half.** Tap ingredients in the bottom rail and they fade onto the bagel. The ticket names your build. **Order now** then suggests drinks that pair with it.
- **The house halves.** The six documented halves sit on a tap-to-pick stage. The section changes color for each one.
- **Something to sip.** Eight real drinks on a shelf. Picking one changes the cup and the section color.
- **Come by**: address, hours, a photo of the real room, a laptop-friendly note, curbside and a demo crowd estimate.
- **Ordering.** With online checkout set up, people pick sizes and options, pay on the page by card or Cash App Pay, and the order lands on AGIIT's Square. Without it, the cart walks people through adding each item on AGIIT's Cash App page. See [checkout/README.md](checkout/README.md).
- **Two versions.** The plain URL is the Cash App version. `?pay=square` is the Square version, a test-mode demo until the owner connects Square.
- **On the rail.** Reviews hang as tickets showing what was ordered. Past months stack into piles. Website-order and Google reviews wait for the owner's approval first. See [checkout/README.md](checkout/README.md).
- **What the soft opening said.** Short excerpts from public Google Maps reviews and Corner, credited and linked, collected Dec 9, 2026.

## Versions

- **v3** (this folder, the live site): AGIIT's own photos. The hero, the B.T.B, Ham and Mustard Carrot halves and the Come by interior now use AGIIT's real photos, upscaled or retouched with AI. Curbside checkout is tap-to-pick, and Cash App is preloaded. Animation stays as simple as v2: the bounce is only for picking a drink or a house half.
- **v2** is kept in [`v2/`](v2/) (served at `/v2/`) and as the `v2` tag: toned down after team feedback, with toppings that fade instead of flying in and no generated interior photo.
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

Photos in `img/real/` are AGIIT's own, used with the owner's permission: food, tray and storefront shots from @agiitcoffee on Instagram (upscaled with Higgsfield), and the interior from AGIIT's own Google Maps uploads (relit and tidied with Higgsfield, with the room left as it is). They're credited on the page. Every other food and drink image was generated with Higgsfield (GPT Image 2.6) and is labeled "Concept image"; those are not photos of AGIIT's food. The menu items and drinks follow AGIIT's public menu as reported by The Infatuation, Korea Daily, Corner and Instagram.

## Menu page

`menu.html` (+ `menu.css`) is the full menu on its own page. Half bagels and combos follow AGIIT's printed in-store menu; drinks, pastry and bottles follow their Cash App order page (cash.app/$agiitla, Dec 10 2026). Dish photos in `img/menu/` are Higgsfield (GPT Image 2.6) re-renders of the photos on the printed menu.

# Style guide

The project's look is called **Night board**: a black page, black flaps, white lettering, and colour only
where it marks something. It covers the website, the demos, the controller's web page, the README and the
project's pictures.

The code is the source of truth. Change a value there first, then here:

| Surface | Where its values live |
|---|---|
| Website | [`src/styles/extra.css`](src/styles/extra.css), areas in [`src/lib/sections.js`](src/lib/sections.js) |
| Demos | [`public/demo/engine/demo.css`](public/demo/engine/demo.css), on top of the website's values |
| Controller web page | [`firmware/controller/web/style.css`](../firmware/controller/web/style.css) |

## Colour

### Black and white

| Use | Black page | Light page |
|---|---|---|
| Page | `#000` | `#fff` |
| Card | `#161616` | `#f1f1ef` |
| Card, pointed at | `#202020` | `#e6e6e3` |
| Strong text | `#fff` | `#0a0a0a` |
| Body text | `#bdbdbd` | `#3d3d3d` |
| Quiet text | `#949494` | `#666` |
| Lines | `#222` | `#e2e2df` |

Black is the default, and light is a button in the header. Everything must work in both. The controller's
greys differ slightly, so its text reads well on a small screen.

### Area colours

Each part of the project has one colour, the same one everywhere. They are soft versions of the colours used
for release announcements.

| Area | Colour | README badge |
|---|---|---|
| Whole project | yellow `#e2b754` | none |
| Hardware | orange `#d98a5b` | none yet |
| Boards | green `#7fb296` | `#3f7d5e` |
| Firmware | blue `#7d9cc9` | `#3f68a3` |
| Apps | purple `#a98bc6` | `#7a56a0` |

- Text on an area colour is near-black, `#0a0a0a`. White is too faint on them.
- Badges have white text, so they use the deeper shades, with a `#161616` label.

### Status colours

| Meaning | Colour |
|---|---|
| Good, installed | green `#7fb296` |
| In progress, needs attention | yellow `#e2b754` |
| Failed | red `#cf6f62` |

Say the status in words too. Colour is never the only sign.

### Using colour

- Colour marks the current area, the current page or a status. It isn't decoration.
- Use it small: a flap, an underline, a line at the edge. Large areas stay black or white.
- One area colour per page. The board on the home page shows all four because it's the menu.

## Lettering

| Font | Use |
|---|---|
| **League Gothic** | Short, big words and numbers in capitals: flaps, card names, view titles |
| **Archivo** | Everything else: headings, text, buttons, menus |
| **IBM Plex Mono** | Code and small technical labels, on the website only |

Never set a sentence in League Gothic. All three are under the SIL Open Font License and served from our own files
([`public/assets/fonts/`](public/assets/fonts/)). Don't load fonts, scripts or pictures from other sites.

## Flaps

- A flap is near-black with a slight top-to-bottom shade, `#f4f4f2` lettering and a thin black line across the
  middle.
- **Flaps stay black on the light page.** They're a picture of the real thing.
- In demos and pictures of boards, colour flaps keep their printed colours. The soft area colours are for pages.
- Draw modules in their real proportions. Drums only turn forward.
- Moving flaps stop for people who ask their device for reduced motion.

## Buttons and cards

- The main action is solid: white on the black page, black on the light one. Other actions are outlined or quiet.
- The chosen option in a set is solid in the same way.
- Corners are 3 to 4 px. No pills, no shadows under cards.
- Every control shows a clear outline when reached by keyboard.

## Icon

The icon is SF on a white flap, split across the middle.

| Use | File |
|---|---|
| Website header | [`src/assets/sf-icon.svg`](src/assets/sf-icon.svg) |
| Controller web page | [`firmware/controller/web/icon.svg`](../firmware/controller/web/icon.svg), the same drawing |
| Browser tab | [`public/favicon.svg`](public/favicon.svg), with a heavier split so it shows at 16 px |
| Phone home screen | [`public/assets/brand/apple-touch-icon.png`](public/assets/brand/apple-touch-icon.png), 180 × 180 |

For round profile pictures, put the icon on black at about two thirds of the width, so the circle doesn't cut it.
Don't recolour, tilt or stretch it.

## Pictures and video

| Picture | Size |
|---|---|
| Website link picture, [`link-preview.jpg`](public/assets/brand/link-preview.jpg) | 1200 × 630 |
| GitHub social preview | 1280 × 640 |
| Profile picture | 1024 × 1024 |
| YouTube banner | 2560 × 1440, with everything important in the middle 1546 × 423 |

- Backgrounds are black. Renders get a soft light on the edges so a black board stands out.
- Link pictures are often seen a few centimetres wide: a few big words, no small text.
- Give every picture a description, and every film on the website a pause button.
- No league or club logos.

## Words

- Short, plain sentences. Say what a part is and does, with the number that matters.
- Say what isn't finished: "not ordered yet", "not released yet".
- Capitals only for flap lettering. Headings are in sentence case.
- Names: "Split-flap" for the project in the site's header, "split-flap display" in a sentence, "SPLIT FLAP" on
  flaps. Module sizes are "1U" to "6U", no space. On a page for newcomers, give the flap width the
  first time: "5U (197 mm flap)". The build guide and the videos still show the "33 mm" (1U) and "200 mm" modules.
- The licence is for noncommercial use, so don't call the project open source.

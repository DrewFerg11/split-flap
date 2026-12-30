# Filaments

Every filament the flaps need, what's in use, and what's been tried. Started 2026-11-11. Print settings and
plate care are in [flap-printing.md](flap-printing.md).

## Slots

The flap 3MFs put each colour on a fixed filament slot. Slot numbers match the build READMEs for the name
and digit flaps.

| Slot | Colour | Used on (flap numbers) | Filament | Status |
|---|---|---|---|---|
| 1 | black | every flap (the flap body) | SUNLU PLA+, Black | in use |
| 2 | white | text, symbols, divider, white colour flap, the layer under the other colours | eSun PLA+, Cold White | in use; the best white so far (below) |
| 3 | CL blue | colour flaps | ELEGOO PLA Basic Refill, Cobalt Blue | in use |
| 4 | Europa orange | colour flaps | Polymaker Panchroma PLA Refill, Orange | in use |
| 5 | red | colour flaps | Polymaker Panchroma PLA Refill, Red | in use |
| 6 | yellow | colour flaps | Polymaker Panchroma PLA Refill, Yellow | in use; looking for a more opaque one |
| 7 | Conference green | colour flaps | Polymaker Panchroma PLA Refill, Green | in use |

Slots 3–7 only print on flaps 46–51 (numbered 01–52, as the print files are): 47 yellow, 48 CL blue, 49 Europa
orange, 50 Conference green, 51 red, plus the back of 46, which carries the bottom half of yellow. Flap 52 is the
white colour flap and uses slot 2. So each of slots 3–7 needs far less filament than black or white.

## What to look for

- **PLA.** PETG is more translucent.
- **Low TD** (transmission distance; lower is more opaque), so black doesn't show through. TD values:
  [filamentcolors.xyz](https://filamentcolors.xyz/library/). White matters most.
- **Matte or not:** matte is more opaque, but it may be what marks the smooth PEI plate
  ([flap-printing.md](flap-printing.md)). Decide after the white test.
- **One finish across all slots**, so every flap face has the same sheen.
- **One brand per colour for the whole build:** batches and brands differ in shade.

## White

| Filament | Finish | Status | Result |
|---|---|---|---|
| Polymaker Panchroma Matte PLA, Cotton White ([Amazon B0D7ZW4P79](https://www.amazon.com/dp/B0D7ZW4P79)) | matte | used for the first flaps; dropped | opaque enough; ghosts the plate and wears it out over time |
| Polymaker Panchroma Basic PLA, Cold White ([Amazon refill](https://www.amazon.com/s?k=Polymaker+Panchroma+PLA+Refill+Cold+White), needs a reusable spool) | basic (not matte) | used from 2026-11-13; replaced by the eSun | better than the matte Cotton White, not as bright as the eSun; 2–3 good 200 mm plates at 50/45 °C bed |
| eSun PLA+, Cold White ([Amazon](https://www.amazon.com/s?k=eSUN+PLA%2B+Cold+White)) | basic | **in use: the main white for flaps** (2026-12-30) | the brightest white so far; TD 3.2, among the most opaque whites listed |
| 3D-Fuel Standard PLA+, Snow White ([3dfuel.com](https://www.3dfuel.com/products/standard-pla-standard-white-1-75mm)) | basic | candidate | TD 3.3 |
| SUNLU PLA+ 2.0, White | basic | candidate | said to be very opaque; same brand and line as the black |
| Bambu PLA Matte, Ivory White | matte | unlikely: matte | — |

Not the same products: eSun **PLA-Lite** Cold White is eSun's budget line, not PLA+. And Polymaker **PolyLite** PLA Cold White is the older, separate line.

Test: one plate of name flaps on a freshly cleaned plate, same settings as the current white. Compare how
much black shows through and how much the plate is marked.

## Black

| Filament | Finish | Status | Result |
|---|---|---|---|
| SUNLU PLA+, Black | basic | in use since 2026-11-13 | good with Panchroma Cold White at 50/45 °C bed |
| SUNLU PLA Matte, Matte Black ([Amazon B0BFHJ4131](https://www.amazon.com/dp/B0BFHJ4131)) | matte | used for the first flaps | marks the plate, less than the white |
| Bambu PLA Matte, Charcoal | matte | candidate | the shade can vary between batches: buy the whole build's black at once |
| Bambu PLA Basic, Black | basic | candidate | non-matte option if matte filler turns out to mark the plate |

Black opacity isn't a concern (nothing shows through black). The choice is the sheen of the flap and
whether it marks the plate.

## Colours (slots 3–7)

Ordered 2026-11-30: basic (non-matte) 1 kg refills, Polymaker Panchroma for orange, red, yellow and green,
ELEGOO for the blue. Shades to aim for are the competition colours: Champions League blue, Europa League
orange, Conference League green, and a bright but slightly warm yellow and red, since yellow and red double as
the cards.

Print one test colour flap per colour before a full run. Results so far:

| Date | Test | Result |
|---|---|---|
| 2026-12-19 | 0.16 mm of colour straight over black | red, blue and green good; yellow and orange dull, black shows through |
| 2026-12-19 | white behind the colour: 0.16 colour, 0.16 white, 0.16 colour | yellow and orange much better; now on all the colour flaps |
| 2026-12-20 | first real flaps with the white layer | blue brighter too; yellow still slightly see-through |

## Other prints

Flaps and some parts are PLA; the enclosure, mounts and similar are PETG. Ordered 2026-11-30: SUNLU PLA+
refill, Black, 4 kg (flaps; the same PLA+ as slot 1) and SUNLU Matte PETG refill, Black, 4 kg.

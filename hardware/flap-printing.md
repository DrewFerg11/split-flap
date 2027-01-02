# Printing flaps

Notes on printing flaps in volume: the slicer settings and filaments in use, and how to keep the build
plate from marking the flap faces. Started 2026-11-11.

## Current setup

| | |
|---|---|
| Printer | Bambu Lab P1S |
| Plate | Smooth PEI |
| Profile | Bambu Studio **0.08 mm High Quality**, otherwise default |
| Initial layer height | 0.08 mm |
| Initial layer line width, elephant foot compensation | **depends on the module size**, see [below](#first-layer-settings-by-module-size) |
| Initial layer speed | 30 mm/s |
| Outer wall speed | 40 mm/s |
| Bed temperature | Bambu Studio default |
| Black | SUNLU PLA+, Black |
| White | eSun PLA+ (basic, not matte), Cold White |

### First-layer settings by module size

Two settings decide how wide a flap's first layer prints. The long-flap values stop [tabs from lifting](#problem-tabs-lifting), but
make the first layer about 0.3 mm wider. That is all the play a 1U flap has in its drum, so **don't use them on the 1U**.

| Size | Initial layer line width | Elephant foot compensation | Play in the drum | Status |
|---|---|---|---|---|
| **1U** | **0.5 mm** (default) | **0.15 mm** (default) | 0.3 mm | **Confirmed 2027-01-01.** With 0.42 / 0 the flaps were too wide and the tabs too thick for the drum holes. |
| 2U | not decided | not decided | 0.5 mm | To test |
| 3U | not decided | not decided | 0.6 mm | To test |
| 4U | not decided | not decided | 0.8 mm | To test |
| **5U** | **0.42 mm** | **0** | 0.8 mm | Plain test flaps fit, all tabs clean (2026-12-30). More flaps to print before it's settled. |
| 6U | not decided | not decided | 0.8 mm | Tabs clean with 0.42 / 0 on 4 test flaps (2026-12-30). More flaps to test, including the fit in the drum. |

For a size marked "to test", print two plain flaps with the default values first. Check that the tabs are clean and the flaps
swing freely in the drum. Try 0.42 / 0 only if tabs lift, then check the fit again.

The flap 3MF files (not published yet) carry the settings for their size. In Bambu Studio, **open** the first flap as a project, then import the rest onto
the same plate. A flap imported into another project takes that project's settings instead. Then pick your own filaments,
and move the prime tower if a flap covers it.

Removal today: plate into the freezer for 3–9 min, flex it to break most of the bond, then wipe the
condensation off and dry the plate fully before it goes back in the printer. Take off what's left with a plastic
scraper only (metal damages the PEI). Usually one area of the plate stays stuck.

## Problem: plate ghosting

Flaps leave shadow marks on the smooth PEI, and those marks show up on the face of later flaps. A brand-new
plate showed marks after one plate of 9 name flaps (200 mm). The white stains the plate worst; the black
stains it too.

There are two kinds of mark:

1. **A film of PLA left on the plate.** It's glossy or hazy and shaped like the last parts. Dish soap and hot
   water take it off. Matte PLAs carry filler for the matte finish and leave more of this film than glossy
   PLA.
2. **Damage to the PEI surface itself**, where it's been polished, dulled or scratched. Washing won't remove
   it. Causes are a very strong bond, prying parts off, and metal scrapers.

## Likely causes in the current setup

- **The 0.08 mm initial layer: ruled out as the main cause.** Thicker first layers (0.2 mm, values in between,
  and a 0.2 mm nozzle) still ghosted. A layer that thin is pressed hard into the plate, which gives the most
  contact and the strongest bond, and it magnifies small bed-mesh errors. That may still explain the one area
  that stays stuck. The face finish comes from the plate, not from the layer height.
- **Scraping.** Every scratch or polished patch from the scraper gets printed onto later flaps.
- **Matte filament residue** (see 1 above), heaviest with the white.

## Changes to try (in order)

| Change | Why | Status |
|---|---|---|
| Initial layer height 0.2 mm (0.16 at least); keep 0.08 for the rest | less squish, weaker bond, more even across the plate | tried earlier (0.2 mm, values in between, and a 0.2 mm nozzle): still ghosted. Not the root cause |
| Wash a ghosted plate with dish soap and hot water, then look again | tells film (comes off) from surface damage (stays) | 2026-11-11: marks stayed after washing, so treat them as surface damage (type 2). No solvents (acetone can haze PEI); next, test any buffing as below |
| Print one plate in a glossy (non-matte) PLA on a freshly washed plate | checks whether the matte filler is the cause | to test |
| Wash the plate with dish soap and hot water every 1–3 plates; IPA alone smears the film around | removes the PLA film | to test |
| Bed temperature 45–50 °C instead of the default (55 °C) | flaps are thin and flat and need little hold | 2026-11-11: 45 °C on both layers: the white first layer didn't stick, print stopped. 50 °C initial / 45 °C other layers works: 2–3 good 200 mm plates. 2026-12-30: back on the default for now; may be tried again |
| Plastic scraper only (bought plastic razor blades, not a printed scraper), and only if a flap won't release when cold | stops scratches on the plate | ordered 2026-11-11: kwbgjq plastic razor scraper, 4 holders + 100 blades (arriving 2026-11-12) |
| Wipe condensation off after the freezer and make sure the plate is dry before printing | water on the plate weakens adhesion and can rust the steel edges | to test |
| Buff marks that won't wash off with a melamine sponge, first on a sacrificial corner or a spare plate, never straight onto the production plate | it abrades the surface the flap faces print from, so confirm it helps before using it on a plate you need | if needed, after a hot wash has failed |
| Heat whitish marks gently with a heat gun (low, keep moving) | whitening from stress often fades with heat | to test |
| Keep 2–3 smooth PEI plates and rotate them; treat them as consumables | spreads the wear over a long run | for production |

## Problem: tabs lifting

**Looks fixed on the long flaps:** four 238 mm test flaps and a plate of nine 197 mm flaps printed with no bad tabs using the two
settings below (2026-12-30). They are **not for the 1U**, see [settings by module size](#first-layer-settings-by-module-size).

The small tabs at the ends of a flap (2.0 × 0.8 mm on the 4U to 6U, 1.85 × 0.8 mm when this was found) sometimes didn't stick to the plate and printed
deformed. It happened now and then on the 33 and 200 mm flaps. On a first plate of ten 238 mm flaps (2026-12-30), about half
had a bad tab.

What the slicer shows for a tab's first layer, 238 mm flap:

| Setting | Initial layer line width | Elephant foot compensation | Plastic compared with the tab's size |
|---|---|---|---|
| default | 0.5 mm | 0.15 mm | 29% too much: two lines that overlap |
| long flaps | 0.42 mm | 0 | 9% too much: two clean lines |

The extra plastic is a likely cause, not a proven one. Tabs on a 238 mm flap also sit about 9 mm from the edge of a 256 mm
plate, against about 28 mm for a 200 mm flap.

| Change to try, in order | Status |
|---|---|
| Initial layer line width 0.42 mm and elephant foot compensation 0, on a freshly washed plate | **works**: 4 of 4 flaps good on the 6U, 9 of 9 on the 5U, 2026-12-30. Makes 1U flaps too wide for the drum |
| Initial layer bed temperature 5 °C higher | if tabs still lift |
| Painted brim ears on the tabs | last resort: they have to be trimmed off |

## Filament choice

Matte PLA is the usual choice for flaps: it's much more opaque than standard PLA. The filler that makes it
matte is probably also what marks the plate. The full list (slots, what's in use, whites tried and to try) is
in [filaments.md](filaments.md).

## Results

Record what each change did (filament, plate, number of prints, how the plate looked).

| Date | Change | Result |
|---|---|---|
| 2026-11-11 | bed 45 °C (both layers), Cotton White + SUNLU black | white first layer didn't stick; stopped |
| 2026-11-13 | bed 50 °C initial / 45 °C other layers, Panchroma Cold White + SUNLU PLA+ black | 2–3 good plates of 200 mm flaps |
| 2026-12-30 | initial layer line width 0.42 mm, elephant foot compensation 0, default bed temperature | 4 test flaps (6U) and a plate of 9 (5U), all tabs good |
| 2027-01-01 | the same two settings on 1U flaps | two plates too wide for the drum, tabs too thick for the holes |
| 2027-01-01 | 1U back to the defaults (0.5 mm, 0.15 mm) | test flaps printed well and fit the existing drums |

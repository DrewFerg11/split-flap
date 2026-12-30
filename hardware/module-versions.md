# Module versions

Every module size, the parts it is made of, and the version of each part. Updated 2026-12-30.
The print files are not published yet.

## How versions work

- **A part's label is the version it last changed in.** Mixed numbers in one module are normal: a v0.1 drum in a
  v0.2 enclosure is the right drum. If your part has the label listed here, there is no need to reprint it.
- **Parts made for one size also carry the size**, like "5U v0.2b" on an enclosure. Parts that fit several sizes don't.
  Early prints without the size are the same parts, so there is no need to reprint them.
- **A size's version** is the version of the whole set. It goes up when any of its parts changes.
- **Each size has its own version.** A change to the 6U drum only affects the 6U.
- **Shared parts** (end cap with pin, drum support and others) are one part. If one changes, it changes in every size that uses it.
- **A letter means a test round** (v0.2a, v0.2b, …). The finished version drops the letter.
- At the public release every part is relabelled v1.0, and the same rules carry on from there.

## Sizes

One unit (1U) is 41 mm of row width. The flap face is 41 × units − 8 mm. A release candidate has all the planned changes
in and passed the checks in CAD and the slicer, but still has to be printed.

File names give the size, then the number of flaps: `sf-5u-52-parts` is the 5U with 52 flaps. Every module has 52 flaps today,
so in text "5U" means 52. A module with another count would say so: `sf-5u-64-parts`, called "5U-64". The 200 is off the grid
and keeps its older name.

| Size | Files | Flap face | Width in a row | Version | Status |
|---|---|---|---|---|---|
| 1U | `sf-1u-52-parts` | 33 mm | 41 mm | **v0.2** | Enclosure printed and tested 2026-12-30. The new end cap is not printed yet. |
| 2U | `sf-2u-52-parts` | 74 mm | 82 mm | v0.2c | Release candidate for v0.2, not printed |
| 3U | `sf-3u-52-parts` | 115 mm | 123 mm | v0.2c | Release candidate for v0.2, not printed |
| 4U | `sf-4u-52-parts` | 156 mm | 164 mm | v0.2c | Release candidate for v0.2, not printed |
| 5U | `sf-5u-52-parts` | 197 mm | 205 mm | v0.2c | Release candidate for v0.2, not printed |
| 6U | `sf-6u-52-parts` | 238 mm | 246 mm | v0.2c | Release candidate for v0.2: drum printed, enclosure and end cap not. 254 mm tall: P2S or A1 only. |
| 200 | `sf-200x52-parts` | 200 mm | 208 mm | **v0.1** | v0.2k in test: the v0.2e drum is printed and tested; the current v0.2f drum, the enclosure and the end cap are not printed. Off the grid; the 5U replaces it later. |

## Parts in each size

The current version of each part. A dash means the size doesn't use it.

| Part | 1U | 2U, 3U | 4U, 5U, 6U | 200 (test) | Label on the part |
|---|---|---|---|---|---|
| Enclosure | **v0.2** | v0.2b | v0.2b | v0.2j | underside, near the back, with the size |
| Drum, one piece | v0.1 | v0.2a | – | – | outer face of the far disc, size beside it |
| Drum flange | v0.1 | v0.1 | – | – | outer face |
| Drum, near half | – | – | v0.2a | v0.2f | outer face of the flange, size beside it |
| Drum, far half | – | – | v0.2a | v0.2f | outer face of the far disc, size beside it |
| Drum ring | – | – | v0.2b | v0.2b | far-side face |
| Motor retainer bar | v0.2 | v0.2 | v0.2 | v0.2 | none |
| Socket cap | v0.1 | v0.1 | v0.1 | v0.1 | none |
| End cap, without pin | **v0.2**, not printed yet | – | – | – | floor of the hollow, inside, with the size |
| End cap, with pin | – | v0.2k | v0.2k | v0.2k | floor of the hollow, inside |
| Drum support | – | v0.2f | v0.2f | v0.2f | on the arm, beside the peg |
| Chain holder | – | v0.2i | v0.2i | v0.2i | front face |
| Wall plate | v0.1 | v0.1 | v0.1 | v0.1 | back face |

The 200 has no size on its labels.

**The same part in every size that uses it:** drum flange, drum ring, motor retainer bar, socket cap, end cap with pin,
drum support, chain holder and wall plate. The test letters on the shared parts come from the 200, where they were designed.

**End cap or drum support:** the end cap closes the last module in a row. On the long modules its pin also holds the far end
of the drum. The 1U drum doesn't need that, so the 1U has its own cap without the pin: **don't swap the two.** When another
module follows a long one, use the drum support instead of the cap. The chain holder is an optional socket for the cable to it.

## Which versions join

| | Pockets up to v0.2e | Pockets from v0.2f (1U v0.2, 2U–6U from v0.2b, 200 from v0.2j) |
|---|---|---|
| **Tabs up to v0.2e** | yes | no: the tabs go in, but the screw holes don't line up |
| **Tabs from v0.2f** | no: the tabs are too big | yes |

Keep all the enclosures in a row on the same side of this change.

## What changed

### v0.2: 1U (2026-12-30)

**Enclosure**
- Front, back and bottom tabs are stronger, with bigger pockets and moved screws. All three take **M3 × 8** (the front was M3 × 6).
- Tab screw holes are 2.7 mm (were 2.5), so the screw doesn't split the tab.
- The hall and motor wire tunnels print without supports. Four loose strips snap out after printing.
- Two sockets in the motor wall hold the drum support of the module before it.
- The top wall over the board is 2.0 mm (was 1.6), and the board grooves have lead-ins.
- The retainer bar sits slightly below the motor wall.

**Motor retainer bar**
- A pad behind the hall sensor keeps it in place.

**End cap (new, not printed yet)**
- Closes the row when a 1U is the last module. Same as the long modules' v0.2k cap, without the pin.

**Unchanged from v0.1:** drum, drum flange, socket cap, wall plate.

**Tested:** two enclosures joined both ways round. All tabs held, the next module's flaps clear the front pocket, the bar
sits slightly recessed and the sensor isn't pinched.

### v0.2 in test: 2U to 6U

These sizes start at v0.2; there was never a v0.1.
- **v0.2a** (2026-12-28): first design of all five. 2U and 3U have a one-piece drum and no center ring. 4U to 6U have a
  two-part drum with a ring.
- **v0.2b** (2026-12-29): enclosure and end cap get the 1U's v0.2 changes.
- **v0.2c** (2026-12-30): new end cap (v0.2k): simpler hollow on the inside, solid beside the bottom tab, and a label.
  It fits the same enclosures.

### v0.2 in test: 200

- **Drum** (v0.2f): one 1.2 mm wall, a stronger 19 mm square joint between the halves, and a hollow far end so the next
  module can hold it. Printed and tested as v0.2e; v0.2f makes the wall thinner and tapers the joint's ribs.
- **Drum support** (v0.2f) and **chain holder** (v0.2i): new parts.
- **Enclosure and end cap** (v0.2j): the 1U's v0.2 changes. The end cap's pin is longer, to reach into the new drum.
- **End cap** (v0.2k): the same new cap as the 2U to 6U.

### v0.1: 1U and 200 (2026-12-20)

First labelled version. Parts printed before that date say "v1.0" on the enclosure: they are v0.1.

## Updating this file

When a part changes: change its row, the size's version and date, and add a line under **What changed**. If it's a shared
part, do that for every size that uses it.

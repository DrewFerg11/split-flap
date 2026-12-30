# Chain extender: design notes (v0.1, 2026-12-30)

## Requirements

- Carry the module chain (12 V, GND, RS-485 A/B, ENUM) from the module board to the far end of a 2U–6U module.
- As cheap as possible: a bare, narrow board. Alignment and retention are the printed holder's job.
- The far socket sits exactly where a 1U module's socket would, so any module can follow.

## Geometry

The extender takes the place of n − 1 units of row, so it copies the module board's connector geometry (pin rows, 41 mm
pitch): board frame, connector positions and overhangs are those of [`../../module-board/design/DESIGN-1.md`](../../module-board/design/DESIGN-1.md).

| | |
|---|---|
| Length | 41 (n − 1) − 9 + 7.57 mm. The last 7.57 carries the connector bodies, as the module board's tabs do |
| J1 to J2 pin rows | 41 (n − 1) − 14.2 mm (2U: 26.8, as the module board) |
| Width | 13.0 mm: the 12.7 mm connector bodies plus 0.15 each side |
| Holder hole | Ø2.7, unplated, 22.43 mm from the J2 board edge and 2.38 mm from the ENUM-side edge, the same on every size |
| Outline | plain rectangle, square corners: suits V-cut panels |

The hole takes a printed peg or an M2.5 screw. It holds the board against both pushing and pulling when a neighbour is
plugged or unplugged, and being off centre it stops the board going into the holder upside down.

Checked against the 2U–6U enclosure models (v0.2b): the strip clears each enclosure along its whole length, with 2.2 mm behind it
at both pin rows for the solder tails.

## Electrical

- **+12 V and GND** are pours on both layers. The worst case is 3 A (three stalled motors, the pin rating). Calculated for
  1 oz copper, the 6U loses about 0.08 V there and back at 3 A; normal running is a small fraction of that.
- **A, B, ENUM** are 0.3 mm tracks over the GND pour. No termination: the bus is terminated at the trunk ends.
- **ENUM passes straight through.** The extender has no electronics and isn't counted as a module.
- +12 V copper starts where it does on the module board, clear of the head of the enclosure's M3 screw.
- GND pads have thermal spokes, for hand soldering. The +12 V pads are solid.

## Open

| # | Item |
|---|---|
| 1 | ~~JLC prices~~ **answered 2026-12-30** (5 bare boards, green, OSP, before shipping): 2U $2.20, 3U $4.20, 4U $5.00, 5U $5.30, 6U $5.50. No panel needed |
| 2 | The printed holder: modelled 2026-12-30, one part for all sizes (fixed lip on the +12 V edge, peg in the hole, snap arm on the ENUM edge). Print test pending |
| 3 | Mating test with a 2U before ordering the longer ones |
| 4 | On 4U–6U the near end is held only by J1's pins; check that it can be guided in through the access opening |

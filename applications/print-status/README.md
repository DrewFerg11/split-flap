# 3D print status

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/print-status/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

Two rows by the printer, each a 33 mm icon module, a 200 mm phrase module and two 33 mm digit modules.
The top row is the printer's state with the percentage done (`PRINTING 47`); the bottom row is the
detail: `DONE AT 3:45`, `HOURS LEFT`, or the next thing it needs from a person (`REMOVE PART`,
`INSPECT PART`, `CLEAN SUPPORTS`). It turns green when a print finishes, orange when it pauses for
filament and red when it fails.

| Group | States |
|---|---|
| Printing | `IDLE`, `HEATING`, `PRINTING` with the percentage |
| After the print | `COOLING DOWN`, `PRINT DONE`, `REMOVE PART`, `INSPECT PART`, `CLEAN SUPPORTS`, `READY` |
| Problems | `PAUSED`, `FILAMENT OUT`, `PRINT FAILED`, `CHECK PRINTER`, `CANCELLED` |
| Detail row | `DONE AT` + time, `HOURS LEFT` + hours, `NEXT IN QUEUE`, `NOTHING QUEUED`, `WAITING FOR YOU` |

The phrase drum lists the states in the order a print goes through them, so a whole print only turns
forward; starting the next one is the single long turn.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Icons are plain drawings with no
printer brand.

## Data

Not chosen. Many printers report their job state, progress and estimated finish over the local network;
the controller would read one printer's status and map it to these states. `REMOVE PART` and the other
human steps stay until someone acknowledges them with a button.

## Notes

- **Not a safety device.** It shows what the printer reports; it doesn't watch the print or the
  temperature.
- **Stale data.** If the printer stops answering, the board should say so (`CHECK PRINTER`) rather than
  keep showing the last state.

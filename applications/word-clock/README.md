# Word clock

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/word-clock/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it is

The time as a sentence, read down three 200 mm modules:

```
TWENTY-FIVE TO        IT IS
SIX                   NINE
IN THE EVENING        O'CLOCK
```

It reads to the five minutes below the time, the way people say it. From twenty-five to, the phrase
counts to the next hour, so the hour module turns then.

The demo lets you **type a time** and see the sentence, and plays an hour, night turning to morning,
and the moment the top drum comes round.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py).

Each drum holds its words in the order the clock needs them, repeated round the drum:

| Module | Drum | Turns |
|---|---|---|
| Top | the twelve five-minute phrases, four times | 1 flap every five minutes; 5 flaps every four hours (midnight, 4:00, 8:00, 12:00, 16:00, 20:00) |
| Middle | `TWELVE` to `ELEVEN`, four times | 1 flap an hour; 5 flaps once every two days |
| Bottom | `O'CLOCK` and the time of day, for each of the 24 hours | 1 flap twice an hour; 5 flaps at midnight |

So almost every change is a single flap: quiet and quick. The demo's note counts a day: 392 flaps for
the three modules, against 178,204 if the same sentences were spelled letter by letter on
the [message board](../message-board/)'s 45 character modules.

## Control

Not built. The controller needs only the local time, from the network or a clock chip.

# Weather flap sets (52-flap modules)

**This file is the one place for what goes on each flap** of the weather board. Status:
**planned**, for the [demo](https://drewferg11.github.io/split-flap/demo/weather/); nothing is printed
yet.

Four rows. The top row is now: a 33 mm icon, the condition on a 200 mm module and the temperature on
two 33 mm modules. Below, three forecast rows: the day on a proposed 66 mm module, a 33 mm icon, and
the high and low on two 33 mm modules each. Temperatures are in °F; a fixed degree mark can sit after
the units module.

## How the sets work

- **52 positions per drum, flap 0 = blank = home**, as on every drum in this project.
- **Icon:** plain drawings: sun, moon (clear night), partly cloudy, cloud, fog, rain, storm, snow,
  sleet, wind, hot and warning, then the six colours.
- **Condition:** 21 phrases from `SUNNY` to `WINTER STORM`, warnings last, then the six colours.
- **Tens:** `1`–`9` five times round, then `10` (100 °F and over), `-`, `-1` and `-2` for temperatures
  below zero. 0–9 °F leave the tens module blank.
- **Units:** `0`–`9` five times round. A rising temperature turns it one flap a degree; a drop of d
  degrees turns it 10 − d, because the drums only turn forward.
- **Day** (proposed 66 mm): `TODAY`, then the weekdays seven times round, so each midnight steps the
  forecast rows one flap.

## All sets side by side — by flap number (firmware numbering, 0–51)

"open" is an undecided slot.

| Flap | Icon | Condition | Tens | Units | Day |
|---|---|---|---|---|---|
| 0 | blank (home) | blank (home) | blank (home) | blank (home) | blank (home) |
| 1 | sun icon | SUNNY | 1 | 0 | TODAY |
| 2 | moon icon | CLEAR | 2 | 1 | MON |
| 3 | partly-cloudy icon | PARTLY CLOUDY | 3 | 2 | TUE |
| 4 | cloud icon | MOSTLY CLOUDY | 4 | 3 | WED |
| 5 | fog icon | CLOUDY | 5 | 4 | THU |
| 6 | rain icon | FOG | 6 | 5 | FRI |
| 7 | storm icon | DRIZZLE | 7 | 6 | SAT |
| 8 | snow icon | SHOWERS | 8 | 7 | SUN |
| 9 | sleet icon | RAIN | 9 | 8 | MON |
| 10 | wind icon | HEAVY RAIN | 1 | 9 | TUE |
| 11 | hot icon | THUNDERSTORMS | 2 | 0 | WED |
| 12 | warning icon | SNOW | 3 | 1 | THU |
| 13 | open | HEAVY SNOW | 4 | 2 | FRI |
| 14 | open | SLEET | 5 | 3 | SAT |
| 15 | open | FREEZING RAIN | 6 | 4 | SUN |
| 16 | open | WINDY | 7 | 5 | MON |
| 17 | open | HOT | 8 | 6 | TUE |
| 18 | open | VERY COLD | 9 | 7 | WED |
| 19 | open | STORM WARNING | 1 | 8 | THU |
| 20 | open | HEAT WARNING | 2 | 9 | FRI |
| 21 | open | WINTER STORM | 3 | 0 | SAT |
| 22 | open | open | 4 | 1 | SUN |
| 23 | open | open | 5 | 2 | MON |
| 24 | open | open | 6 | 3 | TUE |
| 25 | open | open | 7 | 4 | WED |
| 26 | open | open | 8 | 5 | THU |
| 27 | open | open | 9 | 6 | FRI |
| 28 | open | open | 1 | 7 | SAT |
| 29 | open | open | 2 | 8 | SUN |
| 30 | open | open | 3 | 9 | MON |
| 31 | open | open | 4 | 0 | TUE |
| 32 | open | open | 5 | 1 | WED |
| 33 | open | open | 6 | 2 | THU |
| 34 | open | open | 7 | 3 | FRI |
| 35 | open | open | 8 | 4 | SAT |
| 36 | open | open | 9 | 5 | SUN |
| 37 | open | open | 1 | 6 | MON |
| 38 | open | open | 2 | 7 | TUE |
| 39 | open | open | 3 | 8 | WED |
| 40 | open | open | 4 | 9 | THU |
| 41 | open | open | 5 | 0 | FRI |
| 42 | open | open | 6 | 1 | SAT |
| 43 | open | open | 7 | 2 | SUN |
| 44 | open | open | 8 | 3 | MON |
| 45 | open | open | 9 | 4 | TUE |
| 46 | yellow | yellow | 10 | 5 | WED |
| 47 | blue | blue | - | 6 | THU |
| 48 | orange | orange | -1 | 7 | FRI |
| 49 | green | green | -2 | 8 | SAT |
| 50 | red | red | open | 9 | SUN |
| 51 | white | white | open | open | open |

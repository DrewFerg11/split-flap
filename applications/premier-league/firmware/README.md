# Premier League app firmware

The controller firmware with the Premier League app built in, for the controller-rail board
(ESP32-S3-DevKitC-1-N16R8). It fetches the table and live scores over Wi-Fi and drives a board of
name and digit modules: one header row, then a club per row (21 rows for the full league).

Everything the plain controller does stays: the web UI, Home Assistant, module updates and the
serial console. See [`firmware/controller`](../../../firmware/controller/).

## Install

* **USB, first time:** flash the release's `bootloader.bin`, `partitions.bin`, `firmware.bin` and
  `littlefs.bin` from the web installer. `littlefs.bin` holds the starter layout, `board.json`:
  21 rows of name, digit, digit, addresses 1–63 in row order.
* **Over Wi-Fi, from the controller firmware:** on the **Update** page, tick **Include
  pre-releases** while the app is at v0.x, select **Find apps**, choose **Premier League display**
  and **Install app**. Wi-Fi, MQTT, module settings and the layout stay. If the layout doesn't have
  this app's drums yet, select **Use the app's starter layout** on the **Layout** page (the same
  [`board.json`](board.json)), save and restart. Without the catalog, upload this app's
  `firmware.bin` with **Replace the current app** ticked. The build env is named `controller`, like
  the controller's, so the swap works both ways.
* **From source:**

      pio run -e controller -t upload      build and flash
      pio run -e controller -t uploadfs    the starter layout (the web UI is in the firmware)
      pio test -e native                   feeds, update rules and views, on the PC

After that, the controller's daily update check follows this app's releases.

## What it shows

| Mode | Header | Rows |
|---|---|---|
| **table** | MATCHWEEK and the week, or the stat's name | club and points, goal difference, goals for, goals against or played |
| **live** | LIVE | per game: status and minute, home and score, away and score. One game: its event log below a divider |
| **results** | RESULTS | the latest matchweek's scores, home then away |
| **fixtures** | FIXTURES | the day, then home with the kick-off time and away |
| **auto** (default) | | **live** from 15 minutes before a kick-off until about half an hour after the last whistle, otherwise **table** |

* The minute counts on with the clock between feed updates (at most 3 minutes ahead of the feed, which
  corrects it). **Minute updates** can move it in steps of 5 or 10 minutes instead.
* A club with a red card shows the red flap on its free left digit for the rest of the game; a yellow card
  shows the yellow flap there for 30 seconds. premierleague.com's match list has no yellow cards, so in a
  live window the app reads them from ESPN's scoreboard every 30 seconds.
* Goals, goals ruled out and red cards flash GOAL!, NO GOAL or RED CARD and the minute on the
  game's status row for 30 seconds. They come from changes in the score and red-card counts, so a
  revised or re-issued event can't flash twice. The single-game event log lists the events the
  controller saw while it was running.
* Kick-off times use the controller's time zone (Network settings). The minute drum has quarter
  hours only; any other minute shows `?`.
* A board shorter than its content pages through it every 30 seconds.
* The highlighted club gets the star flap on its left digit wherever that digit is blank.
* A club without a name flap is left blank and the console says so: update
  [`include/teams.h`](include/teams.h) with the flaps each summer.

## Settings

On the web UI's **App** page (as controls, or under **Settings JSON**), or as Home Assistant entities:

| Setting | Values | Home Assistant |
|---|---|---|
| `mode` | `auto`, `table`, `live`, `results`, `fixtures` | Premier League mode |
| `stat` | `points`, `gd`, `gf`, `ga`, `played` | Premier League table stat |
| `highlight` | a club as printed on its flap, or `""` | Highlight team |
| `paused` | `true` stops the app moving modules | Pause updates (controller) |
| `header` | `true` (row 1 has the header drums), `false` (row 1 has club drums: every row shows a club) | Header row |
| `game` | one of today's games as `"HOME v AWAY"` (finished, in play or to come), or `""` for every game in the live window | Today's game (lists today's games) |
| `minuteStep` | `1`, `5`, `10` | Minute updates |

The same page shows `source` (the feed in use), `updated` and `gamesLive`, also published to Home
Assistant as sensors.

**Match log** on the App page (`GET /api/app/log`, newest first) lists what the app saw change in each game:
the half, the score, red cards and yellow cards, with the minute and the feed that reported it, and a line
when a game's yellow counts were first seen (taken without flashing). The minute ticking on isn't logged. It
is kept in memory only: the last 100 lines, and a restart starts it empty.

## Data

From [data-sources.md](../data-sources.md), including its live test on 2026-12-09:

* **premierleague.com's backend** first, **ESPN** when premierleague.com fails three fetches in a
  row; premierleague.com is tried again every 10 minutes. Neither needs a key. Both are
  undocumented website backends used for the owner's own display; see the terms section there.
* **Polling:** live games every 15 s from 15 minutes before kick-off (the matchweek list, which is
  fresher than the single-match endpoint); the table every 5 min during a match window and every
  3 h otherwise, plus a minute after each full-time whistle; fixtures, results and the current and
  next matchweeks every 3 h.
* **Update rules:** a game only moves forward. An older status or minute (seen when CDN nodes
  disagree), an unknown status (premierleague.com's brief `Live` period) or a response that doesn't
  parse leaves the last good data in place. A copy the CDN serves more than 2 minutes old is not
  used; one older than 11 minutes counts as a failed fetch.
* Clubs are matched by each source's team ID ([`include/teams.h`](include/teams.h)), never by name.

## Files

| File | What |
|---|---|
| [`src/app.cpp`](src/app.cpp) | the app: fetch schedule, fallback, painting the board, settings, Home Assistant |
| [`src/feeds.cpp`](src/feeds.cpp) | reads both sources into the model |
| [`src/league.cpp`](src/league.cpp) | update rules and every view |
| [`src/source.cpp`](src/source.cpp) | HTTPS with the ESP32 certificate bundle |
| [`include/teams.h`](include/teams.h) | each club's ID in each source and its flap |
| [`include/drums.h`](include/drums.h), [`board.json`](board.json), [`include/starter_board.h`](include/starter_board.h) | generated from [`../flap-sets/flap-sets.json`](../flap-sets/flap-sets.json) by [`generate_drums.py`](generate_drums.py); the build checks they're current |
| [`test/`](test/) | native tests; the fixtures are invented results in the shape of the real responses |

## Not yet checked on hardware

* TLS to both hosts from the ESP32 (their chains end at Amazon Root CA 1 and ISRG Root X1, both
  in the certificate bundle).
* premierleague.com's names for half time, extra time, penalties and postponed games: none had
  been seen in the tests. An unknown name leaves the game as it was, so half time may show
  1ST HALF until the second half starts.
* A full matchday on a physical board: paging, flashes and the time a full repaint takes.

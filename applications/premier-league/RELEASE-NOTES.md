+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.2"
status = "Release candidate"
status_details = ["second release candidate", "the controller board (ESP32-S3) is the only supported target"]
prerelease_note = "a release candidate with the controller's rc.5 features (App page, Check now, Find modules, web UI in the firmware). Checked against live data on a bench board; not yet run on a full display."

[tested_with]
"Module firmware" = "fw/module/v0.1.0-rc.1"
"Controller board" = "pcb/controller/v0.1"

[bringup]
"Install over USB from the web installer" = "pending"
"Switch apps from the Update page (controller ↔ this app)" = "pending"
"TLS to premierleague.com's backend and ESPN on the ESP32" = "pending"
"Table, results and fixtures from live data" = "pending"
"Live matchday: scores, minute, GOAL! / RED CARD flashes, auto mode" = "pending"
"Fallback to ESPN when premierleague.com fails" = "pending"
"Home Assistant entities" = "pending"
+++

## Summary

The controller firmware with the Premier League app built in. It fetches the table, fixtures, results and
live games over Wi-Fi and drives a board of name and digit modules: a header row, then a club per row (21
rows for the full league). No API key or account: the data comes from premierleague.com's backend, with
ESPN as the fallback.

Modes: **table** (points, goal difference, goals for, goals against or played), **live** (status and
minute, home and away with scores, per game; GOAL!, NO GOAL and RED CARD flash on the game's status row),
**results**, **fixtures**, and **auto**, which shows live games from 15 minutes before a kick-off until
about half an hour after the last whistle and the table otherwise.

Install over USB from the web installer, or from a controller already on Wi-Fi: **Update** → **Find apps**
→ **Install app**, then **Layout** → **Use the app's starter layout**. Setup, modes, settings and polling
are in the [app firmware README](https://github.com/DrewFerg11/split-flap/blob/main/applications/premier-league/firmware/README.md).

## Changes in this candidate

The app picks up everything in controller firmware v0.1.0-rc.5:

- An **App page** with the app's settings as controls: mode, table stat and highlight team as
  drop-downs, and the data source, games live and last update as readings. **Pause updates** on the same
  page stops the app moving modules while you work on them.
- **Check now** on the Update page, **Find modules** and **Assign to cell** on the Modules page, and
  hot-plug placement.
- The web UI is compiled into the firmware, so it updates with every install over Wi-Fi.

## Known issues

- premierleague.com's names for half time, extra time, penalties and postponed games haven't been seen
  yet. An unknown name leaves a game as it was, so half time may show 1ST HALF until the second half.
- The single-game event log lists only the events seen since the controller started.
- A cell changed by hand (console, Home Assistant **Display text**) while the app runs stays until the
  app's next full resend, at most 10 minutes later. Pause the app first.

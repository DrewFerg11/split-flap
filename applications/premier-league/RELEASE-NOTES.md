+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.4"
status = "Release candidate"
status_details = ["fourth release candidate", "the controller board (ESP32-S3) is the only supported target"]
prerelease_note = "a release candidate with a reworked App page and the controller's rc.7 features. The app now starts paused. Checked on a 3-row bench board; not yet run on a full display."

[tested_with]
"Module firmware" = "fw/module/v0.1.0-rc.2"
"Controller board" = "pcb/controller/v0.1"

[bringup]
"Install over USB from the web installer" = "pending"
"Switch apps from the Update page (controller ↔ this app)" = "pending"
"TLS to premierleague.com's backend and ESPN on the ESP32" = "pending"
"Table, results and fixtures from live data" = "pass"
"Live matchday: scores, minute, GOAL! flashes, full time (checked against ESPN for a second half)" = "pass"
"Red and yellow card flaps, minute counting between updates" = "pending"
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

- **Starts paused:** after a restart or an update the board doesn't move until you select **Paused** on the
  App page (it turns **Active**).
- **App page:**
  - **What the board shows:** the mode as buttons, with a description of the one chosen. **Table stat**
    shows in table and auto; **Today's game** and **Minute updates** show in live and auto.
  - **Your club:** the highlight team.
  - **Board setup:** the header row.
  - The feed, games live and last update are one line under the title.
- Shorter help text throughout.
- Built on controller firmware v0.1.0-rc.7.

## Known issues

- premierleague.com's names for half time, extra time, penalties and postponed games haven't been seen
  yet. An unknown name leaves a game as it was, so half time may show 1ST HALF until the second half.
- The single-game event log lists only the events seen since the controller started.
- A cell changed by hand (console, Home Assistant **Display text**) while the app runs stays until the
  app's next full resend, at most 10 minutes later. Pause the app first.

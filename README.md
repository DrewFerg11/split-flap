<div align="center">

# Split-Flap Display

**A modular split-flap display: 3D-printed modules, custom electronics, and the firmware that runs them.**

[Website](https://drewferg11.github.io/split-flap/) · [Demos](https://drewferg11.github.io/split-flap/demo/) · [Discord](https://discord.gg/Bp3BUVTgJx) · [YouTube](https://www.youtube.com/@DrewFerg11) · [TikTok](https://www.tiktok.com/@drewferg11)

[![The parts of one split-flap module come together, more modules join to make a board, and it turns through SPLIT FLAP, departures, a date with the weather and a meeting, a wave of colour, and BUILD ME TODAY](.github/assets/split-flap-loop.webp)](https://drewferg11.github.io/split-flap/)

[![firmware CI](https://img.shields.io/github/actions/workflow/status/DrewFerg11/split-flap/firmware.yml?branch=main&label=firmware%20CI&logo=github&logoColor=white&labelColor=161616)](https://github.com/DrewFerg11/split-flap/actions/workflows/firmware.yml)
[![docs](https://img.shields.io/github/actions/workflow/status/DrewFerg11/split-flap/docs-deploy.yml?branch=main&label=docs&logo=github&logoColor=white&labelColor=161616)](https://github.com/DrewFerg11/split-flap/actions/workflows/docs-deploy.yml)
[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/license-CC%20BY--NC--SA%204.0-57606a?labelColor=161616)](LICENSE.md)

[![module board release](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2FDrewFerg11%2Fsplit-flap%2Fmain%2Fpcb%2FREADME.md&search=%5B%5Cs%5CS%5D%2Areleases%2Ftag%2Fpcb%2Fmodule-board%2F%28v%5B0-9.%5D%2B%29&replace=%241&label=module%20board&color=3f7d5e&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=pcb%2Fmodule-board)
[![controller-rail board release](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2FDrewFerg11%2Fsplit-flap%2Fmain%2Fpcb%2FREADME.md&search=%5B%5Cs%5CS%5D%2Areleases%2Ftag%2Fpcb%2Fcontroller-rail%2F%28v%5B0-9.%5D%2B%29&replace=%241&label=controller%20rail&color=3f7d5e&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=pcb%2Fcontroller-rail)
[![controller-direct board release](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2FDrewFerg11%2Fsplit-flap%2Fmain%2Fpcb%2FREADME.md&search=%5B%5Cs%5CS%5D%2Areleases%2Ftag%2Fpcb%2Fcontroller-direct%2F%28v%5B0-9.%5D%2B%29&replace=%241&label=controller%20direct&color=3f7d5e&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=pcb%2Fcontroller-direct)
[![controller-mini board release](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2FDrewFerg11%2Fsplit-flap%2Fmain%2Fpcb%2FREADME.md&search=%5B%5Cs%5CS%5D%2Areleases%2Ftag%2Fpcb%2Fcontroller-mini%2F%28v%5B0-9.%5D%2B%29&replace=%241&label=controller%20mini&color=3f7d5e&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=pcb%2Fcontroller-mini)

[![module firmware release](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdrewferg11.github.io%2Fsplit-flap%2Ffirmware%2Findex.json&query=%24.components%5B%27module%27%5D.versions%5B0%5D.version&prefix=v&label=module%20firmware&color=3f68a3&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=fw%2Fmodule)
[![controller firmware release](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdrewferg11.github.io%2Fsplit-flap%2Ffirmware%2Findex.json&query=%24.components%5B%27controller%27%5D.versions%5B0%5D.version&prefix=v&label=controller%20firmware&color=3f68a3&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=fw%2Fcontroller)
[![Premier League app release](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdrewferg11.github.io%2Fsplit-flap%2Ffirmware%2Findex.json&query=%24.components%5B%27premier-league%27%5D.versions%5B0%5D.version&prefix=v&label=Premier%20League%20app&color=7a56a0&labelColor=161616)](https://github.com/DrewFerg11/split-flap/releases?q=app%2Fpremier-league)

</div>

Each module turns a drum of 52 printed flaps to show a letter, number, symbol or colour. Modules plug
together into rows, and rows stack into a board of any size.

- **Module sizes from 1U to 6U:** 1U (a 33 mm flap) for single characters, up to 5U and 6U (197 and 238 mm) for whole
  words and names. 1U and an earlier 200 mm module are built; [2U to 6U are in test](hardware/module-versions.md)
- **Finds its own place:** a magnet and an encoder tell each module which flap is showing
- **One small board per module:** power and data pass from each module to the next
- **Browser setup:** flash the controller from a web page, then update it over Wi-Fi

## Start here

| Go to | What you'll find |
|---|---|
| **[See inside a module](https://drewferg11.github.io/split-flap/guide/module/)** | Turn the 3D model, take it apart, and see what each part does |
| **[Watch it go together](https://drewferg11.github.io/split-flap/guide/assemble/)** | An animated guide, one step at a time |
| **[Plan a board](https://drewferg11.github.io/split-flap/guide/planner/)** | Module count, size, power and flaps for your layout |
| **[Try the demos](https://drewferg11.github.io/split-flap/demo/)** | Sports tables, weather, departures and more, in your browser |
| **[Flash the firmware](https://drewferg11.github.io/split-flap/guide/firmware/)** | Install the controller firmware from Chrome or Edge |

New to the project? Read [why it exists](https://drewferg11.github.io/split-flap/guide/why/), or watch
[Inside the Module](https://youtu.be/mLrHYYWpPRA) (54 s).

## Project status

The project is in active development. The boards and firmware are here now; the 3D print files are not
released yet.

| Part | Status |
|---|---|
| Module board | v0.3 released and in use in the bench display |
| Controller boards | Rail released and on the bench; Direct and Mini ordered, not tested yet |
| Firmware | Release candidates for the module and controller |
| 3D print files | Not released yet |
| Applications | [Premier League](applications/premier-league/) in progress; [more planned](applications/) |

## What's in the repo

| Folder | What |
|---|---|
| [`pcb/`](pcb/) | KiCad boards and fabrication packages |
| [`hardware/`](hardware/) | Part lists, filaments, flap printing and wiring notes |
| [`firmware/`](firmware/) | Module and controller firmware |
| [`applications/`](applications/) | Layouts and flap sets for each display |
| [`docs/`](docs/) | The website, demos and 3D viewer |

Downloads are on the [releases page](https://github.com/DrewFerg11/split-flap/releases). To help out, see
[CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Support

Everything here is free to build, and it'll stay that way. If you'd like to help out:

- ⭐ Star the repo, or share your build in the [Discord](https://discord.gg/Bp3BUVTgJx) or an issue
- ☕ [GitHub Sponsors](https://github.com/sponsors/DrewFerg11) or [Ko-fi](https://ko-fi.com/drewferg11) if you feel like it
- 🖨️ More of my printable models are on [MakerWorld](https://makerworld.com/en/@DrewFergDesigns)

## License

Free to build, modify and share for noncommercial use under [CC BY-NC-SA 4.0](LICENSE.md), with a few
extra permissions listed there. Commercial use needs permission.

This is original work; see the [acknowledgements](LICENSE.md#acknowledgements) for the projects we're
grateful to, and the [third-party notices](LICENSES/THIRD-PARTY-NOTICES.md).

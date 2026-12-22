# split-flap

[![CI / Firmware](https://img.shields.io/github/actions/workflow/status/DrewFerg11/split-flap/firmware.yml?branch=main&label=CI%20%2F%20Firmware&logo=github)](https://github.com/DrewFerg11/split-flap/actions/workflows/firmware.yml)
[![Docs](https://img.shields.io/github/actions/workflow/status/DrewFerg11/split-flap/docs-deploy.yml?branch=main&label=docs&logo=github)](https://drewferg11.github.io/split-flap/)
[![Issues](https://img.shields.io/github/issues/DrewFerg11/split-flap?logo=github)](https://github.com/DrewFerg11/split-flap/issues)
[![Last commit](https://img.shields.io/github/last-commit/DrewFerg11/split-flap?logo=github)](https://github.com/DrewFerg11/split-flap/commits/main)
[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/license-CC%20BY--NC--SA%204.0-lightgrey)](LICENSE.md)
[![Discord](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdiscord.com%2Fapi%2Fv9%2Finvites%2FBp3BUVTgJx%3Fwith_counts%3Dtrue&query=%24.approximate_member_count&suffix=%20members&label=Discord&logo=discord&logoColor=white&color=5865F2)](https://discord.gg/Bp3BUVTgJx)
[![YouTube](https://img.shields.io/badge/YouTube-%40DrewFerg11-FF0000?logo=youtube&logoColor=white)](https://www.youtube.com/@DrewFerg11)
[![TikTok](https://img.shields.io/badge/TikTok-%40drewferg11-000000?logo=tiktok&logoColor=white)](https://www.tiktok.com/@drewferg11)

3D-printable split-flap modules, electronics, and firmware

[![The parts of one split-flap module come together, more modules join to make a board, and it turns through SPLIT FLAP, departures, a date with the weather and a meeting, a wave of colour, and BUILD ME TODAY](.github/assets/split-flap-loop.webp)](https://drewferg11.github.io/split-flap/)

▶ [Watch: Split Flap - Inside the Module](https://youtu.be/mLrHYYWpPRA) (54 s): one module taken apart, then a wall of 27

[Documentation and demos](https://drewferg11.github.io/split-flap/) (site under development).

[Why this project](https://drewferg11.github.io/split-flap/guide/why/): how it started, what it does
well, and where it asks more of you.

Questions, build photos and ideas: join the [Discord](https://discord.gg/Bp3BUVTgJx). It's early
days, so it's quiet for now.

## Layout

| Folder | What | Release tag |
|---|---|---|
| [`pcb/`](pcb/) | KiCad boards; fab packages built locally and committed | `pcb/<board>/vX.Y` |
| [`hardware/`](hardware/) | 3D-printable and physical parts | `hw/<part>/vX.Y` |
| [`firmware/`](firmware/) | Shared module and controller firmware; built by CI | `fw/<target>/vX.Y.Z` |
| [`applications/`](applications/) | Displays built from the above (e.g. Premier League) | `app/<application>/vX.Y.Z` |

## Support

Everything here is free to build, and it'll stay that way. If you'd like to help out:

- ⭐ Star the repo, or share your build in the [Discord](https://discord.gg/Bp3BUVTgJx) or an issue
- ☕ [GitHub Sponsors](https://github.com/sponsors/DrewFerg11) or [Ko-fi](https://ko-fi.com/drewferg11) if you feel like it
- 🖨️ More of my printable models are on [MakerWorld](https://makerworld.com/en/@DrewFergDesigns)

## License

Free to build, modify, and share for noncommercial use under
[CC BY-NC-SA 4.0](LICENSE.md), with a few extra permissions (paying a fab for your own
build, selling a used personal build, platform rewards on remixes). Commercial use needs
permission. See [LICENSE.md](LICENSE.md), [THIRD-PARTY-NOTICES.md](LICENSES/THIRD-PARTY-NOTICES.md),
and [CONTRIBUTING.md](.github/CONTRIBUTING.md).

This is original work; see the [Acknowledgements](LICENSE.md#acknowledgements) for the projects
we're grateful to.

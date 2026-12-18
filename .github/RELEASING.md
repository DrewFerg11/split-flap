# Releasing

Every release is a tag. Pushing the tag runs [`workflows/release.yml`](workflows/release.yml),
which waits for the admin's approval and then publishes the GitHub release.

## Tags

`<type>/<component>/v<version>`, one tag family per component:

| Type | Folder | Version | Files | Example |
|---|---|---|---|---|
| `pcb` | `pcb/<board>/` | `vX.Y` (matches the silkscreen) | built locally, committed | `pcb/module-board/v0.1` |
| `hw` | `hardware/<part>/` | `vX.Y` | built locally, committed (may link to MakerWorld) | `hw/digit-module/v1.0` |
| `fw` | `firmware/<target>/` | `vX.Y.Z` | **built by CI** from the tagged source | `fw/module/v1.4.2` |
| `app` | `applications/<app>/` | `vX.Y.Z` | **built by CI** from the tagged source | `app/premier-league/v1.0.0` |

- Any `v0.x` publishes as a **pre-release**. `fw`/`app` can also add `-rc.N`
  (`fw/module/v1.5.0-rc.1`, also a pre-release); `pcb`/`hw` can't, since each version is a
  physical revision.
- No release is ever marked GitHub "Latest" (one per repo can't serve several components).
  Firmware downloads go through the web flasher's own index.
- Never create a bare `pcb/module-board` tag: git can't hold it next to `pcb/module-board/v0.1`.
- Never move or reuse a published tag. To redo a release, delete the release and tag, fix, and
  tag a new version (or the same one, if nobody has downloaded it).

## Per component

Two files in the component folder:

- **`release.toml`**: what ships: name, `asset_prefix`, `[[assets]]` (committed files, renamed
  to `<prefix>-v<version>-<name>` on upload), `[[images]]`, `[[checks]]` (`kicad-erc`,
  `kicad-drc`), `[specs]`, `[order]`, `[links]`. `fw`/`app` add a `[build]` table
  (PlatformIO envs + artifacts); `pcb`/`hw` must not have one.
  Example: [`pcb/module-board/release.toml`](../pcb/module-board/release.toml).
- **`RELEASE-NOTES.md`**: this release only. TOML front matter between `+++` lines (`version`,
  `status`, `status_details`, `prerelease_note`, `[bringup]` = pass/fail/pending/n/a, and for
  apps `[tested_with]` = component → tag), then `## Summary` (required) and any other `##`
  sections (`## Known issues`, ...), which are copied in as written.

The release page layout is fixed per type in [`tools/release/templates/`](../tools/release/templates/),
so every release of a type looks the same. Firmware and app releases also get an automatic
change list since the previous tag of the same component.

## Steps

1. **Build locally** (`pcb`/`hw` only): run the component's build, check the outputs, commit
   them. For a PCB: ERC/DRC reports in `fab/` at 0 errors.
2. **Update** `release.toml` if the file list changed, and write `RELEASE-NOTES.md` with the
   new version. For a PCB, also add the version to the **Revisions** section of the board
   folder's `README.md` (e.g. `pcb/module-board/README.md`) (a row in the table, plus a short section listing exactly what changed from the
   previous version): it is the one record of how the board versions differ.
3. **Preview**: `python tools/release/release.py preview <tag>` runs every gate (and, for
   `fw`/`app`, a fresh PlatformIO build) and writes `dist/notes.md` + `dist/assets/` exactly as
   the release will get them (links point at HEAD).
4. **Merge** to `main` through a PR.
5. **Tag** the merge commit on `main` and push the tag:
   ```
   git switch main && git pull
   git tag -a pcb/module-board/v0.1 -m "Module board v0.1"
   git push origin pcb/module-board/v0.1
   ```
6. **Approve** the run in Actions (the `publish` job waits on the `release` environment).
7. **Check** the release page.

## What CI checks before publishing

- Tag format, and the version shape for its type.
- `build` and `publish` use the exact commit `check` gated. The tag is re-read from GitHub just
  before and after the release is created; if it moved, publish fails (and deletes the release).
- `release.toml` exists and names the same component; `RELEASE-NOTES.md` version = tag version.
- Every asset and image exists, isn't empty, and isn't an unfetched LFS pointer.
- ERC/DRC reports show 0 errors (DRC warnings allowed), 0 unconnected pads.
- The tagged commit is on `main`.
- `app` releases: every `tested_with` tag exists.

## Repo settings this relies on

- Environment **`release`**: required reviewer = the admin; self-review allowed; deployments
  only from the four tag patterns.
- Ruleset **release tags**: `refs/tags/{pcb,hw,fw,app}/**/*` can only be created, moved or
  deleted by admins.
- Secret **`DISCORD_RELEASES_WEBHOOK`**: the webhook URL of the Discord `#announcements` channel.
  After publish, the `announce` job posts the release there. Without the secret it logs a
  warning and the release still succeeds.

## Discord announcements

Every published release (pre-releases included) is posted to `#announcements`: the title and
summary, the status line, the version, links, and a gallery of up to 3 of the release's images
(renders and photos, so `pcb` and `hw` releases get them). The colour and author line show the
type. The message never pings anyone. To test the
webhook, or to re-post a release whose announcement was missed, run **Release / Announce**
(`workflows/release-announce.yml`) from the Actions tab with the tag. To see the message without
posting it:

    python tools/release/announce.py fw/module/v0.1.0-rc.1 --dry-run

The webhook URL is a secret: anyone holding it can post to the channel. If it leaks, delete the
webhook in Discord (`#announcements` → Edit Channel → Integrations → Webhooks), create a new one
and update the secret.

## Firmware catalog and browser installation

A successful firmware or app release runs the `firmware-pages` job from the same gated commit and build artifacts. It writes `firmware/<component>/<version>/<env>/` and `firmware/index.json` on `gh-pages`, then requests a Pages build. If that job fails after the GitHub release is published, rerun the failed job to rebuild the catalog from the retained artifacts.

For each build environment, add a `[pages.<env>]` section to `release.toml`. Set `catalog = false` to publish an environment's files as release assets only, without a catalog entry (the controller's `controller-qemu` emulator build). An ESP32 application needs a display name, an ESP Web Tools chip name and the files it installs. Include `firmware.bin`, `bootloader.bin` and `partitions.bin` in the install list. Add `littlefs.bin` if the project has filesystem content to ship. The release tool builds that image separately. The browser install writes those files at offsets from the chip family and the generated partition table. The installer uses the factory partition when present and OTA slot 0 otherwise. On layouts with OTA selection data, it clears that data so the bootloader starts the initial partition. Back up a controller’s layout and settings before installation.

The catalog has `schema: 1` and a `components` object keyed by release component. Each component’s `versions` entries carry the version, pre-release flag, publication date and GitHub release URL. App entries also carry `controller`: the controller release the app's controller code comes from, with `+` when it is newer than that tag ([`tools/release/controller_base.py`](../tools/release/controller_base.py)); the controller's Update page shows it next to each app. ESP targets are keyed by environment in `envs`. Each gives the path to its install manifest, raw firmware path, size in bytes, SHA-256, chip and project. Paths resolve from the Pages site root, including when accessed from a preview. Module entries under `images` carry the raw image path, board revision, size, SHA-256, CRC-32 and the firmware version reported by the module protocol. Module images use SWD for first installation.

Run the catalog tests without release credentials or hardware.

    python -m unittest discover -s tools/release -v

The [firmware guide](https://drewferg11.github.io/split-flap/guide/firmware/) loads the catalog and uses ESP Web Tools in desktop Chrome or Edge. Docs previews read the published catalog. The docs deployment preserves the top-level `firmware/` directory.

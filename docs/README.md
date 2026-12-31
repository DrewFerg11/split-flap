# Maintaining the Pages site

Astro + Starlight lives entirely in this directory, independently of firmware.
With Node.js 24 or newer, from this directory:

```sh
npm ci
npm run dev
```

The server prints its URL, including the `/split-flap/` base path.
Before opening a PR:

```sh
npm run check
npm run test:previews
npm run test:demo
npm run build
npm run verify
```

`check` checks source types and content schemas. `build` creates the static
site and local search index in `dist/`. `verify` checks generated links,
local resources, indexing tags, canonical URLs, the sitemap, and reserved
deployment paths. Use `npm run preview` to inspect the exported site.

## Editing and extending

- Colours, lettering, flaps, pictures and wording follow the [style guide](STYLE.md).
- Write guides in `src/content/docs/` as Markdown. Use MDX for pages that
  need Starlight's built-in cards, grids, tabs, or steps.
- Update the sidebar in `astro.config.mjs` when adding a guide.
  Starlight adds the configured base to sidebar `link` values itself.
  Use site-root paths there (such as `/demo/premier-league/`); raw HTML
  anchors and custom Astro components need `import.meta.env.BASE_URL`.
- The homepage is `src/content/docs/index.mdx`; its image is the project's own
  KiCad render at `../pcb/module-board/fab/images/split-flap-module-board-v0.3-3d.png`.
  The workflow watches that source image too. Theme adjustments live in `src/styles/extra.css`.
  Prefer Starlight components to custom replacements.
- Add demos under `public/demo/<slug>/` with a `manifest.json` and `app.js`.
  The manifest needs `title`, `description`, `category` (`sports`, `home`,
  `sky`, `art`) and `status` (`built`, `in-progress`, `future`); optional
  `parent` and `tab` make it a tab on another demo's page, and `discussion`
  (an App Ideas discussion number) adds a vote link with its upvote count,
  fetched at build time by `scripts/fetch-votes.mjs`. Astro copies the ES
  modules unchanged, and the generic route and demo list discover the
  manifest automatically. Reuse `public/demo/engine/` for board rendering,
  font metrics, validation, and forward-only motion.
- League demos on the 5U name + two 1U digit board build on
  `public/demo/league/`: the board layout and typography, drum loading,
  number and clock helpers, standings, live-game and pattern views, and the
  single-game boards. A league folder holds its data, views and config; see
  the Premier League folder's README.
- A demo's drums come from `../applications/<slug>/flap-sets/flap-sets.json`,
  generated from that app's `flap-sets.md` by `../tools/flap-sets/build_json.py`.
  Npm hooks copy each into its demo folder as an ignored ES module before dev,
  check, build, and demo tests. Restart the dev server after regenerating.
  Changes under any app's `flap-sets/` (or the tool) trigger site deployment,
  and CI checks every committed JSON against its Markdown before building.
- `npm run test:demo` checks drum traversal, interruptions, unknown targets,
  a board larger than 20 rows, the league kit at several board sizes, and
  every Premier League view in both seasons and clock modes. The engine has
  no league-specific names or row counts.
- `public/assets/fonts/fonts.css` provides local fonts for the site and demos.
  Keep their license texts and third-party notices.
- Keep runtime resources local: no remote fonts, scripts, or APIs. The one
  outbound request is the visit counter below.
- Firmware documentation lives at `guide/firmware/`. A browser flasher can
  be linked from that page when ready.

## Visit counts

Production pages count visits with [GoatCounter](https://split-flap.goatcounter.com):
no cookies and no personal data. `public/assets/goatcounter/count.js` is
served locally (see the README beside it) and sends each page view to
`split-flap.goatcounter.com/count`. Previews and local dev builds don't load it.

The firmware flasher also records two events, which appear in the dashboard's
page list:

| Path | When |
|---|---|
| `flash/start/<component>/<version>/<board>` | "Connect and install" is clicked |
| `flash/done/<component>/<version>/<board>` | ESP Web Tools reports the install finished |

Dependencies are pinned in `package.json` and `package-lock.json`.
Commit both files when updating them. Output, dependencies, and caches are ignored.

## Publishing and previews

`Docs / Deploy` builds pushes to `main`, `docs/**`, `feat/**`, and
`feature/**`, plus PRs that change site inputs. Fork PRs and PRs from other
branch prefixes build without deploying. Manual runs are also available.
Actions are pinned by commit; update their version comments with the pins.

The workflow has three jobs. `Plan` works out where the site goes. `Build` installs the packages, runs
the checks and builds the site with a read-only token, then hands the site over as an artifact. `Deploy`
is the only job that can write: it runs no package code, and refuses a built site that contains
`firmware/`, `preview/` or a symbolic link, so a build can't replace the firmware catalog.

Main replaces the site root on `gh-pages`. Supported preview branches publish
to `preview/<sanitised-branch>-<hash>/`. The readable portion is capped at
80 characters; a 16-character SHA-256 suffix of the original branch name
distinguishes names such as `feat/a-b` and `feat/a/b`. Both workflows use
the same mapping, checked by `npm run test:previews`.
Same-repository PRs receive one sticky preview
comment after a successful deployment.

`SITE_BUILD_URL` sets the full output URL, including the preview base path.
`SPLIT_FLAP_PREVIEW=1` adds `noindex, nofollow` to preview pages.
The 404 page always has `noindex` and uses links that work at any depth.

To test a preview, set these variables in your shell and run the same build
and verification commands:

```text
SITE_BUILD_URL=https://drewferg11.github.io/split-flap/preview/feat-example/
SPLIT_FLAP_PREVIEW=1
```

Unset them before rebuilding production output. The workflow sets them
automatically; no source edits are needed for previews.

Deploy and cleanup must use identical branch prefixes and sanitisers.
`Docs / Cleanup preview` removes a preview when its branch is deleted.
GitHub runs it from the default branch, so deletion testing must wait until
it is merged. Both workflows retry pushes against the latest tip.

Main deployments preserve `preview/`, `.nojekyll`, and `firmware/`.
`firmware/` is reserved for binaries and the future flasher's `index.json`;
never put generated documentation at that deployment path.

### One-time owner setup

1. Create an orphan `gh-pages` branch with `.nojekyll` and a placeholder `index.html`.
2. In Settings → Pages, select **Deploy from a branch**, **gh-pages**, **/ (root)**.
3. Run `Docs / Deploy` on `main` and the preview branch.

Until `gh-pages` exists, deployment skips with a notice after a successful build.
The publishing branch and Pages settings were configured on 2026-11-08.

# tools/

| Tool | What |
|---|---|
| [`flap-sets/`](flap-sets/) | turns each app's `flap-sets.md` table into the `flap-sets.json` firmware and the site demos read. `python tools/flap-sets/build_json.py [app ...]`, `--check` in CI |
| [`release/`](release/) | release packaging and checks; see [RELEASING](../.github/RELEASING.md) |
| [`step-inspect.py`](step-inspect.py) | quick STEP geometry facts without a CAD kernel: bounding boxes and cylindrical surfaces (bores, shafts, bosses) for clearance checks. `python tools/step-inspect.py <file.step> [...]` |

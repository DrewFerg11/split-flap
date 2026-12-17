"""flap-sets.md -> flap-sets.json for every application: the drum lists in a form firmware and the site demos read.

    python tools/flap-sets/build_json.py                    write every app's flap-sets.json
    python tools/flap-sets/build_json.py premier-league     just the named apps
    python tools/flap-sets/build_json.py --check            exit 1 if any JSON is out of date or a table breaks a rule

An application takes part by having applications/<app>/flap-sets/flap-sets.md with an
"## All sets side by side" table. flap-sets.md stays the one place to edit; never edit the JSON by hand.

The table's first column is the firmware flap number (0, 1, 2 ...); each further column is a drum, named by its
header ("Header name" -> "header_name"). Every drum lists the same number of flaps, and flap 0 is the blank (home).
A cell becomes one entry:
    {"kind": "text", "text": "ARSENAL"}       printed text (anything not matched below)
    {"kind": "blank"}                         "blank" or "blank (home)"
    {"kind": "open"}                          "open": slot not decided yet
    {"kind": "divider"}                       "divider"
    {"kind": "colour", "colour": "yellow", "label": "yellow"}   a colour name, label as written in the table
    {"kind": "symbol", "symbol": "ball"}      a symbol name

Colours default to yellow, blue, orange, green, red and white. An optional flap-sets/legend.json beside the table
replaces them and names the app's symbols, mapping the words used in the table to ids:
    {"colours": {"cl blue": "blue", ...}, "symbols": {"pl lion": "pl-lion", ...}}
"""
import json, os, re, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
APPS = os.path.join(ROOT, "applications")
DEFAULT_COLOURS = {c: c for c in ("yellow", "blue", "orange", "green", "red", "white")}


def apps(root=APPS):
    return sorted(a for a in os.listdir(root) if os.path.isfile(os.path.join(root, a, "flap-sets", "flap-sets.md")))


class FlapSet:
    def __init__(self, app, root=APPS):
        self.app = app
        self.dir = os.path.join(root, app, "flap-sets")
        self.md = os.path.join(self.dir, "flap-sets.md")
        self.out = os.path.join(self.dir, "flap-sets.json")
        legend_path = os.path.join(self.dir, "legend.json")
        legend = {}
        if os.path.exists(legend_path):
            with open(legend_path, encoding="utf-8") as f:
                legend = json.load(f)
        self.colours = {k.lower(): v for k, v in legend.get("colours", DEFAULT_COLOURS).items()}
        self.symbols = {k.lower(): v for k, v in legend.get("symbols", {}).items()}

    def fail(self, message):
        sys.exit(f"{self.app}/flap-sets.md: {message}")

    def entry(self, cell):
        c = cell.strip()
        low = c.lower()
        if low in ("blank", "blank (home)"):
            return {"kind": "blank"}
        if low == "open":
            return {"kind": "open"}
        if low == "divider":
            return {"kind": "divider"}
        if low in self.colours:
            return {"kind": "colour", "colour": self.colours[low], "label": c}
        if low in self.symbols:
            return {"kind": "symbol", "symbol": self.symbols[low]}
        return {"kind": "text", "text": c}

    def parse(self):
        with open(self.md, encoding="utf-8") as f:
            text = f.read()
        m = re.search(r"^## All sets side by side.*?$(.*?)(?=^## |\Z)", text, re.S | re.M)
        if not m:
            self.fail("no '## All sets side by side' section")
        lines = m.group(1).splitlines()
        header = next((l for l in lines if re.match(r"^\|\s*Flap\s*\|", l)), None)
        if not header:
            self.fail("the side-by-side table needs a '| Flap | ...' header row")
        names = [c.strip() for c in header.strip().strip("|").split("|")][1:]
        keys = [re.sub(r"\W+", "_", n.lower()).strip("_") for n in names]
        if not keys or len(set(keys)) != len(keys):
            self.fail(f"drum columns must be distinct: {names}")
        rows = [r for r in lines if re.match(r"^\|\s*\d+\s*\|", r)]
        drums = {k: [] for k in keys}
        for want, row in enumerate(rows):
            cells = [c.strip() for c in row.strip().strip("|").split("|")]
            if len(cells) != 1 + len(keys):
                self.fail(f"row {row!r} needs {1 + len(keys)} columns")
            if int(cells[0]) != want:
                self.fail(f"flap numbers must run from 0 in order (found {cells[0]} at {want})")
            for k, c in zip(keys, cells[1:]):
                drums[k].append(self.entry(c))
        if not rows:
            self.fail("the side-by-side table has no flap rows")
        if drums[keys[0]][0]["kind"] != "blank" or any(d[0]["kind"] != "blank" for d in drums.values()):
            self.fail("flap 0 must be the blank (home) on every drum")
        return {"source": "flap-sets.md (All sets side by side)", "flaps": len(rows), "drums": drums}

    @staticmethod
    def render(data):
        # one entry per line: readable diffs when a slot changes
        lines = ["{", f'  "source": {json.dumps(data["source"])},', f'  "flaps": {data["flaps"]},', '  "drums": {']
        keys = list(data["drums"])
        for i, k in enumerate(keys):
            lines.append(f'    "{k}": [')
            items = data["drums"][k]
            for j, it in enumerate(items):
                lines.append("      " + json.dumps(it, ensure_ascii=False) + ("," if j < len(items) - 1 else ""))
            lines.append("    ]" + ("," if i < len(keys) - 1 else ""))
        lines += ["  }", "}", ""]
        return "\n".join(lines)


def main():
    check = "--check" in sys.argv
    wanted = [a for a in sys.argv[1:] if not a.startswith("--")]
    known = apps()
    for a in wanted:
        if a not in known:
            sys.exit(f"no applications/{a}/flap-sets/flap-sets.md")
    stale = []
    for app in wanted or known:
        fs = FlapSet(app)
        out = fs.render(fs.parse())
        rel = os.path.relpath(fs.out, ROOT).replace(os.sep, "/")
        if check:
            current = ""
            if os.path.exists(fs.out):
                with open(fs.out, encoding="utf-8") as f:
                    current = f.read()
            if current != out:
                stale.append(rel)
            else:
                print(f"{rel} is up to date")
        else:
            with open(fs.out, "w", encoding="utf-8", newline="\n") as f:
                f.write(out)
            print(f"wrote {rel}")
    if stale:
        sys.exit("out of date (run python tools/flap-sets/build_json.py): " + ", ".join(stale))


if __name__ == "__main__":
    main()

import json
import os
import tempfile
import unittest

from build_json import FlapSet, apps

TABLE = """# Test set

## All sets side by side

| Flap | Name | Score digit |
|---|---|---|
| 0 | blank (home) | blank |
| 1 | CHIEFS | 7 |
| 2 | FINAL | ball |
| 3 | divider | open |
| 4 | team red | Red |

## Notes

| 5 | not part of the table | x |
"""


class FlapSetTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = temporary.name
        self.dir = os.path.join(self.root, "demo-league", "flap-sets")
        os.makedirs(self.dir)
        self.write(TABLE)

    def write(self, text, legend=None):
        with open(os.path.join(self.dir, "flap-sets.md"), "w", encoding="utf-8") as f:
            f.write(text)
        if legend is not None:
            with open(os.path.join(self.dir, "legend.json"), "w", encoding="utf-8") as f:
                json.dump(legend, f)

    def parse(self):
        return FlapSet("demo-league", self.root).parse()

    def test_drums_come_from_the_header_and_default_colours_apply(self):
        data = self.parse()
        self.assertEqual(apps(self.root), ["demo-league"])
        self.assertEqual(data["flaps"], 5)
        self.assertEqual(list(data["drums"]), ["name", "score_digit"])
        self.assertEqual(data["drums"]["name"], [
            {"kind": "blank"}, {"kind": "text", "text": "CHIEFS"}, {"kind": "text", "text": "FINAL"},
            {"kind": "divider"}, {"kind": "text", "text": "team red"}])
        # Without a legend there are no symbols, and colours are the six defaults, matched case-insensitively.
        self.assertEqual(data["drums"]["score_digit"][2], {"kind": "text", "text": "ball"})
        self.assertEqual(data["drums"]["score_digit"][4], {"kind": "colour", "colour": "red", "label": "Red"})

    def test_legend_names_symbols_and_replaces_colours(self):
        self.write(TABLE, {"colours": {"team red": "red"}, "symbols": {"ball": "football"}})
        drums = self.parse()["drums"]
        self.assertEqual(drums["name"][4], {"kind": "colour", "colour": "red", "label": "team red"})
        self.assertEqual(drums["score_digit"][2], {"kind": "symbol", "symbol": "football"})
        self.assertEqual(drums["score_digit"][4], {"kind": "text", "text": "Red"})

    def test_broken_tables_fail(self):
        for broken in (TABLE.replace("| 2 | FINAL", "| 5 | FINAL"),          # numbers out of order
                       TABLE.replace("| 1 | CHIEFS | 7 |", "| 1 | CHIEFS |"),  # missing a column
                       TABLE.replace("| 0 | blank (home) | blank |", "| 0 | blank (home) | 0 |"),  # flap 0 not blank
                       TABLE.replace("## All sets side by side", "## Something else")):
            self.write(broken)
            with self.assertRaises(SystemExit):
                self.parse()

    def test_render_is_one_entry_per_line(self):
        out = FlapSet.render(self.parse())
        self.assertEqual(json.loads(out), self.parse())
        self.assertIn('\n      {"kind": "text", "text": "CHIEFS"},\n', out)


if __name__ == "__main__":
    unittest.main()

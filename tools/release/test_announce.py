import unittest

from announce import PARAGRAPH_MAX, PRERELEASE_COLOR, RELEASE_COLOR, STATUS_MAX, payload, summary

BODY = """**Release candidate** · first module firmware release · bench-tested on two boards

> [!NOTE]
> Pre-release: the first release candidate.

Firmware for the split-flap module board: an RS-485 slave that
homes on the hall sensor and moves its drum.

| Env | Chip |
|---|---|
| `node-py32` | PY32F003 |

## Known issues

- Not yet run on a full row.
"""


def release(**overrides):
    data = {
        "name": "Split-flap module firmware v0.1.0-rc.1",
        "tagName": "fw/module/v0.1.0-rc.1",
        "url": "https://github.com/DrewFerg11/split-flap/releases/tag/fw/module/v0.1.0-rc.1",
        "isPrerelease": True,
        "body": BODY,
    }
    data.update(overrides)
    return data


class SummaryTest(unittest.TestCase):
    def test_status_line_and_first_prose_paragraph(self):
        self.assertEqual(
            summary(BODY),
            "**Release candidate** · first module firmware release · bench-tested on two boards\n\n"
            "Firmware for the split-flap module board: an RS-485 slave that homes on the hall "
            "sensor and moves its drum.",
        )

    def test_skips_notes_tables_headings_and_lists(self):
        text = summary(BODY)
        for skipped in ("[!NOTE]", "| Env", "## Known issues", "Not yet run"):
            self.assertNotIn(skipped, text)

    def test_status_only(self):
        self.assertEqual(summary("**Prototype** · ordered\n\n| a | b |"), "**Prototype** · ordered")

    def test_empty_body(self):
        self.assertEqual(summary(""), "")

    def test_long_parts_are_clipped(self):
        text = summary("S" * 1000 + "\n\n" + "p" * 2000)
        status, prose = text.split("\n\n")
        self.assertEqual(len(status), STATUS_MAX)
        self.assertEqual(len(prose), PARAGRAPH_MAX)
        self.assertTrue(prose.endswith("…"))


class PayloadTest(unittest.TestCase):
    def test_prerelease(self):
        message = payload(release())
        embed = message["embeds"][0]
        self.assertEqual(message["content"], "New pre-release")
        self.assertEqual(embed["title"], "Split-flap module firmware v0.1.0-rc.1")
        self.assertEqual(embed["url"], release()["url"])
        self.assertEqual(embed["footer"], {"text": "fw/module/v0.1.0-rc.1"})
        self.assertEqual(embed["color"], PRERELEASE_COLOR)

    def test_release(self):
        message = payload(release(isPrerelease=False))
        self.assertEqual(message["content"], "New release")
        self.assertEqual(message["embeds"][0]["color"], RELEASE_COLOR)

    def test_never_pings(self):
        message = payload(release(body="@everyone look\n\n@here too"))
        self.assertEqual(message["allowed_mentions"], {"parse": []})

    def test_falls_back_to_tag_without_a_name(self):
        self.assertEqual(payload(release(name=""))["embeds"][0]["title"], "fw/module/v0.1.0-rc.1")


if __name__ == "__main__":
    unittest.main()

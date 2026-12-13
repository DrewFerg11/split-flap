import unittest

from announce import FIRMWARE_GUIDE, GALLERY_MAX, PARAGRAPH_MAX, STATUS_MAX, TYPES, images, payload, sections

FW_BODY = """**Release candidate** · first module firmware release · bench-tested on two boards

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

RAW = "https://raw.githubusercontent.com/DrewFerg11/split-flap/abc123/pcb/module-board/fab/images/"
PCB_BODY = f"""**Prototype** · ordered 2026-11-30

One small board per module.

<table><tr><td><a href="{RAW}3d.png"><img src="{RAW}3d.png" width="280" alt="3D render"></a></td>\
<td><a href="{RAW}top.png"><img src="{RAW}top.png" width="280" alt="Top"></a></td>\
<td><a href="{RAW}bottom.png"><img src="{RAW}bottom.png" width="280" alt="Bottom"></a></td></tr>\
<tr><td><img src="{RAW}a.png"></td><td><img src="{RAW}b.png"></td></tr></table>

## Board
"""


def release(**overrides):
    data = {
        "name": "Split-flap module firmware v0.1.0-rc.1",
        "tagName": "fw/module/v0.1.0-rc.1",
        "url": "https://github.com/DrewFerg11/split-flap/releases/tag/fw/module/v0.1.0-rc.1",
        "isPrerelease": True,
        "publishedAt": "2026-12-12T21:46:01Z",
        "body": FW_BODY,
    }
    data.update(overrides)
    return data


def pcb_release(**overrides):
    return release(name="Split-flap module board v0.3", tagName="pcb/module-board/v0.3",
                   url="https://github.com/DrewFerg11/split-flap/releases/tag/pcb/module-board/v0.3",
                   body=PCB_BODY, **overrides)


class SectionsTest(unittest.TestCase):
    def test_status_line_and_first_prose_paragraph(self):
        status, prose = sections(FW_BODY)
        self.assertEqual(status, "**Release candidate** · first module firmware release · bench-tested on two boards")
        self.assertEqual(prose, "Firmware for the split-flap module board: an RS-485 slave that homes on the "
                                "hall sensor and moves its drum.")

    def test_skips_notes_tables_images_and_headings(self):
        self.assertEqual(sections(PCB_BODY), ("**Prototype** · ordered 2026-11-30", "One small board per module."))
        self.assertEqual(sections("**Prototype**\n\n| a | b |\n\n## Board"), ("**Prototype**", ""))

    def test_empty_body(self):
        self.assertEqual(sections(""), ("", ""))

    def test_long_prose_keeps_whole_sentences(self):
        sentence = "A sentence of about forty characters ok. "
        _, prose = sections("**Status**\n\n" + sentence * 20)
        self.assertLessEqual(len(prose), PARAGRAPH_MAX)
        self.assertTrue(prose.endswith("ok."))

    def test_long_parts_are_clipped(self):
        status, prose = sections("S" * 1000 + "\n\n" + "p" * 2000)
        self.assertEqual(len(status), STATUS_MAX)
        self.assertEqual(len(prose), PARAGRAPH_MAX)
        self.assertTrue(prose.endswith("…"))


class ImagesTest(unittest.TestCase):
    def test_page_order_capped_for_the_gallery(self):
        self.assertEqual(images(PCB_BODY), [RAW + n for n in ("3d.png", "top.png", "bottom.png", "a.png")])
        self.assertEqual(len(images(PCB_BODY)), GALLERY_MAX)

    def test_none(self):
        self.assertEqual(images(FW_BODY), [])


class PayloadTest(unittest.TestCase):
    def test_firmware(self):
        message = payload(release())
        [embed] = message["embeds"]
        self.assertEqual(embed["author"]["name"], TYPES["fw"][0])
        self.assertEqual(embed["color"], TYPES["fw"][1])
        self.assertEqual(embed["title"], "Split-flap module firmware v0.1.0-rc.1")
        self.assertEqual(embed["timestamp"], "2026-12-12T21:46:01Z")
        self.assertNotIn("image", embed)
        fields = {f["name"]: f["value"] for f in embed["fields"]}
        self.assertEqual(fields["Version"], "`v0.1.0-rc.1` · pre-release")
        self.assertIn(FIRMWARE_GUIDE, fields["Links"])
        self.assertTrue(fields["Status"].startswith("**Release candidate**"))

    def test_pcb_gallery(self):
        embeds = payload(pcb_release())["embeds"]
        self.assertEqual(embeds[0]["author"]["name"], TYPES["pcb"][0])
        self.assertEqual(embeds[0]["image"], {"url": RAW + "3d.png"})
        self.assertEqual([e["image"]["url"] for e in embeds[1:]], [RAW + n for n in ("top.png", "bottom.png", "a.png")])
        self.assertTrue(all(e["url"] == embeds[0]["url"] for e in embeds))   # same url = one gallery
        self.assertNotIn(FIRMWARE_GUIDE, embeds[0]["fields"][-1]["value"])

    def test_full_release(self):
        fields = {f["name"]: f["value"] for f in payload(release(isPrerelease=False))["embeds"][0]["fields"]}
        self.assertEqual(fields["Version"], "`v0.1.0-rc.1`")

    def test_never_pings(self):
        message = payload(release(body="@everyone look\n\n@here too"))
        self.assertEqual(message["allowed_mentions"], {"parse": []})

    def test_falls_back_to_tag_without_a_name(self):
        self.assertEqual(payload(release(name=""))["embeds"][0]["title"], "fw/module/v0.1.0-rc.1")


if __name__ == "__main__":
    unittest.main()

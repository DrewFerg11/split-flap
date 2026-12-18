import hashlib
import json
import struct
import tempfile
import unittest
import zlib
from datetime import date
from pathlib import Path

from pages import ESP_CHIPS, publish
from release import Fail, pages_targets, parse_tag


def partition(kind, subtype, offset, size):
    return struct.pack("<HBBII16sI", 0x50AA, kind, subtype, offset, size, b"test", 0)


class PagesTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.pages = Path(temporary.name, "gh-pages")
        self.assets = Path(temporary.name, "build")
        self.assets.mkdir()
        self.released = date(2026, 12, 4)

    def esp_build(self, version, asset_prefix="split-flap-controller-fw"):
        for env, chip in [("controller", "ESP32-S3")]:
            prefix = self.assets / f"{asset_prefix}-v{version}-{env}"
            image = bytearray(24)
            image[0] = 0xE9
            struct.pack_into("<H", image, 12, ESP_CHIPS[chip][0])
            Path(f"{prefix}.bin").write_bytes(image)
            Path(f"{prefix}-bootloader.bin").write_bytes(image)
            Path(f"{prefix}-partitions.bin").write_bytes(
                partition(1, 0, 0xE000, 0x2000)
                + partition(0, 0x10, 0x10000, 0x100000)
                + partition(1, 0x82, 0x210000, 0x100000)
            )
            Path(f"{prefix}-littlefs.bin").write_bytes(b"files")

    def read_index(self):
        return json.loads((self.pages / "firmware/index.json").read_text(encoding="utf-8"))

    def test_app_requires_pages_settings_before_publishing(self):
        tag = parse_tag("app/premier-league/v1.0.0")
        with self.assertRaisesRegex(Fail, r"\[pages\.s3\]"):
            pages_targets(tag, {"build": {"envs": ["s3"]}})

    def test_app_records_its_controller_base(self):
        self.esp_build("0.2.0", "split-flap-premier-league")
        publish(parse_tag("app/premier-league/v0.2.0"), self.pages, self.assets, self.released, controller="0.1.0-rc.5+")
        self.esp_build("1.0.0")
        publish(parse_tag("fw/controller/v1.0.0"), self.pages, self.assets, self.released)
        components = self.read_index()["components"]
        self.assertEqual(components["premier-league"]["versions"][0]["controller"], "0.1.0-rc.5+")
        self.assertNotIn("controller", components["controller"]["versions"][0])   # only apps carry it
        self.esp_build("0.3.0", "split-flap-premier-league")
        with self.assertRaisesRegex(Fail, "fetch-depth"):
            publish(parse_tag("app/premier-league/v0.3.0"), self.pages, self.assets, self.released,
                    controller="unknown")

    def test_controller_catalog_and_manifests(self):
        preview = self.pages / "preview/other/index.html"
        preview.parent.mkdir(parents=True)
        preview.write_text("preview")
        for version in ("1.2.0", "1.10.0-rc.2", "1.10.0", "1.10.0"):
            self.esp_build(version)
            publish(parse_tag(f"fw/controller/v{version}"), self.pages, self.assets, self.released)
        index = self.read_index()
        self.assertEqual(index["schema"], 1)
        versions = index["components"]["controller"]["versions"]
        self.assertEqual([item["version"] for item in versions], ["1.10.0", "1.10.0-rc.2", "1.2.0"])
        self.assertTrue(versions[1]["prerelease"])
        self.assertEqual(versions[0]["released"], "2026-12-04")
        self.assertEqual(set(versions[0]["envs"]), {"controller"})   # the env release.toml ships
        for env, entry in versions[0]["envs"].items():
            self.assertEqual(entry["project"], "controller")
            image = (self.pages / entry["ota"]).read_bytes()
            self.assertEqual(entry["size"], len(image))
            self.assertEqual(entry["sha256"], hashlib.sha256(image).hexdigest())
            manifest = json.loads((self.pages / entry["manifest"]).read_text())
            self.assertEqual((self.pages / entry["manifest"]).with_name("otadata.bin").read_bytes(), b"\xff" * 0x2000)
            install = manifest["builds"][0]
            self.assertEqual(install["chipFamily"], entry["chip"])
            self.assertEqual(install["parts"], [
                {"path": "bootloader.bin", "offset": 0},
                {"path": "partitions.bin", "offset": 0x8000},
                {"path": "otadata.bin", "offset": 0xE000},
                {"path": "firmware.bin", "offset": 0x10000},
                {"path": "littlefs.bin", "offset": 0x210000},
            ])
        self.assertEqual(preview.read_text(), "preview")

    def test_module_metadata_and_rejected_chip(self):
        from module_image import package, version_number

        for env in ("node-stm32", "node-py32", "bridge-stm32", "app-stm32", "boot-stm32", "app-py32", "boot-py32"):
            (self.assets / f"split-flap-module-fw-v1.0.0-{env}.bin").write_bytes(b"module")
        image = b"module application"
        prefix = self.assets / "split-flap-module-fw-v1.0.0-app-stm32"
        Path(f"{prefix}.bin").write_bytes(image)
        Path(f"{prefix}.sfp").write_bytes(package(image, 55296, version_number("1.0.0"), 0x466, 2))
        py32 = self.assets / "split-flap-module-fw-v1.0.0-app-py32"
        Path(f"{py32}.bin").write_bytes(image)
        Path(f"{py32}.sfp").write_bytes(package(image, 55296, version_number("1.0.0"), 0x1000, 3))
        publish(parse_tag("fw/module/v1.0.0"), self.pages, self.assets, self.released)
        images = self.read_index()["components"]["module"]["versions"][0]["images"]
        self.assertEqual((images["node-py32"]["chip"], images["node-py32"]["revision"]), ("PY32F003", "v0.3"))
        module = images["node-stm32"]
        self.assertEqual(module["chip"], "STM32G031")
        self.assertEqual(module["revision"], "v0.2")
        self.assertEqual(module["crc32"], f"{zlib.crc32(b'module'):08x}")
        self.assertGreater(module["firmware_version"], 0)
        self.assertNotIn("manifest", module)
        update = images["app-stm32"]["update"]
        self.assertEqual(update["version"], version_number("1.0.0"))
        self.assertEqual(update["chip_id"], 0x466)
        self.assertEqual((self.pages / update["url"]).read_bytes(), Path(f"{prefix}.sfp").read_bytes())
        self.assertEqual(update["swd_bootloader"], images["boot-stm32"]["url"])
        py32_update = images["app-py32"]["update"]
        self.assertEqual((py32_update["chip_id"], images["app-py32"]["revision"]), (0x1000, "v0.3"))
        self.assertEqual((self.pages / py32_update["url"]).read_bytes(), Path(f"{py32}.sfp").read_bytes())
        self.assertEqual(py32_update["swd_bootloader"], images["boot-py32"]["url"])
        self.esp_build("1.0.0")
        (self.assets / "split-flap-controller-fw-v1.0.0-controller.bin").write_bytes(b"wrong")
        with self.assertRaises(Fail):
            publish(parse_tag("fw/controller/v1.0.0"), self.pages, self.assets, self.released)
        self.assertNotIn("controller", self.read_index()["components"])


if __name__ == "__main__":
    unittest.main()

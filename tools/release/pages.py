"""Publish assets from a gated release build into a local gh-pages checkout."""

import argparse
import json
import re
import shutil
import struct
import tomllib
import zlib
from datetime import date
from pathlib import Path

from release import Fail, REPO, ROOT, parse_tag, sha256, pages_targets
from module_image import package as package_module_image, version_number
from controller_base import controller_base

ROOT = Path(ROOT)
ESP_CHIPS = {
    "ESP32": (0, 0x1000),
    "ESP32-C3": (5, 0),
    "ESP32-S3": (9, 0),
}


def version_key(version):
    number, _, rc = version.partition("-rc.")
    return (*map(int, number.split(".")), not rc, int(rc or 0))


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def partitions(path):
    table = path.read_bytes()
    entries = {}
    for offset in range(0, len(table) - 31, 32):
        magic, kind, subtype, start, length, _, _ = struct.unpack_from("<HBBII16sI", table, offset)
        if magic != 0x50AA:
            break
        entries[kind, subtype] = start, length
    return entries


def esp_parts(chip, directory):
    chip_id, boot_offset = ESP_CHIPS[chip]
    image = directory / "firmware.bin"
    with image.open("rb") as stream:
        header = stream.read(24)
    if len(header) != 24 or header[0] != 0xE9 or int.from_bytes(header[12:14], "little") != chip_id:
        raise Fail(f"{image} does not match {chip}")
    table = partitions(directory / "partitions.bin")
    app = table.get((0, 0), table.get((0, 0x10)))
    if not app or image.stat().st_size > app[1]:
        raise Fail(f"{image} does not fit the initial application partition")
    parts = [("bootloader.bin", boot_offset), ("partitions.bin", 0x8000), ("firmware.bin", app[0])]
    if (1, 0) in table:
        # A reinstall can preserve NVS. Clear the OTA selection so the bootloader starts the installed app.
        offset, length = table[1, 0]
        if length != 0x2000:
            raise Fail("unexpected ESP32 OTA data partition size")
        (directory / "otadata.bin").write_bytes(b"\xff" * length)
        parts.append(("otadata.bin", offset))
    filesystem = directory / "littlefs.bin"
    if filesystem.exists():
        data = table.get((1, 0x83), table.get((1, 0x82)))
        if not data or filesystem.stat().st_size > data[1]:
            raise Fail(f"{filesystem} does not fit the filesystem partition")
        parts.append(("littlefs.bin", data[0]))
    return [{"path": filename, "offset": offset} for filename, offset in sorted(parts, key=lambda part: part[1])]


def publish(tag, pages, assets, released, controller=None):
    if tag["type"] not in ("app", "fw"):
        raise Fail("Pages publishing requires a firmware or application tag")
    project = ROOT / tag["dir"]
    with (project / "release.toml").open("rb") as stream:
        release = tomllib.load(stream)
    config = pages_targets(tag, release)
    component = tag["component"]
    version = tag["version"]
    root = pages / "firmware"
    index_file = root / "index.json"
    index = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {
        "schema": 1, "components": {},
    }
    if index["schema"] != 1:
        raise Fail("unsupported firmware index schema")
    entry = {
        "version": version,
        "prerelease": tag["prerelease"],
        "released": released.isoformat(),
        "release_url": f"https://github.com/{REPO}/releases/tag/{tag['tag']}",
    }
    if tag["type"] == "app":   # the controller release its controller code comes from, for the Update page
        entry["controller"] = controller or controller_base(ROOT)
        if entry["controller"] == "unknown":   # a checkout without tags: the image knows, the catalog wouldn't
            raise Fail("cannot find the controller release for this app: check out with tags (fetch-depth: 0)")
    module = tag["type"] == "fw" and component == "module"
    images = entry.setdefault("images" if module else "envs", {})
    for env in release["build"]["envs"]:
        target = config[env]
        if target.get("catalog") is False:      # release assets only, not offered by the installer
            continue
        chip = target["chip"]
        relative = Path("firmware", component, version, env)
        destination = pages / relative
        destination.mkdir(parents=True, exist_ok=True)
        prefix = f"{release['asset_prefix']}-v{version}-{env}"
        for filename in (["firmware.bin"] if module else target["files"]):
            source = assets / (prefix + (".bin" if filename == "firmware.bin" else "-" + filename))
            shutil.copyfile(source, destination / filename)
        image = destination / "firmware.bin"
        info = {
            "name": target["name"],
            "url": (relative / image.name).as_posix(),
            "size": image.stat().st_size,
            "sha256": sha256(image),
            "chip": chip,
            "project": component,
        }
        if module:
            info["revision"] = target["revision"]
            info["crc32"] = f"{zlib.crc32(image.read_bytes()):08x}"
            protocol = (ROOT / "firmware" / "shared" / "sfbus.h").read_text(encoding="utf-8")
            match = re.search(r"\bFW_VERSION\s*=\s*(\d+)\s*;", protocol)
            if not match:
                raise Fail("Cannot find module firmware version in sfbus.h")
            info["firmware_version"] = int(match.group(1))
            update = target.get("update")
            if update:
                boot_env = update["bootloader_env"]
                if boot_env not in config or boot_env == env:
                    raise Fail(f"invalid SWD bootloader environment for {env}")
                package = destination / "application.sfp"
                shutil.copyfile(assets / f"{prefix}.sfp", package)
                chip_id = update["chip_id"]
                revision_id = update["revision_id"]
                try:
                    numeric_version = version_number(version)
                    expected = package_module_image(image.read_bytes(), update["capacity"],
                                                    numeric_version, chip_id, revision_id)
                except ValueError as exc:
                    raise Fail(f"invalid module update image for {env}: {exc}") from exc
                if package.read_bytes() != expected:
                    raise Fail(f"SFP1 package does not match release image for {env}")
                info["update"] = {
                    "url": (relative / package.name).as_posix(),
                    "size": package.stat().st_size,
                    "sha256": sha256(package),
                    "version": numeric_version,
                    "chip_id": chip_id,
                    "revision_id": revision_id,
                    "swd_bootloader": relative.with_name(boot_env).joinpath("firmware.bin").as_posix(),
                }
        else:
            manifest = {
                "name": release["name"],
                "version": version,
                "new_install_prompt_erase": True,
                "builds": [{"chipFamily": chip, "parts": esp_parts(chip, destination)}],
            }
            write_json(destination / "manifest.json", manifest)
            info["manifest"] = (relative / "manifest.json").as_posix()
            info["ota"] = info["url"]
        images[env] = info

    current = index["components"].setdefault(component, {"versions": []})
    current["name"] = release["name"]
    current["versions"] = sorted(
        [entry, *(item for item in current["versions"] if item["version"] != version)],
        key=lambda item: version_key(item["version"]), reverse=True,
    )
    write_json(index_file, index)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("--pages", type=Path, required=True)
    parser.add_argument("--assets", type=Path, required=True)
    parser.add_argument("--released", type=date.fromisoformat, required=True)
    args = parser.parse_args()
    try:
        publish(parse_tag(args.tag), args.pages, args.assets, args.released)
    except (Fail, OSError, KeyError, ValueError) as error:
        parser.exit(1, f"firmware pages: {error}\n")


if __name__ == "__main__":
    main()

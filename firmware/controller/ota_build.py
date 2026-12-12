"""Attach controller firmware identity, and verify its position in the ESP image."""

import hashlib
import os
import struct
import subprocess

Import("env")

board = env.subst("$PIOENV").removesuffix("-ota")
revision = subprocess.run(
    ["git", "rev-parse", "--short=12", "HEAD"], cwd=env.subst("$PROJECT_DIR"),
    capture_output=True, text=True, check=False,
).stdout.strip() or "unknown"
env.Append(CPPDEFINES=[("SFCTL_BOARD_TOKEN", board), ("SFCTL_DEV_REV", revision)])
if env.subst("$PIOENV") == "esp32s3-n16r8-ota":
    password = os.environ.get("SFCTL_DEV_OTA_PASSWORD")
    if password:
        digest = hashlib.md5(password.encode(), usedforsecurity=False).hexdigest()
        env.Append(CPPDEFINES=[("SFCTL_DEV_PASSWORD_HASH", digest)])


def check_identity(source, target, env):
    with open(str(target[0]), "rb") as stream:
        header = stream.read(112)
    magic = struct.unpack_from("<I", header, 32)[0]
    version = header[48:80].split(b"\0", 1)[0]
    project = header[80:112].split(b"\0", 1)[0]
    if magic != 0xABCD5432 or not version or not project.endswith(("/" + board).encode()):
        print("Firmware image is missing the split-flap application descriptor")
        return 1


env.AddPostAction("$BUILD_DIR/${PROGNAME}.bin", check_identity)

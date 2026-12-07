"""Package a relocated module application binary for an RS-485 update."""

import argparse
from pathlib import Path
import struct
import zlib


def package(application: bytes, capacity: int, version: int, chip: int, revision: int) -> bytes:
    if not 8 <= len(application) <= min(capacity, 0xFFFFFFFF):
        raise ValueError("application size is outside the target slot")
    if not 1 <= version <= 0xFFFFFFFF:
        raise ValueError("version must be a nonzero 32-bit integer")
    if not 1 <= chip <= 0xFFFF or not 1 <= revision <= 0xFFFF:
        raise ValueError("chip and board revision must be nonzero 16-bit integers")
    header = struct.pack("<4sIIIHH", b"SFP1", len(application), zlib.crc32(application),
                         version, chip, revision)
    return header + application


def integer(value: str) -> int:
    return int(value, 0)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("application", type=Path, help="relocated application binary")
    parser.add_argument("output", type=Path, help="new update image file")
    parser.add_argument("--capacity", type=integer, required=True, help="application slot size in bytes")
    parser.add_argument("--version", type=integer, required=True, help="numeric firmware version")
    parser.add_argument("--chip", type=integer, required=True, help="module chip ID")
    parser.add_argument("--revision", type=integer, required=True, help="module board revision")
    args = parser.parse_args()
    try:
        if not 8 <= args.application.stat().st_size <= min(args.capacity, 0xFFFFFFFF):
            raise ValueError("application size is outside the target slot")
        image = package(args.application.read_bytes(), args.capacity, args.version, args.chip, args.revision)
        with args.output.open("xb") as stream:
            stream.write(image)
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()

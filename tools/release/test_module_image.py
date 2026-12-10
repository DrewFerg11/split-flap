import unittest

from module_image import package, version_number


class ModuleImageTest(unittest.TestCase):
    def test_numeric_versions_preserve_release_order(self):
        tags = ["0.1.0", "0.1.1-rc.1", "0.1.1-rc.2", "0.1.1", "1.0.0"]
        versions = [version_number(tag) for tag in tags]
        self.assertEqual(versions, sorted(set(versions)))
        with self.assertRaises(ValueError):
            version_number("1.0.0-rc.255")

    def test_matches_firmware_header_fixture(self):
        application = b"123456789"
        self.assertEqual(
            package(application, 9, 1, 7, 3),
            bytes.fromhex("53 46 50 31 09 00 00 00 26 39 f4 cb 01 00 00 00 07 00 03 00")
            + application,
        )

    def test_rejects_invalid_size_or_identity(self):
        for arguments in [(8, 1, 7, 3), (9, 0, 7, 3), (9, 1, 0, 3), (9, 1, 7, 65536)]:
            with self.subTest(arguments=arguments), self.assertRaises(ValueError):
                package(b"123456789", *arguments)

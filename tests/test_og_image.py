import ast
import hashlib
import re
import struct
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB_DIR = ROOT / "web" / "public"
OG_DIR = PUB_DIR / "og"
OG_SCRIPT = ROOT / "build" / "og_image.py"
FINALIZE_SCRIPT = ROOT / "scripts" / "finalize.mjs"

EXPECTED_SLUGS = (
    "site",
    "eu5",
    "ck3",
    "v3",
    "eu4",
    "fixes",
    "eu5-events",
    "ck3-events",
)
EXPECTED_LANGS = ("en", "zh")
EM_DASH_RE = re.compile(r"——|—|--")
CJK_RE = re.compile(r"[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]")


def read_jpeg_dimensions(data: bytes) -> tuple[int, int]:
    """Parse JPEG SOF marker to read (width, height) without requiring external libs."""
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        raise ValueError("Not a valid JPEG (missing SOI)")
    if data[-2:] != b"\xff\xd9":
        raise ValueError("Truncated JPEG (missing EOI)")
    i = 2
    n = len(data)
    while i + 4 < n:
        if data[i] != 0xFF:
            i += 1
            continue
        while i < n and data[i] == 0xFF:
            i += 1
        if i >= n:
            break
        marker = data[i]
        i += 1
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7 or marker == 0x01:
            continue
        if i + 2 > n:
            break
        seg_len = struct.unpack(">H", data[i : i + 2])[0]
        if seg_len < 2 or i + seg_len > n:
            break
        # SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            if i + 7 <= n:
                height, width = struct.unpack(">HH", data[i + 3 : i + 7])
                return width, height
        i += seg_len
    raise ValueError("JPEG SOF header not found")


def extract_card_specs() -> dict:
    tree = ast.parse(OG_SCRIPT.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == "CARD_SPECS":
            return ast.literal_eval(node.value)
        if isinstance(node, ast.Assign):
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and tgt.id == "CARD_SPECS":
                    return ast.literal_eval(node.value)
    raise AssertionError("CARD_SPECS not found in build/og_image.py")


class TestOgImages(unittest.TestCase):
    def test_all_per_game_en_zh_og_jpegs_exist_and_are_valid_1200x630(self):
        hashes = {}
        for slug in EXPECTED_SLUGS:
            for lang in EXPECTED_LANGS:
                p = OG_DIR / f"{slug}-{lang}.jpg"
                self.assertTrue(p.exists(), f"Missing OG image: {p}")
                raw = p.read_bytes()
                self.assertGreaterEqual(len(raw), 30_000, f"OG image unexpectedly small: {p} ({len(raw)} bytes)")
                self.assertLessEqual(len(raw), 500_000, f"OG image unexpectedly large: {p} ({len(raw)} bytes)")
                w, h = read_jpeg_dimensions(raw)
                self.assertEqual((w, h), (1200, 630), f"Invalid dimensions for {p}: {(w, h)}")
                hashes[f"{slug}-{lang}"] = hashlib.sha256(raw).hexdigest()

        # Legacy /og.jpg must remain valid 1200x630 JPEG for backwards compatibility
        legacy = PUB_DIR / "og.jpg"
        self.assertTrue(legacy.exists(), "Legacy web/public/og.jpg missing")
        legacy_raw = legacy.read_bytes()
        self.assertEqual(read_jpeg_dimensions(legacy_raw), (1200, 630))
        self.assertEqual(
            hashlib.sha256(legacy_raw).hexdigest(),
            hashes["site-en"],
            "Legacy /og.jpg should match site-en.jpg so global fallback never shows wrong-language text",
        )

        # Every single generated card across games and languages must be visually distinct
        self.assertEqual(
            len(set(hashes.values())),
            len(EXPECTED_SLUGS) * len(EXPECTED_LANGS),
            "Duplicate OG card detected; every (slug, lang) pair must be visually distinct",
        )

    def test_card_specs_have_zero_em_dashes_and_strict_en_zh_language_hygiene(self):
        specs = extract_card_specs()
        self.assertEqual(tuple(specs.keys()), EXPECTED_SLUGS)
        for slug, cfg in specs.items():
            for lang in EXPECTED_LANGS:
                copy = cfg[lang]
                strings = [
                    copy["eyebrow"],
                    *copy["title"],
                    copy["subtitle"],
                    copy["footer_left"],
                    copy["footer_right"],
                ]
                joined = " ".join(strings)
                for s in strings:
                    self.assertTrue(s.strip(), f"Empty string in {slug}.{lang}")
                    self.assertIsNone(EM_DASH_RE.search(s), f"Em-dash found in {slug}.{lang}: {s!r}")
                if lang == "en":
                    self.assertIsNone(
                        CJK_RE.search(joined),
                        f"Chinese/CJK text leaked into EN card {slug}: {joined!r}",
                    )
                else:
                    self.assertIsNotNone(
                        CJK_RE.search(joined),
                        f"ZH card {slug} missing Chinese text: {joined!r}",
                    )

    def test_finalize_headers_expose_og_directory_with_corp_cross_origin(self):
        src = FINALIZE_SCRIPT.read_text(encoding="utf-8")
        self.assertIn("/og/*", src)
        og_idx = src.index("/og/*")
        block = src[og_idx : og_idx + 180]
        self.assertIn("Cross-Origin-Resource-Policy: cross-origin", block)
        self.assertIn("Cache-Control:", block)


if __name__ == "__main__":
    unittest.main()

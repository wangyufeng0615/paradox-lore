"""Regression tests for CK3 More Historical Events (3865758641) data build and 9-lang output."""
import glob
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "public" / "data"
sys.path.insert(0, str(ROOT / "build"))

import i18n  # noqa: E402


class Ck3EventsBuildTests(unittest.TestCase):
    def test_ck3_events_registered_in_i18n(self):
        self.assertEqual(i18n.CK3_EVENTS_MOD_ID, "3865758641")
        self.assertIn("3865758641", i18n.GAMES["ck3"]["mods"])
        self.assertIn("event", i18n.GAMES["ck3"]["kinds"])
        self.assertEqual(i18n.GAMES["ck3"]["kinds"][0], "hegemony")
        self.assertIn("3865758641", i18n.MODS)
        self.assertEqual(i18n.MODS["3865758641"]["repo"], "ck3-historical-echoes")
        self.assertEqual(i18n.MODS["3865758641"]["kinds"], ["event"])
        self.assertNotIn("event", i18n.MODS["3846107142"]["kinds"])
        self.assertEqual(i18n.bucket_of("ck3", "event"), "event")
        self.assertIn(("ck3", "event"), i18n.META_SHARDS)

    def test_built_ck3_events_shards_and_artworks_are_complete(self):
        meta_dir = DATA / "m" / "ck3" / "event"
        art_dir = DATA / "art"
        if not meta_dir.is_dir():
            self.skipTest("CK3 event shards not built yet")

        metas = {}
        for fp in sorted(glob.glob(str(meta_dir / "*.json"))):
            with open(fp, encoding="utf-8") as fh:
                metas.update(json.load(fh))
        self.assertEqual(len(metas), 1306, f"Expected 1,306 CK3 events, found {len(metas)}")

        for key, meta in metas.items():
            self.assertEqual(meta["mod"], "3865758641", key)
            self.assertEqual(meta["k"], "event", key)
            self.assertTrue(meta.get("art", "").startswith("ck3_"), f"Missing ck3_ art stem on {key}")
            art_file = art_dir / f"{meta['art']}.webp"
            self.assertTrue(art_file.is_file() and art_file.stat().st_size > 1000, f"Missing WebP: {art_file}")

        # Verify all 9 CK3 languages have complete texts, plaques, historical notes, options & 0 bracket leaks
        for lang in i18n.GAME_LANGS["ck3"]:
            tx_dir = DATA / "tx" / "ck3" / lang / "event"
            txs = {}
            for fp in sorted(glob.glob(str(tx_dir / "*.json"))):
                with open(fp, encoding="utf-8") as fh:
                    txs.update(json.load(fh))
            self.assertEqual(len(txs), 1306, f"CK3 events tx count mismatch for {lang}")
            for key, row in txs.items():
                title, body, extra = row
                self.assertTrue(title, f"Empty title {key} ({lang})")
                self.assertTrue(body, f"Empty body {key} ({lang})")
                self.assertIsInstance(extra, dict, f"Missing evExtra {key} ({lang})")
                self.assertTrue(extra.get("h"), f"Missing historical note {key} ({lang})")
                self.assertTrue(extra.get("a"), f"Missing museum plaque {key} ({lang})")
                self.assertTrue(extra.get("o"), f"Missing options {key} ({lang})")
                for field_val in (title, body, extra["h"], extra["a"]):
                    self.assertNotIn("[GetTitleByKey", field_val, f"Raw bracket leak in {key} ({lang})")
                    self.assertNotIn("[GetCultureByKey", field_val, f"Raw bracket leak in {key} ({lang})")
                    self.assertNotIn("[GetFaithByKey", field_val, f"Raw bracket leak in {key} ({lang})")

        # Spot-check Paris travel event links, epilogues & Gutenberg 3-step chain
        paris_meta = metas["event:ck3he_travel.0001"]
        self.assertEqual(paris_meta["art"], "ck3_m1_paris")
        chain_meta = metas["event:ck3he_global_chains.0001"]
        chain_rel = dict(chain_meta.get("r") or {}).get("event_chain") or []
        self.assertEqual(len(chain_rel), 3)
        v120_chain = metas["event:ck3he_v120_a.0001"]
        v120_chain_rel = dict(v120_chain.get("r") or {}).get("event_chain") or []
        self.assertEqual(len(v120_chain_rel), 5)
        self.assertIn("event:ck3he_v120_b.0022", metas)


if __name__ == "__main__":
    unittest.main()

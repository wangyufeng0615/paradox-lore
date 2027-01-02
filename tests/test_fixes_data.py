"""Unit tests verifying generated CK3 & EU5 Historical Relationships Fix showcase data."""
from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "public" / "data"
FIXES = DATA / "fixes"

RAW_ID_RE = re.compile(r"^(?:\d+|han_\d+|japanese_[a-z_]+_\d+|cisalpine\d+|sicilian\d+|cas_[a-z_]+|eng_[a-z_]+|byz_[a-z_]+|chg_[a-z_]+|hcrf_[a-z_]+)$")
MACRO_RE = re.compile(r"\[[A-Za-z0-9_.]+\]")
EM_DASH_RE = re.compile(r"——|—|--")


class TestFixesData(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ck3 = json.loads((FIXES / "ck3.json").read_text(encoding="utf-8"))
        cls.eu5 = json.loads((FIXES / "eu5.json").read_text(encoding="utf-8"))
        cls.spotlights = json.loads((FIXES / "spotlights.json").read_text(encoding="utf-8"))
        cls.idx_ck3 = json.loads((DATA / "idx-ck3.json").read_text(encoding="utf-8"))
        cls.idx_eu5 = json.loads((DATA / "index.json").read_text(encoding="utf-8"))

        cls.ck3_live_chars = {row[0] for row in cls.idx_ck3.get("character", [])}
        cls.ck3_live_dyns = {row[0] for row in cls.idx_ck3.get("dynasty", [])}
        cls.ck3_live_houses = {row[0] for row in cls.idx_ck3.get("house", [])}

        cls.eu5_live_chars = {row[0] for row in cls.idx_eu5.get("chars", [])}
        cls.eu5_live_countries = {row[0] for row in cls.idx_eu5.get("entries", {}).get("country", [])}
        cls.eu5_live_dyns = {row[0] for row in cls.idx_eu5.get("entries", {}).get("dynasty", [])}

    def test_exact_counts(self) -> None:
        self.assertEqual(self.ck3["total"], 1918)
        self.assertEqual(len(self.ck3["items"]), 1918)
        self.assertEqual(sum(self.ck3["counts"]["cat"].values()), 1918)
        self.assertEqual(sum(self.ck3["counts"]["reg"].values()), 1918)
        self.assertEqual(self.spotlights["ck3"]["total"], 1918)
        self.assertEqual(len(self.spotlights["ck3"]["spotlights"]), 12)

        self.assertEqual(self.eu5["total"], 447)
        self.assertEqual(len(self.eu5["items"]), 447)
        self.assertEqual(sum(self.eu5["counts"]["cat"].values()), 447)
        self.assertEqual(sum(self.eu5["counts"]["reg"].values()), 447)
        self.assertEqual(self.spotlights["eu5"]["total"], 447)
        self.assertEqual(len(self.spotlights["eu5"]["spotlights"]), 12)

    def test_default_sorting_puts_spotlights_and_high_notability_first(self) -> None:
        for game, ds in (("ck3", self.ck3), ("eu5", self.eu5)):
            sp_ids = [sp["id"] for sp in self.spotlights[game]["spotlights"]]
            top_ids = [it["id"] for it in ds["items"][: len(sp_ids)]]
            self.assertEqual(top_ids, sp_ids, f"{game} items should lead with all 12 spotlights in order")
            # Next 10 items after spotlights should not be bare dynasty_add or minor date tweaks
            next_ten = ds["items"][len(sp_ids) : len(sp_ids) + 10]
            self.assertTrue(all(it["cat"] != "dates" for it in next_ten), f"{game} top list starts with minor dates")
            self.assertTrue(all(it["tt"] != "dynasty_add" for it in next_ten), f"{game} top list starts with bare dynasty_add")

    def test_no_raw_jargon_in_spotlights(self) -> None:
        forbidden = ("配偶写成 random", "literal 'random'", "event & reform compat", "局势与改革兼容")
        for game in ("ck3", "eu5"):
            for sp in self.spotlights[game]["spotlights"]:
                for txt in self._iter_strings(sp):
                    for bad in forbidden:
                        self.assertNotIn(bad, txt, f"Raw jargon {bad!r} in {game} spotlight {sp['id']}")

    def test_every_item_has_non_empty_ops(self) -> None:
        empty_ck3 = [it["id"] for it in self.ck3["items"] if not it.get("ops")]
        empty_eu5 = [it["id"] for it in self.eu5["items"] if not it.get("ops")]
        self.assertEqual(empty_ck3, [], f"CK3 items missing ops: {empty_ck3[:10]}")
        self.assertEqual(empty_eu5, [], f"EU5 items missing ops: {empty_eu5[:10]}")
        for ds in (self.ck3, self.eu5):
            for it in ds["items"]:
                for op in it["ops"]:
                    for v in op.values():
                        self.assertNotEqual(v, "None", f"Literal 'None' string in {it['id']} {op}")
                    if op["k"] in ("name", "nickname"):
                        self.assertIsNotNone(op.get("b"), f"Missing Before value in {it['id']} {op}")

    def test_zero_unresolved_real_character_names(self) -> None:
        bad_ck3 = []
        for cid, info in self.ck3["chars"].items():
            en, zh = info[0], info[1]
            if not en or not zh or en == cid or zh == cid or RAW_ID_RE.match(en) or "Articleblank" in en or "Articleblank" in zh:
                bad_ck3.append((cid, en, zh))
        self.assertEqual(bad_ck3, [], f"Bad CK3 character names: {bad_ck3[:15]}")

        bad_eu5 = []
        for cid, info in self.eu5["chars"].items():
            en, zh = info[0], info[1]
            if not en or not zh or en == cid or zh == cid or RAW_ID_RE.match(en):
                bad_eu5.append((cid, en, zh))
        self.assertEqual(bad_eu5, [], f"Bad EU5 character names: {bad_eu5[:15]}")

    def test_zero_unresolved_dynasty_and_country_names(self) -> None:
        snake_re = re.compile(r"^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$")
        bad = []
        for label, mapping in (
            ("ck3.dyns", self.ck3["dyns"]),
            ("eu5.dyns", self.eu5["dyns"]),
            ("eu5.countries", self.eu5["countries"]),
        ):
            for key, info in mapping.items():
                en, zh = info[0], info[1]
                raw_id = key.split(":", 1)[-1]
                if (
                    not en
                    or not zh
                    or en == raw_id
                    or zh == raw_id
                    or snake_re.match(en)
                    or snake_re.match(zh)
                ):
                    bad.append((label, key, en, zh))
        for sp in self.spotlights["eu5"]["spotlights"] + self.spotlights["ck3"]["spotlights"]:
            for node in self._iter_spotlight_refs(sp):
                for lg in ("en", "zh"):
                    val = node.get(lg, "")
                    if val and (val == node.get("id") or snake_re.match(val)):
                        bad.append(("spotlight", sp["id"], lg, val))
        self.assertEqual(bad, [], f"Unresolved raw dynasty/country names: {bad[:15]}")

    def test_zero_broken_bio_links_ck3(self) -> None:
        for cid, info in self.ck3["chars"].items():
            if info[2]:
                self.assertIn(cid, self.ck3_live_chars, f"CK3 bio link 404: character {cid}")
        for dkey, info in self.ck3["dyns"].items():
            if info[2]:
                kind, did = dkey.split(":", 1)
                live_set = self.ck3_live_houses if kind == "house" else self.ck3_live_dyns
                self.assertIn(did, live_set, f"CK3 bio link 404: {dkey}")
        for sp in self.spotlights["ck3"]["spotlights"]:
            for node in self._iter_spotlight_refs(sp):
                if node.get("bio"):
                    self.assertIn(node["id"], self.ck3_live_chars, f"CK3 spotlight bio 404: {node['id']}")

    def test_zero_broken_bio_links_eu5(self) -> None:
        for cid, info in self.eu5["chars"].items():
            if info[2]:
                self.assertIn(cid, self.eu5_live_chars, f"EU5 bio link 404: character {cid}")
        for did, info in self.eu5["dyns"].items():
            if info[2]:
                self.assertIn(did, self.eu5_live_dyns, f"EU5 bio link 404: dynasty {did}")
        for tag, info in self.eu5["countries"].items():
            if info[2]:
                self.assertIn(tag, self.eu5_live_countries, f"EU5 bio link 404: country {tag}")
        for sp in self.spotlights["eu5"]["spotlights"]:
            for node in self._iter_spotlight_refs(sp):
                if node.get("bio"):
                    k = node["kind"]
                    if k == "character":
                        self.assertIn(node["id"], self.eu5_live_chars)
                    elif k == "country":
                        self.assertIn(node["id"], self.eu5_live_countries)
                    elif k == "dynasty":
                        self.assertIn(node["id"], self.eu5_live_dyns)

    def test_zero_raw_macros_and_em_dashes_in_spotlights_and_events(self) -> None:
        # Check all 24 Spotlights
        for game in ("ck3", "eu5"):
            ids = {it["id"] for it in (self.ck3 if game == "ck3" else self.eu5)["items"]}
            for sp in self.spotlights[game]["spotlights"]:
                self.assertIn(sp["id"], ids, f"Spotlight ID not in {game} items: {sp['id']}")
                for txt in self._iter_strings(sp):
                    self.assertIsNone(EM_DASH_RE.search(txt), f"Em-dash in {game} spotlight {sp['id']}: {txt}")
                    self.assertIsNone(MACRO_RE.search(txt), f"Raw macro in {game} spotlight {sp['id']}: {txt}")

        # Check all 31 EU5 event/reform ops & 7 country ops
        for it in self.eu5["items"]:
            self.assertIsNone(EM_DASH_RE.search(it.get("note", "")), f"Em-dash in EU5 note {it['id']}")
            for op in it["ops"]:
                if op["k"] in ("event", "reform", "country"):
                    for txt in self._iter_strings(op):
                        self.assertIsNone(EM_DASH_RE.search(txt), f"Em-dash in EU5 op {it['id']}: {txt}")
                        self.assertIsNone(MACRO_RE.search(txt), f"Raw macro in EU5 op {it['id']}: {txt}")

        for it in self.ck3["items"]:
            self.assertIsNone(EM_DASH_RE.search(it.get("note", "")), f"Em-dash in CK3 note {it['id']}")

    def test_changelog_entries_seeded(self) -> None:
        entries = json.loads((ROOT / "changelog" / "entries.json").read_text(encoding="utf-8"))
        by_id = {e["id"]: e for e in entries}
        self.assertIn("ck3-fixes-1.0.0", by_id)
        self.assertIn("eu5-fixes-1.0.0", by_id)
        for eid in ("ck3-fixes-1.0.0", "eu5-fixes-1.0.0", "ck3-fixes-1.1.0", "eu5-fixes-1.1.0"):
            for txt in self._iter_strings(by_id[eid]):
                self.assertIsNone(EM_DASH_RE.search(txt), f"Em-dash in changelog {eid}: {txt}")

    @staticmethod
    def _iter_spotlight_refs(sp: dict):
        if isinstance(sp.get("subject"), dict):
            yield sp["subject"]
        for side in ("before", "after"):
            blk = sp.get(side) or {}
            if isinstance(blk.get("ref"), dict):
                yield blk["ref"]
            for r in blk.get("refs") or []:
                if isinstance(r, dict):
                    yield r

    @classmethod
    def _iter_strings(cls, obj):
        if isinstance(obj, str):
            yield obj
        elif isinstance(obj, dict):
            for v in obj.values():
                yield from cls._iter_strings(v)
        elif isinstance(obj, list):
            for v in obj:
                yield from cls._iter_strings(v)


if __name__ == "__main__":
    unittest.main()

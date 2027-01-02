"""Comprehensive unit & integration tests for historical aliases and built search data."""
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "build"))
import aliases

DATA_DIR = ROOT / "web" / "public" / "data"


class AliasEngineUnitTests(unittest.TestCase):
    def test_fold_search_text_diacritics_special_latin_and_cjk_dots(self):
        self.assertEqual(aliases.fold_search_text("Tōyō Kōgyō K.K."), "toyo kogyo k.k.")
        self.assertEqual(aliases.fold_search_text("Córdoba"), "cordoba")
        self.assertEqual(aliases.fold_search_text("Míng"), "ming")
        self.assertEqual(aliases.fold_search_text("Yuán"), "yuan")
        self.assertEqual(aliases.fold_search_text("Hæsteinn"), "haesteinn")
        self.assertEqual(aliases.fold_search_text("Władysław Łódź"), "wladyslaw lodz")
        self.assertEqual(aliases.fold_search_text("Øresund"), "oresund")
        self.assertEqual(aliases.fold_search_text("Straße"), "strasse")
        self.assertEqual(aliases.fold_search_text("Cœur"), "coeur")
        self.assertEqual(aliases.fold_search_text("İstanbul ğ ş ç"), "istanbul g s c")
        self.assertEqual(aliases.fold_search_text("孙·逸仙"), "孙逸仙")
        self.assertEqual(aliases.fold_search_text("路易‑拿破仑"), "路易-拿破仑")

    def test_layer1_auto_extraction_explicit_and_subject(self):
        sa, ta = aliases.resolve_entry_aliases(
            "ck3", "character", "test_char_1",
            "Karl", "卡尔·加洛林",
            text_en="Karl, better known as Charlemagne, inherited the Frankish kingdom in 768.",
            text_zh="卡尔通称查理曼。768年父亲丕平去世，他与弟弟分掌法兰克王国。",
        )
        self.assertIn("Charlemagne", sa.get("en", []))
        self.assertIn("查理曼", sa.get("zh", []))
        self.assertEqual(ta.get("en"), "Charlemagne")
        self.assertEqual(ta.get("zh"), "查理曼")

        sa2, _ = aliases.resolve_entry_aliases(
            "ck3", "character", "test_char_2",
            "Temüjin Borjigin", "铁木真·孛儿只斤",
            text_en="Temüjin, the future Genghis Khan, lost his father Yesügei as a boy.",
            text_zh="成吉思汗本名铁木真。父亲也速该早逝。",
        )
        self.assertIn("Genghis Khan", sa2.get("en", []))
        self.assertIn("成吉思汗", sa2.get("zh", []))

    def test_layer1_rejects_noisy_prose_and_generic_titles(self):
        sa, ta = aliases.resolve_entry_aliases(
            "ck3", "character", "test_generic",
            "John", "约翰",
            text_en="Born in 1100, the King ruled the realm for thirty years.",
            text_zh="作为长子，他于1100年继位为国王。",
        )
        self.assertEqual(sa, {})
        self.assertEqual(ta, {})

    def test_curated_iconic_ck3_and_v3_aliases(self):
        cases = [
            ("ck3", "character", "6392", "Karl", "卡尔·加洛林", "Charlemagne", "查理曼"),
            ("ck3", "character", "140", "William de Normandie", "威廉·德·诺曼底", "William the Conqueror", "征服者威廉"),
            ("ck3", "character", "226000", "Yusuf Ayyubid", "优素福·阿尤布", "Saladin", "萨拉丁"),
            ("ck3", "character", "125501", "Temüjin Borjigin", "铁木真·孛儿只斤", "Genghis Khan", "成吉思汗"),
            ("v3", "character", "RUS_iosif_dzhugashvili", "Iosif Dzhugashvili", "约瑟夫·朱加什维利", "Joseph Stalin", "斯大林"),
        ]
        for game, kind, eid, pen, pzh, exp_en, exp_zh in cases:
            sa, ta = aliases.resolve_entry_aliases(game, kind, eid, pen, pzh)
            self.assertIn(exp_en, sa.get("en", []), f"Missing EN alias {exp_en} for {game}/{kind}/{eid}")
            self.assertIn(exp_zh, sa.get("zh", []), f"Missing ZH alias {exp_zh} for {game}/{kind}/{eid}")
            self.assertEqual(ta.get("en"), exp_en)
            self.assertEqual(ta.get("zh"), exp_zh)


class BuiltAliasDataIntegrityTests(unittest.TestCase):
    def test_all_curated_ids_exist_in_built_indices_and_search_shards(self):
        idx_ck3 = DATA_DIR / "idx-ck3.json"
        if not idx_ck3.exists():
            self.skipTest("Built site data not present yet")

        ck3 = json.loads(idx_ck3.read_text(encoding="utf-8"))
        eu5 = json.loads((DATA_DIR / "index.json").read_text(encoding="utf-8"))
        v3 = json.loads((DATA_DIR / "idx-v3.json").read_text(encoding="utf-8"))
        eu4 = json.loads((DATA_DIR / "idx-eu4.json").read_text(encoding="utf-8"))

        real = set()
        for k, rows in ck3.items():
            for r in rows:
                real.add(("ck3", k, str(r[0])))
        for r in eu5["locs"]:
            real.add(("eu5", "location", str(r[0])))
        for r in eu5["chars"]:
            real.add(("eu5", "character", str(r[0])))
        for r in (eu5.get("events") or {}).get("rows") or []:
            real.add(("eu5", "event", str(r[0])))
        for k, rows in eu5["entries"].items():
            for r in rows:
                real.add(("eu5", k, str(r[0])))
        for k, rows in v3.items():
            for r in rows:
                real.add(("v3", k, str(r[0])))
        for k, rows in eu4.items():
            for r in rows:
                real.add(("eu4", k, str(r[0])))

        missing = [k for k in aliases.CURATED_ALIASES if k not in real]
        self.assertEqual(missing, [], f"Curated aliases bound to non-existent IDs: {missing}")

        # Verify built search/en.json and search/zh.json expose key aliases
        en_search = json.loads((DATA_DIR / "search" / "en.json").read_text(encoding="utf-8"))
        zh_search = json.loads((DATA_DIR / "search" / "zh.json").read_text(encoding="utf-8"))

        def index_search(doc):
            games, kinds = doc["games"], doc["kinds"]
            out = {}
            for r in doc["rows"]:
                out[(games[r[0]], kinds[r[1]], str(r[2]))] = r
            return out

        en_map = index_search(en_search)
        zh_map = index_search(zh_search)

        self.assertIn("Charlemagne", en_map[("ck3", "character", "6392")][5])
        self.assertIn("查理曼", zh_map[("ck3", "character", "6392")][5])
        self.assertIn("William the Conqueror", en_map[("ck3", "character", "140")][5])
        self.assertIn("征服者威廉", zh_map[("ck3", "character", "140")][5])
        self.assertIn("Saladin", en_map[("ck3", "character", "226000")][5])
        self.assertIn("萨拉丁", zh_map[("ck3", "character", "226000")][5])
        self.assertIn("Genghis Khan", en_map[("ck3", "character", "125501")][5])
        self.assertIn("成吉思汗", zh_map[("ck3", "character", "125501")][5])


if __name__ == "__main__":
    unittest.main()

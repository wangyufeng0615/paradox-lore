"""Automated parity and schema tests for build/community.py and the 30+ contributor Honor Wall."""
import json
import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "build"))

import community  # noqa: E402

FLAGSHIP_REPOS = [
    "ck3-descriptions-expanded",
    "ck3-historical-echoes",
    "eu4-province-descriptions",
    "eu5-character-descriptions",
    "eu5-descriptions-expanded",
    "eu5-location-descriptions",
    "eu5-more-historical-events",
    "v3-descriptions-expanded",
]

EM_DASH_RE = re.compile(r"——|—|--")


def parse_workshop_contributors(mods_root):
    """Parse unique contributor names and profile URLs from all 8 flagship Workshop descriptions."""
    found = {}
    for repo in FLAGSHIP_REPOS:
        for lang, marker in (("en", "[h2]Thanks[/h2]"), ("zh-CN", "[h2]致谢[/h2]")):
            path = os.path.join(mods_root, repo, "workshop", f"description.{lang}.txt")
            if not os.path.isfile(path):
                continue
            with open(path, encoding="utf-8") as fh:
                txt = fh.read()
            if marker not in txt:
                continue
            sec = txt.split(marker, 1)[1].split("[/list]", 1)[0]
            for line in sec.splitlines():
                line = line.strip()
                if not line.startswith("[*]"):
                    continue
                body = line[3:].strip()
                m = re.match(r"\[url=([^\]]+)\]([^\[]+)\[/url\]", body)
                if m:
                    url, raw_name = m.group(1).strip(), m.group(2).strip()
                else:
                    url = None
                    m2 = re.match(r"([^:：(（]+?)\s*(?:[（(][^）)]+[）)])?\s*[:：]", body)
                    raw_name = m2.group(1).strip() if m2 else body
                name = raw_name.lstrip("@").strip()
                rec = found.setdefault(name, {"urls": set(), "repos": set()})
                if url:
                    rec["urls"].add(url)
                rec["repos"].add(repo)
    return found


class CommunityWallParityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.records = community.build_records()
        cls.by_name = {c["name"]: c for c in cls.records}
        cls.by_id = {c["id"]: c for c in cls.records}

    def test_full_30_contributor_roster_and_unique_keys(self):
        self.assertGreaterEqual(len(self.records), 30)
        ids = [c["id"] for c in self.records]
        names = [c["name"] for c in self.records]
        self.assertEqual(len(ids), len(set(ids)), "Duplicate contributor IDs found")
        self.assertEqual(len(names), len(set(names)), "Duplicate contributor names found")

    def test_workshop_parity_across_all_8_flagship_mods(self):
        mods_root = community.MODS
        available = [r for r in FLAGSHIP_REPOS if os.path.isdir(os.path.join(mods_root, r, "workshop"))]
        if len(available) < len(FLAGSHIP_REPOS):
            self.skipTest(f"Only {len(available)}/8 sibling flagship mod repos present under {mods_root}")
        workshop = parse_workshop_contributors(mods_root)
        self.assertGreaterEqual(len(workshop), 30)
        missing = sorted(set(workshop) - set(self.by_name))
        self.assertEqual(missing, [], f"Contributors present in Workshop descriptions but missing from build/community.py: {missing}")

        for name, info in workshop.items():
            rec = self.by_name[name]
            for url in info["urls"]:
                self.assertEqual(rec["url"], url, f"Profile URL mismatch for {name}: expected {url}, got {rec['url']}")

    def test_four_previously_partial_entries_completed(self):
        # 1. 江澤にこ: EU5 Location + EU5 Descriptions Expanded
        niko_mods = {it["mod"] for it in self.by_name["江澤にこ"]["items"]}
        self.assertTrue({"location", "expanded"}.issubset(niko_mods))

        # 2. Tricolore Royal: includes NA cities feedback through v1.5.11 + character + ancient/later cities
        tri = self.by_name["Tricolore Royal"]
        tri_versions = {it["version"] for it in tri["items"]}
        self.assertIn("1.5.11", tri_versions)
        self.assertIn("1.0.8", tri_versions)

        # 3. Virgel: Warwickshire + Abertawe/Swansea (b_swansea / c_glamorgan)
        virgel_entries = {tuple(e) for it in self.by_name["Virgel"]["items"] for e in it["entries"]}
        self.assertIn(("county", "c_warwickshire"), virgel_entries)
        self.assertIn(("barony", "b_swansea"), virgel_entries)
        self.assertIn(("county", "c_glamorgan"), virgel_entries)

        # 4. 菅牧典: v1.15.0 Japanese figures + Abe split + Tachibana/Haji/Minamoto + v1.24.0 KCD Henry
        jian = self.by_name["菅牧典"]
        jian_versions = {it["version"] for it in jian["items"]}
        self.assertTrue({"1.15.0", "1.24.0"}.issubset(jian_versions))
        jian_entries = {tuple(e) for it in jian["items"] for e in it["entries"]}
        for expected in [
            ("dynasty", "japanese_abe"),
            ("dynasty", "japanese_abe_oshu"),
            ("dynasty", "japanese_tachibana"),
            ("dynasty", "japanese_haji"),
            ("dynasty", "japanese_minamoto_seiwa"),
            ("character", "easteregg_henry_of_skalitz"),
        ]:
            self.assertIn(expected, jian_entries)

    def test_profile_urls_and_avatars_are_valid(self):
        linked = [c for c in self.records if c["url"]]
        self.assertGreaterEqual(len(linked), 20, "Expected at least 20 verified contributor profile URLs")
        for c in linked:
            self.assertRegex(c["url"], r"^https://[^\s]+$", f"Invalid URL for {c['name']}: {c['url']}")

        avatar_count = 0
        for c in self.records:
            self.assertTrue(c["monogram"], f"Missing monogram for {c['name']}")
            av = c["avatar"]
            if av is None:
                continue
            avatar_count += 1
            self.assertRegex(av, r"^/avatars/community/[a-z0-9_-]+\.webp$")
            disk_path = os.path.join(ROOT, "web", "public", av.lstrip("/"))
            self.assertTrue(os.path.isfile(disk_path), f"Missing avatar asset on disk: {disk_path}")
            with open(disk_path, "rb") as fh:
                raw = fh.read()
            self.assertGreater(len(raw), 500, f"Avatar file unexpectedly tiny/blank: {disk_path} ({len(raw)} B)")
            self.assertEqual(raw[:4], b"RIFF", f"Avatar is not valid RIFF/WEBP: {disk_path}")
            self.assertEqual(raw[8:12], b"WEBP", f"Avatar is not valid WEBP: {disk_path}")
        self.assertGreaterEqual(avatar_count, 16)

    def test_zero_em_dashes_and_valid_items_schema(self):
        for c in self.records:
            self.assertTrue(c["items"], f"Contributor {c['name']} has no items")
            self.assertTrue(c["games"], f"Contributor {c['name']} has no games")
            for it in c["items"]:
                self.assertIn(it["game"], {"eu5", "eu4", "ck3", "v3"})
                self.assertTrue(it["mod_id"], f"Missing mod_id on {c['name']} item")
                for field in ("zh", "en"):
                    txt = it[field]
                    self.assertTrue(txt.strip(), f"Empty {field} text on {c['name']}")
                    self.assertIsNone(EM_DASH_RE.search(txt), f"Em-dash found in {c['name']} ({field}): {txt}")
                for pair in it["entries"]:
                    self.assertEqual(len(pair), 2)
                    self.assertIsInstance(pair[0], str)
                    self.assertIsInstance(pair[1], str)

    def test_eu4_wonders_and_backward_compatible_entry_credits(self):
        dglab = self.by_name["DGLAB-郊狼"]
        wonder_entries = [e for it in dglab["items"] for e in it["entries"] if e[0] == "wonder"]
        if os.path.isfile(community.EU4_WONDERS):
            self.assertEqual(len(wonder_entries), 139)
            self.assertIn(["wonder", "alhambra"], wonder_entries)

        # Verify build_data.load_credits compatibility on generated community.json
        json_path = os.path.join(ROOT, "web", "public", "data", "community.json")
        if not os.path.isfile(json_path):
            community.main()
        with open(json_path, encoding="utf-8") as fh:
            data = json.load(fh)
        self.assertEqual(len(data), len(self.records))

        def index_for(game):
            idx = {}
            for who in data:
                for it in who["items"]:
                    if it.get("game", "eu5") != game:
                        continue
                    for k, i in it["entries"]:
                        idx.setdefault((k, i), []).append(who["name"])
            return idx

        ck3_cr = index_for("ck3")
        self.assertIn("Virgel", ck3_cr.get(("county", "c_warwickshire"), []))
        self.assertIn("Virgel", ck3_cr.get(("county", "c_glamorgan"), []))
        self.assertIn("Virgel", ck3_cr.get(("barony", "b_swansea"), []))
        self.assertIn("菅牧典", ck3_cr.get(("character", "easteregg_henry_of_skalitz"), []))
        self.assertIn("抽象一点", ck3_cr.get(("character", "han_4057"), []))
        self.assertIn("pablomarti354", ck3_cr.get(("character", "70163"), []))
        self.assertIn("changrand", ck3_cr.get(("house", "house_bernhard_karling"), []))
        self.assertIn("韶华未歆", ck3_cr.get(("dynasty", "413"), []))
        self.assertIn("老马啊，老马", ck3_cr.get(("event", "ck3he_v120_a.0006"), []))

        v3_cr = index_for("v3")
        self.assertIn("Schimotzki", v3_cr.get(("company", "company_Chongqing"), []))
        self.assertIn("Schimotzki", v3_cr.get(("company", "company_Peugeot"), []))
        self.assertIn("Schimotzki", v3_cr.get(("state", "STATE_YUNNAN"), []))
        schi_total = sum(len(it["entries"]) for it in self.by_name["Schimotzki"]["items"])
        self.assertEqual(schi_total, 57)

        eu5_cr = index_for("eu5")
        self.assertIn("江澤にこ", eu5_cr.get(("location", "ligurian_sea_location_1"), []))
        self.assertIn("穿蕾丝的凯尔", eu5_cr.get(("country", "BYZ"), []))

    def test_build_pages_includes_community_in_sitemap(self):
        with open(os.path.join(ROOT, "build", "build_pages.py"), encoding="utf-8") as fh:
            pages_src = fh.read()
        self.assertIn('f"{SITE}/{lang}/community"', pages_src)


if __name__ == "__main__":
    unittest.main()

"""Regression tests for EU5 More Historical Events (3864936534) artwork resolution & plaques."""
import glob
import json
import os
import pathlib
import sys
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "public" / "data"
sys.path.insert(0, str(ROOT / "build"))

import build_eu5_events  # noqa: E402
import i18n  # noqa: E402


class Eu5EventsArtworkTests(unittest.TestCase):
    def test_artwork_filename_priority(self):
        self.assertEqual(build_eu5_events.artwork_filename(None), "")
        self.assertEqual(build_eu5_events.artwork_filename({}), "")
        self.assertEqual(
            build_eu5_events.artwork_filename({"dds_file": "constantinople_bosphorus.jpg"}),
            "constantinople_bosphorus.jpg",
        )
        self.assertEqual(
            build_eu5_events.artwork_filename({"jpg_file": "a.jpg", "dds_file": "b.dds"}),
            "a.jpg",
        )
        self.assertEqual(
            build_eu5_events.artwork_filename({"art_file": "top.webp", "jpg_file": "a.jpg", "dds_file": "b.dds"}),
            "top.webp",
        )

    def test_build_eu5_events_resolves_per_event_artwork_and_plaques(self):
        """Regression: dds_file must come from each event's own art_row, never the last manifest row."""
        with tempfile.TemporaryDirectory() as tmp:
            data_dir = pathlib.Path(tmp) / "data"
            (data_dir / "events").mkdir(parents=True)
            (data_dir / "artwork_credits_i18n").mkdir(parents=True)

            manifest = {
                "artworks": [
                    {
                        "event_id": "mhe_cities.1001",
                        "shared_event_ids": ["mhe_cities.1001"],
                        "dds_file": "constantinople_bosphorus.jpg",
                        "title": "View of Constantinople and the Bosphorus",
                        "artist": "Ivan Aivazovsky",
                        "year": "1856",
                        "source_url": "https://commons.wikimedia.org/wiki/File:Aivazovsky.jpg",
                    },
                    {
                        "event_id": "mhe_cities.1002",
                        "shared_event_ids": ["mhe_cities.1002"],
                        "dds_file": "rome_ancient_panini.jpg",
                        "title": "Gallery of Views of Ancient Rome",
                        "artist": "Giovanni Paolo Panini",
                        "year": "1758",
                        "source_url": "https://commons.wikimedia.org/wiki/File:Panini.jpg",
                    },
                    {
                        "event_id": "mhe_v110_sandbox.1045",
                        "shared_event_ids": ["mhe_v110_sandbox.1045"],
                        "dds_file": "v110s_1045_ambassador_coaches.jpg",
                        "title": "Royal State Coach Procession Entering Arras",
                        "artist": "Adam Frans van der Meulen",
                        "year": "c. 1668",
                        "source_url": "https://commons.wikimedia.org/wiki/File:Arras.jpg",
                    },
                ]
            }
            (data_dir / "artworks_manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

            zh_credits = {
                "constantinople_bosphorus.jpg": {
                    "title": "君士坦丁堡与博斯普鲁斯海峡全景",
                    "artist": "伊万·艾瓦佐夫斯基",
                    "year": "1856 年",
                },
                "rome_ancient_panini.jpg": {
                    "title": "古罗马景致画廊",
                    "artist": "乔瓦尼·保罗·帕尼尼",
                    "year": "1758 年",
                },
                "v110s_1045_ambassador_coaches.jpg": {
                    "title": "王室御驾仪仗进入阿拉斯",
                    "artist": "亚当·弗兰斯·范·德·默伦",
                    "year": "约 1668 年",
                },
            }
            fr_credits = {
                "constantinople_bosphorus.jpg": {
                    "title": "Vue de Constantinople et du Bosphore",
                    "artist": "Ivan Aïvazovski",
                    "year": "1856",
                },
                "rome_ancient_panini.jpg": {
                    "title": "Galerie de vues de la Rome antique",
                    "artist": "Giovanni Paolo Panini",
                    "year": "1758",
                },
                "v110s_1045_ambassador_coaches.jpg": {
                    "title": "Entrée royale à Arras",
                    "artist": "Adam Frans van der Meulen",
                    "year": "vers 1668",
                },
            }
            (data_dir / "artwork_credits_i18n" / "simp_chinese.json").write_text(
                json.dumps(zh_credits, ensure_ascii=False), encoding="utf-8"
            )
            (data_dir / "artwork_credits_i18n" / "french.json").write_text(
                json.dumps(fr_credits, ensure_ascii=False), encoding="utf-8"
            )

            events_doc = {
                "pillar": "A",
                "events": [
                    {
                        "numeric_id": 1001,
                        "title_en": "The Capture of Constantinople",
                        "title_zh": "君士坦丁堡易手",
                        "desc_en": "Constantinople falls.",
                        "desc_zh": "君士坦丁堡陷落。",
                        "historical_info_en": "1453 historical note.",
                        "historical_info_zh": "1453年史实注。",
                        "options": [{"key": "a", "name_en": "Enter the city", "name_zh": "进城", "historical_option": True}],
                        "trigger_spec": {},
                    },
                    {
                        "numeric_id": 1002,
                        "title_en": "The Eternal City",
                        "title_zh": "永恒之城",
                        "desc_en": "Rome endures.",
                        "desc_zh": "罗马屹立。",
                        "historical_info_en": "Rome note.",
                        "historical_info_zh": "罗马史实注。",
                        "options": [{"key": "a", "name_en": "Rebuild", "name_zh": "重修", "historical_option": True}],
                        "trigger_spec": {},
                    },
                    {
                        "pillar": "V1S",
                        "numeric_id": 1045,
                        "title_en": "Royal Procession",
                        "title_zh": "王室仪仗",
                        "desc_en": "Coaches arrive.",
                        "desc_zh": "仪仗入城。",
                        "historical_info_en": "Arras note.",
                        "historical_info_zh": "阿拉斯史实注。",
                        "options": [{"key": "a", "name_en": "Welcome", "name_zh": "迎驾", "historical_option": True}],
                        "trigger_spec": {},
                    },
                ],
            }
            (data_dir / "events" / "01_test.json").write_text(
                json.dumps(events_doc, ensure_ascii=False), encoding="utf-8"
            )

            stored = {}

            def fake_store(_meta_shards, _tx_data, game, kind, eid, meta, nm, texts, extra_by_lang=None):
                stored[eid] = {"meta": meta, "nm": nm, "texts": texts, "extra": extra_by_lang or {}}

            with mock.patch.object(build_eu5_events, "sync_event_artworks", return_value=3):
                tbl = build_eu5_events.build_eu5_events(
                    mhe_repo=tmp,
                    root_dir=tmp,
                    out_dir=tmp,
                    loc_map={},
                    resolve_loc_name=lambda _lm, _keys, _lang, fb: fb,
                    entry_names={},
                    eu5_ref=lambda _k, _id: None,
                    store_entry=fake_store,
                    meta_shards={},
                    tx_data={},
                )

        c1 = stored["mhe_cities.1001"]
        self.assertEqual(c1["meta"]["art"], "constantinople_bosphorus")
        c1_info = {row[0]: row for row in c1["meta"]["f"]}
        self.assertEqual(c1_info["artwork"][3], "君士坦丁堡与博斯普鲁斯海峡全景")
        self.assertEqual(c1_info["artist"][3], "伊万·艾瓦佐夫斯基")
        self.assertIn("君士坦丁堡与博斯普鲁斯海峡全景", c1["extra"]["zh"]["a"])
        self.assertIn("View of Constantinople and the Bosphorus", c1["extra"]["zh"]["a"])
        self.assertIn("Ivan Aivazovsky", c1["extra"]["zh"]["a"])
        self.assertNotIn("阿拉斯", c1["extra"]["zh"]["a"])
        self.assertNotIn("默伦", c1["extra"]["zh"]["a"])
        self.assertIn("Vue de Constantinople", c1["extra"]["fr"]["a"])
        self.assertNotIn("Arras", c1["extra"]["fr"]["a"])

        c2 = stored["mhe_cities.1002"]
        self.assertEqual(c2["meta"]["art"], "rome_ancient_panini")
        self.assertIn("古罗马景致画廊", c2["extra"]["zh"]["a"])
        self.assertNotIn("阿拉斯", c2["extra"]["zh"]["a"])

        s45 = stored["mhe_v110_sandbox.1045"]
        self.assertEqual(s45["meta"]["art"], "v110s_1045_ambassador_coaches")
        self.assertIn("王室御驾仪仗进入阿拉斯", s45["extra"]["zh"]["a"])

        rows_by_id = {r[0]: r for r in tbl["rows"]}
        self.assertEqual(rows_by_id["mhe_cities.1001"][12], "constantinople_bosphorus")
        self.assertEqual(rows_by_id["mhe_cities.1001"][9], "君士坦丁堡与博斯普鲁斯海峡全景")
        self.assertEqual(rows_by_id["mhe_cities.1002"][12], "rome_ancient_panini")
        self.assertEqual(rows_by_id["mhe_v110_sandbox.1045"][12], "v110s_1045_ambassador_coaches")

    def test_built_eu5_events_shards_have_distinct_artworks_and_matching_plaques(self):
        meta_dir = DATA / "m" / "eu5" / "event"
        art_dir = DATA / "art"
        if not meta_dir.is_dir():
            self.skipTest("EU5 event shards not built yet")

        metas = {}
        for fp in sorted(glob.glob(str(meta_dir / "*.json"))):
            with open(fp, encoding="utf-8") as fh:
                metas.update(json.load(fh))
        self.assertGreaterEqual(len(metas), 2518, f"Expected >=2,518 EU5 events, found {len(metas)}")

        stems = set()
        for key, meta in metas.items():
            stem = meta.get("art") or ""
            self.assertTrue(stem, f"Missing art stem on {key}")
            stems.add(stem)
            art_file = art_dir / f"{stem}.webp"
            self.assertTrue(art_file.is_file() and art_file.stat().st_size > 1000, f"Missing WebP: {art_file}")

        self.assertGreaterEqual(
            len(stems),
            2000,
            f"Expected >=2,000 distinct EU5 event artwork stems, found only {len(stems)}",
        )

        # Spot-check distinct known events against their expected artworks
        expected_stems = {
            "event:mhe_cities.1001": "constantinople_bosphorus",
            "event:mhe_cities.1002": "rome_ancient_panini",
            "event:mhe_figures.1116": "xf_1116_delacroix_liberty",
            "event:mhe_v110_sandbox.1045": "v110s_1045_ambassador_coaches",
        }
        for key, expected in expected_stems.items():
            self.assertEqual(metas[key]["art"], expected, f"Wrong art stem on {key}")

        # Verify mhe_cities.1001 infobox & non-EN plaques match Constantinople (no leaked Arras caption)
        c1_info = {row[0]: row for row in metas["event:mhe_cities.1001"]["f"]}
        self.assertIn("君士坦丁堡", c1_info["artwork"][3])
        self.assertIn("艾瓦佐夫斯基", c1_info["artist"][3])
        self.assertNotIn("阿拉斯", c1_info["artwork"][3])
        self.assertNotIn("默伦", c1_info["artist"][3])

        for lang in ("en", "zh", "fr", "ja"):
            tx_dir = DATA / "tx" / "eu5" / lang / "event"
            txs = {}
            for fp in sorted(glob.glob(str(tx_dir / "*.json"))):
                with open(fp, encoding="utf-8") as fh:
                    txs.update(json.load(fh))
            self.assertEqual(len(txs), len(metas), f"EU5 event tx count mismatch for {lang}")
            c1_plaque = (txs["event:mhe_cities.1001"][2] or {}).get("a") or ""
            self.assertIn("View of Constantinople and the Bosphorus", c1_plaque, f"{lang} plaque: {c1_plaque}")
            self.assertIn("Ivan Aivazovsky", c1_plaque, f"{lang} plaque: {c1_plaque}")
            self.assertNotIn("Arras", c1_plaque, f"Leaked Arras in {lang} plaque: {c1_plaque}")
            self.assertNotIn("Meulen", c1_plaque, f"Leaked Meulen in {lang} plaque: {c1_plaque}")
            if lang == "zh":
                self.assertIn("君士坦丁堡", c1_plaque)
                self.assertIn("伊万·艾瓦佐夫斯基", c1_plaque)
                self.assertNotIn("阿拉斯", c1_plaque)
                self.assertNotIn("默伦", c1_plaque)

            f1116_plaque = (txs["event:mhe_figures.1116"][2] or {}).get("a") or ""
            self.assertIn("Liberty Leading the People", f1116_plaque, f"{lang} plaque: {f1116_plaque}")
            self.assertNotIn("Arras", f1116_plaque, f"Leaked Arras in {lang} plaque: {f1116_plaque}")

        tbl_path = DATA / "tbl" / "eu5" / "event.json"
        if tbl_path.is_file():
            tbl = json.loads(tbl_path.read_text(encoding="utf-8"))
            rows = tbl.get("rows") or []
            self.assertEqual(len(rows), len(metas))
            self.assertGreaterEqual(len({r[12] for r in rows}), 2000)
            by_id = {r[0]: r for r in rows}
            self.assertEqual(by_id["mhe_cities.1001"][12], "constantinople_bosphorus")
            self.assertNotIn("阿拉斯", by_id["mhe_cities.1001"][9])
            self.assertEqual(by_id["mhe_figures.1116"][12], "xf_1116_delacroix_liberty")


if __name__ == "__main__":
    unittest.main()

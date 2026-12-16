import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MOD_ROOT = ROOT.parent
sys.path.insert(0, str(ROOT / "build"))
sys.path.insert(0, str(ROOT / "scripts"))

import apply_contribution as app  # noqa: E402
import i18n  # noqa: E402
import validate_contribution_pr as validator  # noqa: E402


class CategoryCompletenessTests(unittest.TestCase):
    def test_ck3_hegemony_registered_and_localized_all_11_langs(self):
        self.assertIn("hegemony", i18n.GAMES["ck3"]["kinds"])
        self.assertEqual(i18n.GAMES["ck3"]["kinds"][0], "hegemony")
        self.assertIn("hegemony", i18n.MODS["3846107142"]["kinds"])
        self.assertIn("hegemony", i18n.CK3_TITLE_KINDS)
        self.assertIn("hegemony", i18n.CK3_TITLE_RANKS)

        labels = i18n.KIND_LABELS["hegemony"]
        for lang in i18n.LANG_CODES:
            self.assertTrue(labels.get(lang), f"Missing hegemony label for {lang}")
        self.assertEqual(labels["en"], "Hegemonies")
        self.assertEqual(labels["zh"], "霸权")

    def test_every_registered_kind_has_all_11_language_labels(self):
        for game, cfg in i18n.GAMES.items():
            for kind in cfg["kinds"]:
                self.assertIn(kind, i18n.KIND_LABELS, f"Missing KIND_LABELS for {game}/{kind}")
                for lang in i18n.LANG_CODES:
                    self.assertTrue(
                        i18n.KIND_LABELS[kind].get(lang),
                        f"Missing {lang} label for {game}/{kind}",
                    )

    def test_resolve_game_kinds_auto_includes_future_upstream_kind(self):
        ordered, unregistered = i18n.resolve_game_kinds(
            "ck3", {"county", "hegemony", "future_tier", "titular_hegemony"}
        )
        self.assertEqual(ordered, ["hegemony", "county", "future_tier", "titular_hegemony"])
        self.assertEqual(unregistered, ["future_tier", "titular_hegemony"])
        self.assertEqual(i18n.kind_label("future_tier", "en"), "Future Tier")

    def test_python_and_js_kinds_and_labels_stay_in_sync(self):
        script = (
            "import { GAMES, KINDS } from './web/src/shared.js';"
            "console.log(JSON.stringify({ games: Object.fromEntries(Object.entries(GAMES).map(([g, v]) => [g, v.kinds])), kinds: KINDS }));"
        )
        res = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        js_data = json.loads(res.stdout)
        py_games = {g: cfg["kinds"] for g, cfg in i18n.GAMES.items()}
        self.assertEqual(js_data["games"], py_games)
        self.assertEqual(js_data["kinds"], i18n.KIND_LABELS)

    def test_contribution_validator_and_apply_helper_support_ck3_hegemony(self):
        self.assertEqual(
            validator.VALID_KINDS,
            {g: set(cfg["kinds"]) for g, cfg in i18n.GAMES.items()},
        )
        payload = {
            "schema_version": 1,
            "id": "22222222-3333-4444-5555-666666666666",
            "created_at": "2026-12-16T10:30:00Z",
            "entry": {
                "game": "ck3",
                "kind": "hegemony",
                "entry_id": "h_china",
                "lang": "zh",
                "entry_name": "中华",
                "mod_id": "3846107142",
                "mod_repo": "ck3-descriptions-expanded",
                "mod_version": "1.12.0",
                "wiki_url": "https://lore.wangyufeng.org/zh/ck3/hegemony/h_china",
            },
            "change": {
                "category": "improvement",
                "original_text": "中华政治文明由黄河、长江流域的区域社会交融而成。",
                "suggested_text": "中华政治文明由黄河与长江流域的多元区域社会交融发展而成。",
                "reason": "润色首句表述",
                "sources": ["https://en.wikipedia.org/wiki/History_of_China"],
            },
            "credit": {
                "consent": False,
                "display_name": "",
                "platform": "anonymous",
                "profile_url": "",
            },
            "meta": {"submitted_via": "lore.wangyufeng.org"},
        }
        with tempfile.TemporaryDirectory() as td:
            p = pathlib.Path(td) / "contributions/entries/ck3/hegemony/h_china--zh--test.json"
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            errs, data = validator.validate_one(p)
            self.assertEqual(errs, [])
            self.assertEqual(data["entry"]["kind"], "hegemony")

        if (MOD_ROOT / "ck3-descriptions-expanded").is_dir():
            src = app.locate_mod_source("ck3-descriptions-expanded", "ck3", "hegemony", "h_china")
            self.assertIsNotNone(src)
            self.assertTrue(src.is_file())

    def test_upstream_mod_exports_have_no_unregistered_kinds(self):
        checks = [
            ("ck3", MOD_ROOT / "ck3-descriptions-expanded" / "data" / "entries.jsonl"),
            ("eu5", MOD_ROOT / "eu5-descriptions-expanded" / "data" / "entries.jsonl"),
            ("v3", MOD_ROOT / "v3-descriptions-expanded" / "data" / "entries.jsonl"),
        ]
        for game, path in checks:
            if not path.is_file():
                continue
            discovered = set()
            with path.open(encoding="utf-8") as fh:
                for line in fh:
                    if line.strip():
                        discovered.add(json.loads(line)["kind"])
            _, unregistered = i18n.resolve_game_kinds(game, discovered)
            self.assertEqual(
                unregistered,
                [],
                f"{game} upstream export has unregistered kinds: {unregistered}",
            )
            if game == "ck3":
                self.assertIn("hegemony", discovered)


if __name__ == "__main__":
    unittest.main()

import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import validate_contribution_pr as v  # noqa: E402
import apply_contribution as app  # noqa: E402


def sample_payload(**overrides):
    base = {
        "schema_version": 1,
        "id": "11111111-2222-3333-4444-555555555555",
        "created_at": "2026-12-15T09:30:00Z",
        "entry": {
            "game": "ck3",
            "kind": "county",
            "entry_id": "c_roma",
            "lang": "zh",
            "entry_name": "罗马",
            "mod_id": "3846107142",
            "mod_repo": "ck3-descriptions-expanded",
            "mod_version": "1.11.0",
            "wiki_url": "https://lore.wangyufeng.org/zh/ck3/county/c_roma",
        },
        "change": {
            "category": "correction",
            "original_text": "罗马位于台伯河畔，历史悠久。",
            "suggested_text": "罗马位于台伯河畔，自王政与共和时代起便是地中海世界的政治与宗教中心。",
            "reason": "补充共和时代背景",
            "sources": ["https://en.wikipedia.org/wiki/Rome"],
        },
        "credit": {
            "consent": True,
            "display_name": "Historian_A",
            "platform": "workshop",
            "profile_url": "https://steamcommunity.com/id/historian_a",
        },
        "meta": {"submitted_via": "lore.wangyufeng.org"},
    }
    for k, val in overrides.items():
        if isinstance(val, dict) and isinstance(base.get(k), dict):
            base[k] = {**base[k], **val}
        else:
            base[k] = val
    return base


class ValidateContributionTests(unittest.TestCase):
    def _write(self, td, rel, data):
        p = pathlib.Path(td) / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return p

    def test_valid_public_credit_generates_all_snippets(self):
        with tempfile.TemporaryDirectory() as td:
            p = self._write(td, "contributions/entries/ck3/county/c_roma--zh--test.json", sample_payload())
            errs, data = v.validate_one(p)
            self.assertEqual(errs, [])
            sn = v.make_credit_snippets(data)
            self.assertIn("[url=https://steamcommunity.com/id/historian_a]@Historian_A[/url]", sn["steam_zh"])
            self.assertIn("WORKSHOP", sn["community_py"])
            report = v.render_report([(p, errs, data)])
            self.assertIn(v.MARKER, report)
            self.assertIn("✅", report)
            self.assertIn("Ready-to-Use Credits", report)

    def test_valid_anonymous_credit(self):
        with tempfile.TemporaryDirectory() as td:
            p = self._write(
                td,
                "contributions/entries/ck3/county/c_roma--zh--anon.json",
                sample_payload(credit={"consent": False, "display_name": "", "platform": "anonymous", "profile_url": ""}),
            )
            errs, data = v.validate_one(p)
            self.assertEqual(errs, [])
            sn = v.make_credit_snippets(data)
            self.assertIn("Anonymous", sn["status"])
            self.assertIn("匿名", sn["steam_zh"])

    def test_rejects_missing_name_when_consent_true(self):
        with tempfile.TemporaryDirectory() as td:
            p = self._write(
                td,
                "contributions/entries/ck3/county/c_roma--zh--bad.json",
                sample_payload(credit={"consent": True, "display_name": "", "platform": "workshop", "profile_url": ""}),
            )
            errs, _ = v.validate_one(p)
            self.assertTrue(any("display_name" in e for e in errs))

    def test_rejects_bbcode_injection_and_bad_url(self):
        with tempfile.TemporaryDirectory() as td:
            p = self._write(
                td,
                "contributions/entries/ck3/county/c_roma--zh--inj.json",
                sample_payload(credit={"consent": True, "display_name": "[url=evil]x", "platform": "workshop", "profile_url": "javascript:alert(1)"}),
            )
            errs, _ = v.validate_one(p)
            self.assertTrue(any("forbidden" in e for e in errs))
            self.assertTrue(any("profile_url" in e for e in errs))

    def test_rejects_unchanged_text_and_path_mismatch(self):
        with tempfile.TemporaryDirectory() as td:
            p = self._write(
                td,
                "contributions/entries/eu5/location/c_roma--zh--mismatch.json",
                sample_payload(change={"suggested_text": "罗马位于台伯河畔，历史悠久。"}),
            )
            errs, _ = v.validate_one(p)
            self.assertTrue(any("identical" in e for e in errs))
            self.assertTrue(any("Path game" in e for e in errs))

    def test_apply_helper_locates_real_mod_sources(self):
        ck3 = app.locate_mod_source("ck3-descriptions-expanded", "ck3", "county", "c_aachen")
        self.assertIsNotNone(ck3)
        self.assertTrue(ck3.name == "c_aachen.yaml")
        eu5 = app.locate_mod_source("eu5-location-descriptions", "eu5", "location", "andujar")
        self.assertIsNotNone(eu5)
        self.assertTrue(eu5.name == "andujar.yaml")


    def test_safe_fence_prevents_backtick_escape(self):
        with tempfile.TemporaryDirectory() as td:
            p = self._write(
                td,
                "contributions/entries/ck3/county/c_roma--zh--fence.json",
                sample_payload(change={"suggested_text": "包含三反引号\n```\n![](https://evil.test)\n```\n的正文"}),
            )
            errs, data = v.validate_one(p)
            self.assertEqual(errs, [])
            report = v.render_report([(p, errs, data)])
            self.assertIn("````diff", report)

if __name__ == "__main__":
    unittest.main()

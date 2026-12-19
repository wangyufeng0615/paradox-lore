"""Tests for flat dist tag-isolated fallback in build/mod_sources.py."""
import json
import os
import pathlib
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "build"))
import mod_sources


class TestFlatDistFallback(unittest.TestCase):
    def test_uses_local_dist_when_version_matches(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo_root = pathlib.Path(tmp) / "ck3-descriptions-expanded"
            meta = repo_root / "dist" / "descriptions_expanded" / ".metadata"
            meta.mkdir(parents=True)
            (meta / "metadata.json").write_text(json.dumps({"version": "1.17.0"}), encoding="utf-8")
            with mock.patch.object(mod_sources, "MOD_ROOT", tmp), \
                 mock.patch.object(mod_sources, "latest_tag", return_value="v1.17.0"), \
                 mock.patch.object(mod_sources, "_build_flat_dist_from_tag") as m_build:
                out = mod_sources.dist_dir("ck3-descriptions-expanded")
            self.assertEqual(out, str(repo_root / "dist" / "descriptions_expanded"))
            m_build.assert_not_called()

    def test_falls_back_to_tag_build_when_local_dist_mismatches(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo_root = pathlib.Path(tmp) / "ck3-descriptions-expanded"
            meta = repo_root / "dist" / "descriptions_expanded" / ".metadata"
            meta.mkdir(parents=True)
            (meta / "metadata.json").write_text(json.dumps({"version": "1.17.1"}), encoding="utf-8")
            cache_dir = pathlib.Path(tmp) / "cache" / "ck3-descriptions-expanded-1.17.0"
            with mock.patch.object(mod_sources, "MOD_ROOT", tmp), \
                 mock.patch.object(mod_sources, "latest_tag", return_value="v1.17.0"), \
                 mock.patch.object(mod_sources, "_build_flat_dist_from_tag", return_value=str(cache_dir)) as m_build:
                out = mod_sources.dist_dir("ck3-descriptions-expanded")
            self.assertEqual(out, str(cache_dir))
            m_build.assert_called_once_with("ck3-descriptions-expanded", "v1.17.0", "1.17.0")

    def test_reuses_cached_tag_build_when_stamp_matches(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache_root = pathlib.Path(tmp) / "dist_cache"
            out_dir = cache_root / "ck3-descriptions-expanded-1.17.0"
            (out_dir / ".metadata").mkdir(parents=True)
            (out_dir / ".metadata" / "metadata.json").write_text(json.dumps({"version": "1.17.0"}), encoding="utf-8")
            (out_dir / ".tag").write_text("deadbeef", encoding="utf-8")
            with mock.patch.object(mod_sources, "DIST_CACHE", str(cache_root)), \
                 mock.patch.object(mod_sources, "_git", return_value="deadbeef\n"), \
                 mock.patch.object(mod_sources.subprocess, "run") as m_run:
                got = mod_sources._build_flat_dist_from_tag("ck3-descriptions-expanded", "v1.17.0", "1.17.0")
            self.assertEqual(got, str(out_dir))
            m_run.assert_not_called()


if __name__ == "__main__":
    unittest.main()

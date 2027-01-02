#!/usr/bin/env python3
"""Maintainer helper: inspect an accepted contribution JSON, locate the exact source file
in the corresponding local Mod repo, and print ready-to-use credit entries.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]


def _resolve_mod_root(root: pathlib.Path) -> pathlib.Path:
    cand = root.parent
    for _ in range(3):
        if (cand / "ck3-descriptions-expanded").is_dir() or (cand / "eu5-location-descriptions").is_dir():
            return cand
        if cand.parent == cand:
            break
        cand = cand.parent
    return root.parent


MOD_ROOT = _resolve_mod_root(ROOT)
sys.path.insert(0, str(ROOT / "scripts"))
import validate_contribution_pr as validator  # noqa: E402


def locate_mod_source(mod_repo: str, game: str, kind: str, entry_id: str) -> pathlib.Path | None:
    repo_dir = MOD_ROOT / mod_repo
    if not repo_dir.is_dir():
        return None
    if mod_repo == "eu5-location-descriptions":
        h = hashlib.md5(entry_id.encode("utf-8")).hexdigest()[:2]
        p = repo_dir / "content/entries" / h / f"{entry_id}.yaml"
        if p.is_file():
            return p
        hits = list((repo_dir / "content/entries").rglob(f"{entry_id}.yaml"))
        return hits[0] if hits else None
    if mod_repo == "eu4-province-descriptions":
        sub = "content/wonders" if kind == "wonder" else "content/entries"
        hits = list((repo_dir / sub).rglob(f"{entry_id}.yaml"))
        return hits[0] if hits else None
    if mod_repo == "eu5-character-descriptions":
        p = repo_dir / "out" / f"{entry_id}.yaml"
        return p if p.is_file() else None
    if mod_repo == "eu5-more-historical-events":
        ns = entry_id.split(".", 1)[0]
        for base in (repo_dir / "data", repo_dir / "events"):
            if base.is_dir():
                hits = list(base.rglob(f"*{ns}*"))
                if hits:
                    return hits[0]
        return None
    if mod_repo == "ck3-historical-echoes":
        ns = entry_id.split(".", 1)[0].removeprefix("ck3he_")
        ev_dir = repo_dir / "data" / "events"
        if ev_dir.is_dir():
            hits = sorted(ev_dir.glob(f"*{ns}*.jsonl"))
            if hits:
                return hits[0]
        return None
    # eu5-descriptions-expanded / ck3-descriptions-expanded / v3-descriptions-expanded
    p = repo_dir / "out" / kind / f"{entry_id}.yaml"
    return p if p.is_file() else None


def main() -> int:
    parser = argparse.ArgumentParser(description="Inspect contribution and prepare Mod sync + credits.")
    parser.add_argument("file", help="Path to contribution JSON file")
    parser.add_argument("--version", default="<next_version>", help="Target Mod release version for credits")
    args = parser.parse_args()

    path = pathlib.Path(args.file)
    errs, data = validator.validate_one(path)
    if errs or not data:
        print("Validation failed:", errs, file=sys.stderr)
        return 1

    e = data["entry"]
    c = data["change"]
    src_path = locate_mod_source(e.get("mod_repo", ""), e["game"], e["kind"], e["entry_id"])
    snippets = validator.make_credit_snippets(data)

    print(f"=== Contribution {data['id']} ===")
    print(f"Entry:      {e['game']}/{e['kind']}/{e['entry_id']} ({e.get('entry_name')}, lang={e['lang']})")
    print(f"Mod Repo:   {e.get('mod_repo')} (Steam {e.get('mod_id')})")
    print(f"Source File:{src_path if src_path else 'NOT FOUND LOCALLY'}")
    print("\n--- Diff ---")
    print(validator.render_diff(c.get("original_text", ""), c.get("suggested_text", "")))
    print("\n--- Credits (replace version) ---")
    print("Status:  ", snippets["status"])
    print("Steam ZH:", snippets["steam_zh"].replace("<版本号>", args.version))
    print("Steam EN:", snippets["steam_en"].replace("<version>", args.version))
    print("\nbuild/community.py snippet:")
    print(snippets["community_py"].replace("<version>", args.version))
    return 0


if __name__ == "__main__":
    sys.exit(main())

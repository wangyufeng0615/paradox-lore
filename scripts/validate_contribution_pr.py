#!/usr/bin/env python3
"""Validate lore edit contribution JSON files in PRs and render a review + credits report.

Zero third-party dependencies (Python 3.9+ stdlib only).
"""

from __future__ import annotations

import argparse
import difflib
import json
import pathlib
import re
import sys
import urllib.parse

MARKER = "<!-- paradox-lore-pr-ci -->"

VALID_LANGS = {"zh", "en", "fr", "de", "es", "pt", "pl", "ru", "tr", "ja", "ko"}
VALID_CATEGORIES = {"correction", "improvement", "translation", "bug", "other"}
VALID_PLATFORMS = {
    "workshop": {"zh": "创意工坊", "en": "Steam Workshop", "const": "WORKSHOP"},
    "bilibili": {"zh": "B 站", "en": "Bilibili", "const": "BILIBILI"},
    "reddit": {"zh": "Reddit", "en": "Reddit", "const": "REDDIT"},
    "github": {"zh": "GitHub", "en": "GitHub", "const": '{"zh": "GitHub", "en": "GitHub"}'},
    "wiki": {"zh": "Lore 百科", "en": "Lore Wiki", "const": '{"zh": "Lore 百科", "en": "Lore Wiki"}'},
    "other": {"zh": "社区玩家", "en": "Community", "const": '{"zh": "社区玩家", "en": "Community"}'},
}
VALID_KINDS = {
    "eu5": {
        "location", "character", "country", "dynasty", "culture", "culture_group",
        "language", "language_family", "religion", "religion_group",
        "religious_school", "religious_aspect", "god", "holy_site", "chivalric_order",
    },
    "eu4": {"province", "wonder"},
    "ck3": {
        "empire", "titular_empire", "kingdom", "titular_kingdom", "duchy", "titular_duchy",
        "county", "barony", "character", "dynasty", "house", "culture", "heritage",
        "language", "faith", "religion", "holy_site",
    },
    "v3": {
        "region", "state", "hub", "starting_country", "formable_country", "other_country",
        "character", "trait", "company", "good", "monument", "culture", "religion",
    },
}
MOD_KEY_BY_ID = {
    "3830305546": ("eu5", "location", "eu5-location-descriptions"),
    "3833397845": ("eu5", "character", "eu5-character-descriptions"),
    "3838927963": ("eu5", "expanded", "eu5-descriptions-expanded"),
    "3833082096": ("eu4", "eu4", "eu4-province-descriptions"),
    "3846107142": ("ck3", "ck3", "ck3-descriptions-expanded"),
    "3845677160": ("v3", "v3", "v3-descriptions-expanded"),
}
ID_RE = re.compile(r"^[A-Za-z0-9_.-]{1,120}$")
FORBIDDEN_TEXT_RE = re.compile(r"<\s*script\b|javascript:", re.I)
FORBIDDEN_NAME_RE = re.compile(r"[\r\n\x00-\x1f\[\]`]")


def is_valid_http_url(url: str) -> bool:
    if not isinstance(url, str) or not url or len(url) > 400:
        return False
    try:
        parsed = urllib.parse.urlparse(url)
    except ValueError:
        return False
    return parsed.scheme in ("http", "https") and bool(parsed.netloc) and " " not in url


def norm_text(s: str) -> str:
    return re.sub(r"[ \t]+\n", "\n", (s or "").replace("\r\n", "\n")).strip()


def validate_one(path: pathlib.Path) -> tuple[list[str], dict | None]:
    errors: list[str] = []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"`{path}`: invalid JSON ({exc})"], None

    if not isinstance(data, dict):
        return [f"`{path}`: root must be a JSON object"], None

    if data.get("schema_version") != 1:
        errors.append("`schema_version` must be `1`")

    entry = data.get("entry")
    change = data.get("change")
    credit = data.get("credit")

    if not isinstance(entry, dict):
        errors.append("Missing `entry` object")
        entry = {}
    if not isinstance(change, dict):
        errors.append("Missing `change` object")
        change = {}
    if not isinstance(credit, dict):
        errors.append("Missing `credit` object (required for attribution/anonymity verification)")
        credit = {}

    game = entry.get("game")
    kind = entry.get("kind")
    entry_id = entry.get("entry_id")
    lang = entry.get("lang")

    if game not in VALID_KINDS:
        errors.append(f"Invalid `entry.game`: {game!r}")
    elif kind not in VALID_KINDS[game]:
        errors.append(f"Invalid `entry.kind` for {game}: {kind!r}")

    if not isinstance(entry_id, str) or not ID_RE.match(entry_id):
        errors.append(f"Invalid `entry.entry_id`: {entry_id!r}")
    if lang not in VALID_LANGS:
        errors.append(f"Invalid `entry.lang`: {lang!r}")

    # Path consistency check when placed under contributions/entries/<game>/<kind>/
    parts = path.as_posix().split("/")
    if "contributions" in parts:
        idx = parts.index("contributions")
        rel_parts = parts[idx:]
        if len(rel_parts) >= 5 and rel_parts[1] == "entries":
            if rel_parts[2] != game:
                errors.append(f"Path game `{rel_parts[2]}` does not match `entry.game` `{game}`")
            if rel_parts[3] != kind:
                errors.append(f"Path kind `{rel_parts[3]}` does not match `entry.kind` `{kind}`")

    cat = change.get("category")
    if cat not in VALID_CATEGORIES:
        errors.append(f"Invalid `change.category`: {cat!r}")

    orig = change.get("original_text", "")
    sugg = change.get("suggested_text", "")
    if not isinstance(sugg, str) or len(sugg.strip()) < 5:
        errors.append("`change.suggested_text` must be at least 5 characters")
    elif len(sugg) > 6000:
        errors.append("`change.suggested_text` exceeds 6000 characters")
    elif FORBIDDEN_TEXT_RE.search(sugg):
        errors.append("`change.suggested_text` contains forbidden markup/protocol")
    elif isinstance(orig, str) and orig.strip() and norm_text(orig) == norm_text(sugg):
        errors.append("`change.suggested_text` is identical to `change.original_text`")

    sources = change.get("sources", [])
    if not isinstance(sources, list) or len(sources) > 5:
        errors.append("`change.sources` must be a list of at most 5 URLs")
    else:
        for u in sources:
            if not is_valid_http_url(u):
                errors.append(f"Invalid source URL: {u!r}")

    # Strict attribution / credit validation
    consent = credit.get("consent")
    if not isinstance(consent, bool):
        errors.append("`credit.consent` must be boolean (`true` for public credit, `false` for anonymous)")
    else:
        dname = credit.get("display_name", "")
        plat = credit.get("platform", "")
        purl = credit.get("profile_url", "")
        if consent:
            if not isinstance(dname, str) or not (1 <= len(dname.strip()) <= 80):
                errors.append("`credit.display_name` must be 1–80 chars when `credit.consent` is true")
            elif FORBIDDEN_NAME_RE.search(dname):
                errors.append("`credit.display_name` contains forbidden control characters or brackets")
            if plat not in VALID_PLATFORMS:
                errors.append(f"Invalid `credit.platform`: {plat!r}")
            if purl and not is_valid_http_url(purl):
                errors.append(f"Invalid `credit.profile_url`: {purl!r}")
        else:
            if dname or purl:
                errors.append("Anonymous contribution (`credit.consent=false`) must leave `display_name` and `profile_url` empty")

    return errors, data


def make_credit_snippets(data: dict) -> dict[str, str]:
    entry = data["entry"]
    change = data["change"]
    credit = data["credit"]
    game = entry["game"]
    kind = entry["kind"]
    eid = entry["entry_id"]
    ename = entry.get("entry_name") or eid
    mod_id = str(entry.get("mod_id") or "")
    _, mod_key, _ = MOD_KEY_BY_ID.get(mod_id, (game, game, entry.get("mod_repo") or ""))

    if not credit.get("consent"):
        return {
            "status": "Anonymous (`credit.consent = false`, do NOT publish contributor name or profile URL)",
            "community_py": "# Anonymous contribution — no public credit entry required.",
            "steam_zh": "(匿名贡献，无需列入工坊公开致谢)",
            "steam_en": "(Anonymous contribution — omit from public Workshop credits)",
            "wiki_preview": "_Anonymous contributor_",
        }

    name = credit["display_name"].strip()
    plat_key = credit["platform"]
    plat = VALID_PLATFORMS[plat_key]
    url = credit.get("profile_url", "").strip()
    reason = (change.get("reason") or "").strip().replace("\n", " ")
    summary_zh = reason[:90] if reason else f"修订「{ename}」词条内容"
    summary_en = reason[:110] if reason else f"improved the description for {ename}"

    if url:
        steam_zh = f"[url={url}]@{name}[/url]（{plat['zh']}）：{summary_zh}（<版本号>）"
        steam_en = f"[url={url}]@{name}[/url] ({plat['en']}): {summary_en} (<version>)"
        wiki_preview = f"**[{name}]({url})** (`<version>`): {summary_zh}"
    else:
        steam_zh = f"@{name}（{plat['zh']}）：{summary_zh}（<版本号>）"
        steam_en = f"@{name} ({plat['en']}): {summary_en} (<version>)"
        wiki_preview = f"**{name}** (`<version>`): {summary_zh}"

    game_field = f'"game": "{game}", ' if game != "eu5" else ""
    url_literal = json.dumps(url, ensure_ascii=False) if url else "None"
    community_py = (
        f'{{"name": {json.dumps(name, ensure_ascii=False)}, "url": {url_literal}, "platform": {plat["const"]}, "items": [\n'
        f'    {{{game_field}"mod": {json.dumps(mod_key)}, "version": "<version>",\n'
        f'     "zh": {json.dumps(summary_zh, ensure_ascii=False)},\n'
        f'     "en": {json.dumps(summary_en, ensure_ascii=False)},\n'
        f'     "entries": [[{json.dumps(kind)}, {json.dumps(eid)}]]}},\n'
        f']}},'
    )
    return {
        "status": f"Public credit approved (`{name}` · {plat['en']} / {plat['zh']})",
        "community_py": community_py,
        "steam_zh": steam_zh,
        "steam_en": steam_en,
        "wiki_preview": wiki_preview,
    }


def safe_fence(text: str) -> str:
    runs = re.findall(r"`+", text or "")
    max_run = max((len(r) for r in runs), default=2)
    return "`" * max(3, max_run + 1)


def render_diff(orig: str, sugg: str) -> str:
    a = norm_text(orig).splitlines()
    b = norm_text(sugg).splitlines()
    diff = list(difflib.unified_diff(a, b, fromfile="current", tofile="proposed", lineterm="", n=2))
    return "\n".join(diff[:120]) if diff else "(no diff available)"


def render_report(results: list[tuple[pathlib.Path, list[str], dict | None]]) -> str:
    all_ok = all(not errs for _, errs, _ in results)
    lines = [
        MARKER,
        f"## {'✅' if all_ok else '❌'} Lore Contribution PR Check & Credits Summary",
        "",
    ]
    if not results:
        lines.append("No contribution JSON files found in this PR.")
        return "\n".join(lines)

    for path, errs, data in results:
        lines.append(f"### File: `{path.as_posix()}`")
        if errs:
            lines.append("**Validation failed:**")
            for e in errs:
                lines.append(f"- {e}")
            lines.append("")
            continue

        assert data is not None
        e = data["entry"]
        c = data["change"]
        snippets = make_credit_snippets(data)
        diff_body = render_diff(c.get("original_text", ""), c.get("suggested_text", ""))
        diff_fence = safe_fence(diff_body)
        lines.extend([
            f"- **Entry**: `{e['game']}` / `{e['kind']}/{e['entry_id']}` ({e.get('entry_name', '')}, lang `{e['lang']}`)",
            f"- **Target Mod Repo**: `{e.get('mod_repo') or 'n/a'}` (Steam `{e.get('mod_id') or 'n/a'}` · base `v{e.get('mod_version') or '?'}`)",
            f"- **Wiki URL**: {e.get('wiki_url') or 'n/a'}",
            f"- **Credit Status**: {snippets['status']}",
            "",
            "<details><summary>Unified Diff Preview</summary>",
            "",
            f"{diff_fence}diff",
            diff_body,
            diff_fence,
            "</details>",
            "",
            "#### Ready-to-Use Credits (致谢成品预览)",
            f"- **Wiki Entry Preview**: {snippets['wiki_preview']}",
            f"- **Steam Workshop (中文)**: `{snippets['steam_zh']}`",
            f"- **Steam Workshop (EN)**: `{snippets['steam_en']}`",
            "",
            "<details><summary><code>build/community.py</code> snippet</summary>",
            "",
            "```python",
            snippets["community_py"],
            "```",
            "</details>",
            "",
            "#### Maintainer Release Checklist",
            f"- [ ] Verify historical accuracy and wording (`python3 scripts/apply_contribution.py {path.as_posix()} --version <next_ver>`)",
            f"- [ ] Sync accepted text into `{e.get('mod_repo') or 'target mod repo'}` and re-translate other official languages if needed",
            "- [ ] Add contributor credit to `build/community.py` and Steam Workshop descriptions (if `credit.consent = true`)",
            "",
        ])

    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate lore edit contribution PR files.")
    parser.add_argument("files", nargs="*", help="Contribution JSON files to validate.")
    parser.add_argument("--from-stdin-nul", action="store_true", help="Read NUL-delimited file paths from stdin (injection-safe for git diff -z).")
    parser.add_argument("--report-out", help="Write Markdown PR comment report to this path.")
    args = parser.parse_args(argv)

    raw_files = list(args.files)
    if args.from_stdin_nul:
        raw_bytes = sys.stdin.buffer.read()
        for item in raw_bytes.split(b"\x00"):
            if item:
                raw_files.append(item.decode("utf-8", errors="surrogateescape"))

    paths = [pathlib.Path(f) for f in raw_files if f.endswith(".json") and pathlib.Path(f).is_file()]
    results = [(p, *validate_one(p)) for p in paths]
    report = render_report(results)

    if args.report_out:
        pathlib.Path(args.report_out).write_text(report, encoding="utf-8")
    else:
        print(report)

    has_err = any(errs for _, errs, _ in results)
    return 1 if has_err else 0


if __name__ == "__main__":
    sys.exit(main())

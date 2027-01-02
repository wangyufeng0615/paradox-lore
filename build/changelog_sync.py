"""把各 Mod 仓库新出的发布标签自动补进 changelog/entries.json。

标题与简介取自该仓库工坊页「更新历史」里的对应行（`[*]1.4.2: …` / `[*]1.4.0–1.4.1：…`），
中英各一份；找不到时退回发布提交的标题（`Release v1.8.0: …`）。已有条目不动，手写的标题优先。

用法：uv run python build/changelog_sync.py [--dry-run]
"""
import argparse
import glob
import json
import os
import re
import subprocess

import mod_sources
from i18n import MODS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD_ROOT = mod_sources.MOD_ROOT
ENTRIES = os.path.join(ROOT, "changelog", "entries.json")
ID_PREFIX = {
    "eu5-location-descriptions": "tiles", "eu5-character-descriptions": "characters",
    "eu5-descriptions-expanded": "expanded", "eu5-more-historical-events": "events", "eu4-province-descriptions": "eu4",
    "ck3-descriptions-expanded": "ck3", "ck3-historical-echoes": "ck3-events", "v3-descriptions-expanded": "v3",
    "ck3-historical-relationships-fix": "ck3-fixes", "eu5-historical-relationships-fix": "eu5-fixes",
}
# 工坊更新历史所在文件（按优先级）
SOURCES = ["workshop/changenotes.{l}.txt", "workshop/description.{l}.txt", "tools/workshop.py", "tools/workshop_release.py"]
LINE_RE = re.compile(r"\[\*\]\s*(\d+\.\d+\.\d+)(?:\s*[–-]\s*(\d+\.\d+\.\d+))?\s*[:：]\s*(.+?)(?:\\n|'|\"|$)")
PLAIN_RE = re.compile(r"^(\d+\.\d+\.\d+)\s*[:：]\s*(.+)$")

# Clause-level verb starters where splitting ", <verb>" or " and <verb>" ends a complete clause.
_EN_CLAUSE_VERBS = (
    "added|fixed|removed|rewrote|updated|improved|corrected|cleaned|restored|polished|expanded|"
    "tightened|replaced|synced|aligned|refined|merged|resolved|split|mounted|completed|rebuilt|"
    "converted|migrated|applied|relocated|standardized|normalized|dropped|enabled|unlocked|"
    "shortened|widened|stopped|blocked|guarded|revised|covered|rescued|compressed|renamed|"
    "introduced|overhauled|turning|making|bringing|covering|reducing|rebuilding|rescuing|while|plus|"
    "including|also|thanks|special thanks"
)
_EN_CLAUSE_SPLIT_RE = re.compile(
    rf"(?:;\s+|(?<!\b[A-Z])(?<!\bc)(?<!\bv\d)\.\s+(?=[A-Z0-9])|\s+[—–]\s+|,\s+(?:and\s+)?(?=(?:{_EN_CLAUSE_VERBS})\b)|\s+and\s+(?=(?:{_EN_CLAUSE_VERBS})\b))",
    re.I,
)
_EN_LANG_BOILERPLATE_RE = re.compile(
    r"\s+(?:across|in)\s+all\s+\d+\s+(?:official\s+)?(?:game\s+)?languages\b",
    re.I,
)
_EN_DANGLING_END = frozenset({
    "a", "an", "the", "and", "or", "but", "nor", "for", "of", "in", "on", "at", "to", "with",
    "by", "from", "into", "onto", "across", "over", "under", "through", "between", "among",
    "instead", "including", "such", "as", "its", "their", "our", "his", "her", "this", "that",
    "these", "those", "several", "many", "various", "other", "new", "more", "most", "some",
    "all", "official", "historical", "early", "late", "major", "minor", "additional", "remaining",
    "crossover", "easter-egg", "us", "midwest", "california", "dynamic", "victorian-era",
    "empire", "timurids", "revised", "better", "immersive", "historic", "de'", "d'",
    "when", "where", "while", "which", "who", "whose", "if", "unless", "until", "before",
    "after", "because", "since", "although", "though",
})


def vkey(v):
    return tuple(int(x) for x in v.split("."))


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, check=True).stdout


def notes(repo_dir, lang):
    """{版本: 文本}，lang 为 en / zh。"""
    out = {}
    for pat in SOURCES:
        for path in sorted(glob.glob(os.path.join(repo_dir, pat.format(l="en" if lang == "en" else "zh-CN")))):
            text = open(path, encoding="utf-8").read()
            for line in text.splitlines():
                is_zh = bool(re.search(r"[一-鿿]", line))
                if path.endswith(".py") and is_zh != (lang == "zh"):
                    continue
                m = LINE_RE.search(line)
                if m:
                    lo, hi, body = m.group(1), m.group(2) or m.group(1), m.group(3).strip()
                    for v in (lo, hi):
                        out.setdefault(v, body)
                    out.setdefault(f"{lo}..{hi}", body)
                    continue
                m = PLAIN_RE.match(line.strip())
                if m and not path.endswith(".py"):
                    out.setdefault(m.group(1), m.group(2).strip())
    return out


def lookup(table, ver):
    if ver in table:
        return table[ver]
    for k, body in table.items():
        if ".." in k:
            lo, hi = k.split("..")
            if vkey(lo) <= vkey(ver) <= vkey(hi):
                return body
    return None


def _has_unclosed_comma_list(text: str) -> bool:
    if ", " not in text:
        return False
    tail = text.rsplit(", ", 1)[1]
    return not re.search(r"\b(?:and|or|&)\b", tail, re.I)


def title_of(body, lang):
    """从更新简介提取语义完整的简洁标题，不把名词短语或并列词组从中间腰斩。"""
    text = re.sub(r"\s+", " ", (body or "").strip())
    if not text:
        return ""
    if lang == "zh":
        text = re.sub(r"^(?:版本|Version|Release)\s*v?\d+(?:\.\d+)+\s*[:：]\s*", "", text, flags=re.I)
        first = re.split(r"[；;。（(]| [—–-] |[:：]\s*|，", text, maxsplit=1)[0].strip().rstrip(".。")
        if len(first) <= 28:
            return first
        return first[:26].rstrip("，、：的与和及") + "…"

    # English: strip redundant leading "Release vX.Y.Z:" / "Version X.Y.Z:"
    text = re.sub(r"^(?:Release\s+v?|Version\s+v?)\d+(?:\.\d+)+\s*[:：]\s*", "", text, flags=re.I)
    if text:
        text = text[0].upper() + text[1:]

    # Strip parenthetical asides so the headline stays concise and readable
    no_paren = re.sub(r"\s*\([^)]*\)", "", text).strip()
    no_paren = re.sub(r"\s+([,;:.!?])", r"\1", no_paren)

    # 1. Explicit exclamation headline ("Song & Jin Historical Character Catch-up Wave! Added...")
    m_bang = re.match(r"^([^!]{18,84})!(?:\s|$)", no_paren)
    if m_bang:
        return m_bang.group(1).strip()

    # 2. First complete sentence / semicolon / dash segment
    sent = re.split(
        r";\s+|(?<!\bv\d)(?<!\bc)(?<!\bU\.S)\.\s+(?=[A-Z0-9])|\s+[—–]\s+",
        no_paren,
        maxsplit=1,
    )[0].strip().rstrip(".")

    # 3. If a colon introduces an itemized list, keep the complete headline before it
    if ": " in sent:
        left, _ = sent.split(": ", 1)
        if len(left.strip()) >= 18:
            sent = left.strip()

    # 4. Split only on clause-level verb boundaries (never mid-noun-phrase like "crossover and literary")
    clause = _EN_CLAUSE_SPLIT_RE.split(sent, maxsplit=1)[0].strip().rstrip(",;:")

    # 5. Strip repetitive "across/in all N official languages" when the clause runs long
    if len(clause) > 76:
        slim = re.sub(r"\s{2,}", " ", _EN_LANG_BOILERPLATE_RE.sub("", clause)).strip().rstrip(",;:")
        if len(slim) >= 20:
            clause = slim

    # 6. Trim trailing subordinate/prepositional modifiers cleanly if still > 76 chars
    if len(clause) > 76:
        seps = (
            " so ", " whose ", " when ", " while ", " that ", " instead of ",
            " in an ", " in a ", " in Chinese", " in English", " for better ", " for greater ",
        )
        best = None
        for sep in seps:
            idx = clause.find(sep, 24)
            if 24 <= idx <= 82 and (best is None or idx < best):
                cand = clause[:idx].strip().rstrip(",;:")
                if cand.split()[-1].lower().strip(".,;:") not in _EN_DANGLING_END and not _has_unclosed_comma_list(cand):
                    best = idx
        if best is not None:
            clause = clause[:best].strip().rstrip(",;:")

    if len(clause) <= 92:
        return clause

    # 7. Still > 92 chars: trim at secondary prepositional/modifier boundary without cutting a list
    for sep in (" via ", " including ", " covering ", " across ", " with ", " plus ", " in ", " for "):
        idx = clause.find(sep, 24)
        if 24 <= idx <= 82:
            cand = clause[:idx].strip().rstrip(",;:")
            if cand.split()[-1].lower().strip(".,;:") not in _EN_DANGLING_END and not _has_unclosed_comma_list(cand):
                return cand

    # 8. Long "A and B" (no comma list): keep complete A
    if ", " not in clause and " and " in clause:
        idx = clause.rfind(" and ", 24, 84)
        if idx >= 24:
            cand = clause[:idx].strip()
            if cand.split()[-1].lower().strip(".,;:") not in _EN_DANGLING_END:
                return cand

    # 9. Very long comma enumeration: keep complete opening items + "and more"
    if ", " in clause:
        parts = [p.strip() for p in clause.split(", ") if p.strip()]
        acc = parts[0]
        for p in parts[1:]:
            if len(acc) + 2 + len(p) <= 72:
                acc = f"{acc}, {p}"
            else:
                break
        if acc.split()[-1].lower().strip(".,;:") not in _EN_DANGLING_END:
            return f"{acc}, and more" if ", " in acc else f"{acc} and more"

    # 10. Final graceful word-boundary fallback without dangling words
    words = clause[:84].rsplit(" ", 1)[0].split()
    while len(words) > 3 and words[-1].lower().strip(".,;:-") in _EN_DANGLING_END:
        words.pop()
    return " ".join(words).rstrip(",;:-")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    entries = json.load(open(ENTRIES, encoding="utf-8"))
    have = {(e["mod"], e["version"]) for e in entries}
    added = []
    for mid, mod in MODS.items():
        repo = mod["repo"]
        d = os.path.join(MOD_ROOT, repo)
        if not os.path.isdir(d):
            continue
        tags = sorted((t for t in git(d, "tag", "--list", "v[0-9]*").split() if re.fullmatch(r"v\d+\.\d+\.\d+", t)),
                      key=lambda t: vkey(t[1:]))
        if not tags:
            continue
        known = sorted((v for (m, v) in have if m == mid), key=vkey)
        en, zh = notes(d, "en"), notes(d, "zh")
        prev = f"v{known[-1]}" if known else None
        for tag in tags:
            ver = tag[1:]
            if known and vkey(ver) <= vkey(known[-1]):
                continue
            subject = git(d, "log", "-1", "--format=%s", tag).strip()
            fallback = re.sub(r"^(?:Release v[\d.]+|fix\([^)]+\)|feat\([^)]+\)):\s*", "", subject)
            fallback = fallback[:1].upper() + fallback[1:]
            ben = lookup(en, ver) or fallback
            bzh = lookup(zh, ver) or ben
            e = {
                "id": f"{ID_PREFIX[repo]}-{ver}", "version": ver,
                "date": git(d, "log", "-1", "--format=%cs", tag).strip(),
                "mod": mid, "repo": repo, "from": prev, "to": tag,
                "title": {"zh": title_of(bzh, "zh"), "en": title_of(ben, "en")},
                "summary": {"zh": bzh, "en": ben}, "auto": True,
            }
            added.append(e)
            prev = tag
    for e in added:
        print(f"[changelog] + {e['id']} ({e['date']}) {e['title']['en']} / {e['title']['zh']}")
    if added and not args.dry_run:
        entries = added[::-1] + entries
        with open(ENTRIES, "w", encoding="utf-8") as fh:
            json.dump(entries, fh, ensure_ascii=False, indent=1)
            fh.write("\n")
    if not added:
        print("[changelog] 没有新版本")


if __name__ == "__main__":
    main()

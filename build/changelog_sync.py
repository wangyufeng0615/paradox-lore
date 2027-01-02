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

from i18n import MODS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD_ROOT = os.path.dirname(ROOT)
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


def title_of(body, lang):
    """取第一个分句作标题，太长再按词截断。"""
    first = re.split(r"[；;。（(]| [—–-] |: |，|, | and ", body, maxsplit=1)[0].strip().rstrip(".。")
    limit = 24 if lang == "zh" else 64
    if len(first) <= limit:
        return first
    return (first[:limit].rsplit(" ", 1)[0] if lang == "en" else first[:limit]) + "…"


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
        tags = sorted((t for t in git(d, "tag", "--list", "v[0-9]*").split() if re.fullmatch(r"v\d+\.\d+\.\d+", t)),
                      key=lambda t: vkey(t[1:]))
        known = sorted((v for (m, v) in have if m == mid), key=vkey)
        if not known:
            continue
        en, zh = notes(d, "en"), notes(d, "zh")
        prev = f"v{known[-1]}"
        for tag in tags:
            ver = tag[1:]
            if vkey(ver) <= vkey(known[-1]):
                continue
            subject = git(d, "log", "-1", "--format=%s", tag).strip()
            fallback = re.sub(r"^Release v[\d.]+:\s*", "", subject)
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

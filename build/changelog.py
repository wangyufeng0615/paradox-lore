"""更新日志：为全部 10 款 P 社 Mod 生成逐版本正文对比 HTML 与总索引。

支持：
  - 历史 EU5 发布库缓存（build/cache/release/<repo> 与 steam-3838927963）
  - 全部 10 个本地单仓（~/personal/paradox-mods/<repo>）最新标签
"""
import difflib
import glob
import html
import json
import os
import re
import subprocess
from urllib.parse import quote

import yaml

import mod_sources
from build_eu5_events import PILLAR_NAMESPACE as EU5_EVENT_PILLARS
from i18n import GAMES, MODS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD_ROOT = mod_sources.MOD_ROOT
RELEASE = os.path.join(ROOT, "build", "cache", "release")
OUT = os.path.join(ROOT, "web", "public", "data", "changelog")
OFFICIAL = os.path.join(MOD_ROOT, "eu5-location-descriptions", "context", "official_texts.yaml")
EXPANDED_MONO = os.path.join(MOD_ROOT, "eu5-descriptions-expanded", "data", "entries.jsonl")
PAGE = 200

REPOS = {
    "eu5-location-descriptions": {"game": "eu5", "kind": "location", "files": ["data/descriptions/"], "en": "english", "zh": "simp_chinese"},
    "eu5-character-descriptions": {"game": "eu5", "kind": "character", "files": ["data/bios.jsonl"], "en": "en", "zh": "zh"},
    "eu5-descriptions-expanded": {"game": "eu5", "kind": None, "files": ["data/entries.jsonl"], "en": "en", "zh": "zh"},
    "eu5-more-historical-events": {"game": "eu5", "kind": "event", "files": ["data/events/"], "en": "en", "zh": "zh"},
    "eu4-province-descriptions": {"game": "eu4", "kind": "province", "files": ["data/entries.jsonl", "data/wonders.jsonl"], "en": "en", "zh": "zh"},
    "ck3-descriptions-expanded": {"game": "ck3", "kind": None, "files": ["data/entries.jsonl"], "en": "en", "zh": "zh"},
    "ck3-historical-echoes": {"game": "ck3", "kind": "event", "files": ["data/events/"], "en": "en", "zh": "zh"},
    "ck3-historical-relationships-fix": {"game": "ck3", "kind": "fix", "files": ["data/fixes/"], "en": "en", "zh": "zh"},
    "eu5-historical-relationships-fix": {"game": "eu5", "kind": "fix", "files": ["data/fixes/"], "en": "en", "zh": "zh"},
    "v3-descriptions-expanded": {"game": "v3", "kind": None, "files": ["data/entries.jsonl"], "en": "en", "zh": "zh"},
}
PREFIX = {"lde_ctry_": "country", "lde_cult_": "culture", "lde_dyn_": "dynasty"}
KEY_RENAMES = {"lde_ctry_KIM_b": "lde_ctry_KIM", "lde_ctry_VEN_b": "lde_ctry_VEN"}
YML_LINE = re.compile(r'^ ([^:\s]+):\d* "(.*)"\s*$')


def _git_has_ref(repo_dir, ref):
    if not os.path.isdir(repo_dir):
        return False
    r = subprocess.run(["git", "-C", repo_dir, "rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}"],
                       capture_output=True, text=True)
    return r.returncode == 0


def _repo_dir_for(repo, ref):
    # 优先从单仓找，找不到再查 build/cache/release/
    mono = os.path.join(MOD_ROOT, repo)
    if _git_has_ref(mono, ref):
        return mono
    legacy = os.path.join(RELEASE, repo)
    if _git_has_ref(legacy, ref):
        return legacy
    return None


def git(repo_dir, *args):
    return subprocess.run(["git", "-C", repo_dir, *args], capture_output=True, text=True, check=True).stdout


def unescape(v):
    return v.replace('\\n', "\n").replace('\\"', '"')


CK3_BRACKET_RE = re.compile(r"\[([A-Za-z_][A-Za-z0-9_]*)\(\s*'([^']+)'\s*\)\.[A-Za-z0-9_]+\]")

EU5_BRACKET_RE = re.compile(r"\[([^\[\]]+)\]")


def _clean_eu5_event_text(raw, lang, names):
    if not raw:
        return ""
    s = re.sub(r"#[A-Za-z0-9_]+\s*", "", str(raw)).replace("#!", "")

    def repl(m):
        tok = m.group(1).strip()
        for rx, kind in (
            (r"ShowCountryName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", "country"),
            (r"ShowLocationName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", "location"),
            (r"ShowCultureName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", "culture"),
            (r"ShowReligionName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", "religion"),
        ):
            mm = re.match(rx, tok)
            if mm:
                eid = mm.group(1)
                nm = (names or {}).get(("eu5", kind, eid))
                if nm and (nm.get(lang) or nm.get("en")):
                    return nm.get(lang) or nm.get("en")
                return eid.replace("_", " ").title()
        if "GetCountry" in tok:
            return "本国" if lang == "zh" else "our realm"
        if "GetCapital" in tok:
            return "京师" if lang == "zh" else "the capital"
        if "GetRuler" in tok or "character" in tok:
            return "君主" if lang == "zh" else "the ruler"
        return ""

    return re.sub(r" {2,}", " ", EU5_BRACKET_RE.sub(repl, s)).strip()


def _clean_ck3_event_text(raw, lang, names):
    if not raw:
        return ""
    s = re.sub(r"#[A-Za-z0-9_]+\s*", "", raw).replace("#!", "")
    def repl(m):
        key = m.group(2)
        for k in ("hegemony", "empire", "titular_empire", "kingdom", "titular_kingdom", "duchy", "titular_duchy", "county", "barony", "culture", "heritage", "language", "holy_site"):
            nm = names.get(("ck3", k, key))
            if nm and nm.get(lang):
                return nm[lang]
        return re.sub(r"^(?:[hbdkce]_|heritage_|language_|faith_|religion_)", "", key).replace("_", " ").title()
    return re.sub(r" {2,}", " ", CK3_BRACKET_RE.sub(repl, s)).strip()

def snapshot(repo, ref, names=None):
    """{(kind, id): {"en": text, "zh": text}}"""
    rows = {}
    if repo.startswith("steam-"):
        desc_kind = {r["id"]: r["kind"] for r in map(json.loads, open(EXPANDED_MONO, encoding="utf-8")) if r["kind"] not in PREFIX.values()}
        for lang, game in (("en", "english"), ("zh", "simp_chinese")):
            for f in glob.glob(f"{RELEASE}/{repo}/{ref}/in_game/localization/{game}/**/*_l_{game}.yml", recursive=True):
                for line in open(f, encoding="utf-8-sig"):
                    m = YML_LINE.match(line)
                    if not m:
                        continue
                    key = KEY_RENAMES.get(m.group(1), m.group(1))
                    kind = next((k for p, k in PREFIX.items() if key.startswith(p)), None)
                    if kind:
                        eid = key[len(next(p for p in PREFIX if key.startswith(p))):]
                    elif key.endswith("_desc") and key[:-5] in desc_kind:
                        eid = key[:-5]
                        kind = desc_kind[eid]
                    else:
                        continue
                    rows.setdefault((kind, eid), {"en": "", "zh": ""})[lang] = unescape(m.group(2))
        return rows

    rdir = _repo_dir_for(repo, ref)
    if not rdir:
        return rows
    cfg = REPOS.get(repo)
    if not cfg:
        return rows
    if repo == "eu5-more-historical-events":
        for fspec in cfg["files"]:
            paths = [p for p in git(rdir, "ls-tree", "-r", "--name-only", ref, fspec).split() if p.endswith(".json")]
            for fp in paths:
                doc = json.loads(git(rdir, "show", f"{ref}:{fp}"))
                file_pillar = doc.get("pillar")
                for ev in doc.get("events") or []:
                    pillar = ev.get("pillar") or file_pillar
                    ns = EU5_EVENT_PILLARS.get(pillar)
                    if not ns or ev.get("numeric_id") is None:
                        continue
                    eid = f"{ns}.{ev['numeric_id']}"
                    en_parts = [(ev.get("desc_en") or "").strip(), (ev.get("historical_info_en") or "").strip()]
                    zh_parts = [(ev.get("desc_zh") or "").strip(), (ev.get("historical_info_zh") or "").strip()]
                    for opt in ev.get("options") or []:
                        if opt.get("tooltip_en"):
                            en_parts.append(str(opt["tooltip_en"]).strip())
                        if opt.get("tooltip_zh"):
                            zh_parts.append(str(opt["tooltip_zh"]).strip())
                    en_raw = "\n\n".join(x for x in en_parts if x)
                    zh_raw = "\n\n".join(x for x in zh_parts if x)
                    rows[("event", eid)] = {
                        "en": _clean_eu5_event_text(en_raw, "en", names or {}),
                        "zh": _clean_eu5_event_text(zh_raw, "zh", names or {}),
                    }
        return rows
    if cfg.get("kind") == "fix":
        for fspec in cfg["files"]:
            paths = [p for p in git(rdir, "ls-tree", "-r", "--name-only", ref, fspec).split() if p.endswith((".yaml", ".yml"))]
            for fp in paths:
                doc = yaml.safe_load(git(rdir, "show", f"{ref}:{fp}"))
                items = doc.get("fixes", []) if isinstance(doc, dict) else (doc if isinstance(doc, list) else [])
                for it in items:
                    if not isinstance(it, dict) or not it.get("id"):
                        continue
                    fid = str(it["id"])
                    note = str(it.get("note") or it.get("summary") or "").strip()
                    rows[("fix", fid)] = {"en": note, "zh": note}
        return rows
    for fspec in cfg["files"]:
        paths = [p for p in git(rdir, "ls-tree", "-r", "--name-only", ref, fspec).split() if p.endswith(".jsonl") and not os.path.basename(p).startswith("probe")]
        for p in paths:
            for line in git(rdir, "show", f"{ref}:{p}").splitlines():
                if not line.strip():
                    continue
                d = json.loads(line)
                if repo == "ck3-historical-echoes":
                    kind, eid = "event", str(d["id"])
                    desc = d.get("desc") or {}
                    hist = d.get("historical_info") or {}
                    en_raw = "\n\n".join(x for x in (desc.get("en") or "", hist.get("en") or "") if x)
                    zh_raw = "\n\n".join(x for x in (desc.get("zh") or "", hist.get("zh") or "") if x)
                    rows[(kind, eid)] = {
                        "en": _clean_ck3_event_text(en_raw, "en", names or {}),
                        "zh": _clean_ck3_event_text(zh_raw, "zh", names or {}),
                    }
                elif p.endswith("wonders.jsonl"):
                    kind, eid = "wonder", str(d.get("key") or d.get("id"))
                    rows[(kind, eid)] = {"en": d.get(cfg["en"]) or "", "zh": d.get(cfg["zh"]) or ""}
                else:
                    kind = cfg["kind"] or d.get("kind")
                    eid = str(d["id"])
                    rows[(kind, eid)] = {"en": d.get(cfg["en"]) or "", "zh": d.get(cfg["zh"]) or ""}
    return rows


def tokens(s, lang):
    return re.findall(r"\S+|\s+", s) if lang == "en" else list(s)


def inline(a, b, lang):
    A, B = tokens(a, lang), tokens(b, lang)
    groups = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
        groups.append(["eq", A[i1:i2]] if op == "equal" else ["ch", A[i1:i2], B[j1:j2]])
    merged = []
    for k, g in enumerate(groups):
        if 0 < k < len(groups) - 1 and g[0] == "eq" and len(g[1]) < 6:
            g = ["ch", g[1], g[1]]
        if merged and merged[-1][0] == "ch" and g[0] == "ch":
            merged[-1] = ["ch", merged[-1][1] + g[1], merged[-1][2] + g[2]]
        else:
            merged.append(g)
    out = []
    for g in merged:
        if g[0] == "eq":
            out.append((0, "".join(g[1])))
        else:
            out += [(-1, "".join(g[1])), (1, "".join(g[2]))]
    return [x for x in out if x[1]]


def paragraphs(a, b, lang):
    split = lambda s: [p.strip() for p in re.split(r"\n\s*\n", s) if p.strip()]
    PA, PB = split(a), split(b)
    out = []
    has_diff = False
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, PA, PB, autojunk=False).get_opcodes():
        if op == "equal":
            for p in PB[j1:j2]:
                out.append([(0, p)])
            continue
        olds, news = PA[i1:i2], PB[j1:j2]
        for k in range(max(len(olds), len(news))):
            pa = olds[k] if k < len(olds) else None
            pb = news[k] if k < len(news) else None
            if pa is None:
                out.append([(1, pb)])
                has_diff = True
            elif pb is None:
                out.append([(-1, pa)])
                has_diff = True
            elif difflib.SequenceMatcher(None, tokens(pa, lang), tokens(pb, lang), autojunk=False).ratio() >= 0.5:
                segs = inline(pa, pb, lang)
                if any(t != 0 and x.strip() for t, x in segs):
                    out.append(segs)
                    has_diff = True
                else:
                    out.append([(0, pb)])
            else:
                if pa != pb:
                    out.append([(-1, pa), (1, pb)])
                    has_diff = True
                else:
                    out.append([(0, pa)])
    return out if has_diff else []


def render(paras):
    tag = {1: "ins", -1: "del"}
    return [
        "<p>" + "".join(
            html.escape(x, quote=False) if t == 0 else f"<{tag[t]}>{html.escape(x, quote=False)}</{tag[t]}>"
            for t, x in segs
        ) + "</p>"
        for segs in paras
    ]


def load_all_names():
    """{(game, kind, id): {"en": ..., "zh": ...}}"""
    out = {}
    data_dir = os.path.join(ROOT, "web", "public", "data")
    eu5 = json.load(open(os.path.join(data_dir, "index.json"), encoding="utf-8"))
    for r in eu5["locs"]:
        out[("eu5", "location", r[0])] = {"en": r[1], "zh": r[2]}
    for r in eu5["chars"]:
        out[("eu5", "character", r[0])] = {"en": r[1], "zh": r[2]}
    for k, rows in eu5["entries"].items():
        for r in rows:
            out[("eu5", k, r[0])] = {"en": r[1], "zh": r[2]}
    for r in (eu5.get("events") or {}).get("rows") or []:
        out[("eu5", "event", r[0])] = {"en": r[1], "zh": r[2]}
    for g, fn in (("eu4", "idx-eu4.json"), ("ck3", "idx-ck3.json"), ("v3", "idx-v3.json")):
        obj = json.load(open(os.path.join(data_dir, fn), encoding="utf-8"))
        for k, rows in obj.items():
            for r in rows:
                out[(g, k, r[0])] = {"en": r[1], "zh": r[2]}
    ck3_ev_path = os.path.join(data_dir, "idx-ck3-events.json")
    if os.path.exists(ck3_ev_path):
        obj = json.load(open(ck3_ev_path, encoding="utf-8"))
        for r in obj.get("rows") or []:
            out[("ck3", "event", r[0])] = {"en": r[1], "zh": r[2]}
    return out



def load_event_artworks():
    """{(game, "event", id): {"art": stem, "plaque": {"en": ..., "zh": ...}}}"""
    out = {}
    data_dir = os.path.join(ROOT, "web", "public", "data")
    art_dir = os.path.join(data_dir, "art")
    for game in ("ck3", "eu5"):
        m_dir = os.path.join(data_dir, "m", game, "event")
        if not os.path.isdir(m_dir):
            continue
        for fp in glob.glob(os.path.join(m_dir, "*.json")):
            shard = json.load(open(fp, encoding="utf-8"))
            for key, meta in shard.items():
                if not key.startswith("event:"):
                    continue
                stem = (meta.get("art") or "").strip()
                if not stem or not os.path.isfile(os.path.join(art_dir, f"{stem}.webp")):
                    continue
                eid = key.split(":", 1)[1]
                out[(game, "event", eid)] = {"art": stem, "plaque": {"en": "", "zh": ""}}
        for lang in ("en", "zh"):
            tx_dir = os.path.join(data_dir, "tx", game, lang, "event")
            if not os.path.isdir(tx_dir):
                continue
            for fp in glob.glob(os.path.join(tx_dir, "*.json")):
                shard = json.load(open(fp, encoding="utf-8"))
                for key, tx in shard.items():
                    if not key.startswith("event:") or not isinstance(tx, list) or len(tx) < 3:
                        continue
                    extra = tx[2]
                    if not isinstance(extra, dict):
                        continue
                    eid = key.split(":", 1)[1]
                    entry = out.get((game, "event", eid))
                    if entry and extra.get("a"):
                        entry["plaque"][lang] = str(extra["a"]).strip()
    return out


def render_artwork(art_info, lang, href, alt_fallback, eager=False):
    if not art_info or not art_info.get("art"):
        return ""
    stem = quote(art_info["art"], safe="")
    plaques = art_info.get("plaque") or {}
    cap = plaques.get(lang) or plaques.get("en") or ""
    alt = html.escape(cap or alt_fallback, quote=True)
    loading = 'fetchpriority="high"' if eager else 'loading="lazy"'
    img = (
        f'<img src="__DATA__/art/{stem}.webp" width="800" height="320" '
        f'alt="{alt}" {loading} decoding="async" />'
    )
    media = f'<a href="{html.escape(href, quote=True)}">{img}</a>' if href else img
    figcap = f"<figcaption>{html.escape(cap, quote=False)}</figcaption>" if cap else ""
    return f'<figure class="ev-art cl-art">{media}{figcap}</figure>'


def officials():
    out = {}
    if os.path.exists(OFFICIAL):
        for k, v in ((yaml.safe_load(open(OFFICIAL, encoding="utf-8")) or {}).get("entries") or {}).items():
            out[("eu5", "location", k)] = {"en": v.get("en", ""), "zh": v.get("zh-CN", "")}
    if os.path.exists(EXPANDED_MONO):
        for line in open(EXPANDED_MONO, encoding="utf-8"):
            r = json.loads(line)
            if r.get("official_raw"):
                out[("eu5", r["kind"], r["id"])] = {
                    "en": unescape(r["official_raw"].get("en", "")),
                    "zh": unescape(r["official_raw"].get("zh", "")),
                }
    return out


def main():
    entries = json.load(open(os.path.join(ROOT, "changelog", "entries.json"), encoding="utf-8"))
    NAMES = load_all_names()
    ARTWORKS = load_event_artworks()
    official = officials()
    spot_path = os.path.join(ROOT, "web", "public", "data", "fixes", "spotlights.json")
    fix_spotlights = json.load(open(spot_path, encoding="utf-8")) if os.path.exists(spot_path) else {}
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(f"{OUT}/*"):
        os.remove(f)
    cache = {}
    index = []
    for e in entries:
        game = MODS[e["mod"]]["game"]
        prefix = GAMES[game]["prefix"]
        kind_order = GAMES[game]["kinds"]
        counts = {"zh": 0, "en": 0}
        bodies = {"zh": [], "en": []}
        if not e.get("from") and MODS[e["mod"]].get("showcase") == "fixes":
            sp_game = fix_spotlights.get(game) or {}
            sp_items = sp_game.get("spotlights") or []
            total_n = sp_game.get("total") or 0
            for lang in ("zh", "en"):
                cta_lbl = "打开全部修复前后可视化对比" if lang == "zh" else "Open visual before-and-after comparison"
                head_lbl = f"全部 {total_n:,} 处修复精选" if (lang == "zh" and total_n) else (f"Featured highlights ({total_n:,} total fixes)" if total_n else ("精选修复对比" if lang == "zh" else "Featured highlights"))
                lis = []
                for sp in sp_items:
                    hl = (sp.get("title") or {}).get(lang) or (sp.get("title") or {}).get("en") or ""
                    bf = ((sp.get("before") or {}).get("text") or {}).get(lang) or ((sp.get("before") or {}).get("text") or {}).get("en") or ""
                    af = ((sp.get("after") or {}).get("text") or {}).get(lang) or ((sp.get("after") or {}).get("text") or {}).get("en") or ""
                    if hl:
                        lis.append(f'<li><strong>{html.escape(hl)}</strong><br><del>{html.escape(bf)}</del> → <ins>{html.escape(af)}</ins></li>')
                block = (
                    f'<section class="cl-item">'
                    f'<p><a class="btn-primary" href="/{lang}/{prefix}fixes">{html.escape(cta_lbl)} →</a></p>'
                    + (f'<h2>{html.escape(head_lbl)}</h2><ul class="cl-fix-list">{"".join(lis)}</ul>' if lis else "")
                    + '</section>'
                )
                bodies[lang].append(block)
                counts[lang] = total_n
        elif e.get("from"):
            for ref in (e["from"], e["to"]):
                if (e["repo"], ref) not in cache:
                    cache[(e["repo"], ref)] = snapshot(e["repo"], ref, NAMES)
            old, new = cache[(e["repo"], e["from"])], cache[(e["repo"], e["to"])]
            rows = []
            for (kind, i), n in new.items():
                o = old.get((kind, i)) or official.get((game, kind, i)) or {"en": "", "zh": ""}
                nm = NAMES.get((game, kind, i))
                ko = kind_order.index(kind) if kind in kind_order else 99
                rows.append((ko, (nm["en"] if nm else i).lower(), kind, i, nm, o, n))
            rows.sort()
            for _, _, kind, i, nm, o, n in rows:
                anchor = i if (game == "eu5" and kind in ("location", "character")) else f"{kind}-{i}"
                for lang in ("zh", "en"):
                    if o[lang] == n[lang]:
                        continue
                    paras = render(paragraphs(o[lang], n[lang], lang))
                    if not paras:
                        continue
                    raw_label = (nm or {}).get(lang) or (nm or {}).get("en") or i
                    label = html.escape(raw_label, quote=False)
                    href = f"/{lang}/{prefix}{kind}/{i}" if nm else ""
                    title = f'<a href="{html.escape(href, quote=True)}">{label}</a>' if href else label
                    art_html = render_artwork(
                        ARTWORKS.get((game, kind, i)),
                        lang,
                        href,
                        raw_label,
                        eager=(len(bodies[lang]) % PAGE) < 2,
                    )
                    bodies[lang].append(
                        f'<section class="cl-item" id="{html.escape(anchor)}"><h2>{title}'
                        f'<a class="cl-anchor" href="#{html.escape(anchor)}" aria-label="#">#</a></h2>{art_html}{"".join(paras)}</section>'
                    )
                    counts[lang] += 1
        pages = {}
        for lang in ("zh", "en"):
            chunks = [bodies[lang][k:k + PAGE] for k in range(0, len(bodies[lang]), PAGE)] or [[]]
            pages[lang] = len(chunks)
            for n, chunk in enumerate(chunks, 1):
                name = f"{e['id']}.{lang}.html" if n == 1 else f"{e['id']}.{lang}.{n}.html"
                with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
                    fh.write("".join(chunk))
        meta = {k: e[k] for k in ("id", "version", "date", "mod", "title", "summary")}
        meta["game"] = game
        meta["count"] = counts
        meta["pages"] = pages
        index.append(meta)
    index.sort(key=lambda m: (m["date"], tuple(int(x) for x in m["version"].split("."))), reverse=True)
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"[Changelog] Done: {len(index)} releases across {len({m['mod'] for m in index})} mods")


if __name__ == "__main__":
    main()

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



def _load_fix_yaml_map(repo, ref):
    rdir = _repo_dir_for(repo, ref)
    cfg = REPOS.get(repo) or {}
    out = {}
    if not rdir or cfg.get("kind") != "fix":
        return out
    for fspec in cfg["files"]:
        paths = [p for p in git(rdir, "ls-tree", "-r", "--name-only", ref, fspec).split() if p.endswith((".yaml", ".yml"))]
        for fp in paths:
            doc = yaml.safe_load(git(rdir, "show", f"{ref}:{fp}"))
            items = doc.get("fixes", []) if isinstance(doc, dict) else (doc if isinstance(doc, list) else [])
            for it in items:
                if isinstance(it, dict) and it.get("id"):
                    out[str(it["id"])] = it
    return out


_REL_LABELS = {
    "friend": ("挚友", "Friend"),
    "best_friend": ("至交", "Best Friend"),
    "rival": ("宿敌", "Rival"),
    "nemesis": ("死敌", "Nemesis"),
    "soulmate": ("灵魂伴侣", "Soulmate"),
    "lover": ("恋人", "Lover"),
    "guardian": ("监护人", "Guardian"),
}


def _fmt_fix_entity(eid, kind, game, prefix, lang, fix_data, names):
    if not eid:
        return "原版缺失" if lang == "zh" else "missing"
    chars = (fix_data or {}).get("chars") or {}
    dyns = (fix_data or {}).get("dyns") or {}
    idx = 1 if lang == "zh" else 0
    if kind == "c":
        info = chars.get(eid)
        if info:
            lbl = html.escape(info[idx] or info[0] or eid, quote=False)
            if info[2]:
                return f'<a href="/{lang}/{prefix}character/{html.escape(eid, quote=True)}">{lbl}</a>'
            return lbl
        nm = names.get((game, "character", eid))
        if nm:
            lbl = html.escape(nm.get(lang) or nm.get("en") or eid, quote=False)
            return f'<a href="/{lang}/{prefix}character/{html.escape(eid, quote=True)}">{lbl}</a>'
    elif kind == "d":
        info = dyns.get(eid)
        raw_id = eid.split(":", 1)[1] if ":" in eid else eid
        dkind = (info[3] if info and len(info) > 3 else None) or ("house" if eid.startswith("house:") else "dynasty")
        nm = names.get((game, dkind, raw_id)) or names.get((game, "dynasty", raw_id))
        if nm and (nm.get(lang) or nm.get("en")):
            lbl = html.escape(nm.get(lang) or nm.get("en"), quote=False)
            return f'<a href="/{lang}/{prefix}{dkind}/{html.escape(raw_id, quote=True)}">{lbl}</a>'
        if info:
            lbl = html.escape(info[idx] or info[0] or raw_id, quote=False)
            if info[2]:
                return f'<a href="/{lang}/{prefix}{dkind}/{html.escape(raw_id, quote=True)}">{lbl}</a>'
            return lbl
    elif kind == "g":
        nm = names.get((game, "country", eid))
        if nm and (nm.get(lang) or nm.get("en")):
            lbl = html.escape(nm.get(lang) or nm.get("en"), quote=False)
            return f'<a href="/{lang}/{prefix}country/{html.escape(eid, quote=True)}">{lbl}</a>'
    return html.escape(str(eid), quote=False)


def _fmt_fix_ops(item, game, prefix, lang, fix_data, names):
    parts = []
    zh = lang == "zh"
    miss = "原版缺失" if zh else "missing"
    cleared = "已移除" if zh else "cleared"
    for op in item.get("ops") or []:
        k = op.get("k")
        if k in ("birth", "death"):
            lbl = ("生年" if k == "birth" else "卒年") if zh else ("Birth" if k == "birth" else "Death")
            b = html.escape(str(op.get("b") or miss), quote=False)
            a = html.escape(str(op.get("a") or cleared), quote=False)
            parts.append(f"{lbl}：<del>{b}</del> → <ins>{a}</ins>" if zh else f"{lbl}: <del>{b}</del> → <ins>{a}</ins>")
        elif k in ("father", "mother"):
            lbl = ("父亲" if k == "father" else "母亲") if zh else ("Father" if k == "father" else "Mother")
            b = _fmt_fix_entity(op.get("b"), "c", game, prefix, lang, fix_data, names) if op.get("b") else miss
            a = _fmt_fix_entity(op.get("a"), "c", game, prefix, lang, fix_data, names) if op.get("a") else cleared
            parts.append(f"{lbl}：<del>{b}</del> → <ins>{a}</ins>" if zh else f"{lbl}: <del>{b}</del> → <ins>{a}</ins>")
        elif k == "spouse_add":
            sp = _fmt_fix_entity(op.get("c"), "c", game, prefix, lang, fix_data, names)
            dt = f"（{html.escape(str(op['d']), quote=False)}）" if (op.get("d") and zh) else (f" ({html.escape(str(op['d']), quote=False)})" if op.get("d") else "")
            parts.append(f"新增配偶：<ins>{sp}{dt}</ins>" if zh else f"Add spouse: <ins>{sp}{dt}</ins>")
        elif k == "spouse_rm":
            sp = _fmt_fix_entity(op.get("c"), "c", game, prefix, lang, fix_data, names)
            parts.append(f"移除错配配偶：<del>{sp}</del>" if zh else f"Remove erroneous spouse: <del>{sp}</del>")
        elif k == "spouse_date":
            sp = _fmt_fix_entity(op.get("c"), "c", game, prefix, lang, fix_data, names)
            b = html.escape(str(op.get("b") or miss), quote=False)
            a = html.escape(str(op.get("a") or cleared), quote=False)
            parts.append(f"与{sp}婚期：<del>{b}</del> → <ins>{a}</ins>" if zh else f"Marriage to {sp}: <del>{b}</del> → <ins>{a}</ins>")
        elif k == "rel":
            rl = _REL_LABELS.get(op.get("rel"), (op.get("rel") or "", op.get("rel") or ""))[0 if zh else 1]
            other = _fmt_fix_entity(op.get("other"), "c", game, prefix, lang, fix_data, names)
            bms = "/".join(str(x) for x in (op.get("bm") or []))
            bm_tag = f"{bms} " if bms else ""
            parts.append(f"<ins>{bm_tag}{html.escape(rl, quote=False)} ↔ {other}</ins>")
        elif k == "name":
            b = html.escape(str(op.get("b") or miss), quote=False)
            a = html.escape(str(op.get("a") or ""), quote=False)
            parts.append(f"姓名：<del>{b}</del> → <ins>{a}</ins>" if zh else f"Name: <del>{b}</del> → <ins>{a}</ins>")
        elif k == "gender":
            gmap = {"m": "男" if zh else "Male", "f": "女" if zh else "Female"}
            b = gmap.get(op.get("b"), str(op.get("b") or ""))
            a = gmap.get(op.get("a"), str(op.get("a") or ""))
            parts.append(f"性别：<del>{b}</del> → <ins>{a}</ins>" if zh else f"Gender: <del>{b}</del> → <ins>{a}</ins>")
        elif k in ("dynasty", "house"):
            lbl = ("王朝" if k == "dynasty" else "宗族") if zh else ("Dynasty" if k == "dynasty" else "House")
            b = _fmt_fix_entity(op.get("b"), "d", game, prefix, lang, fix_data, names) if op.get("b") else miss
            a = _fmt_fix_entity(op.get("a"), "d", game, prefix, lang, fix_data, names) if op.get("a") else cleared
            parts.append(f"{lbl}：<del>{b}</del> → <ins>{a}</ins>" if zh else f"{lbl}: <del>{b}</del> → <ins>{a}</ins>")
        elif k in ("country", "event", "reform"):
            bt = (op.get("b_txt") or {}).get(lang) or (op.get("b_txt") or {}).get("en") or ""
            at = (op.get("a_txt") or {}).get(lang) or (op.get("a_txt") or {}).get("en") or ""
            if bt or at:
                parts.append(f"<del>{html.escape(bt, quote=False)}</del> → <ins>{html.escape(at, quote=False)}</ins>")
        elif k == "add_char":
            parts.append("<ins>补全缺失史实人物</ins>" if zh else "<ins>Added missing historical figure</ins>")
        elif k == "merge":
            into = _fmt_fix_entity(op.get("into"), "c", game, prefix, lang, fix_data, names)
            parts.append(f"合并重复人物至 <ins>{into}</ins>" if zh else f"Merged duplicate into <ins>{into}</ins>")
        elif k == "concubine_add":
            sp = _fmt_fix_entity(op.get("c"), "c", game, prefix, lang, fix_data, names)
            parts.append(f"新增妾室：<ins>{sp}</ins>" if zh else f"Add concubine: <ins>{sp}</ins>")
    return ("；" if zh else "; ").join(parts)


def _describe_fix_refinement(old_y, new_y, item, game, prefix, lang, fix_data, names):
    zh = lang == "zh"
    notes = []
    oc = old_y.get("changes") if isinstance(old_y.get("changes"), dict) else {}
    nc = new_y.get("changes") if isinstance(new_y.get("changes"), dict) else {}
    oset = oc.get("set") if isinstance(oc.get("set"), dict) else {}
    nset = nc.get("set") if isinstance(nc.get("set"), dict) else {}

    if oset.get("birth") != nset.get("birth") and nset.get("birth"):
        ob = html.escape(str(oset.get("birth") or ("原版" if zh else "vanilla")), quote=False)
        nb = html.escape(str(nset.get("birth")), quote=False)
        notes.append(f"出生日期调整：<del>{ob}</del> → <ins>{nb}</ins>" if zh else f"Birth date adjusted: <del>{ob}</del> → <ins>{nb}</ins>")
    if oc.get("birth_date") != nc.get("birth_date") and nc.get("birth_date"):
        ob = html.escape(str(oc.get("birth_date") or ""), quote=False)
        nb = html.escape(str(nc.get("birth_date")), quote=False)
        notes.append(f"出生日期调整：<del>{ob}</del> → <ins>{nb}</ins>" if zh else f"Birth date adjusted: <del>{ob}</del> → <ins>{nb}</ins>")
    if oc.get("estate") != nc.get("estate") and nc.get("estate"):
        est = "贵族阶层" if (nc.get("estate") == "nobles_estate" and zh) else ("Nobles estate" if nc.get("estate") == "nobles_estate" else html.escape(str(nc.get("estate")), quote=False))
        notes.append(f"补设阶层归属：<ins>{est}</ins>" if zh else f"Assigned estate: <ins>{est}</ins>")
    if old_y.get("wikidata_qid") != new_y.get("wikidata_qid") and new_y.get("wikidata_qid"):
        oq = html.escape(str(old_y.get("wikidata_qid") or ""), quote=False)
        nq = html.escape(str(new_y.get("wikidata_qid")), quote=False)
        notes.append(f"修正维基数据关联：<del>{oq}</del> → <ins>{nq}</ins>" if zh else f"Corrected Wikidata QID: <del>{oq}</del> → <ins>{nq}</ins>")
    if oc.get("strategy") == "file_patch" and nc.get("strategy") != "file_patch":
        notes.append("改为轻量化单条覆写（不再整文件覆盖原版历史，提升跨 Mod 兼容性）" if zh else "Migrated to lightweight targeted override (avoids overwriting full vanilla file for better cross-mod compatibility)")
    elif oset.get("death") and not nset.get("death"):
        notes.append("精简与原版一致或非必要的卒年覆写，缩小对原版文件的影响面" if zh else "Trimmed redundant death-date override to minimize vanilla file footprint")
    elif oc.get("remove_date_entries") != nc.get("remove_date_entries"):
        notes.append("精简日期块移除逻辑，提升与其他历史 Mod 的兼容性" if zh else "Simplified marriage/date removal logic for cleaner cross-mod compatibility")

    if not notes and item:
        ops_str = _fmt_fix_ops(item, game, prefix, lang, fix_data, names)
        if ops_str:
            notes.append(ops_str)
    if not notes:
        notes.append("完善人物字段与脚本兼容性" if zh else "Refined character metadata and script compatibility")
    return ("；" if zh else "; ").join(notes)


def _render_fix_incremental(e, game, prefix, lang, fix_data, old_map, new_map, names):
    zh = lang == "zh"
    items_by_id = {it["id"]: it for it in (fix_data or {}).get("items", [])}
    added_ids = [fid for fid in new_map if fid not in old_map]
    changed_ids = [fid for fid in new_map if fid in old_map and new_map[fid] != old_map[fid]]
    removed_ids = [fid for fid in old_map if fid not in new_map]

    def target_title(fid, ydict):
        it = items_by_id.get(fid)
        if it:
            tk = it.get("tk")
            t = it.get("t")
            if tk in ("c", "d", "g"):
                return _fmt_fix_entity(t, tk, game, prefix, lang, fix_data, names)
            if it.get("ops"):
                t_obj = it["ops"][0].get("title")
                if isinstance(t_obj, dict):
                    return html.escape(t_obj.get(lang) or t_obj.get("en") or fid, quote=False)
        t = str(ydict.get("target") or fid)
        tt = ydict.get("target_type") or ""
        if tt in ("character_patch", "character_add", "character_merge", "historical_relation"):
            return _fmt_fix_entity(t, "c", game, prefix, lang, fix_data, names)
        if tt == "country_fix":
            return _fmt_fix_entity(t, "g", game, prefix, lang, fix_data, names)
        if tt == "dynasty_add":
            return _fmt_fix_entity(t, "d", game, prefix, lang, fix_data, names)
        return html.escape(t, quote=False)

    cta_lbl = "打开全部修复前后可视化对比" if zh else "Open visual before-and-after comparison"
    blocks = [f'<section class="cl-item"><p><a class="btn-primary" href="/{lang}/{prefix}fixes">{html.escape(cta_lbl)} →</a></p></section>']

    if added_ids:
        lis = []
        for fid in added_ids:
            it = items_by_id.get(fid)
            hdr = target_title(fid, new_map[fid])
            detail = _fmt_fix_ops(it, game, prefix, lang, fix_data, names) if it else ""
            lis.append(f"<li><strong>{hdr}</strong>{('<br>' + detail) if detail else ''}</li>")
        h2 = f"新增修复（{len(added_ids)} 项）" if zh else f"Added Fixes ({len(added_ids)})"
        blocks.append(f'<section class="cl-item"><h2>{html.escape(h2)}</h2><ul class="cl-fix-list">{"".join(lis)}</ul></section>')

    if changed_ids:
        lis = []
        for fid in changed_ids:
            it = items_by_id.get(fid)
            hdr = target_title(fid, new_map[fid])
            detail = _describe_fix_refinement(old_map[fid], new_map[fid], it, game, prefix, lang, fix_data, names)
            lis.append(f"<li><strong>{hdr}</strong><br>{detail}</li>")
        h2 = f"修订与兼容性优化（{len(changed_ids)} 项）" if zh else f"Refined Fixes ({len(changed_ids)})"
        blocks.append(f'<section class="cl-item"><h2>{html.escape(h2)}</h2><ul class="cl-fix-list">{"".join(lis)}</ul></section>')

    if removed_ids:
        h2 = f"精简移除以提升兼容性（{len(removed_ids)} 项）" if zh else f"Pruned for Compatibility ({len(removed_ids)})"
        intro = (
            "为减少覆盖原版历史与事件文件的数量、降低与其他大型 Mod 的冲突，以下低风险或非开局时段冗余条目已在本次版本中清理："
            if zh
            else "Removed low-risk or non-bookmark redundant patches to cut modified vanilla files and improve cross-mod compatibility:"
        )
        sum_lbl = f"查看全部 {len(removed_ids)} 项精简条目" if zh else f"Show all {len(removed_ids)} pruned entries"
        rlis = []
        for fid in removed_ids:
            yd = old_map[fid]
            hdr = target_title(fid, yd)
            rlis.append(f"<li>{hdr}</li>")
        blocks.append(
            f'<section class="cl-item"><h2>{html.escape(h2)}</h2><p>{html.escape(intro)}</p>'
            f'<details><summary>{html.escape(sum_lbl)}</summary><ul class="cl-fix-list">{"".join(rlis)}</ul></details></section>'
        )

    return blocks, len(added_ids) + len(changed_ids) + len(removed_ids)


def main():
    entries = json.load(open(os.path.join(ROOT, "changelog", "entries.json"), encoding="utf-8"))
    NAMES = load_all_names()
    ARTWORKS = load_event_artworks()
    official = officials()
    fixes_dir = os.path.join(ROOT, "web", "public", "data", "fixes")
    spot_path = os.path.join(fixes_dir, "spotlights.json")
    fix_spotlights = json.load(open(spot_path, encoding="utf-8")) if os.path.exists(spot_path) else {}
    fix_datasets = {}
    for g in ("ck3", "eu5"):
        fp = os.path.join(fixes_dir, f"{g}.json")
        if os.path.exists(fp):
            fix_datasets[g] = json.load(open(fp, encoding="utf-8"))
    fix_yaml_cache = {}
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
        if MODS[e["mod"]].get("showcase") == "fixes" and not e.get("from"):
            sp_game = fix_spotlights.get(game) or {}
            sp_items = sp_game.get("spotlights") or []
            if (e["repo"], e["to"]) not in fix_yaml_cache:
                fix_yaml_cache[(e["repo"], e["to"])] = _load_fix_yaml_map(e["repo"], e["to"])
            total_n = len(fix_yaml_cache[(e["repo"], e["to"])]) or (sp_game.get("total") or 0)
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
        elif MODS[e["mod"]].get("showcase") == "fixes" and e.get("from"):
            for ref in (e["from"], e["to"]):
                if (e["repo"], ref) not in fix_yaml_cache:
                    fix_yaml_cache[(e["repo"], ref)] = _load_fix_yaml_map(e["repo"], ref)
            old_map = fix_yaml_cache[(e["repo"], e["from"])]
            new_map = fix_yaml_cache[(e["repo"], e["to"])]
            for lang in ("zh", "en"):
                b_list, cnt = _render_fix_incremental(
                    e, game, prefix, lang, fix_datasets.get(game), old_map, new_map, NAMES
                )
                bodies[lang].extend(b_list)
                counts[lang] = cnt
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

import pathlib
"""统一构建四款 P 社游戏（10 款 Mod，词条数随各 Mod 发版变化，见 manifest.json）的 Wiki 数据。

输出到 web/public/data/：
  index.json                         EU5 交互地图与表索引（供 build/pack.mjs 打包）
  idx-eu4.json / idx-ck3.json / idx-v3.json   其余三作表格索引
  portal/{eu4,ck3,v3}.json           三作门户高亮与分类概览
  m/<game>/<bucket>/<shard>.json     共享元数据（信息框、关联、来源、坐标等，约 256 片）
  tx/<game>/<lang>/<bucket>/<shard>.json  按语种正文与站内互链 [name, text]（约 1,536 片）
  names/<game>/<lang>.json           非中英语种的官方译名表（前端切换语种按需加载）
  search/<lang>.json                 跨四作全部词条的 11 语全站检索索引
  manifest.json                      站点统计与分片元信息
"""
import glob
import json
import os
import re
import shutil
import sys
from collections import defaultdict

import yaml

import aliases
import build_ck3_events
import build_eu5_events
import ck3_names
import game_loc
import mod_sources
from i18n import (
    CK3_TITLE_KINDS, CK3_TITLE_RANKS, CODE_TO_PDX, GAME_LANGS, GAMES,
    LANG_CODES, META_SHARDS, MODS, bucket_of, entry_key, fnv,
    resolve_game_kinds, tx_shards,
)
from links import LinkConverter, load_yml_dir, strip_official_prefix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD_ROOT = mod_sources.MOD_ROOT
OUT = os.path.join(ROOT, "web", "public", "data")
CACHE = os.path.join(ROOT, "build", "cache")

# 各仓库按最新发布标签取数（见 mod_sources.py）；dist 只在本地，单独解析并核对版本
EU5_LOC_REPO = mod_sources.source_dir("eu5-location-descriptions")
EU5_CHAR_REPO = mod_sources.source_dir("eu5-character-descriptions")
EU5_EXP_REPO = mod_sources.source_dir("eu5-descriptions-expanded")
EU5_EVENTS_REPO = mod_sources.source_dir("eu5-more-historical-events")
EU4_REPO = mod_sources.source_dir("eu4-province-descriptions")
CK3_REPO = mod_sources.source_dir("ck3-descriptions-expanded")
CK3_EVENTS_REPO = mod_sources.source_dir("ck3-historical-echoes")
CK3_EVENTS_ART_ROOT = mod_sources.repo_dir("ck3-historical-echoes")
V3_REPO = mod_sources.source_dir("v3-descriptions-expanded")

EU5_NAME_OVERRIDE = {"CHI": "YUA", "YUA": "YUA", "JAP": "ASK"}
EU5_CATEGORY = {
    "ownable_land": ("陆地", "Land"), "sea": ("海域", "Sea"), "lake": ("湖泊", "Lake"),
    "impassable_land": ("无法通行", "Impassable"), "non_ownable_land": ("荒地", "Wasteland"),
}


def load_yaml(path):
    with open(path, encoding="utf-8") as fh:
        return yaml.load(fh, Loader=yaml.CSafeLoader)


def resolve_and_warn_kinds(game, counts):
    ordered, unregistered = resolve_game_kinds(game, counts.keys())
    if unregistered:
        print(
            f"[WARN] [{game.upper()}] Unregistered upstream kind(s): {", ".join(unregistered)} "
            "— auto-included in build; add localized labels to build/i18n.py and web/src/shared.js",
            file=sys.stderr,
        )
    return ordered


def zh_val(d):
    return (d.get("zh") or d.get("zh-CN") or "").strip() if isinstance(d, dict) else ""


def split_pair(s):
    if not s:
        return None
    a, _, b = str(s).partition(" / ")
    return {"en": a.strip(), "zh": (b or a).strip()}


def parse_tag_pair(s):
    """'LEI Leinster / 伦斯特' -> ('LEI', 'Leinster', '伦斯特')"""
    if not s:
        return None, None, None
    s = str(s).strip()
    parts = s.split(" ", 1)
    if len(parts) == 2 and parts[0].isupper() and 2 <= len(parts[0]) <= 4:
        p = split_pair(parts[1])
        return parts[0], p["en"], p["zh"]
    p = split_pair(s)
    return None, p["en"], p["zh"]


def parse_key_pair(s):
    """'irish Irish / 爱尔兰' -> ('irish', 'Irish', '爱尔兰')"""
    if not s:
        return None, None, None
    s = str(s).strip()
    parts = s.split(" ", 1)
    if len(parts) == 2 and re.match(r"^[a-z0-9_]+$", parts[0]):
        p = split_pair(parts[1])
        return parts[0], p["en"], p["zh"]
    p = split_pair(s)
    return None, p["en"], p["zh"]


class Table:
    def __init__(self):
        self.ids, self.idx = [], {}

    def get(self, key):
        if key is None:
            return -1
        if key not in self.idx:
            self.idx[key] = len(self.ids)
            self.ids.append(key)
        return self.idx[key]


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))


def load_translations_jsonl(repo_dir, langs, key_prefix=None):
    """读取 repo/translations/<pdx_lang>.jsonl -> {lang_code: {id_or_kind_id: text}}。"""
    out = {}
    tdir = os.path.join(repo_dir, "translations")
    if not os.path.isdir(tdir):
        return out
    for code in langs:
        if code in ("en", "zh"):
            continue
        p = os.path.join(tdir, f"{CODE_TO_PDX[code]}.jsonl")
        if not os.path.exists(p):
            continue
        tbl = {}
        with open(p, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                d = json.loads(line)
                txt = (d.get("text") or "").strip()
                if txt:
                    tbl[d["id"]] = txt
        out[code] = tbl
    return out


def load_latest_dist_yml(dist_dir, langs):
    """读取各语种最新 dist 目录下的 .yml 字符串映射。"""
    out = {}
    for code in langs:
        out[code] = load_yml_dir(dist_dir, CODE_TO_PDX[code])
    return out


def load_credits(game):
    """社区贡献（build/community.py 生成）：{(kind, id): [致谢, ...]}，只取本游戏的条目（未标 game 的视为 EU5）。"""
    credits = defaultdict(list)
    comm_path = os.path.join(OUT, "community.json")
    if not os.path.exists(comm_path):
        return credits
    for who in json.load(open(comm_path, encoding="utf-8")):
        for it in who["items"]:
            if it.get("game", "eu5") != game:
                continue
            for k, i in it["entries"]:
                credits[(k, i)].append({
                    "name": who["name"], "url": who["url"], "platform": who["platform"],
                    "version": it["version"], "text": {"en": it["en"], "zh": it["zh"]},
                })
    return credits


_SEARCH_ALIASES = {}


def store_entry(meta_shards, tx_data, game, kind, eid, meta_obj, names_by_lang, texts_by_lang, extra_by_lang=None):
    pri_en = names_by_lang.get("en") or (meta_obj.get("n") or {}).get("en") or eid
    pri_zh = names_by_lang.get("zh") or (meta_obj.get("n") or {}).get("zh") or pri_en
    sa, ta = aliases.resolve_entry_aliases(
        game, kind, str(eid), pri_en, pri_zh,
        text_en=texts_by_lang.get("en") or "",
        text_zh=texts_by_lang.get("zh") or "",
    )
    if sa:
        _SEARCH_ALIASES[(game, kind, str(eid))] = sa
    if ta:
        meta_obj["ta"] = ta
    bucket = bucket_of(game, kind)
    ekey = entry_key(game, kind, eid)
    h = fnv(ekey)
    ms = h % META_SHARDS[(game, bucket)]
    meta_shards[(game, bucket)][ms][ekey] = meta_obj
    for lang in GAME_LANGS[game]:
        ts = h % tx_shards(game, bucket, lang)
        nm = names_by_lang.get(lang) or names_by_lang.get("en") or names_by_lang.get("zh") or eid
        body = texts_by_lang.get(lang) or ""
        extra = extra_by_lang.get(lang) if extra_by_lang else None
        tx_data[(game, lang, bucket)][ts][ekey] = [nm, body, extra] if extra is not None else [nm, body]


# =====================================================================
# 1. EU5 (3 Mods, 43,857 entries, 11 languages)
# =====================================================================
def build_eu5(meta_shards, tx_data, search_rows, names_out):
    print("[EU5] Loading official 11-lang localization...")
    loc_map = game_loc.load_game("eu5", GAME_LANGS["eu5"])

    # 从既有缓存还原 1337 政治归属（28,573 地块）
    prev_idx = json.load(open(os.path.join(CACHE, "eu5-prev-index.json"), encoding="utf-8"))
    prev_owners_tbl = prev_idx["tables"]["owner"]
    owners = {}
    for l in prev_idx["locs"]:
        if l[6] >= 0:
            owners[l[0]] = prev_owners_tbl[l[6]][0]
    if os.path.exists(os.path.join(CACHE, "labels.json")):
        shutil.copyfile(os.path.join(CACHE, "labels.json"), os.path.join(OUT, "labels.json"))
    if os.path.exists(os.path.join(CACHE, "colors.json")):
        shutil.copyfile(os.path.join(CACHE, "colors.json"), os.path.join(OUT, "colors.json"))

    # 官方描述列表（剥离原版段落用）
    official_loc_ids = set()
    off_yaml = os.path.join(EU5_LOC_REPO, "context", "official_texts.yaml")
    if os.path.exists(off_yaml):
        official_loc_ids = set(((load_yaml(off_yaml) or {}).get("entries") or {}).keys())

    # 1a. EU5 描述扩展 (7,075 entries, 13 kinds)
    print("[EU5] Reading descriptions-expanded...")
    exp_entities = {}
    with open(os.path.join(EU5_EXP_REPO, "data", "entities.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            exp_entities[(d["kind"], d["id"])] = d

    exp_entries = {}
    with open(os.path.join(EU5_EXP_REPO, "data", "entries.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            exp_entries[(d["kind"], d["id"])] = d

    exp_tr = load_translations_jsonl(EU5_EXP_REPO, GAME_LANGS["eu5"])
    exp_yml = load_latest_dist_yml(mod_sources.dist_dir("eu5-descriptions-expanded"), GAME_LANGS["eu5"])

    # 1b. EU5 地块 (28,573 entries)
    print("[EU5] Reading location descriptions...")
    loc_meta_yaml = {}
    for f in sorted(glob.glob(os.path.join(EU5_LOC_REPO, "content", "entries", "*", "*.yaml"))):
        d = load_yaml(f)
        loc_meta_yaml[d["id"]] = d

    loc_jsonl = {}
    for f in sorted(glob.glob(os.path.join(EU5_LOC_REPO, "data", "descriptions", "*.jsonl"))):
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                if line.strip():
                    d = json.loads(line)
                    loc_jsonl[d["id"]] = d

    loc_yml = load_latest_dist_yml(mod_sources.dist_dir("eu5-location-descriptions"), GAME_LANGS["eu5"])

    # 1c. EU5 人物 (8,209 entries)
    print("[EU5] Reading character descriptions...")
    char_game = {}
    with open(os.path.join(EU5_CHAR_REPO, "data", "characters.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            char_game[d["id"]] = d

    char_bios = {}
    with open(os.path.join(EU5_CHAR_REPO, "data", "bios.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            char_bios[d["id"]] = d

    char_yaml = {}
    for f in glob.glob(os.path.join(EU5_CHAR_REPO, "out", "*.yaml")):
        d = load_yaml(f)
        if d and d.get("id"):
            char_yaml[d["id"]] = d

    char_tr = load_translations_jsonl(EU5_CHAR_REPO, GAME_LANGS["eu5"])
    char_yml = load_latest_dist_yml(mod_sources.dist_dir("eu5-character-descriptions"), GAME_LANGS["eu5"])

    # 解析所有 EU5 词条的 11 语官方译名
    valid_entries = set()
    entry_names = {}  # (kind, id) -> {lang: name}

    # expanded names
    for (kind, eid), d in exp_entries.items():
        valid_entries.add((kind, eid))
        ent = exp_entities.get((kind, eid), {})
        base_nm = ent.get("name") or {}
        en_fb = base_nm.get("en") or eid
        zh_fb = zh_val(base_nm) or en_fb
        loc_key = EU5_NAME_OVERRIDE.get(eid, eid) if kind == "country" else eid
        nm = {}
        for code in GAME_LANGS["eu5"]:
            fb = zh_fb if code == "zh" else en_fb
            nm[code] = game_loc.resolve_name(loc_map, [loc_key, eid], code, fb)
        entry_names[(kind, eid)] = nm

    # location names
    for lid, d in loc_meta_yaml.items():
        valid_entries.add(("location", lid))
        en_fb = (d.get("names") or {}).get("en") or lid
        zh_fb = zh_val(d.get("names") or {}) or en_fb
        nm = {}
        for code in GAME_LANGS["eu5"]:
            fb = zh_fb if code == "zh" else en_fb
            nm[code] = game_loc.resolve_name(loc_map, [lid], code, fb)
        entry_names[("location", lid)] = nm

    # character names (保留人物全名，若非中英用 en 名)
    for cid, b in char_bios.items():
        valid_entries.add(("character", cid))
        cy = char_yaml.get(cid) or {}
        cg = (char_game.get(cid) or {}).get("game") or {}
        g_nm = split_pair(cg.get("name")) or {}
        en_fb = (cy.get("name") or {}).get("en") or g_nm.get("en") or cid
        zh_fb = zh_val(cy.get("name") or {}) or g_nm.get("zh") or en_fb
        nm = {code: (zh_fb if code == "zh" else en_fb) for code in GAME_LANGS["eu5"]}
        entry_names[("character", cid)] = nm

    converter = LinkConverter(
        "eu5", loc_map, valid_entries, entry_names,
        extra_maps={"country_override": EU5_NAME_OVERRIDE},
    )

    # ---------- 组装 EU5 地图索引 + 元数据 + 11 语分片 ----------
    print("[EU5] Building index & 11-lang linked shards...")
    def eu5_facts(kind, g):
        ref = lambda o: (o or {}).get("id")
        first = lambda xs: (xs or [None])[0]
        if kind == "country":
            return {"capital": ref(g.get("capital")), "culture": ref(g.get("culture")), "religion": ref(g.get("religion")),
                    "overlord": (g.get("overlord") or "").split(" ")[0] or None, "n": g.get("locations")}
        if kind == "culture":
            return {"language": (g.get("language") or {}).get("en"), "group": first(g.get("culture_groups")), "pop": g.get("population_1337")}
        if kind == "religion":
            return {"group": ref(g.get("group")), "n": g.get("countries_1337")}
        if kind == "dynasty":
            tags = [c.split(" ")[0] for c in g.get("countries") or []]
            return {"home": ref(g.get("home")), "country": first(tags), "countries": tags, "n": g.get("members_in_game")}
        if kind == "holy_site":
            return {"location": ref(g.get("location")), "type": g.get("type"), "religion": ref(first(g.get("religions"))), "n": g.get("importance")}
        if kind in ("god", "religious_aspect", "religious_school"):
            rels = [ref(r) for r in g.get("religions") or []] or ([ref(g.get("religion"))] if g.get("religion") else [])
            return {"religion": first(rels), "religions": rels}
        if kind == "language":
            return {"n": len(g.get("cultures") or [])}
        if kind == "language_family":
            return {"n": len(g.get("languages") or []), "languages": g.get("languages") or []}
        if kind == "chivalric_order":
            return {"countries": [c.split(" ")[0] for c in g.get("countries") or []]}
        if kind == "culture_group":
            return {"n": g.get("cultures")}
        if kind == "religion_group":
            return {"n": g.get("religions")}
        return {}

    entries_idx = defaultdict(list)
    for (kind, eid) in sorted(exp_entries.keys()):
        ent = exp_entities.get((kind, eid), {})
        nm = entry_names[(kind, eid)]
        entries_idx[kind].append([eid, nm["en"], nm["zh"], eu5_facts(kind, ent.get("game") or {})])

    t_owner, t_cult, t_rel = Table(), Table(), Table()
    t_topo, t_veg, t_clim, t_raw, t_cat, t_where = Table(), Table(), Table(), Table(), Table(), Table()
    locs_idx = []
    loc_by_name = {}
    by_where = defaultdict(list)
    owned_by = defaultdict(list)
    count_owner = defaultdict(int)

    def loc_name(key, lang):
        nm = entry_names.get(("location", key))
        return nm.get(lang) if nm else None

    for lid in sorted(loc_meta_yaml.keys()):
        d = loc_meta_yaml[lid]
        a = d.get("attributes") or {}
        lat, lon = d["coords"]
        # 省份名在游戏本地化里常写成 $地块键$ 引用，这里展开成真实名字
        where = (game_loc.expand(loc_map, d["where"]["en"], "en", loc_name),
                 game_loc.expand(loc_map, zh_val(d["where"]), "zh", loc_name))
        o = owners.get(lid)
        nm = entry_names[("location", lid)]
        wi = t_where.get(where)
        locs_idx.append([
            lid, nm["en"], nm["zh"], t_cat.get(d["category"]),
            round(lon, 3), round(lat, 3), t_owner.get(o), t_cult.get(a.get("culture")),
            t_rel.get(a.get("religion")), t_topo.get(a.get("topography")),
            t_veg.get(a.get("vegetation")), t_clim.get(a.get("climate")),
            t_raw.get(a.get("raw_material")), wi,
            1 if a.get("natural_harbor_suitability") else 0,
        ])
        by_where[wi].append(lid)
        if o:
            owned_by[o].append(lid)
            count_owner[o] += 1
        loc_by_name.setdefault(d["names"]["en"], lid)
        loc_by_name.setdefault(nm["en"], lid)

    chars_idx = []
    chars_by_tag = defaultdict(list)
    for cid in sorted(char_bios.keys()):
        cy = char_yaml.get(cid) or {}
        g = (char_game.get(cid) or {}).get("game") or {}
        tag = (g.get("country") or "").split(" ")[0] or None
        bp = split_pair(g.get("birth_place"))
        birth = loc_by_name.get(bp["en"]) if bp else None
        nm = entry_names[("character", cid)]
        life = str(cy.get("life") or "")
        row = [cid, nm["en"], nm["zh"], tag, life, birth,
               split_pair(g.get("dynasty")), split_pair(g.get("culture")), split_pair(g.get("religion"))]
        chars_idx.append(row)
        if tag:
            chars_by_tag[tag].append(cid)

    capitals, holy_at = defaultdict(list), defaultdict(list)
    for (kind, eid), ent in exp_entities.items():
        gg = ent.get("game") or {}
        if kind == "country" and (gg.get("capital") or {}).get("id") and (kind, eid) in entry_names:
            capitals[gg["capital"]["id"]].append(eid)
        if kind == "holy_site" and (gg.get("location") or {}).get("id") and (kind, eid) in entry_names:
            holy_at[gg["location"]["id"]].append(eid)

    # 社区贡献
    credits = load_credits("eu5")

    def eu5_ref(kind, eid, fb=None):
        if not eid:
            return None
        nm = entry_names.get((kind, eid))
        if nm:
            return [f"{kind}/{eid}", nm["en"], nm["zh"]]
        return [None, fb["en"], fb["zh"]] if fb else None

    # 写入 EU5 地块 28,573 条
    for row in locs_idx:
        lid = row[0]
        d = loc_meta_yaml[lid]
        jl = loc_jsonl.get(lid) or {}
        nm = entry_names[("location", lid)]
        # 获取纯原创段落数（若为官方地块，content/entries/*.yaml 的 en 正文不含原版官文，以此对齐裁剪）
        yaml_en = (d.get("texts") or {}).get("en") or ""
        yaml_zh = zh_val(d.get("texts") or {})
        texts = {}
        for code in GAME_LANGS["eu5"]:
            pdx = CODE_TO_PDX[code]
            plain = (jl.get(pdx) or "").strip()
            if lid in official_loc_ids and yaml_en:
                # 对齐到纯原创段数（按 yaml_en 段落数裁掉前面的官方原版段落）
                plain = strip_official_prefix(plain, yaml_en)
            if not plain:
                plain = yaml_zh if code == "zh" else yaml_en
            yml_raw = loc_yml[code].get(f"{lid}_desc")
            texts[code] = converter.convert(yml_raw, plain, "location", lid, code)

        w = t_where.ids[row[13]]
        owner_tag = t_owner.ids[row[6]] if row[6] >= 0 else None
        cul_id = t_cult.ids[row[7]] if row[7] >= 0 else None
        rel_id = t_rel.ids[row[8]] if row[8] >= 0 else None
        cat_key = t_cat.ids[row[3]]
        inf = []
        if cat_key in EU5_CATEGORY:
            inf.append(["category", None, EU5_CATEGORY[cat_key][1], EU5_CATEGORY[cat_key][0]])
        for fkey, r in (
            ("owner", eu5_ref("country", owner_tag, {"en": owner_tag, "zh": owner_tag}) if owner_tag else None),
            ("culture", eu5_ref("culture", cul_id)),
            ("religion", eu5_ref("religion", rel_id)),
        ):
            if r:
                inf.append([fkey, *r])
        rel = []
        caps = [r for r in (eu5_ref("country", c) for c in capitals.get(lid, [])) if r]
        if caps:
            rel.append(["capital_of", caps])
        holys = [r for r in (eu5_ref("holy_site", h) for h in holy_at.get(lid, [])) if r]
        if holys:
            rel.append(["holy_here", holys])
        sibs = [r for r in (eu5_ref("location", s) for s in by_where[row[13]] if s != lid) if r]
        if sibs:
            rel.append(["siblings", sibs])
        meta = {
            "mod": "3830305546", "k": "location", "n": {"en": nm["en"], "zh": nm["zh"]},
            "s": jl.get("sources") or d.get("sources") or [],
            "c": {"en": w[0].split(" / "), "zh": w[1].split(" / ")},
            "f": inf, "r": rel, "g": [row[5], row[4]],
        }
        if credits.get(("location", lid)):
            meta["cr"] = credits[("location", lid)]
        store_entry(meta_shards, tx_data, "eu5", "location", lid, meta, nm, texts)

    # 写入 EU5 人物 8,209 条
    for cid in sorted(char_bios.keys()):
        b = char_bios[cid]
        cy = char_yaml.get(cid) or {}
        g = (char_game.get(cid) or {}).get("game") or {}
        nm = entry_names[("character", cid)]
        texts = {}
        for code in GAME_LANGS["eu5"]:
            if code == "en":
                plain = (b.get("en") or "").strip()
            elif code == "zh":
                plain = (b.get("zh") or "").strip()
            else:
                plain = (char_tr.get(code, {}).get(cid) or b.get("en") or "").strip()
            yml_raw = char_yml[code].get(f"cb_b_{cid}")
            texts[code] = converter.convert(yml_raw, plain, "character", cid, code)

        tag = (g.get("country") or "").split(" ")[0] or None
        bp = split_pair(g.get("birth_place"))
        birth = loc_by_name.get(bp["en"]) if bp else None
        life = str(cy.get("life") or "")
        inf = []
        if life:
            inf.append(["life", None, life, life])
        if tag:
            r = eu5_ref("country", tag)
            if r:
                inf.append(["country", *r])
        if birth:
            r = eu5_ref("location", birth)
            if r:
                inf.append(["birth", *r])
        elif bp:
            inf.append(["birth", None, bp["en"], bp["zh"]])
        for fk in ("dynasty", "culture", "religion"):
            p = split_pair(g.get(fk))
            if p:
                inf.append([fk, None, p["en"], p["zh"]])
        wd = cy.get("wikidata")
        if wd:
            inf.append(["wikidata", f"https://www.wikidata.org/wiki/{wd}", wd, wd])
        meta = {
            "mod": "3833397845", "k": "character", "n": {"en": nm["en"], "zh": nm["zh"]},
            "s": b.get("sources") or cy.get("sources") or [],
            "f": inf, "r": [],
        }
        if life:
            meta["life"] = life
        if wd:
            meta["wd"] = wd
        if credits.get(("character", cid)):
            meta["cr"] = credits[("character", cid)]
        store_entry(meta_shards, tx_data, "eu5", "character", cid, meta, nm, texts)

    # 写入 EU5 描述扩展 7,075 条
    by_en = {
        k: {entry_names[(k, eid)]["en"]: eid for (kk, eid) in valid_entries if kk == k}
        for k in ("language", "culture_group")
    }
    rg_members = defaultdict(list)
    cg_members = defaultdict(list)
    for (k, eid), ent in exp_entities.items():
        gg = ent.get("game") or {}
        if k == "religion" and (gg.get("group") or {}).get("id"):
            rg_members[gg["group"]["id"]].append(eid)
        if k == "culture":
            for cg in gg.get("culture_groups") or []:
                cg_members[cg].append(eid)

    exp_yml_prefix = {"country": "lde_c_", "culture": "lde_cult_", "dynasty": "lde_dyn_"}
    for (kind, eid) in sorted(exp_entries.keys()):
        d = exp_entries[(kind, eid)]
        ent = exp_entities.get((kind, eid), {})
        g = ent.get("game") or {}
        nm = entry_names[(kind, eid)]
        yml_key = f"{exp_yml_prefix[kind]}{eid}" if kind in exp_yml_prefix else f"{eid}_desc"
        texts = {}
        for code in GAME_LANGS["eu5"]:
            if code == "en":
                plain = (d.get("en") or "").strip()
            elif code == "zh":
                plain = (d.get("zh") or "").strip()
            else:
                plain = (exp_tr.get(code, {}).get(f"{kind}/{eid}") or d.get("en") or "").strip()
            yml_raw = exp_yml[code].get(yml_key)
            texts[code] = converter.convert(yml_raw, plain, kind, eid, code)

        gid = lambda o: (o or {}).get("id")
        inf, rel = [], []
        if kind == "country":
            ov = (g.get("overlord") or "").split(" ")[0] or None
            if count_owner.get(eid):
                cstr = str(count_owner[eid])
                inf.append(["count", None, cstr, cstr])
            for fk, r in (
                ("capital", eu5_ref("location", gid(g.get("capital")))),
                ("culture", eu5_ref("culture", gid(g.get("culture")))),
                ("religion", eu5_ref("religion", gid(g.get("religion")))),
                ("overlord", eu5_ref("country", ov)),
            ):
                if r:
                    inf.append([fk, *r])
            ch = [r for r in (eu5_ref("character", c) for c in chars_by_tag.get(eid, [])) if r]
            if ch:
                rel.append(["characters", ch])
            ow = sorted((r for r in (eu5_ref("location", o) for o in owned_by.get(eid, [])) if r), key=lambda x: x[1].casefold())
            if ow:
                rel.append(["owned", ow])
        elif kind == "culture":
            lang_o = g.get("language") or {}
            if lang_o.get("en"):
                r = eu5_ref("language", by_en["language"].get(lang_o["en"]), {"en": lang_o["en"], "zh": lang_o.get("zh") or lang_o["en"]})
                if r:
                    inf.append(["language", *r])
            grp = (g.get("culture_groups") or [None])[0]
            if grp:
                r = eu5_ref("culture_group", by_en["culture_group"].get(grp), {"en": grp, "zh": grp})
                if r:
                    inf.append(["group", *r])
        elif kind == "religion":
            r = eu5_ref("religion_group", gid(g.get("group")))
            if r:
                inf.append(["group", *r])
        elif kind == "religion_group":
            ms = [r for r in (eu5_ref("religion", m) for m in rg_members.get(eid, [])) if r]
            if ms:
                rel.append(["members", ms])
        elif kind == "culture_group":
            ms = [r for r in (eu5_ref("culture", m) for m in cg_members.get(nm["en"], [])) if r]
            if ms:
                rel.append(["members", ms])
        elif kind == "dynasty":
            r = eu5_ref("location", gid(g.get("home")))
            if r:
                inf.append(["home", *r])
            cs = [r for r in (eu5_ref("country", c.split(" ")[0]) for c in g.get("countries") or []) if r]
            if cs:
                rel.append(["countries", cs])
        elif kind == "holy_site":
            r = eu5_ref("location", gid(g.get("location")))
            if r:
                inf.append(["location", *r])
            if g.get("type"):
                inf.append(["type", None, str(g["type"]), str(g["type"])])
            for rr in g.get("religions") or []:
                ref_r = eu5_ref("religion", gid(rr))
                if ref_r:
                    inf.append(["religion", *ref_r])
        elif kind in ("god", "religious_aspect", "religious_school"):
            rels_raw = g.get("religions") or ([g["religion"]] if g.get("religion") else [])
            for rr in rels_raw:
                ref_r = eu5_ref("religion", gid(rr))
                if ref_r:
                    inf.append(["religion", *ref_r])
        elif kind == "chivalric_order":
            cs = [r for r in (eu5_ref("country", c.split(" ")[0]) for c in g.get("countries") or []) if r]
            if cs:
                rel.append(["countries", cs])
        elif kind == "language_family":
            ms = [r for r in (eu5_ref("language", by_en["language"].get(lg)) for lg in g.get("languages") or []) if r]
            if ms:
                rel.append(["members", ms])

        meta = {
            "mod": "3838927963", "k": kind, "n": {"en": nm["en"], "zh": nm["zh"]},
            "s": d.get("sources") or [], "f": inf, "r": rel,
        }
        if credits.get((kind, eid)):
            meta["cr"] = credits[(kind, eid)]
        store_entry(meta_shards, tx_data, "eu5", kind, eid, meta, nm, texts)

    # 输出 EU5 index.json（供 pack.mjs 与地图页使用）
    def named_tbl(kind, ids):
        return [[i, (entry_names.get((kind, i)) or {}).get("en", i), (entry_names.get((kind, i)) or {}).get("zh", i)] for i in ids]

    events_tbl = build_eu5_events.build_eu5_events(
        mhe_repo=EU5_EVENTS_REPO,
        root_dir=ROOT,
        out_dir=OUT,
        loc_map=loc_map,
        resolve_loc_name=game_loc.resolve_name,
        entry_names=entry_names,
        eu5_ref=eu5_ref,
        store_entry=store_entry,
        meta_shards=meta_shards,
        tx_data=tx_data,
    )

    eu5_kinds_count = {k: len(v) for k, v in entries_idx.items()} | {
        "location": len(locs_idx),
        "character": len(chars_idx),
        "event": len(events_tbl["rows"]),
    }
    eu5_index = {
        "kinds": eu5_kinds_count,
        "locs": locs_idx,
        "tables": {
            "category": t_cat.ids,
            "owner": named_tbl("country", t_owner.ids),
            "culture": named_tbl("culture", t_cult.ids),
            "religion": named_tbl("religion", t_rel.ids),
            "topography": t_topo.ids,
            "vegetation": t_veg.ids,
            "climate": t_clim.ids,
            "raw_material": t_raw.ids,
            "where": t_where.ids,
        },
        "religion_group": {r: (exp_entities.get(("religion", r), {}).get("game") or {}).get("group", {}).get("id") for r in t_rel.ids},
        "culture_group": {c: ((exp_entities.get(("culture", c), {}).get("game") or {}).get("culture_groups") or [None])[0] for c in t_cult.ids},
        "overlord": {t: ((exp_entities.get(("country", t), {}).get("game") or {}).get("overlord") or "").split(" ")[0] or None for t in t_owner.ids},
        "attr_names": {k: {"en": game_loc.resolve_name(loc_map, [k], "en", k), "zh": game_loc.resolve_name(loc_map, [k], "zh", k)}
                       for k in set(t_topo.ids + t_veg.ids + t_clim.ids + t_raw.ids + t_cat.ids)},
        "capitals": capitals,
        "holyAt": holy_at,
        "entries": entries_idx,
        "chars": chars_idx,
        "events": events_tbl,
    }
    write_json(os.path.join(OUT, "index.json"), eu5_index)

    # 收集全站搜索 & 多语种译名
    for (kind, eid), nm in entry_names.items():
        search_rows.append(("eu5", kind, eid, nm))
        for code in GAME_LANGS["eu5"]:
            if code not in ("en", "zh") and nm.get(code) and nm[code] != nm["en"]:
                names_out[("eu5", code)][kind][eid] = nm[code]

    print(f"[EU5] Done: {sum(eu5_kinds_count.values()):,} entries, links={converter.stats}")
    return eu5_kinds_count, entry_names


# =====================================================================
# 2. EU4 (1 Mod, 3,411 entries: 3,272 provinces + 139 wonders, zh/en)
# =====================================================================
def build_eu4(meta_shards, tx_data, search_rows):
    eu4_credits = load_credits("eu4")
    print("[EU4] Reading provinces & wonders...")
    prov_meta = {}
    for f in sorted(glob.glob(os.path.join(EU4_REPO, "content", "entries", "*", "*.yaml"))):
        d = load_yaml(f)
        if d and d.get("id") is not None:
            prov_meta[str(d["id"])] = d

    wonder_meta = {}
    for f in sorted(glob.glob(os.path.join(EU4_REPO, "content", "wonders", "*.yaml"))):
        d = load_yaml(f)
        if d and d.get("key"):
            wonder_meta[str(d["key"])] = d

    prov_text = {}
    with open(os.path.join(EU4_REPO, "data", "entries.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            prov_text[str(d["id"])] = d

    wonder_text = {}
    with open(os.path.join(EU4_REPO, "data", "wonders.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            wonder_text[str(d["key"])] = d

    entry_names = {}
    wonders_by_prov = defaultdict(list)
    for pid, d in prov_text.items():
        pm = prov_meta.get(pid) or {}
        nms = pm.get("names") or {}
        en = (nms.get("en") or f"Province {pid}").strip()
        zh = zh_val(nms) or en
        entry_names[("province", pid)] = {"en": en, "zh": zh}
    for wid, d in wonder_text.items():
        wm = wonder_meta.get(wid) or {}
        nms = wm.get("names") or {}
        en = (d.get("name_en") or nms.get("en") or wid).strip()
        zh = (d.get("name_zh") or zh_val(nms) or en).strip()
        entry_names[("wonder", wid)] = {"en": en, "zh": zh}
        pinfo = wm.get("province") or {}
        pid = str(pinfo.get("id") or d.get("province") or "")
        if pid and ("province", pid) in entry_names:
            wonders_by_prov[pid].append(wid)

    idx_provs = []
    idx_wonders = []
    regions_count = defaultdict(int)

    for pid in sorted(prov_text.keys(), key=lambda x: int(x) if x.isdigit() else 99999):
        d = prov_text[pid]
        pm = prov_meta.get(pid) or {}
        nm = entry_names[("province", pid)]
        w = pm.get("where") or {}
        w_en = (w.get("en") or "").strip()
        w_zh = zh_val(w) or w_en
        crumbs_en = [x.strip() for x in w_en.split(" / ") if x.strip()]
        crumbs_zh = [x.strip() for x in w_zh.split(" / ") if x.strip()]
        if crumbs_en:
            regions_count[crumbs_en[0]] += 1
        s14 = pm.get("start_1444") or {}
        _, ow_en, ow_zh = parse_tag_pair(s14.get("owner"))
        _, cu_en, cu_zh = parse_key_pair(s14.get("culture"))
        _, re_en, re_zh = parse_key_pair(s14.get("religion"))
        _, tg_en, tg_zh = parse_key_pair(s14.get("trade_goods"))
        dev = s14.get("development")
        dev_str = "/".join(str(x) for x in dev) if isinstance(dev, list) else (str(dev) if dev else "")
        dev_sum = sum(dev) if isinstance(dev, list) and all(isinstance(x, (int, float)) for x in dev) else 0
        cap = str(pm.get("capital") or "").strip()

        inf = [["id", None, pid, pid]]
        if cap:
            inf.append(["capital", None, cap, cap])
        if ow_en:
            inf.append(["owner_1444", None, ow_en, ow_zh])
        if cu_en:
            inf.append(["culture", None, cu_en, cu_zh])
        if re_en:
            inf.append(["religion", None, re_en, re_zh])
        if tg_en:
            inf.append(["trade_goods", None, tg_en, tg_zh])
        if dev_str:
            inf.append(["development", None, dev_str, dev_str])

        rel = []
        ws = [[f"eu4/wonder/{wid}", entry_names[("wonder", wid)]["en"], entry_names[("wonder", wid)]["zh"]]
              for wid in wonders_by_prov.get(pid, [])]
        if ws:
            rel.append(["wonders_here", ws])
        nbs = []
        for nb in pm.get("neighbors") or []:
            nb_id = str(nb).split(" ", 1)[0]
            if ("province", nb_id) in entry_names:
                nnm = entry_names[("province", nb_id)]
                nbs.append([f"eu4/province/{nb_id}", nnm["en"], nnm["zh"]])
        if nbs:
            rel.append(["neighbors", nbs])

        meta = {
            "mod": "3833082096", "k": "province", "n": nm,
            "s": d.get("sources") or [], "c": {"en": crumbs_en, "zh": crumbs_zh},
            "f": inf, "r": rel,
        }
        if ("province", pid) in eu4_credits:
            meta["cr"] = eu4_credits[("province", pid)]
        texts = {"en": (d.get("en") or "").strip(), "zh": (d.get("zh") or "").strip()}
        store_entry(meta_shards, tx_data, "eu4", "province", pid, meta, nm, texts)
        idx_provs.append([
            pid, nm["en"], nm["zh"],
            crumbs_en[0] if len(crumbs_en) > 0 else "",
            crumbs_zh[0] if len(crumbs_zh) > 0 else "",
            crumbs_en[-1] if crumbs_en else "",
            crumbs_zh[-1] if crumbs_zh else "",
            ow_en or "", ow_zh or "",
            cu_en or "", cu_zh or "",
            re_en or "", re_zh or "",
            dev_sum,
        ])
        search_rows.append(("eu4", "province", pid, nm))

    for wid in sorted(wonder_text.keys()):
        d = wonder_text[wid]
        wm = wonder_meta.get(wid) or {}
        nm = entry_names[("wonder", wid)]
        w = wm.get("where") or {}
        w_en = (w.get("en") or "").strip()
        w_zh = zh_val(w) or w_en
        crumbs_en = [x.strip() for x in w_en.split(" / ") if x.strip()]
        crumbs_zh = [x.strip() for x in w_zh.split(" / ") if x.strip()]
        pinfo = wm.get("province") or {}
        pid = str(pinfo.get("id") or d.get("province") or "")
        inf = []
        if pid and ("province", pid) in entry_names:
            pnm = entry_names[("province", pid)]
            inf.append(["province", f"eu4/province/{pid}", pnm["en"], pnm["zh"]])
        ginfo = wm.get("game") or {}
        if ginfo.get("starting_tier") is not None:
            st = str(ginfo["starting_tier"])
            inf.append(["starting_tier", None, st, st])
        meta = {
            "mod": "3833082096", "k": "wonder", "n": nm,
            "s": d.get("sources") or [], "c": {"en": crumbs_en, "zh": crumbs_zh},
            "f": inf, "r": [],
        }
        if ("wonder", wid) in eu4_credits:
            meta["cr"] = eu4_credits[("wonder", wid)]
        texts = {"en": (d.get("en") or "").strip(), "zh": (d.get("zh") or "").strip()}
        store_entry(meta_shards, tx_data, "eu4", "wonder", wid, meta, nm, texts)
        pnm = entry_names.get(("province", pid), {"en": "", "zh": ""})
        idx_wonders.append([
            wid, nm["en"], nm["zh"],
            pid, pnm["en"], pnm["zh"],
            crumbs_en[0] if crumbs_en else "", crumbs_zh[0] if crumbs_zh else "",
        ])
        search_rows.append(("eu4", "wonder", wid, nm))

    write_json(os.path.join(OUT, "idx-eu4.json"), {"province": idx_provs, "wonder": idx_wonders})
    # 门户精选：按发展度排前 12 个省份 + 12 个代表奇观
    top_provs = sorted(idx_provs, key=lambda r: (-r[13], r[1]))[:12]
    featured_wonders = idx_wonders[:12]
    write_json(os.path.join(OUT, "portal", "eu4.json"), {
        "counts": {"province": len(idx_provs), "wonder": len(idx_wonders)},
        "featured": {
            "province": [[r[0], r[1], r[2]] for r in top_provs],
            "wonder": [[r[0], r[1], r[2]] for r in featured_wonders],
        },
    })
    print(f"[EU4] Done: {len(idx_provs)} provinces, {len(idx_wonders)} wonders")
    return {"province": len(idx_provs), "wonder": len(idx_wonders)}, entry_names


# =====================================================================
# 3. CK3 (1 Mod, 9 languages)
# =====================================================================
def build_ck3(meta_shards, tx_data, search_rows, names_out):
    print("[CK3] Loading official 9-lang localization...")
    langs = GAME_LANGS["ck3"]
    loc_map = game_loc.load_game("ck3", langs)

    entities = {}
    with open(os.path.join(CK3_REPO, "data", "entities.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            entities[(d["kind"], d["id"])] = d

    entries = {}
    with open(os.path.join(CK3_REPO, "data", "entries.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            entries[(d["kind"], d["id"])] = d

    tr_map = load_translations_jsonl(CK3_REPO, langs)
    yml_map = load_latest_dist_yml(mod_sources.dist_dir("ck3-descriptions-expanded"), langs)

    TITLE_KINDS = set(CK3_TITLE_KINDS)
    for (kind, _eid), ent in entities.items():
        if (ent.get("facts") or {}).get("rank") in CK3_TITLE_RANKS:
            TITLE_KINDS.add(kind)
    _ck3_game_dir = pathlib.Path(MOD_ROOT) / "_gamefiles" / "ck3" / "game"
    ck3_name_meta = ck3_names.load_ck3_name_metadata(_ck3_game_dir)
    dyn_loc_by_id = {k: v["name"] for k, v in ck3_name_meta["dynasty"].items() if "name" in v}
    title_kind_by_id = {}
    pillar_kind_by_id = {}
    valid_entries = set(entries.keys())
    entry_names = {}

    for (kind, eid), d in entries.items():
        if kind in TITLE_KINDS:
            title_kind_by_id[eid] = kind
        elif kind in ("language", "heritage"):
            pillar_kind_by_id[eid] = kind
        ent = entities.get((kind, eid), {})
        en_fb = (d.get("name_en") or ent.get("en") or eid).strip()
        zh_fb = (d.get("name_zh") or ent.get("zh") or en_fb).strip()
        cand = [eid]
        if kind == "house":
            cand = [f"dynn_{eid}", eid]
        elif kind in ("language", "heritage"):
            cand = [f"{eid}_name", eid]
        elif kind == "culture":
            cand = [eid, f"{eid}_name"]
        elif kind == "holy_site":
            cand = [f"holy_site_{eid}_name", eid]
        elif kind == "project":
            cand = [eid, f"{eid}_name"]
        if kind == "character":
            nm = ck3_names.format_ck3_character_names(eid, ent, en_fb, zh_fb, loc_map, langs, ck3_name_meta)
        else:
            nm = {}
            for code in langs:
                fb = zh_fb if code == "zh" else en_fb
                nm[code] = game_loc.resolve_name(loc_map, cand, code, fb)
        entry_names[(kind, eid)] = nm

    fb_names = {}
    for (k, eid), ent in entities.items():
        if ent.get("en") or ent.get("zh"):
            fb_names[eid] = {"en": ent.get("en") or eid, "zh": ent.get("zh") or ent.get("en") or eid}
    converter = LinkConverter(
        "ck3", loc_map, valid_entries, entry_names,
        extra_maps={"title_kind": title_kind_by_id, "pillar_kind": pillar_kind_by_id, "fallback_names": fb_names, "dynasty_loc": dyn_loc_by_id},
    )

    def ck3_yml_key(kind, eid):
        if kind in TITLE_KINDS:
            return f"ck3de_title_{eid}"
        if kind == "character":
            return f"ck3de_p1171_{eid}"
        if kind == "dynasty":
            return f"ck3de_dynasty_{eid}"
        if kind == "house":
            return f"ck3de_house_{eid}"
        if kind == "culture":
            return f"ck3de_culture_{eid}"
        if kind == "holy_site":
            return f"ck3de_holy_{eid}"
        return f"{eid}_desc"

    def ck3_ref(kind, eid, fb_en=None, fb_zh=None):
        if not eid:
            return None
        if kind == "title":
            kind = title_kind_by_id.get(eid)
        if kind and (kind, eid) in entry_names:
            nm = entry_names[(kind, eid)]
            return [f"ck3/{kind}/{eid}", nm["en"], nm["zh"]]
        if fb_en or fb_zh:
            en = game_loc.expand(loc_map, fb_en or fb_zh, "en")
            zh = game_loc.expand(loc_map, fb_zh or fb_en, "zh")
            return [None, en, zh]
        return None

    idx_by_kind = defaultdict(list)
    featured = defaultdict(list)
    ck3_credits = load_credits("ck3")

    for (kind, eid) in sorted(entries.keys()):
        d = entries[(kind, eid)]
        ent = entities.get((kind, eid), {})
        facts = ent.get("facts") or {}
        nm = entry_names[(kind, eid)]
        yk = ck3_yml_key(kind, eid)
        texts = {}
        for code in langs:
            if code == "en":
                plain = (d.get("en") or "").strip()
            elif code == "zh":
                plain = (d.get("zh") or "").strip()
            else:
                plain = (tr_map.get(code, {}).get(f"{kind}/{eid}") or d.get("en") or "").strip()
            yml_raw = yml_map[code].get(yk)
            texts[code] = converter.convert(yml_raw, plain, kind, eid, code)

        inf, rel = [], []
        crumbs_en, crumbs_zh = [], []
        parent_en, parent_zh = "", ""

        if kind in TITLE_KINDS:
            parents = list(reversed(facts.get("parents") or []))
            for p in parents:
                crumbs_en.append(p.get("en") or p.get("id"))
                crumbs_zh.append(p.get("zh") or p.get("en") or p.get("id"))
            if parents:
                p0 = parents[-1]
                parent_en, parent_zh = p0.get("en") or "", p0.get("zh") or ""
                r = ck3_ref("title", p0.get("id"), parent_en, parent_zh)
                if r:
                    inf.append(["liege", *r])
            cap = facts.get("capital")
            if isinstance(cap, dict) and cap.get("id"):
                r = ck3_ref("title", cap["id"], cap.get("en"), cap.get("zh"))
                if r:
                    inf.append(["capital", *r])
            c1066 = facts.get("culture_1066")
            if isinstance(c1066, dict) and c1066.get("id"):
                r = ck3_ref("culture", c1066["id"], c1066.get("en"), c1066.get("zh"))
                if r:
                    inf.append(["culture", *r])
            f1066 = facts.get("faith_1066")
            if isinstance(f1066, list) and f1066:
                f0 = f1066[0]
                if isinstance(f0, dict):
                    inf.append(["faith", None, f0.get("en") or f0.get("id"), f0.get("zh") or f0.get("en") or f0.get("id")])
            elif isinstance(f1066, dict):
                inf.append(["faith", None, f1066.get("en") or f1066.get("id"), f1066.get("zh") or f1066.get("en") or f1066.get("id")])
            h1066 = facts.get("holder_1066")
            if isinstance(h1066, dict) and h1066.get("id"):
                r = ck3_ref("character", str(h1066["id"]), h1066.get("en"), h1066.get("zh"))
                if r:
                    inf.append(["holder_1066", *r])
            children = [ck3_ref("title", ch.get("id"), ch.get("en"), ch.get("zh")) for ch in facts.get("children") or [] if isinstance(ch, dict)]
            children = [x for x in children if x]
            if children:
                rel.append(["sub_titles", children])
            hs = [ck3_ref("holy_site", h.get("id"), h.get("en"), h.get("zh")) for h in facts.get("holy_sites") or [] if isinstance(h, dict)]
            hs = [x for x in hs if x]
            if hs:
                rel.append(["holy_here", hs])
        elif kind == "character":
            cu = facts.get("culture")
            if isinstance(cu, dict) and cu.get("id"):
                r = ck3_ref("culture", cu["id"], cu.get("en"), cu.get("zh"))
                if r:
                    inf.append(["culture", *r])
                    parent_en, parent_zh = r[1], r[2]
            ts = [ck3_ref("title", t.get("id"), t.get("en"), t.get("zh")) for t in facts.get("titles") or [] if isinstance(t, dict)]
            ts = [x for x in ts if x]
            if ts:
                rel.append(["titles", ts])
                if not parent_en:
                    parent_en, parent_zh = ts[0][1], ts[0][2]
        elif kind == "culture":
            he = facts.get("heritage")
            if isinstance(he, dict) and he.get("id"):
                r = ck3_ref("heritage", he["id"], he.get("en"), he.get("zh"))
                if r:
                    inf.append(["heritage", *r])
                    parent_en, parent_zh = r[1], r[2]
            lg = facts.get("language")
            if isinstance(lg, dict) and lg.get("id"):
                r = ck3_ref("language", lg["id"], lg.get("en"), lg.get("zh"))
                if r:
                    inf.append(["language", *r])
        elif kind in ("heritage", "language"):
            cs = [ck3_ref("culture", c.get("id"), c.get("en"), c.get("zh")) for c in facts.get("cultures") or [] if isinstance(c, dict)]
            cs = [x for x in cs if x]
            if cs:
                rel.append(["members", cs])
        elif kind == "holy_site":
            co = facts.get("county")
            if isinstance(co, dict) and co.get("id"):
                r = ck3_ref("title", co["id"], co.get("en"), co.get("zh"))
                if r:
                    inf.append(["location", *r])
                    parent_en, parent_zh = r[1], r[2]
        elif kind == "dynasty":
            cu = facts.get("culture")
            if isinstance(cu, dict) and cu.get("id"):
                r = ck3_ref("culture", cu["id"], cu.get("en"), cu.get("zh"))
                if r:
                    inf.append(["culture", *r])
                    parent_en, parent_zh = r[1], r[2]
            ms = [ck3_ref("character", str(h.get("id")), h.get("en"), h.get("zh")) for h in (facts.get("recorded_holders") or [])[:12] if isinstance(h, dict) and h.get("id")]
            ms = [x for x in ms if x]
            if ms:
                rel.append(["members", ms])
        elif kind == "house":
            dy = facts.get("dynasty")
            if isinstance(dy, dict) and (dy.get("en") or dy.get("zh")):
                r = ck3_ref("dynasty", str(dy["id"]), dy.get("en"), dy.get("zh")) if dy.get("id") else [None, dy.get("en") or dy.get("zh"), dy.get("zh") or dy.get("en")]
                if r:
                    inf.append(["dynasty", *r])
                    parent_en, parent_zh = r[1], r[2]

        meta = {
            "mod": "3846107142", "k": kind, "n": {"en": nm["en"], "zh": nm["zh"]},
            "s": [], "c": {"en": crumbs_en, "zh": crumbs_zh}, "f": inf, "r": rel,
        }
        if (kind, eid) in ck3_credits:
            meta["cr"] = ck3_credits[(kind, eid)]
        store_entry(meta_shards, tx_data, "ck3", kind, eid, meta, nm, texts)
        idx_by_kind[kind].append([eid, nm["en"], nm["zh"], parent_en, parent_zh])
        if len(featured[kind]) < 8 and (ent.get("priority") == "high" or len(featured[kind]) < 6):
            featured[kind].append([eid, nm["en"], nm["zh"]])
        search_rows.append(("ck3", kind, eid, nm))
        for code in langs:
            if code not in ("en", "zh") and nm.get(code) and nm[code] != nm["en"]:
                names_out[("ck3", code)][kind][eid] = nm[code]

    ck3_events_tbl, ck3_event_simple_rows = build_ck3_events.build_ck3_events(
        ck3_events_repo=CK3_EVENTS_REPO,
        ck3_events_art_root=CK3_EVENTS_ART_ROOT,
        root_dir=ROOT,
        out_dir=OUT,
        loc_map=loc_map,
        resolve_loc_name=game_loc.resolve_name,
        entry_names=entry_names,
        title_kind_by_id=title_kind_by_id,
        pillar_kind_by_id=pillar_kind_by_id,
        ck3_ref=ck3_ref,
        store_entry=store_entry,
        meta_shards=meta_shards,
        tx_data=tx_data,
    )
    idx_by_kind["event"] = ck3_event_simple_rows
    featured_ev_ids = [
        "ck3he_travel.0001",
        "ck3he_east_asia.0001",
        "ck3he_global_chains.0001",
        "ck3he_islamic.0001",
        "ck3he_west_europe.0001",
        "ck3he_india_africa_steppe.0001",
    ]
    for feid in featured_ev_ids:
        fnm = entry_names.get(("event", feid))
        if fnm:
            featured["event"].append([feid, fnm["en"], fnm["zh"]])
    if len(featured["event"]) < 6:
        for row in ck3_event_simple_rows:
            if len(featured["event"]) >= 6:
                break
            if not any(x[0] == row[0] for x in featured["event"]):
                featured["event"].append([row[0], row[1], row[2]])
    for row in ck3_event_simple_rows:
        eid = row[0]
        nm = entry_names[("event", eid)]
        search_rows.append(("ck3", "event", eid, nm))
        for code in langs:
            if code not in ("en", "zh") and nm.get(code) and nm[code] != nm["en"]:
                names_out[("ck3", code)]["event"][eid] = nm[code]

    write_json(os.path.join(OUT, "idx-ck3.json"), idx_by_kind)
    write_json(os.path.join(OUT, "idx-ck3-events.json"), ck3_events_tbl)
    counts = {k: len(v) for k, v in idx_by_kind.items()}
    ordered_kinds = resolve_and_warn_kinds("ck3", counts)
    write_json(os.path.join(OUT, "portal", "ck3.json"), {
        "counts": counts,
        "featured": {k: featured[k][:6] for k in ordered_kinds if k in counts},
    })
    print(f"[CK3] Done: {sum(counts.values()):,} entries, links={converter.stats}")
    return counts, entry_names


# =====================================================================
# 4. Victoria 3 (1 Mod, 6,957 entries, 13 kinds, 11 languages)
# =====================================================================
def build_v3(meta_shards, tx_data, search_rows, names_out):
    v3_credits = load_credits("v3")
    print("[V3] Loading official 11-lang localization...")
    langs = GAME_LANGS["v3"]
    loc_map = game_loc.load_game("v3", langs)

    entities = {}
    with open(os.path.join(V3_REPO, "data", "entities.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            entities[(d["kind"], d["id"])] = d

    entries = {}
    with open(os.path.join(V3_REPO, "data", "entries.jsonl"), encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            entries[(d["kind"], d["id"])] = d

    tr_map = load_translations_jsonl(V3_REPO, langs)
    yml_map = load_latest_dist_yml(mod_sources.dist_dir("v3-descriptions-expanded"), langs)

    COUNTRY_KINDS = {"starting_country", "formable_country", "other_country"}
    country_kind_by_id = {}
    valid_entries = set(entries.keys())
    entry_names = {}

    for (kind, eid) in entries.keys():
        if kind in COUNTRY_KINDS:
            country_kind_by_id[eid] = kind
        ent = entities.get((kind, eid), {})
        en_fb = (ent.get("en") or eid).strip()
        zh_fb = (ent.get("zh") or en_fb).strip()
        cand = [eid]
        if kind == "hub":
            # hub 的名字在 facts.names[0]
            hnames = (ent.get("facts") or {}).get("names") or []
            if hnames and isinstance(hnames[0], dict):
                en_fb = hnames[0].get("en") or en_fb
                zh_fb = hnames[0].get("zh") or zh_fb
                cand = [f"HUB_NAME_{ent.get('group','')}_{hnames[0].get('role','')}", eid]
        elif kind == "character":
            cand = []
        nm = {}
        for code in langs:
            if not cand:
                nm[code] = game_loc.expand(loc_map, zh_fb, "zh") if code == "zh" else game_loc.expand(loc_map, en_fb, "en")
            else:
                fb = zh_fb if code == "zh" else en_fb
                nm[code] = game_loc.resolve_name(loc_map, cand, code, fb)
        entry_names[(kind, eid)] = nm

    converter = LinkConverter("v3", loc_map, valid_entries, entry_names)

    def v3_yml_key(kind, eid):
        if kind == "hub":
            return f"v3de_hubs_{eid}"
        if kind == "character":
            return f"v3de_character_{eid}"
        if kind == "state":
            return f"v3de_state_{eid}"
        if kind in ("starting_country", "other_country"):
            return f"v3de_ctry_{eid}"
        if kind == "formable_country":
            return f"v3de_formable_country_{eid}"
        if kind == "culture":
            return f"v3de_culture_{eid}"
        if kind == "company":
            return f"v3de_comp_{eid}"
        if kind == "region":
            return f"v3de_region_{eid}"
        if kind == "good":
            return f"v3de_good_{eid}"
        if kind == "religion":
            return f"v3de_religion_{eid}"
        if kind == "monument":
            return f"{eid}_desc"
        return f"v3de_trait_{eid}"

    def v3_ref(kind, eid, fb_en=None, fb_zh=None):
        if not eid:
            return None
        if kind == "country":
            kind = country_kind_by_id.get(eid)
        if kind and (kind, eid) in entry_names:
            nm = entry_names[(kind, eid)]
            return [f"v3/{kind}/{eid}", nm["en"], nm["zh"]]
        if fb_en or fb_zh:
            en = game_loc.expand(loc_map, fb_en or fb_zh, "en")
            zh = game_loc.expand(loc_map, fb_zh or fb_en, "zh")
            return [None, en, zh]
        return None

    idx_by_kind = defaultdict(list)
    featured = defaultdict(list)

    for (kind, eid) in sorted(entries.keys()):
        d = entries[(kind, eid)]
        ent = entities.get((kind, eid), {})
        facts = ent.get("facts") or {}
        nm = entry_names[(kind, eid)]
        yk = v3_yml_key(kind, eid)
        texts = {}
        for code in langs:
            if code == "en":
                plain = (d.get("en") or "").strip()
            elif code == "zh":
                plain = (d.get("zh") or "").strip()
            else:
                plain = (tr_map.get(code, {}).get(f"{kind}/{eid}") or d.get("en") or "").strip()
            yml_raw = yml_map[code].get(yk)
            texts[code] = converter.convert(yml_raw, plain, kind, eid, code)

        inf, rel = [], []
        crumbs_en, crumbs_zh = [], []
        parent_en, parent_zh = "", ""

        if kind == "region":
            sts = [v3_ref("state", s.get("id"), s.get("en"), s.get("zh")) for s in facts.get("states") or [] if isinstance(s, dict)]
            sts = [x for x in sts if x]
            if sts:
                rel.append(["states", sts])
        elif kind == "state":
            rg = facts.get("region")
            if isinstance(rg, dict) and rg.get("id"):
                r = v3_ref("region", rg["id"], rg.get("en"), rg.get("zh"))
                if r:
                    inf.append(["region", *r])
                    crumbs_en.append(r[1])
                    crumbs_zh.append(r[2])
                    parent_en, parent_zh = r[1], r[2]
            if facts.get("arable_land"):
                al = str(facts["arable_land"])
                inf.append(["arable_land", None, al, al])
            ows = [v3_ref("country", o.get("id"), o.get("en"), o.get("zh")) for o in facts.get("owners_1836") or [] if isinstance(o, dict)]
            ows = [x for x in ows if x]
            if ows:
                inf.append(["owner_1836", *ows[0]])
            cts = [v3_ref("hub", c.get("id"), c.get("en"), c.get("zh")) for c in facts.get("centres") or [] if isinstance(c, dict)]
            cts = [x for x in cts if x]
            if cts:
                rel.append(["hubs", cts])
            trs = [v3_ref("trait", t.get("id") if isinstance(t, dict) else t) for t in facts.get("traits") or []]
            trs = [x for x in trs if x]
            if trs:
                rel.append(["traits", trs])
        elif kind == "hub":
            st = facts.get("state")
            if isinstance(st, dict) and st.get("id"):
                r = v3_ref("state", st["id"], st.get("en"), st.get("zh"))
                if r:
                    inf.append(["state", *r])
                    crumbs_en.append(r[1])
                    crumbs_zh.append(r[2])
                    parent_en, parent_zh = r[1], r[2]
        elif kind in COUNTRY_KINDS:
            cap = facts.get("capital")
            if isinstance(cap, dict) and cap.get("id"):
                r = v3_ref("state", cap["id"], cap.get("en"), cap.get("zh"))
                if r:
                    inf.append(["capital", *r])
                    parent_en, parent_zh = r[1], r[2]
            cus = [v3_ref("culture", c.get("id"), c.get("en"), c.get("zh")) for c in facts.get("cultures") or [] if isinstance(c, dict)]
            cus = [x for x in cus if x]
            if cus:
                inf.append(["culture", *cus[0]])
            terr = [v3_ref("state", s.get("id"), s.get("en"), s.get("zh")) for s in facts.get("territory_1836") or [] if isinstance(s, dict)]
            terr = [x for x in terr if x]
            if terr:
                rel.append(["states", terr])
        elif kind == "culture":
            r = v3_ref("religion", facts.get("religion"))
            if r:
                inf.append(["religion", *r])
                parent_en, parent_zh = r[1], r[2]
            lpr = [v3_ref("state", s.get("id"), s.get("en"), s.get("zh")) for s in facts.get("largest_pop_regions") or [] if isinstance(s, dict)]
            lpr = [x for x in lpr if x]
            if lpr:
                rel.append(["states", lpr])
        elif kind == "trait":
            ex = [v3_ref("state", s.get("id"), s.get("en"), s.get("zh")) for s in facts.get("state_examples") or [] if isinstance(s, dict)]
            ex = [x for x in ex if x]
            if ex:
                rel.append(["states", ex])
        elif kind == "character":
            r = v3_ref("culture", facts.get("culture"))
            if r:
                inf.append(["culture", *r])
                parent_en, parent_zh = r[1], r[2]
            rr = v3_ref("religion", facts.get("religion"))
            if rr:
                inf.append(["religion", *rr])

        meta = {
            "mod": "3845677160", "k": kind, "n": {"en": nm["en"], "zh": nm["zh"]},
            "s": [], "c": {"en": crumbs_en, "zh": crumbs_zh}, "f": inf, "r": rel,
        }
        if (kind, eid) in v3_credits:
            meta["cr"] = v3_credits[(kind, eid)]
        store_entry(meta_shards, tx_data, "v3", kind, eid, meta, nm, texts)
        idx_by_kind[kind].append([eid, nm["en"], nm["zh"], parent_en, parent_zh])
        if len(featured[kind]) < 8 and (ent.get("priority") == "high" or len(featured[kind]) < 6):
            featured[kind].append([eid, nm["en"], nm["zh"]])
        search_rows.append(("v3", kind, eid, nm))
        for code in langs:
            if code not in ("en", "zh") and nm.get(code) and nm[code] != nm["en"]:
                names_out[("v3", code)][kind][eid] = nm[code]

    write_json(os.path.join(OUT, "idx-v3.json"), idx_by_kind)
    counts = {k: len(v) for k, v in idx_by_kind.items()}
    ordered_kinds = resolve_and_warn_kinds("v3", counts)
    write_json(os.path.join(OUT, "portal", "v3.json"), {
        "counts": counts,
        "featured": {k: featured[k][:6] for k in ordered_kinds if k in counts},
    })
    print(f"[V3] Done: {sum(counts.values()):,} entries, links={converter.stats}")
    return counts, entry_names


def main():
    os.makedirs(OUT, exist_ok=True)
    # 清理旧的 m/, tx/, names/, search/, art/, t/, p/
    for sub in ("m", "tx", "names", "search", "portal", "art", "t", "p"):
        shutil.rmtree(os.path.join(OUT, sub), ignore_errors=True)

    _SEARCH_ALIASES.clear()
    meta_shards = defaultdict(lambda: defaultdict(dict))
    tx_data = defaultdict(lambda: defaultdict(dict))
    search_rows = []
    names_out = defaultdict(lambda: defaultdict(dict))

    eu5_counts, eu5_names = build_eu5(meta_shards, tx_data, search_rows, names_out)
    eu4_counts, eu4_names = build_eu4(meta_shards, tx_data, search_rows)
    ck3_counts, ck3_names = build_ck3(meta_shards, tx_data, search_rows, names_out)
    v3_counts, v3_names = build_v3(meta_shards, tx_data, search_rows, names_out)

    print("[Write] Writing shared metadata shards...")
    m_files = 0
    for (game, bucket), shards in meta_shards.items():
        for sid, body in shards.items():
            write_json(os.path.join(OUT, "m", game, bucket, f"{sid:03d}.json"), body)
            m_files += 1

    print("[Write] Writing 11-lang localized text shards...")
    tx_files = 0
    for (game, lang, bucket), shards in tx_data.items():
        for sid, body in shards.items():
            write_json(os.path.join(OUT, "tx", game, lang, bucket, f"{sid:03d}.json"), body)
            tx_files += 1

    print("[Write] Writing per-language localized names...")
    n_files = 0
    for (game, lang), by_kind in names_out.items():
        write_json(os.path.join(OUT, "names", game, f"{lang}.json"), by_kind)
        n_files += 1

    print("[Write] Writing 11-lang cross-game search indices...")
    # 紧凑格式：{games: [...], kinds: [...], rows: [[gameIdx, kindIdx, id, primaryName, altName], ...]}
    game_list = ["eu5", "eu4", "ck3", "v3"]
    game_idx = {g: i for i, g in enumerate(game_list)}
    all_kinds = []
    kind_idx = {}
    for _, k, _, _ in search_rows:
        if k not in kind_idx:
            kind_idx[k] = len(all_kinds)
            all_kinds.append(k)
    for lang in LANG_CODES:
        rows = []
        for g, k, eid, nm in search_rows:
            pri = nm.get(lang) or nm.get("en") or nm.get("zh") or eid
            alt_lang = "en" if lang != "en" else "zh"
            alt = nm.get(alt_lang) or ""
            if alt == pri:
                alt = ""
            al_str = aliases.aliases_for_lang(_SEARCH_ALIASES.get((g, k, str(eid))), lang, pri, alt)
            if al_str:
                rows.append([game_idx[g], kind_idx[k], eid, pri, alt, al_str])
            elif alt:
                rows.append([game_idx[g], kind_idx[k], eid, pri, alt])
            else:
                rows.append([game_idx[g], kind_idx[k], eid, pri])
        write_json(os.path.join(OUT, "search", f"{lang}.json"), {
            "games": game_list, "kinds": all_kinds, "rows": rows,
        })

    eu5_kinds = resolve_and_warn_kinds("eu5", eu5_counts)
    eu4_kinds = resolve_and_warn_kinds("eu4", eu4_counts)
    ck3_kinds, _ = resolve_game_kinds("ck3", ck3_counts.keys())
    v3_kinds, _ = resolve_game_kinds("v3", v3_counts.keys())

    # 写入总 manifest（供 build_pages.py、finalize.mjs 与 worker 使用）
    manifest = {
        "games": {
            "eu5": {"counts": eu5_counts, "kinds": eu5_kinds, "total": sum(eu5_counts.values()), "langs": GAME_LANGS["eu5"]},
            "eu4": {"counts": eu4_counts, "kinds": eu4_kinds, "total": sum(eu4_counts.values()), "langs": GAME_LANGS["eu4"]},
            "ck3": {"counts": ck3_counts, "kinds": ck3_kinds, "total": sum(ck3_counts.values()), "langs": GAME_LANGS["ck3"]},
            "v3":  {"counts": v3_counts,  "kinds": v3_kinds,  "total": sum(v3_counts.values()),  "langs": GAME_LANGS["v3"]},
        },
        "total": sum(eu5_counts.values()) + sum(eu4_counts.values()) + sum(ck3_counts.values()) + sum(v3_counts.values()),
        "metaShards": {f"{g}:{b}": n for (g, b), n in META_SHARDS.items()},
        "txShards": {
            f"{g}:{l}:{b}": tx_shards(g, b, l)
            for g in game_list
            for l in GAME_LANGS[g]
            for b in (
                ["location", "character", "event", "other"] if g == "eu5"
                else (["all", "event"] if g == "ck3" else ["all"])
            )
        },
    }
    write_json(os.path.join(OUT, "manifest.json"), manifest)
    # 网站展示的 Mod 版本号来自各仓库最新发布标签（web/src/shared.js 导入）
    vers = mod_sources.versions(MODS)
    with open(os.path.join(ROOT, "web", "src", "mod-versions.js"), "w", encoding="utf-8") as fh:
        fh.write("// 由 build/build_data.py 按各 Mod 仓库最新发布标签生成，勿手改\n")
        fh.write("export default " + json.dumps(vers, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
    print("[Versions]", ", ".join(f"{MODS[k]['repo']} {v}" for k, v in sorted(vers.items())))
    print(f"ALL DONE! total={manifest['total']:,} entries | m_files={m_files} | tx_files={tx_files} | name_files={n_files} | search_files={len(LANG_CODES)}")


if __name__ == "__main__":
    main()

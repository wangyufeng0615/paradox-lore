"""Build CK3 More Historical Events entries, 9-lang texts, plaques, and 800x320 WebP artworks."""
from __future__ import annotations

import glob
import json
import os
import re
import shutil
import subprocess

from i18n import CK3_EVENTS_MOD_ID, CODE_TO_PDX, GAME_LANGS

# 9 clean Regional / Civilization categories (key, zh, en)
CK3_PACK_GROUPS = [
    ("east_asia", "东亚与东南亚", "East & Southeast Asia"),
    ("west_europe", "西欧", "Western Europe"),
    ("central_north", "中北欧与意大利", "Central, North & Italy"),
    ("east_europe", "东欧与拜占庭", "Eastern Europe & Byzantium"),
    ("islamic", "伊斯兰世界", "Islamic World & MENA"),
    ("india", "印度与南亚", "India & South Asia"),
    ("africa", "撒哈拉以南非洲", "Sub-Saharan Africa"),
    ("steppe", "草原与吐蕃", "Steppe & Tibet"),
    ("global", "跨洲风云与天象", "Global Waves & Skies"),
]
CK3_PACK_IDX = {k: i for i, (k, _, _) in enumerate(CK3_PACK_GROUPS)}

CK3_ERA_GROUPS = [
    ("9-10c", "9–10世纪 (867–999)", "9th–10th c. (867–999)"),
    ("11c", "11世纪 (1000–1099)", "11th c. (1000–1099)"),
    ("12c", "12世纪 (1100–1199)", "12th c. (1100–1199)"),
    ("13c", "13世纪 (1200–1299)", "13th c. (1200–1299)"),
    ("14c", "14世纪 (1300–1399)", "14th c. (1300–1399)"),
    ("15c", "15世纪 (1400–1453)", "15th c. (1400–1453)"),
]
CK3_ERA_IDX = {k: i for i, (k, _, _) in enumerate(CK3_ERA_GROUPS)}

CK3_TRACK_GROUPS = [
    ("yearly_pulse", "编年史事件", "Chronicle Event"),
    ("travel", "巡游见闻", "Travel Chronicle"),
    ("chain", "历史事件链", "Event Chain"),
    ("bookmark_opening", "剧本开局", "Bookmark Opening"),
    ("global_wave", "世界浪潮", "Global Wave"),
]
CK3_TRACK_IDX = {k: i for i, (k, _, _) in enumerate(CK3_TRACK_GROUPS)}

def _prod_jsonl_files(directory: str) -> list[str]:
    """Return all production *.jsonl files in directory, skipping dev probe_*.jsonl."""
    return [
        fp for fp in sorted(glob.glob(os.path.join(directory, "*.jsonl")))
        if not os.path.basename(fp).startswith("probe")
    ]
BRACKET_RE = re.compile(r"\[([^\]]+)\]")
CALL_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)\(\s*'([^']+)'\s*\)\.([A-Za-z0-9_]+)$")
TITLE_CALL_RE = re.compile(r"\[GetTitleByKey\(\s*'([^']+)'\s*\)\.[A-Za-z0-9_]+\]")
CULTURE_CALL_RE = re.compile(r"\[GetCultureByKey\(\s*'([^']+)'\s*\)\.[A-Za-z0-9_]+\]")
PILLAR_CALL_RE = re.compile(r"\[GetCulturePillar\(\s*'([^']+)'\s*\)\.[A-Za-z0-9_]+\]")
OUTER_QUOTES = (("《", "》"), ("『", "』"), ("「", "」"), ("«", "»"), ("“", "”"), ('"', '"'), ("'", "'"))


def _strip_quotes(val: str) -> str:
    val = (val or "").strip()
    changed = True
    while changed and len(val) >= 2:
        changed = False
        for o, c in OUTER_QUOTES:
            if val.startswith(o) and val.endswith(c):
                val = val[len(o):-len(c)].strip()
                changed = True
                break
    return val


def _humanize_id(raw: str) -> str:
    s = re.sub(r"^(?:[hbdkce]_|heritage_|language_|faith_|religion_)", "", raw or "")
    s = re.sub(r"_(?:faith|religion|heritage|language)$", "", s)
    return " ".join(w.capitalize() for w in s.split("_") if w)


def _classify_era(min_y, max_y) -> tuple[str, str]:
    y1 = int(min_y) if isinstance(min_y, (int, float)) else None
    y2 = int(max_y) if isinstance(max_y, (int, float)) else None
    if y1 and y2:
        year_str = f"{y1}" if y1 == y2 else f"{y1}–{y2}"
        mid = (y1 + y2) // 2
    elif y1:
        year_str = f"{y1}+"
        mid = y1
    elif y2:
        year_str = f"≤{y2}"
        mid = y2
    else:
        return "12c", ""
    if mid < 1000:
        return "9-10c", year_str
    if mid < 1100:
        return "11c", year_str
    if mid < 1200:
        return "12c", year_str
    if mid < 1300:
        return "13c", year_str
    if mid < 1400:
        return "14c", year_str
    return "15c", year_str


def _classify_track(ev: dict) -> str:
    if ev.get("chain"):
        return "chain"
    tr = ev.get("track") or "yearly_pulse"
    return tr if tr in CK3_TRACK_IDX else "yearly_pulse"


def _find_raw_artwork(art_roots: list[str], artwork_id: str) -> str | None:
    for root in art_roots:
        raw_dir = os.path.join(root, "assets", "artworks", "raw")
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            p = os.path.join(raw_dir, f"{artwork_id}{ext}")
            if os.path.isfile(p):
                return p
    for root in art_roots:
        prev_p = os.path.join(root, "assets", "artworks", "previews", f"{artwork_id}.jpg")
        if os.path.isfile(prev_p):
            return prev_p
    return None


def sync_ck3_event_artworks(
    art_roots: list[str],
    root_dir: str,
    out_dir: str,
    needed_art_specs: dict[str, dict],
) -> set[str]:
    cache_dir = os.path.join(root_dir, "build", "cache", "art_webp_ck3")
    pub_art_dir = os.path.join(out_dir, "art")
    os.makedirs(cache_dir, exist_ok=True)
    os.makedirs(pub_art_dir, exist_ok=True)

    tasks = []
    ready_stems = set()
    missing = []
    for aid in sorted(needed_art_specs):
        stem = f"ck3_{aid}"
        dst_cache = os.path.join(cache_dir, f"{stem}.webp")
        src = _find_raw_artwork(art_roots, aid)
        if src:
            spec = needed_art_specs[aid]
            tasks.append({
                "stem": stem,
                "src": src,
                "dst": dst_cache,
                "focus_x": spec.get("focus_x", 0.5),
                "focus_y": spec.get("focus_y", 0.45),
                "mode": spec.get("mode", "auto"),
            })
        elif os.path.isfile(dst_cache) and os.path.getsize(dst_cache) > 0:
            ready_stems.add(stem)
        else:
            missing.append(aid)

    if missing:
        raise RuntimeError(f"[CK3 Events] Missing raw/preview artwork files for {len(missing)} IDs: {missing[:5]}")

    if tasks:
        helper = os.path.join(root_dir, "build", "_ck3_art.mjs")
        res = subprocess.run(
            ["node", helper],
            cwd=root_dir,
            input=json.dumps(tasks),
            capture_output=True,
            text=True,
            check=True,
        )
        stats = json.loads(res.stdout.strip().splitlines()[-1])
        print(
            f"[CK3 Events] Artworks ready: {stats['total']} WebP banners "
            f"({stats['converted']} newly rendered, {stats['cached']} cached)"
        )

    for t in tasks:
        stem = t["stem"]
        dst_cache = t["dst"]
        pub_path = os.path.join(pub_art_dir, f"{stem}.webp")
        if os.path.exists(pub_path):
            os.remove(pub_path)
        try:
            os.link(dst_cache, pub_path)
        except OSError:
            shutil.copy2(dst_cache, pub_path)
        ready_stems.add(stem)

    for stem in sorted(ready_stems):
        pub_path = os.path.join(pub_art_dir, f"{stem}.webp")
        if not os.path.exists(pub_path):
            dst_cache = os.path.join(cache_dir, f"{stem}.webp")
            try:
                os.link(dst_cache, pub_path)
            except OSError:
                shutil.copy2(dst_cache, pub_path)

    return ready_stems


def build_ck3_events(
    *,
    ck3_events_repo: str,
    ck3_events_art_root: str | None,
    root_dir: str,
    out_dir: str,
    loc_map: dict,
    resolve_loc_name,
    entry_names: dict,
    title_kind_by_id: dict,
    pillar_kind_by_id: dict,
    ck3_ref,
    store_entry,
    meta_shards,
    tx_data,
):
    print(f"[CK3 Events] Loading More Historical Events ({CK3_EVENTS_MOD_ID})...")
    data_dir = os.path.join(ck3_events_repo, "data")
    langs = GAME_LANGS["ck3"]

    # 1. Load all production events (m1..m8, v120_*, etc., skipping probe_*.jsonl)
    events = []
    seen_ids = set()
    for fp in _prod_jsonl_files(os.path.join(data_dir, "events")):
        with open(fp, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                ev = json.loads(line)
                eid = ev["id"]
                if eid in seen_ids:
                    continue
                seen_ids.add(eid)
                events.append(ev)

    # 2. Load artwork manifest & framing specs (focus_x, focus_y, mode)
    manifest = json.load(open(os.path.join(data_dir, "artworks_manifest.json"), encoding="utf-8"))
    art_manifest = {row["artwork_id"]: row for row in (manifest.get("artworks") or []) if row.get("artwork_id")}
    art_specs = {}
    for fp in _prod_jsonl_files(os.path.join(data_dir, "artworks")):
        with open(fp, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                row = json.loads(line)
                if row.get("artwork_id"):
                    art_specs[row["artwork_id"]] = row

    needed_art_specs = {}
    for ev in events:
        aid = ev.get("artwork_id")
        if aid:
            needed_art_specs[aid] = art_specs.get(aid) or {}

    art_roots = [ck3_events_repo]
    if ck3_events_art_root and ck3_events_art_root != ck3_events_repo:
        art_roots.append(ck3_events_art_root)
    ready_stems = sync_ck3_event_artworks(art_roots, root_dir, out_dir, needed_art_specs)

    # 3. Load localized plaques for all 7 non-EN/ZH languages
    plaques_i18n = {}
    for lang in langs:
        if lang in ("en", "zh"):
            continue
        pdx = CODE_TO_PDX[lang]
        p = os.path.join(data_dir, "artwork_credits_i18n", f"{pdx}.jsonl")
        if os.path.isfile(p):
            tbl = {}
            with open(p, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line:
                        continue
                    row = json.loads(line)
                    if row.get("artwork_id") and row.get("plaque"):
                        tbl[row["artwork_id"]] = row["plaque"].strip()
            plaques_i18n[lang] = tbl

    # 4. Load 7 non-EN/ZH translations
    tr_by_lang = {lang: {} for lang in langs if lang not in ("en", "zh")}
    for lang in tr_by_lang:
        pdx = CODE_TO_PDX[lang]
        tdir = os.path.join(data_dir, "translations", pdx)
        if not os.path.isdir(tdir):
            continue
        for fp in _prod_jsonl_files(tdir):
            with open(fp, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line:
                        continue
                    row = json.loads(line)
                    if row.get("id"):
                        tr_by_lang[lang][row["id"]] = row

    # 5. Pre-index chains (group -> sorted [(step, eid, en_title, zh_title)])
    chains_by_group = {}
    for ev in events:
        ch = ev.get("chain")
        if isinstance(ch, dict) and ch.get("group"):
            t_en = ((ev.get("title") or {}).get("en") or ev["id"]).strip()
            t_zh = ((ev.get("title") or {}).get("zh") or t_en).strip()
            chains_by_group.setdefault(ch["group"], []).append((int(ch.get("step") or 0), ev["id"], t_en, t_zh))
    for grp in chains_by_group:
        chains_by_group[grp].sort(key=lambda x: x[0])

    # 6. Bracket resolver & wiki hyperlink generator for all 9 CK3 languages
    def resolve_ck3_surface(func: str, tid: str, target_kind: str | None, lang: str) -> str:
        if target_kind and (target_kind, tid) in entry_names:
            nm = entry_names[(target_kind, tid)]
            if nm.get(lang):
                return nm[lang]
        cand = [tid]
        if func == "GetCulturePillar":
            cand = [f"{tid}_name", tid]
        elif func in ("GetCultureByKey", "GetFaithByKey", "GetReligionByKey"):
            cand = [tid, f"{tid}_name"]
        v = resolve_loc_name(loc_map, cand, lang)
        if v:
            return v
        if target_kind and (target_kind, tid) in entry_names:
            nm = entry_names[(target_kind, tid)]
            if nm.get("en"):
                return nm["en"]
        return resolve_loc_name(loc_map, cand, "en", _humanize_id(tid))

    def clean_ck3_text(raw: str, lang: str, allow_links: bool) -> str:
        if not raw:
            return ""
        s = re.sub(r"#[A-Za-z0-9_]+\s*", "", raw).replace("#!", "")

        def repl(m):
            tok = m.group(1).strip()
            cm = CALL_RE.match(tok)
            if not cm:
                return ""
            func, tid, _method = cm.group(1), cm.group(2), cm.group(3)
            target_kind = None
            if func == "GetTitleByKey":
                target_kind = title_kind_by_id.get(tid)
            elif func == "GetCultureByKey":
                target_kind = "culture" if ("culture", tid) in entry_names else None
            elif func == "GetCulturePillar":
                target_kind = pillar_kind_by_id.get(tid)

            surface = resolve_ck3_surface(func, tid, target_kind, lang)
            surface = surface.replace("⟪", "(").replace("⟫", ")").replace("|", "/")
            if allow_links and target_kind and (target_kind, tid) in entry_names:
                return f"⟪{target_kind}:{tid}|{surface}⟫"
            return surface

        s = BRACKET_RE.sub(repl, s)
        s = re.sub(r" {2,}", " ", s).strip()
        return s

    # 7. Assemble all 1,260 CK3 events across all 9 languages
    event_rows = []
    simple_rows = []
    bracket_leaks = 0

    for ev in events:
        eid = ev["id"]
        bucket = ev.get("bucket") or "global"
        pack_key = bucket if bucket in CK3_PACK_IDX else "global"
        pack_idx = CK3_PACK_IDX[pack_key]
        _, pack_zh, pack_en = CK3_PACK_GROUPS[pack_idx]

        era_key, year_str = _classify_era(ev.get("year_min"), ev.get("year_max"))
        era_idx = CK3_ERA_IDX[era_key]
        _, era_zh, era_en = CK3_ERA_GROUPS[era_idx]

        track_key = _classify_track(ev)
        track_idx = CK3_TRACK_IDX[track_key]
        _, track_zh, track_en = CK3_TRACK_GROUPS[track_idx]

        aid = ev.get("artwork_id") or ""
        art_row = art_manifest.get(aid) or {}
        art_spec = art_specs.get(aid) or {}
        art_stem = f"ck3_{aid}" if (aid and f"ck3_{aid}" in ready_stems) else ""

        raw_opts = ev.get("options") or []
        nm = {}
        texts = {}
        ev_extras = {}

        for lang in langs:
            if lang == "en":
                raw_t = (ev.get("title") or {}).get("en") or ""
                raw_d = (ev.get("desc") or {}).get("en") or ""
                raw_h = (ev.get("historical_info") or {}).get("en") or ""
                opt_pairs = [
                    ((o.get("name") or {}).get("en") or "", (o.get("flavor") or {}).get("en") or "")
                    for o in raw_opts
                ]
                plaque = (art_row.get("plaque_en") or "").strip()
            elif lang == "zh":
                raw_t = (ev.get("title") or {}).get("zh") or (ev.get("title") or {}).get("en") or ""
                raw_d = (ev.get("desc") or {}).get("zh") or (ev.get("desc") or {}).get("en") or ""
                raw_h = (ev.get("historical_info") or {}).get("zh") or (ev.get("historical_info") or {}).get("en") or ""
                opt_pairs = [
                    (
                        (o.get("name") or {}).get("zh") or (o.get("name") or {}).get("en") or "",
                        (o.get("flavor") or {}).get("zh") or (o.get("flavor") or {}).get("en") or "",
                    )
                    for o in raw_opts
                ]
                plaque = (art_row.get("plaque_zh") or art_row.get("plaque_en") or "").strip()
            else:
                tr = tr_by_lang[lang].get(eid) or {}
                raw_t = tr.get("title") or (ev.get("title") or {}).get("en") or ""
                raw_d = tr.get("desc") or (ev.get("desc") or {}).get("en") or ""
                raw_h = tr.get("historical_info") or (ev.get("historical_info") or {}).get("en") or ""
                tr_opts = tr.get("options") or {}
                opt_pairs = []
                for o in raw_opts:
                    ok = o.get("key", "")
                    ov = tr_opts.get(ok) if isinstance(tr_opts, dict) else None
                    if isinstance(ov, dict):
                        on = ov.get("name") or (o.get("name") or {}).get("en") or ""
                        of = ov.get("flavor") or (o.get("flavor") or {}).get("en") or ""
                    elif isinstance(ov, str):
                        on = ov
                        of = (o.get("flavor") or {}).get("en") or ""
                    else:
                        on = (o.get("name") or {}).get("en") or ""
                        of = (o.get("flavor") or {}).get("en") or ""
                    opt_pairs.append((on, of))
                plaque = (
                    (plaques_i18n.get(lang) or {}).get(aid)
                    or art_row.get("plaque_en")
                    or ""
                ).strip()

            t_clean = clean_ck3_text(raw_t, lang, allow_links=False)
            d_clean = clean_ck3_text(raw_d, lang, allow_links=True)
            h_clean = clean_ck3_text(raw_h, lang, allow_links=True)
            opts_clean = []
            for on, of in opt_pairs:
                lbl = clean_ck3_text(on, lang, allow_links=False)
                flv = clean_ck3_text(of, lang, allow_links=False)
                if lbl:
                    opts_clean.append([lbl, 0, flv] if flv else [lbl, 0])

            if any("[" in x for x in (t_clean, d_clean, h_clean)) or any("[" in o[0] or (len(o) > 2 and "[" in o[2]) for o in opts_clean):
                bracket_leaks += 1

            nm[lang] = t_clean or eid
            texts[lang] = d_clean
            ev_extras[lang] = {"h": h_clean, "o": opts_clean, "a": plaque}

        # Extract linked CK3 titles and cultures/heritages from triggers & text
        trig = ev.get("trigger") or {}
        en_blob = " ".join([
            (ev.get("title") or {}).get("en") or "",
            (ev.get("desc") or {}).get("en") or "",
            (ev.get("historical_info") or {}).get("en") or "",
        ])
        rel_titles = []
        extra_trig_titles = list(trig.get("titles") or []) + list(trig.get("titles_at_war") or []) + list(trig.get("all_titles_exist") or [])
        if trig.get("title_holder_at_war"):
            extra_trig_titles.append(trig["title_holder_at_war"])
        if isinstance(trig.get("title_controls_county"), list):
            extra_trig_titles.extend(trig["title_controls_county"])
        for tid in extra_trig_titles + TITLE_CALL_RE.findall(en_blob):
            tk = title_kind_by_id.get(tid)
            if tk and (tk, tid) in entry_names and tid not in rel_titles:
                rel_titles.append(tid)

        rel_cultures = []
        for cid in list(trig.get("cultures") or []) + CULTURE_CALL_RE.findall(en_blob):
            if ("culture", cid) in entry_names and ("culture", cid) not in rel_cultures:
                rel_cultures.append(("culture", cid))
        for pid in list(trig.get("heritages") or []) + PILLAR_CALL_RE.findall(en_blob):
            pk = pillar_kind_by_id.get(pid)
            if pk and (pk, pid) in entry_names and (pk, pid) not in rel_cultures:
                rel_cultures.append((pk, pid))

        # Infobox fields
        ch = ev.get("chain")
        if isinstance(ch, dict) and ch.get("step") and ch.get("total"):
            type_en = f"{track_en} ({ch['step']}/{ch['total']})"
            type_zh = f"{track_zh}（第 {ch['step']}/{ch['total']} 幕）"
        else:
            type_en, type_zh = track_en, track_zh

        inf = [
            ["region_pack", None, pack_en, pack_zh],
            ["era", None, year_str or era_en, year_str or era_zh],
            ["event_type", None, type_en, type_zh],
        ]
        bms = ev.get("bookmarks") or []
        if bms:
            bm_str = " · ".join(str(b) for b in bms)
            inf.append(["bookmarks", None, bm_str, bm_str])

        art_en_title = _strip_quotes(art_row.get("title_en") or art_spec.get("title_en") or "")
        art_zh_title = _strip_quotes(art_row.get("title_zh") or art_spec.get("title_zh") or "") or art_en_title
        art_en_artist = (art_row.get("artist_en") or art_spec.get("artist_en") or "").strip()
        art_zh_artist = (art_row.get("artist_zh") or art_spec.get("artist_zh") or "").strip() or art_en_artist
        museum_en = (art_row.get("museum_en") or art_spec.get("museum_en") or "").strip()
        museum_zh = (art_row.get("museum_zh") or art_spec.get("museum_zh") or "").strip() or museum_en
        art_url = (art_row.get("source_url") or art_spec.get("source_url") or "").strip() or None

        if art_en_title:
            inf.append(["artwork", art_url, art_en_title, art_zh_title])
        if art_en_artist:
            inf.append(["artist", None, art_en_artist, art_zh_artist])
        if museum_en:
            inf.append(["museum", None, museum_en, museum_zh])

        # Related entries
        rel = []
        if isinstance(ch, dict) and ch.get("group") in chains_by_group:
            chain_items = []
            for step_no, ceid, ct_en, ct_zh in chains_by_group[ch["group"]]:
                lbl_en = f"{step_no}. {ct_en}"
                lbl_zh = f"第 {step_no} 幕：{ct_zh}"
                chain_items.append([None if ceid == eid else f"ck3/event/{ceid}", lbl_en, lbl_zh])
            if chain_items:
                rel.append(["event_chain", chain_items])

        if rel_titles:
            ts = [r for r in (ck3_ref("title", tid) for tid in rel_titles[:18]) if r]
            if ts:
                rel.append(["titles", ts])

        if rel_cultures:
            cs = [r for r in (ck3_ref(ck, cid) for ck, cid in rel_cultures[:12]) if r]
            if cs:
                rel.append(["cultures", cs])

        meta = {
            "mod": CK3_EVENTS_MOD_ID,
            "k": "event",
            "n": {"en": nm["en"], "zh": nm["zh"]},
            "c": {
                "en": [pack_en] + ([year_str] if year_str else []),
                "zh": [pack_zh] + ([year_str] if year_str else []),
            },
            "f": inf,
            "r": rel,
        }
        if art_stem:
            meta["art"] = art_stem
        if art_url:
            meta["art_url"] = art_url
            meta["s"] = [{
                "title": f"{art_en_title} ({art_en_artist})" if art_en_artist else art_en_title,
                "url": art_url,
            }]

        store_entry(meta_shards, tx_data, "ck3", "event", eid, meta, nm, texts, extra_by_lang=ev_extras)
        entry_names[("event", eid)] = nm

        # Concise related titles display for table column
        rel_en_names = []
        rel_zh_names = []
        for tid in rel_titles[:3]:
            tk = title_kind_by_id.get(tid)
            tnm = entry_names.get((tk, tid)) if tk else None
            if tnm:
                rel_en_names.append(tnm.get("en") or tid)
                rel_zh_names.append(tnm.get("zh") or tnm.get("en") or tid)

        event_rows.append([
            eid,
            nm["en"],
            nm["zh"],
            pack_idx,
            era_idx,
            year_str,
            track_idx,
            ", ".join(rel_en_names),
            "、".join(rel_zh_names),
            art_en_title,
            art_zh_title,
            art_en_artist,
            art_zh_artist,
            art_stem,
        ])
        simple_rows.append([eid, nm["en"], nm["zh"], pack_en, pack_zh])

    if bracket_leaks:
        raise RuntimeError(f"[CK3 Events] Detected {bracket_leaks} unresolved bracket leaks!")

    print(
        f"[CK3 Events] Done: {len(event_rows)} events across {len(langs)} languages "
        f"(0 bracket leaks, {len(ready_stems)} WebP artworks)"
    )
    events_tbl = {
        "packs": [[k, zh, en] for k, zh, en in CK3_PACK_GROUPS],
        "eras": [[k, zh, en] for k, zh, en in CK3_ERA_GROUPS],
        "tracks": [[k, zh, en] for k, zh, en in CK3_TRACK_GROUPS],
        "rows": event_rows,
    }
    return events_tbl, simple_rows

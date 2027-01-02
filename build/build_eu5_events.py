"""Build EU5 More Historical Events (Workshop 3864936534) entries, 11-lang texts, and 800x320 WebP artworks."""
from __future__ import annotations

import glob
import json
import os
import re
import shutil
import subprocess
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed

from i18n import CODE_TO_PDX, GAME_LANGS

PILLAR_NAMESPACE = {
    "A": "mhe_cities", "B": "mhe_monuments", "C": "mhe_world_era", "D": "mhe_characters",
    "E": "mhe_epic", "F": "mhe_culture_estate", "G": "mhe_world_life",
    "P1": "mhe_east_asia", "P2": "mhe_west_europe", "P3": "mhe_central_north",
    "P4": "mhe_east_europe", "P5": "mhe_islamic", "P6": "mhe_south_se_asia",
    "P7": "mhe_africa_americas",
    "XF": "mhe_figures", "XA": "mhe_asia_exp", "XE": "mhe_europe_exp",
    "XM": "mhe_easteu_mena_exp", "XG": "mhe_global_amaf_exp",
    "V1E": "mhe_v110_early", "V1S": "mhe_v110_sandbox",
    "V1C": "mhe_v110_chains", "V1F": "mhe_v110_figures",
}

# 11 clean Civilization / Theme categories (key, zh, en)
PACK_GROUPS = [
    ("east_asia", "东亚", "East Asia"),
    ("west_europe", "西欧", "Western Europe"),
    ("central_north", "中北欧与意大利", "Central, North & Italy"),
    ("east_europe", "东欧与高加索", "Eastern Europe & Caucasus"),
    ("islamic", "伊斯兰与西亚北非", "Islamic World & MENA"),
    ("south_se_asia", "南亚与东南亚", "South & Southeast Asia"),
    ("africa_americas", "非洲、美洲与大洋洲", "Africa, Americas & Oceania"),
    ("figures", "历史名人", "Historical Figures"),
    ("cities_monuments", "名城与奇观", "Cities & Monuments"),
    ("world_era", "时代思潮与史诗", "World Eras & Epics"),
    ("world_life", "社会、文化与世相", "Society, Culture & Life"),
]
PACK_IDX = {k: i for i, (k, _, _) in enumerate(PACK_GROUPS)}

ERA_GROUPS = [
    ("14c", "14世纪 (1337–1399)", "14th c. (1337–1399)"),
    ("15c", "15世纪 (1400–1499)", "15th c. (1400–1499)"),
    ("16c", "16世纪 (1500–1599)", "16th c. (1500–1599)"),
    ("17c", "17世纪 (1600–1699)", "17th c. (1600–1699)"),
    ("18c", "18世纪 (1700–1799)", "18th c. (1700–1799)"),
    ("19c", "19世纪 (1800–1836)", "19th c. (1800–1836)"),
    ("dynamic", "跨时代 / 动态触发", "All Eras / Dynamic"),
]
ERA_IDX = {k: i for i, (k, _, _) in enumerate(ERA_GROUPS)}

ARTWORK_PLACARD_STYLES = {
    "en": {"prefix": "Artwork: ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
    "zh": {"prefix": "画作：", "sep": "，", "q_open": "《", "q_close": "》", "p_open": "（", "p_close": "）"},
    "pt": {"prefix": "Obra: ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
    "fr": {"prefix": "Œuvre : ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
    "de": {"prefix": "Gemälde: ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
    "ja": {"prefix": "絵画：", "sep": "、", "q_open": "『", "q_close": "』", "p_open": "（", "p_close": "）"},
    "ko": {"prefix": "작품: ", "sep": ", ", "q_open": "《", "q_close": "》", "p_open": "(", "p_close": ")"},
    "pl": {"prefix": "Dzieło: ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
    "ru": {"prefix": "Картина: ", "sep": ", ", "q_open": "«", "q_close": "»", "p_open": " (", "p_close": ")"},
    "es": {"prefix": "Obra: ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
    "tr": {"prefix": "Eser: ", "sep": ", ", "q_open": "", "q_close": "", "p_open": " (", "p_close": ")"},
}

GENERIC_NOUNS = {
    "realm": {
        "zh": "本国", "en": "our realm", "fr": "notre royaume", "de": "unser Reich",
        "es": "nuestro reino", "pt": "nosso reino", "pl": "nasze państwo",
        "ru": "наша держава", "tr": "devletimiz", "ja": "わが国", "ko": "우리 국가",
    },
    "court": {
        "zh": "朝廷", "en": "court", "fr": "cour", "de": "Hof", "es": "corte",
        "pt": "corte", "pl": "dwór", "ru": "двор", "tr": "saray", "ja": "宮廷", "ko": "궁정",
    },
    "cabinet": {
        "zh": "内阁", "en": "cabinet", "fr": "conseil", "de": "Kabinett", "es": "gabinete",
        "pt": "gabinete", "pl": "gabinet", "ru": "кабинет", "tr": "kabine", "ja": "内閣", "ko": "내각",
    },
    "capital": {
        "zh": "京师", "en": "the capital", "fr": "la capitale", "de": "die Hauptstadt",
        "es": "la capital", "pt": "a capital", "pl": "stolica", "ru": "столица",
        "tr": "başkent", "ja": "首都", "ko": "수도",
    },
    "ruler": {
        "zh": "君主", "en": "the ruler", "fr": "le souverain", "de": "der Herrscher",
        "es": "el soberano", "pt": "o soberano", "pl": "władca", "ru": "правитель",
        "tr": "hükümdar", "ja": "君主", "ko": "군주",
    },
    "rank": {
        "zh": "邦国", "en": "realm", "fr": "royaume", "de": "Reich", "es": "reino",
        "pt": "reino", "pl": "państwo", "ru": "держава", "tr": "devlet", "ja": "国", "ko": "국가",
    },
    "religion": {
        "zh": "国教", "en": "the state faith", "fr": "la foi d'État", "de": "der Staatsglaube",
        "es": "la fe del Estado", "pt": "a fé do Estado", "pl": "wiara państwowa",
        "ru": "государственная вера", "tr": "devlet inancı", "ja": "国教", "ko": "국교",
    },
    "culture": {
        "zh": "本国文化", "en": "our culture", "fr": "notre culture", "de": "unsere Kultur",
        "es": "nuestra cultura", "pt": "nossa cultura", "pl": "nasza kultura",
        "ru": "наша культура", "tr": "kültürümüz", "ja": "自国の文化", "ko": "우리 문화",
    },
}

ESTATE_NOUNS = {
    "burghers_estate": {
        "zh": "市民阶层", "en": "burghers", "fr": "bourgeois", "de": "Bürger", "es": "burgueses",
        "pt": "burgueses", "pl": "mieszczanie", "ru": "горожане", "tr": "burjuvalar", "ja": "市民", "ko": "시민 계층",
    },
    "peasants_estate": {
        "zh": "农民阶层", "en": "peasants", "fr": "paysans", "de": "Bauern", "es": "campesinos",
        "pt": "camponeses", "pl": "chłopi", "ru": "крестьяне", "tr": "köylüler", "ja": "農民", "ko": "농민 계층",
    },
    "clergy_estate": {
        "zh": "教士阶层", "en": "clergy", "fr": "clergé", "de": "Klerus", "es": "clero",
        "pt": "clero", "pl": "duchowieństwo", "ru": "духовенство", "tr": "din adamları", "ja": "聖職者", "ko": "성직자 계층",
    },
    "nobles_estate": {
        "zh": "贵族阶层", "en": "nobility", "fr": "noblesse", "de": "Adel", "es": "nobleza",
        "pt": "nobreza", "pl": "szlachta", "ru": "дворянство", "tr": "soylular", "ja": "貴族", "ko": "귀족 계층",
    },
    "tribes_estate": {
        "zh": "部族阶层", "en": "tribes", "fr": "tribus", "de": "Stämme", "es": "tribus",
        "pt": "tribos", "pl": "plemiona", "ru": "племена", "tr": "kabileler", "ja": "部族", "ko": "부족 계층",
    },
    "crown_estate": {
        "zh": "王室", "en": "the crown", "fr": "la couronne", "de": "die Krone", "es": "la corona",
        "pt": "a coroa", "pl": "korona", "ru": "корона", "tr": "taht", "ja": "王室", "ko": "왕실",
    },
    "cossacks_estate": {
        "zh": "哥萨克", "en": "cossacks", "fr": "cosaques", "de": "Kosaken", "es": "cosacos",
        "pt": "cossacos", "pl": "Kozacy", "ru": "казаки", "tr": "Kazaklar", "ja": "コサック", "ko": "코사크",
    },
    "dhimmi_estate": {
        "zh": "齐米阶层", "en": "dhimmi", "fr": "dhimmis", "de": "Dhimmi", "es": "dhimmis",
        "pt": "dhimmis", "pl": "dhimmi", "ru": "зимми", "tr": "zimmîler", "ja": "ズィンミー", "ko": "딤미",
    },
}

PRONOUNS = {
    "GetSheHe": {"zh": "他", "en": "he", "fr": "il", "de": "er", "es": "él", "pt": "ele", "pl": "on", "ru": "он", "tr": "o", "ja": "彼", "ko": "그"},
    "GetHerHis": {"zh": "其", "en": "his", "fr": "son", "de": "sein", "es": "su", "pt": "seu", "pl": "jego", "ru": "его", "tr": "onun", "ja": "彼の", "ko": "그의"},
    "GetHerHim": {"zh": "他", "en": "him", "fr": "lui", "de": "ihm", "es": "él", "pt": "ele", "pl": "niego", "ru": "его", "tr": "onu", "ja": "彼", "ko": "그를"},
}

_CJK_RE = re.compile(r"[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]")
_PAREN_BLOCK_RE = re.compile(r"(\s*)[（(]([^()（）]+)[）)]")
_OUTER_QUOTES = (("《", "》"), ("『", "』"), ("「", "」"), ("«", "»"), ("“", "”"), ('"', '"'), ("'", "'"))


def _clean_orig_meta(text: str) -> str:
    if not text:
        return ""

    def _clean_p(m):
        inner = m.group(2).strip()
        if not _CJK_RE.search(inner):
            return m.group(0)
        parts = [p.strip() for p in re.split(r"[,，;；]", inner) if p.strip() and not _CJK_RE.search(p)]
        return f" ({', '.join(parts)})" if parts else ""

    s = _PAREN_BLOCK_RE.sub(_clean_p, text)
    s = s.replace("——", "：")
    s = re.sub(r"\s*—\s*|\s*--\s*", ": ", s)
    return re.sub(r"\s{2,}", " ", s).strip()


def _strip_quotes(val: str) -> str:
    val = val.strip()
    changed = True
    while changed and len(val) >= 2:
        changed = False
        for o, c in _OUTER_QUOTES:
            if val.startswith(o) and val.endswith(c):
                val = val[len(o):-len(c)].strip()
                changed = True
                break
    return val


def _norm_cmp(val: str) -> str:
    val = unicodedata.normalize("NFKD", _strip_quotes(val))
    val = "".join(ch for ch in val if unicodedata.category(ch) != "Mn")
    val = re.sub(r"[\"'«»《》『』「」“”‘’„]", "", val)
    return re.sub(r"\s+", " ", val).strip().lower()


def _format_bilingual_pair(trans: str, orig: str, st: dict, wrap_title: bool) -> str:
    tr = _strip_quotes(trans or "")
    og = _strip_quotes(orig or "")
    if tr and og:
        m = re.search(r"\s*[（(]([^()（）]+)[）)]\s*$", tr)
        if m and _norm_cmp(m.group(1)) == _norm_cmp(og):
            tr = tr[:m.start()].strip()
    tr_disp = f"{st['q_open']}{tr}{st['q_close']}" if (wrap_title and tr) else tr
    if not tr_disp:
        return og
    if not og or _norm_cmp(tr) == _norm_cmp(og):
        return tr_disp
    return f"{tr_disp}{st['p_open']}{og}{st['p_close']}"


def format_artwork_placard(art_row: dict, i18n_row: dict | None, lang: str) -> str:
    st = ARTWORK_PLACARD_STYLES.get(lang, ARTWORK_PLACARD_STYLES["en"])
    orig_title = _clean_orig_meta(art_row.get("title") or "")
    orig_artist = _clean_orig_meta(art_row.get("artist") or "")
    orig_year = _clean_orig_meta(art_row.get("year") or "")
    if lang == "en" or not i18n_row:
        parts = [p for p in (orig_title, orig_artist, orig_year) if p]
        return f"{st['prefix']}{st['sep'].join(parts)}" if parts else ""
    t_part = _format_bilingual_pair(i18n_row.get("title") or "", orig_title, st, wrap_title=True)
    a_part = _format_bilingual_pair(i18n_row.get("artist") or "", orig_artist, st, wrap_title=False)
    y_part = (i18n_row.get("year") or orig_year or "").strip()
    parts = [p for p in (t_part, a_part, y_part) if p]
    return f"{st['prefix']}{st['sep'].join(parts)}" if parts else ""


def _humanize_id(raw: str) -> str:
    s = re.sub(r"_(region|area|province|sub_continent|continent|estate)$", "", raw or "")
    return " ".join(w.capitalize() for w in s.split("_") if w)


def _parse_lineage_tags(mhe_repo: str) -> dict[str, list[str]]:
    path = os.path.join(mhe_repo, "mod_template", "in_game", "common", "scripted_triggers", "mhe_lineage_triggers.txt")
    if not os.path.exists(path):
        return {}
    out = {}
    cur = None
    depth = 0
    for line in open(path, encoding="utf-8-sig"):
        s = line.split("#", 1)[0].strip()
        if not s:
            continue
        if cur is None:
            m = re.match(r"^(mhe_(?:lineage|sphere)_[a-z0-9_]+)\s*=\s*\{", s)
            if m:
                cur = m.group(1)
                out[cur] = []
                depth = s.count("{") - s.count("}")
                if depth <= 0:
                    cur = None
            continue
        depth += s.count("{") - s.count("}")
        for tm in re.finditer(r"(?:has_or_had_tag|tag)\s*=\s*([A-Z0-9]{3})\b", s):
            if tm.group(1) not in out[cur]:
                out[cur].append(tm.group(1))
        if depth <= 0:
            cur = None
    return out


def _classify_pack(pillar: str, filename: str, ts: dict) -> str:
    if pillar in ("A", "B"):
        return "cities_monuments"
    if pillar in ("C", "E"):
        return "world_era"
    if pillar in ("D", "XF"):
        return "figures"
    if pillar in ("F", "G"):
        return "world_life"
    if pillar == "P1":
        return "east_asia"
    if pillar == "P2":
        return "west_europe"
    if pillar == "P3":
        return "central_north"
    if pillar == "P4":
        return "east_europe"
    if pillar == "P5":
        return "islamic"
    if pillar == "P6":
        return "south_se_asia"
    if pillar == "P7":
        return "africa_americas"
    sph = str(ts.get("sphere_trigger") or "")
    lin = str(ts.get("lineage_trigger") or "")
    if pillar == "XA":
        if (
            "asia_b" in filename
            or "indian" in sph
            or "southeast" in sph
            or any(
                x in lin
                for x in (
                    "delhi", "vijayanagara", "mughal", "maratha", "ayutthaya", "majapahit",
                    "burma", "khmer", "malacca", "bengal", "deccan", "rajput", "sikh",
                    "sinhala", "aceh", "mataram", "brunei", "champa", "lan_xang",
                )
            )
        ):
            return "south_se_asia"
        return "east_asia"
    if pillar == "XE":
        if (
            "europe_b" in filename
            or any(x in sph for x in ("germanic", "nordic", "italian"))
            or any(
                x in lin
                for x in (
                    "austrian", "prussian", "swedish", "danish", "norwegian", "swiss",
                    "venetian", "genoese", "florentine", "milanese", "papal", "naples",
                    "savoy", "bavarian", "saxon", "bohemian", "hanseatic", "teutonic",
                )
            )
        ):
            return "central_north"
        return "west_europe"
    if pillar == "XM":
        if (
            "easteu_mena_b" in filename
            or "islamic" in sph
            or "maghreb" in sph
            or "arabian" in sph
            or any(
                x in lin
                for x in (
                    "ottoman", "mamluk", "persian", "timurid", "moroccan", "tunisian",
                    "algerian", "oman", "yemen", "arabian", "afghan", "uzbek", "kazakh",
                    "crimean", "golden_horde",
                )
            )
        ):
            return "islamic"
        return "east_europe"
    if pillar == "XG":
        return "africa_americas"
    if pillar == "V1F":
        return "figures"
    if pillar == "V1C":
        return "world_era"
    if pillar == "V1E":
        if any(x in sph for x in ("sinosphere", "han_chinese")) or any(x in lin for x in ("china", "korean", "japanese", "ryukyu", "manchu", "mongol", "tibetan")):
            return "east_asia"
        if any(x in sph for x in ("indian", "southeast", "deccan", "theravada", "maritime_muslim")) or any(x in lin for x in ("delhi", "vijayanagara", "mughal", "maratha", "siamese", "majapahit", "burmese", "khmer", "malacca", "bengali", "gujarati", "rajput", "aceh", "vietnamese", "malay")):
            return "south_se_asia"
        if any(x in sph for x in ("islamic", "andalus", "maghreb", "anatolia", "persianate", "caucasus_muslim")) or any(x in lin for x in ("ottoman", "granadan", "egyptian", "persian", "timurid", "moroccan", "omani", "maghrebi")):
            return "islamic"
        if any(x in sph for x in ("africa", "americas", "mesoamerica", "andean", "horn_of_africa", "swahili", "sahel")) or any(x in lin for x in ("swahili", "ethiopian", "mali", "songhai", "kongo", "hausa", "aztec", "inca", "maya", "usa", "latin_america")):
            return "africa_americas"
        if any(x in sph for x in ("east_slavic", "balkans", "caucasus_christian")) or any(x in lin for x in ("lithuanian", "polish", "wallachian", "muscovite", "russian", "novgorodian", "ruthenian", "byzantine", "hungarian")):
            return "east_europe"
        if any(x in sph for x in ("germanic", "hre", "nordic", "italian", "central_east_europe")) or any(x in lin for x in ("teutonic", "bavarian", "milanese", "norwegian", "swiss", "austrian", "prussian", "swedish", "danish", "venetian", "florentine", "papal", "bohemian")):
            return "central_north"
        return "west_europe"
    if pillar == "V1S":
        if ts.get("hook") == "on_new_country_formed" or lin or any(x in (ts.get("extra_trigger_script") or "") for x in ("owns = location:", "has_or_had_tag")):
            return "world_era"
        return "world_life"
    return "world_life"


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
        return "dynamic", ""
    if mid < 1400:
        return "14c", year_str
    if mid < 1500:
        return "15c", year_str
    if mid < 1600:
        return "16c", year_str
    if mid < 1700:
        return "17c", year_str
    if mid < 1800:
        return "18c", year_str
    return "19c", year_str


def _convert_one_dds(dds_path: str, cache_webp: str) -> tuple[str, bool]:
    if (
        os.path.exists(cache_webp)
        and os.path.getmtime(cache_webp) >= os.path.getmtime(dds_path)
        and os.path.getsize(cache_webp) > 0
    ):
        return os.path.basename(cache_webp), False
    os.makedirs(os.path.dirname(cache_webp), exist_ok=True)
    tmp_webp = cache_webp + ".tmp"
    p1 = subprocess.Popen(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", dds_path, "-f", "image2pipe", "-vcodec", "png", "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    p2 = subprocess.Popen(
        ["cwebp", "-quiet", "-q", "76", "-o", tmp_webp, "--", "-"],
        stdin=p1.stdout,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    assert p1.stdout is not None
    p1.stdout.close()
    _, err2 = p2.communicate()
    _, err1 = p1.communicate()
    if p1.returncode != 0 or p2.returncode != 0 or not os.path.exists(tmp_webp):
        raise RuntimeError(f"DDS->WebP failed for {dds_path}: {err1.decode()} {err2.decode()}")
    os.replace(tmp_webp, cache_webp)
    return os.path.basename(cache_webp), True


def artwork_filename(art_row: dict | None) -> str:
    if not art_row:
        return ""
    return art_row.get("art_file") or art_row.get("jpg_file") or art_row.get("dds_file") or ""


def _load_artwork_manifest(data_dir: str) -> tuple[dict[str, dict], set[str]]:
    with open(os.path.join(data_dir, "artworks_manifest.json"), encoding="utf-8") as fh:
        manifest = json.load(fh)
    art_by_event = {}
    needed_dds = set()
    for manifest_row in manifest.get("artworks") or []:
        dds = artwork_filename(manifest_row)
        if dds:
            needed_dds.add(dds)
        for eid in [manifest_row.get("event_id")] + list(manifest_row.get("shared_event_ids") or []):
            if eid:
                art_by_event[eid] = manifest_row
    return art_by_event, needed_dds


def sync_event_artworks(mhe_repo: str, root_dir: str, out_dir: str, needed_dds: set[str]) -> int:
    dds_dir = os.path.join(
        mhe_repo, "mod_template", "main_menu", "gfx", "interface", "illustrations", "event", "more_historical_events"
    )
    cache_dir = os.path.join(root_dir, "build", "cache", "art_webp")
    pub_art_dir = os.path.join(out_dir, "art")
    os.makedirs(cache_dir, exist_ok=True)
    os.makedirs(pub_art_dir, exist_ok=True)

    tasks = []
    for dds_name in sorted(needed_dds):
        stem = os.path.splitext(dds_name)[0]
        src = os.path.join(dds_dir, dds_name)
        if not os.path.exists(src):
            continue
        dst_cache = os.path.join(cache_dir, f"{stem}.webp")
        tasks.append((stem, src, dst_cache))

    converted = 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(_convert_one_dds, src, dst) for _, src, dst in tasks]
        for fut in as_completed(futs):
            _, did = fut.result()
            if did:
                converted += 1

    for stem, _, dst_cache in tasks:
        pub_path = os.path.join(pub_art_dir, f"{stem}.webp")
        try:
            os.link(dst_cache, pub_path)
        except OSError:
            shutil.copy2(dst_cache, pub_path)

    print(f"[EU5 Events] Artworks ready: {len(tasks)} WebP banners ({converted} newly converted, {len(tasks) - converted} cached)")
    return len(tasks)


def build_eu5_events(
    *,
    mhe_repo: str,
    root_dir: str,
    out_dir: str,
    loc_map: dict,
    resolve_loc_name,
    entry_names: dict,
    eu5_ref,
    store_entry,
    meta_shards,
    tx_data,
):
    print("[EU5 Events] Loading More Historical Events (3864936534)...")
    data_dir = os.path.join(mhe_repo, "data")
    langs = GAME_LANGS["eu5"]

    art_by_event, needed_dds = _load_artwork_manifest(data_dir)

    art_i18n = {}
    for lang in langs:
        if lang == "en":
            continue
        pdx = CODE_TO_PDX[lang]
        p = os.path.join(data_dir, "artwork_credits_i18n", f"{pdx}.json")
        if os.path.exists(p):
            with open(p, encoding="utf-8") as fh:
                art_i18n[lang] = json.load(fh)

    tr_by_lang = {lang: {} for lang in langs if lang not in ("en", "zh")}
    for lang in tr_by_lang:
        pdx = CODE_TO_PDX[lang]
        tdir = os.path.join(data_dir, "translations", pdx)
        if not os.path.isdir(tdir):
            continue
        for fp in sorted(glob.glob(os.path.join(tdir, "*.json"))):
            with open(fp, encoding="utf-8") as fh:
                d = json.load(fh)
            if isinstance(d, dict):
                tr_by_lang[lang].update(d)

    lineage_tags = _parse_lineage_tags(mhe_repo)
    sync_event_artworks(mhe_repo, root_dir, out_dir, needed_dds)

    def get_ent_name(kind: str, eid: str, lang: str) -> str:
        nm = entry_names.get((kind, eid))
        if nm:
            return nm.get(lang) or nm.get("en") or nm.get("zh") or _humanize_id(eid)
        return _humanize_id(eid)

    def make_link_or_text(kind: str, eid: str, lang: str, allow_links: bool) -> str:
        label = get_ent_name(kind, eid, lang)
        if allow_links and (kind, eid) in entry_names:
            return f"⟪{kind}:{eid}|{label}⟫"
        return label

    BRACKET_RE = re.compile(r"\[([^\]]+)\]")

    def clean_event_text(raw: str, lang: str, ctx: dict, allow_links: bool) -> str:
        if not raw:
            return ""
        s = re.sub(r"#[A-Za-z0-9_]+\s*", "", raw).replace("#!", "")

        def repl(m):
            tok = m.group(1).strip()
            m_loc = re.match(r"ShowLocationName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", tok)
            if m_loc:
                return make_link_or_text("location", m_loc.group(1), lang, allow_links)
            m_cul = re.match(r"ShowCultureName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", tok)
            if m_cul:
                return make_link_or_text("culture", m_cul.group(1), lang, allow_links)
            m_rel = re.match(r"ShowReligionName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)", tok)
            if m_rel:
                return make_link_or_text("religion", m_rel.group(1), lang, allow_links)
            m_gen = re.match(
                r"Show(?:Area|Region|WorkOfArt|Institution|BuildingType)Name(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)",
                tok,
            )
            if m_gen:
                gid = m_gen.group(1)
                return resolve_loc_name(loc_map, [gid, f"{gid}_name"], lang, _humanize_id(gid))
            m_est = re.match(r"ROOT\.GetCountry\.GetGovernment\.GetEstateName\(['\"]([^'\"]+)['\"]\)", tok)
            if m_est:
                est = ESTATE_NOUNS.get(m_est.group(1))
                return est.get(lang, est["en"]) if est else _humanize_id(m_est.group(1))
            if tok in ("ROOT.GetCountry.GetName", "ROOT.GetCountry.GetNameWithNoTooltip"):
                tag = ctx.get("single_tag")
                if tag and ("country", tag) in entry_names:
                    return make_link_or_text("country", tag, lang, allow_links)
                return GENERIC_NOUNS["realm"].get(lang, "our realm")
            if tok in ("ROOT.GetCountry.GetCapital.GetName", "ROOT.GetCountry.GetCapital.GetNameWithNoTooltip"):
                return GENERIC_NOUNS["capital"].get(lang, "the capital")
            if tok == "ROOT.GetCountry.GetGovernment.GetCourtTitle":
                return GENERIC_NOUNS["court"].get(lang, "court")
            if tok == "ROOT.GetCountry.GetGovernment.GetCabinetTitle":
                return GENERIC_NOUNS["cabinet"].get(lang, "cabinet")
            if tok in ("ROOT.GetCountry.GetGovernment.GetRulerTitle", "ROOT.GetCountry.GetGovernment.GetRulerOrRegent.GetName"):
                return GENERIC_NOUNS["ruler"].get(lang, "the ruler")
            if tok == "ROOT.GetCountry.GetFlavorRank":
                return GENERIC_NOUNS["rank"].get(lang, "realm")
            if tok == "ROOT.GetCountry.GetReligion.GetName":
                return GENERIC_NOUNS["religion"].get(lang, "the state faith")
            if tok == "ROOT.GetCountry.GetCulture.GetName":
                return GENERIC_NOUNS["culture"].get(lang, "our culture")
            if tok.startswith("ROOT.GetCountry.Custom("):
                return GENERIC_NOUNS["realm"].get(lang, "our realm")
            if tok in ("target_character.GetName", "target_character.GetNameWithNoTooltip", "mhe_char.GetName", "mhe_char.GetNameWithNoTooltip"):
                cid = ctx.get("char_id")
                if cid and ("character", cid) in entry_names:
                    return make_link_or_text("character", cid, lang, allow_links)
                return (
                    ctx.get("char_fallback", {}).get(lang)
                    or ctx.get("char_fallback", {}).get("en")
                    or GENERIC_NOUNS["ruler"].get(lang, "the figure")
                )
            for pk, pmap in PRONOUNS.items():
                if tok in (f"target_character.{pk}", f"mhe_char.{pk}"):
                    return pmap.get(lang, pmap["en"])
            if tok == "target_location.GetName":
                loc_id = ctx.get("loc_id")
                if loc_id:
                    return make_link_or_text("location", loc_id, lang, allow_links)
                return GENERIC_NOUNS["capital"].get(lang, "the city")
            if tok == "target_woa.GetName":
                wid = ctx.get("woa_id") or ""
                return resolve_loc_name(loc_map, [wid], lang, _humanize_id(wid or "monument")) if wid else _humanize_id("monument")
            return ""

        s = BRACKET_RE.sub(repl, s)
        s = re.sub(r" {2,}", " ", s).strip()
        return s

    event_rows = []
    seen_ids = set()
    bracket_leaks = 0

    loaded_docs = []
    ev_by_id = {}
    parent_of = {}
    for fp in sorted(glob.glob(os.path.join(data_dir, "events", "*.json"))):
        fname = os.path.basename(fp)
        with open(fp, encoding="utf-8") as fh:
            doc = json.load(fh)
        file_pillar = doc.get("pillar")
        loaded_docs.append((fname, file_pillar, doc))
        for ev in doc.get("events") or []:
            pillar = ev.get("pillar") or file_pillar
            ns = PILLAR_NAMESPACE[pillar]
            eid = f"{ns}.{ev['numeric_id']}"
            ev_by_id[eid] = ev
            for opt in ev.get("options") or []:
                fu = opt.get("followup_event")
                if isinstance(fu, dict) and fu.get("id"):
                    parent_of[fu["id"]] = eid

    def _root_ts(eid: str, ts: dict) -> dict:
        cur = eid
        seen_chain = set()
        while cur in parent_of and cur not in seen_chain:
            seen_chain.add(cur)
            cur = parent_of[cur]
        if cur != eid and cur in ev_by_id:
            pts = ev_by_id[cur].get("trigger_spec") or {}
            merged = dict(ts)
            for k in ("min_year", "max_year", "allowed_tags", "lineage_trigger", "sphere_trigger"):
                if not merged.get(k) and pts.get(k):
                    merged[k] = pts[k]
            return merged
        return ts

    for fname, file_pillar, doc in loaded_docs:
        for ev in doc.get("events") or []:
            pillar = ev.get("pillar") or file_pillar
            ns = PILLAR_NAMESPACE[pillar]
            num = ev["numeric_id"]
            eid = f"{ns}.{num}"
            if eid in seen_ids:
                continue
            seen_ids.add(eid)

            ts = _root_ts(eid, ev.get("trigger_spec") or {})
            pack_key = _classify_pack(pillar, fname, ts)
            pack_idx = PACK_IDX[pack_key]
            _, pack_zh, pack_en = PACK_GROUPS[pack_idx]
            era_key, year_str = _classify_era(ts.get("min_year"), ts.get("max_year"))
            era_idx = ERA_IDX[era_key]
            _, era_zh, era_en = ERA_GROUPS[era_idx]

            rel_tags = []
            for t in ts.get("allowed_tags") or []:
                if t and t not in rel_tags and ("country", t) in entry_names:
                    rel_tags.append(t)
            lin_raw = ts.get("lineage_trigger")
            lin_list = [lin_raw] if isinstance(lin_raw, str) else (list(lin_raw) if isinstance(lin_raw, list) else [])
            for lkey in lin_list:
                for t in lineage_tags.get(lkey, []):
                    if t not in rel_tags and ("country", t) in entry_names:
                        rel_tags.append(t)

            rel_locs = []
            loc_id = ts.get("location_id")
            if loc_id and ("location", loc_id) in entry_names:
                rel_locs.append(loc_id)
            for lm in re.finditer(
                r"ShowLocationName(?:WithNoTooltip)?\(['\"]([^'\"]+)['\"]\)",
                (ev.get("desc_en") or "") + " " + (ev.get("title_en") or ""),
            ):
                lid = lm.group(1)
                if lid not in rel_locs and ("location", lid) in entry_names:
                    rel_locs.append(lid)

            char_id = ts.get("character_id")
            char_fb = {}
            if not (char_id and ("character", char_id) in entry_names):
                m_zh = re.match(r"^([^（(，,。]{2,14})", (ev.get("historical_info_zh") or "").strip())
                m_en = re.match(r"^([^(,.;]{2,36})", (ev.get("historical_info_en") or "").strip())
                if m_zh:
                    char_fb["zh"] = m_zh.group(1).strip()
                if m_en:
                    char_fb["en"] = m_en.group(1).strip()

            single_tag = (
                rel_tags[0]
                if len(rel_tags) == 1
                else (ts.get("allowed_tags")[0] if len(ts.get("allowed_tags") or []) == 1 else None)
            )
            ctx = {
                "single_tag": single_tag,
                "loc_id": loc_id,
                "char_id": char_id,
                "char_fallback": char_fb,
                "woa_id": ts.get("work_of_art_id"),
            }

            art_row = art_by_event.get(eid) or {}
            dds_file = artwork_filename(art_row)
            art_stem = os.path.splitext(dds_file)[0]

            nm = {}
            texts = {}
            ev_extras = {}
            raw_opts = ev.get("options") or []

            for lang in langs:
                if lang == "en":
                    raw_t = ev.get("title_en") or ""
                    raw_d = ev.get("desc_en") or ""
                    raw_h = ev.get("historical_info_en") or ""
                    opt_labels = [o.get("name_en") or "" for o in raw_opts]
                elif lang == "zh":
                    raw_t = ev.get("title_zh") or ev.get("title_en") or ""
                    raw_d = ev.get("desc_zh") or ev.get("desc_en") or ""
                    raw_h = ev.get("historical_info_zh") or ev.get("historical_info_en") or ""
                    opt_labels = [o.get("name_zh") or o.get("name_en") or "" for o in raw_opts]
                else:
                    tr = tr_by_lang[lang].get(eid) or {}
                    raw_t = tr.get("title") or ev.get("title_en") or ""
                    raw_d = tr.get("desc") or ev.get("desc_en") or ""
                    raw_h = tr.get("historical_info") or ev.get("historical_info_en") or ""
                    tr_opts = tr.get("options") or {}
                    if isinstance(tr_opts, dict):
                        opt_labels = [tr_opts.get(o.get("key", "")) or o.get("name_en") or "" for o in raw_opts]
                    elif isinstance(tr_opts, list):
                        opt_labels = [tr_opts[i] if i < len(tr_opts) else (o.get("name_en") or "") for i, o in enumerate(raw_opts)]
                    else:
                        opt_labels = [o.get("name_en") or "" for o in raw_opts]

                t_clean = clean_event_text(raw_t, lang, ctx, allow_links=False)
                d_clean = clean_event_text(raw_d, lang, ctx, allow_links=True)
                h_clean = clean_event_text(raw_h, lang, ctx, allow_links=True)
                opts_clean = []
                for idx_o, o in enumerate(raw_opts):
                    lbl = clean_event_text(opt_labels[idx_o] if idx_o < len(opt_labels) else "", lang, ctx, allow_links=False)
                    if lbl:
                        opts_clean.append([lbl, 1 if o.get("historical_option") else 0])

                i18n_art = (art_i18n.get(lang) or {}).get(dds_file) if dds_file else None
                placard = format_artwork_placard(art_row, i18n_art, lang) if art_row else ""

                if "[" in t_clean or "[" in d_clean or "[" in h_clean:
                    bracket_leaks += 1

                nm[lang] = t_clean or eid
                texts[lang] = d_clean
                ev_extras[lang] = {"h": h_clean, "o": opts_clean, "a": placard}

            inf = [
                ["region_pack", None, pack_en, pack_zh],
                ["era", None, year_str or era_en, year_str or era_zh],
            ]
            if char_id and ("character", char_id) in entry_names:
                r = eu5_ref("character", char_id)
                if r:
                    inf.append(["character", *r])
            if loc_id and ("location", loc_id) in entry_names:
                r = eu5_ref("location", loc_id)
                if r:
                    inf.append(["location", *r])
            if rel_tags:
                top_c = eu5_ref("country", rel_tags[0])
                if top_c:
                    inf.append(["country", *top_c])

            art_en_title = _clean_orig_meta(art_row.get("title") or "")
            art_en_artist = _clean_orig_meta(art_row.get("artist") or "")
            art_zh_row = (art_i18n.get("zh") or {}).get(dds_file) or {}
            art_zh_title = _strip_quotes(art_zh_row.get("title") or "") or art_en_title
            art_zh_artist = _strip_quotes(art_zh_row.get("artist") or "") or art_en_artist
            art_url = art_row.get("source_url") or None
            if art_en_title:
                inf.append(["artwork", art_url, art_en_title, art_zh_title])
            if art_en_artist:
                inf.append(["artist", None, art_en_artist, art_zh_artist])

            rel = []
            if rel_tags:
                cs = [r for r in (eu5_ref("country", t) for t in rel_tags[:18]) if r]
                if cs:
                    rel.append(["countries", cs])
            if rel_locs:
                ls = [r for r in (eu5_ref("location", l) for l in rel_locs[:18]) if r]
                if ls:
                    rel.append(["related_locations", ls])

            meta = {
                "mod": "3864936534",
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
                meta["s"] = [{"title": f"{art_en_title} ({art_en_artist})" if art_en_artist else art_en_title, "url": art_url}]

            store_entry(meta_shards, tx_data, "eu5", "event", eid, meta, nm, texts, extra_by_lang=ev_extras)

            entry_names[("event", eid)] = nm

            tags_en = ", ".join(get_ent_name("country", t, "en") for t in rel_tags[:3])
            tags_zh = "、".join(get_ent_name("country", t, "zh") for t in rel_tags[:3])
            event_rows.append([
                eid, nm["en"], nm["zh"], pack_idx, era_idx, year_str,
                tags_en, tags_zh, art_en_title, art_zh_title, art_en_artist, art_zh_artist, art_stem,
            ])

    event_rows.sort(key=lambda r: (r[3], r[4], r[5] or "9999", r[0]))
    print(f"[EU5 Events] Loaded {len(event_rows)} events (bracket_leaks={bracket_leaks})")
    return {
        "packs": [[k, zh, en] for k, zh, en in PACK_GROUPS],
        "eras": [[k, zh, en] for k, zh, en in ERA_GROUPS],
        "rows": event_rows,
    }

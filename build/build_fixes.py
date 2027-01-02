"""Build visual Before -> After showcase data for CK3 & EU5 Historical Relationships Fix mods.

Outputs (under web/public/data/fixes/):
  - spotlights.json : SSR-ready summary counts + 12 curated visual Spotlights per game
  - ck3.json        : Full searchable/filterable dataset for all 1,974 CK3 fixes
  - eu5.json        : Full searchable/filterable dataset for all 456 EU5 fixes

Usage:
  uv run python build/build_fixes.py
"""
from __future__ import annotations

import glob
import json
import os
import re
import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

import yaml

BUILD_DIR = Path(__file__).resolve().parent
ROOT = BUILD_DIR.parent
MODS = ROOT.parent
if str(BUILD_DIR) not in sys.path:
    sys.path.insert(0, str(BUILD_DIR))

import ck3_names
import game_loc
import mod_sources
from i18n import GAME_LANGS

DATA_OUT = ROOT / "web" / "public" / "data"
FIXES_OUT = DATA_OUT / "fixes"

CK3_MOD_ID = "3868481531"
EU5_MOD_ID = "3868481988"

TOKEN_RE = re.compile(r'"(?:[^"\\]|\\.)*"|[={}]|[^\s={}]+')
DATE_KEY_RE = re.compile(r"^\d{1,5}\.\d{1,2}\.\d{1,2}$")
RAW_SPOUSE_MATCH_RE = re.compile(r"(add_spouse|remove_spouse|add_matrilineal_spouse|add_concubine|remove_concubine)\s*=\s*([^\s{}#]+)")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")


def _sanitize_text(s: str | None) -> str:
    """Clean em-dashes and extra whitespace for UI copy."""
    if not s:
        return ""
    s = str(s).replace("——", "：").replace(" — ", ": ").replace("—", "-").replace("--", "-")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _strip_comments(text: str) -> str:
    out_lines: list[str] = []
    for line in text.splitlines():
        in_quote = False
        cut = len(line)
        for i, ch in enumerate(line):
            if ch == '"' and (i == 0 or line[i - 1] != "\\"):
                in_quote = not in_quote
            elif ch == "#" and not in_quote:
                cut = i
                break
        out_lines.append(line[:cut])
    return "\n".join(out_lines)


def _unquote(tok: str) -> str:
    if len(tok) >= 2 and tok[0] == '"' and tok[-1] == '"':
        return tok[1:-1]
    return tok


def _year_of(date_str: str | None) -> int | None:
    if not date_str:
        return None
    m = re.match(r"^(-?\d{1,5})", str(date_str).strip())
    return int(m.group(1)) if m else None


def _years_label(birth: str | None, death: str | None) -> str:
    by = _year_of(birth)
    dy = _year_of(death)
    if by is not None and dy is not None:
        return f"{by}-{dy}"
    if by is not None:
        return f"{by}-"
    if dy is not None:
        return f"-{dy}"
    return ""


# =============================================================================
# Lightweight Vanilla Character Parsers (self-contained, zero external deps)
# =============================================================================

@dataclass
class CK3VanillaChar:
    char_id: str
    name: str | None = None
    female: bool = False
    father: str | None = None
    mother: str | None = None
    dynasty: str | None = None
    dynasty_house: str | None = None
    culture: str | None = None
    birth: str | None = None
    death: str | None = None
    spouses: list[tuple[str, str | None]] = field(default_factory=list)


def load_ck3_vanilla(game_dir: Path) -> dict[str, CK3VanillaChar]:
    chars: dict[str, CK3VanillaChar] = {}
    char_root = game_dir / "history" / "characters"
    for path in sorted(char_root.rglob("*.txt")):
        text = _strip_comments(path.read_text(encoding="utf-8-sig", errors="replace"))
        tokens = TOKEN_RE.findall(text)
        n = len(tokens)
        i = 0
        while i < n:
            if i + 2 < n and tokens[i + 1] == "=" and tokens[i + 2] == "{":
                cid = _unquote(tokens[i])
                i += 3
                depth = 1
                vc = CK3VanillaChar(char_id=cid)
                cur_date: str | None = None
                date_depth: int | None = None
                while i < n and depth > 0:
                    tok = tokens[i]
                    if tok == "{":
                        depth += 1
                        i += 1
                        continue
                    if tok == "}":
                        depth -= 1
                        if date_depth is not None and depth < date_depth:
                            cur_date = None
                            date_depth = None
                        i += 1
                        continue
                    if i + 2 < n and tokens[i + 1] == "=":
                        key = _unquote(tok)
                        val = tokens[i + 2]
                        if val == "{":
                            if depth == 1 and DATE_KEY_RE.match(key):
                                cur_date = key
                                date_depth = 2
                            depth += 1
                            i += 3
                            continue
                        uval = _unquote(val)
                        if depth == 1:
                            if key == "name":
                                vc.name = uval
                            elif key == "female" and uval.lower() == "yes":
                                vc.female = True
                            elif key == "father":
                                vc.father = uval
                            elif key == "mother":
                                vc.mother = uval
                            elif key == "dynasty":
                                vc.dynasty = uval
                            elif key == "dynasty_house":
                                vc.dynasty_house = uval
                            elif key == "culture":
                                vc.culture = uval
                        elif cur_date is not None and depth == 2:
                            if key == "birth":
                                vc.birth = cur_date
                            elif key == "death":
                                vc.death = cur_date
                            elif key in ("add_spouse", "add_matrilineal_spouse"):
                                vc.spouses.append((uval, cur_date))
                        i += 3
                        continue
                    i += 1
                if cid not in chars:
                    chars[cid] = vc
                continue
            i += 1
    return chars


@dataclass
class EU5VanillaChar:
    char_id: str
    first_name: str | None = None
    nickname: str | None = None
    female: bool = False
    father: str | None = None
    mother: str | None = None
    dynasty: str | None = None
    culture: str | None = None
    birth_date: str | None = None
    death_date: str | None = None
    birth: str | None = None
    tag: str | None = None
    spouses: list[str] = field(default_factory=list)


def load_eu5_vanilla(game_dir: Path) -> dict[str, EU5VanillaChar]:
    char_file = game_dir / "main_menu" / "setup" / "1337" / "05_characters.txt"
    text = _strip_comments(char_file.read_text(encoding="utf-8-sig", errors="replace"))
    tokens = TOKEN_RE.findall(text)
    chars: dict[str, EU5VanillaChar] = {}
    stack: list[str] = []
    cur: EU5VanillaChar | None = None
    i = 0
    n = len(tokens)
    while i < n:
        tok = tokens[i]
        if tok == "}":
            if stack:
                if len(stack) == 2 and stack[0] == "character_db":
                    cur = None
                stack.pop()
            i += 1
            continue
        if i + 2 < n and tokens[i + 1] == "=" and tokens[i + 2] == "{":
            key = _unquote(tok)
            if len(stack) == 1 and stack[0] == "character_db":
                cur = EU5VanillaChar(char_id=key)
                chars[key] = cur
            stack.append(key)
            i += 3
            continue
        if tok == "{":
            stack.append("")
            i += 1
            continue
        if cur is not None and len(stack) == 3 and stack[2] in ("first_name", "nickname") and i + 2 < n and tokens[i + 1] == "=":
            k = _unquote(tok)
            v = _unquote(tokens[i + 2])
            if k == "name":
                if stack[2] == "first_name":
                    cur.first_name = v
                else:
                    cur.nickname = v
            i += 3
            continue
        if cur is not None and len(stack) == 2 and i + 2 < n and tokens[i + 1] == "=":
            k = _unquote(tok)
            v = _unquote(tokens[i + 2])
            if k == "first_name":
                cur.first_name = v
            elif k == "nickname":
                cur.nickname = v
            elif k == "female" and v.lower() == "yes":
                cur.female = True
            elif k == "father":
                cur.father = v
            elif k == "mother":
                cur.mother = v
            elif k == "dynasty":
                cur.dynasty = v
            elif k == "culture":
                cur.culture = v
            elif k == "birth_date":
                cur.birth_date = v
            elif k == "death_date":
                cur.death_date = v
            elif k == "birth":
                cur.birth = v
            elif k == "tag":
                cur.tag = v
            elif k == "spouse":
                cur.spouses.append(v)
            i += 3
            continue
        i += 1
    return chars


# =============================================================================
# Curated Overrides & Summaries (Zero raw script code, zero em-dashes)
# =============================================================================

CK3_NAME_OVERRIDES: dict[str, tuple[str, str]] = {
    "han_607": ("Lady Helan (Lady of Wei)", "魏国夫人贺兰氏"),
    "hcrf_han_princess_taiping": ("Princess Taiping (Li Taiping)", "太平公主（李太平）"),
    "247239": ("Mekhadun", "墨卡顿"),
    "142182": ("Gonçalo Mendes II de Sousa", "贡萨洛·门德斯二世·德·索萨"),
    "142184": ("Garcia Mendes II de Sousa", "加西亚·门德斯二世·德·索萨"),
    "142211": ("Maria Pais Ribeira", "玛丽亚·派斯·里贝拉"),
    "142441": ("Pero Garcia de Bragança", "佩罗·加西亚·德·布拉干萨"),
    "142718": ("Mendo Gonçalves da Fonseca", "门多·贡萨尔维斯·达·丰塞卡"),
    "hcrf_husaynid_muhanna_ibn_husayn": ("Muhanna ibn al-Husayn", "穆罕纳·伊本·侯赛因"),
    "han_13563": ("Xia Zhouzhuan", "夏周篆"),
    "306002": ("Lagertha", "拉格莎"),
    "159236": ("Kata of Khachen", "卡塔"),
    "159210": ("Haykaz Vakhtangian", "哈伊卡兹·瓦赫坦吉扬"),
    "471538": ("Elizabeth of Kuyavia", "库亚维亚的伊丽莎白"),
    "222501": ("Olga Yuryevna", "奥尔加·尤里耶夫娜"),
    "188166": ("Dhavala Vaghela", "达瓦拉·瓦盖拉"),
    "188153": ("Avidya", "阿维迪亚"),
    "373": ("Adelaide-Blanche of Anjou (Duplicate)", "安茹的阿代拉伊斯·布朗什（重复项）"),
    "japanese_minamoto_murakami_118": ("Minamoto no Moroko", "源诸子"),
    "japanese_fujiwara_2084": ("Fujiwara no Toshiko", "藤原俊子"),
    "han_8633": ("Zhang Shangying", "张商英"),
    "han_12317": ("Shen Huan", "沈焕"),
    "han_12394": ("Yang Jian", "杨简"),
    "han_1832": ("Emperor Shunzong (Duplicate)", "唐顺宗李诵（重复项）"),
    "han_1834": ("Emperor Shunzong (Li Song)", "唐顺宗李诵"),
    "han_518": ("Wu Zetian (Wu Zhao)", "武则天（武曌）"),
    "han_538": ("Emperor Gaozong (Li Zhi)", "唐高宗李治"),
    "226000": ("Saladin (Yusuf Ayyubid)", "萨拉丁（优素福·阿尤布）"),
    "223523": ("Baldwin IV of Jerusalem", "鲍德温四世"),
}

EU5_ADD_CHAR_NAMES: dict[str, tuple[str, str]] = {
    "jap_kusunoki_hisako": ("Hisako (Lady Kusunoki)", "久子（楠木正成夫人）"),
    "brl_tekina_khatun": ("Tekina Khatun", "铁吉娜可敦"),
    "jlr_maldeo_chauhan": ("Maldeo Songara", "马尔德奥·松加拉"),
    "jlr_banbir_chauhan": ("Banbir Songara", "班比尔·松加拉"),
    "mar_shesrab": ("Lhachen Shesrab", "拉钦·协绕"),
    "jfn_varodaya_cinkaiariyan": ("Varodaya Cinkaiariyan", "瓦罗达亚·辛凯阿里扬"),
    "ked_mahmud_shah_i": ("Sultan Mahmud Shah I of Kedah", "吉打苏丹马哈茂德沙一世"),
    "sng_sang_sapurba": ("Sang Sapurba", "桑·萨普尔巴"),
    "mzf_makhdum_shah": ("Makhdum Shah", "马赫杜姆沙"),
    "mzn_kaykhusraw": ("Shah-Kaykhusraw of Mazandaran", "沙阿·凯霍斯劳"),
}

EU5_EVENT_CURATED: dict[str, dict[str, dict[str, str]]] = {
    "event_eng_667_blanche_female": {
        "title": {"en": "Birth of Blanche of Lancaster", "zh": "布兰奇·兰开斯特的诞生"},
        "before": {"en": "Blanche of Lancaster spawns as Male, breaking the Lancaster house check", "zh": "布兰奇·兰开斯特被错误生成为男性，导致兰开斯特家族触发判定失效"},
        "after": {"en": "Blanche spawns as Female (wife of John of Gaunt, mother of Henry IV)", "zh": "修正为女性（冈特的约翰之妻、亨利四世之母）"},
    },
    "event_eng_45_46_wars_of_roses_founders": {
        "title": {"en": "Founding of House York & House Lancaster", "zh": "约克与兰开斯特家族的崛起"},
        "before": {"en": "Fires from 1300 with loose selection; hijacks unrelated matrilineal descendants", "zh": "1300 年起过早触发且人物筛选宽松，还会误改异姓外甥辈的王朝"},
        "after": {"en": "Starts 1356-1357, prioritizes Edward III's sons & Blanche, guards same-dynasty descendants", "zh": "调整至 1356 至 1357 年触发，优先选择爱德华三世诸子与布兰奇，仅转换同姓后裔"},
    },
    "event_eng_72_lords_appellant": {
        "title": {"en": "Lords Appellant", "zh": "诉追派贵族"},
        "before": {"en": "11th Earl of Arundel collides with his dead great-grandfather's ID; Thomas of Woodstock lacks Plantagenet parents", "zh": "第 11 代阿伦德尔伯爵与已故曾祖父脚本 ID 冲突；伍德斯托克的托马斯缺少金雀花父母关联"},
        "after": {"en": "Distinct script ID & parent links for Arundel; Thomas of Woodstock linked to Edward III & Philippa", "zh": "修复阿伦德尔伯爵 ID 冲突并补齐父母；将伍德斯托克的托马斯归入爱德华三世与菲利帕名下"},
    },
    "event_eng_96_john_thornton_birth_date": {
        "title": {"en": "Master Glazier John Thornton", "zh": "彩绘玻璃大师约翰·桑顿"},
        "before": {"en": "Born 1404.1.1 (age 1 when contracted for York Minster in 1405)", "zh": "出生年错写为 1404 年（1405 年承接约克大教堂工程时仅 1 岁）"},
        "after": {"en": "Born 1385.1.1 (age 40 at the 1425 event start)", "zh": "修正出生年为 1385 年（1425 年事件触发时约 40 岁）"},
    },
    "event_rtr_12_ming_zhu_ma_biao": {
        "title": {"en": "Rise of Ming", "zh": "大明军崛起"},
        "before": {"en": "Zhu Biao lacks estate/ID; fallback branch strips Zhu Yuanzhang & Empress Ma's historical names and clan", "zh": "朱标缺少阶层与脚本 ID；后备分支会丢弃朱元璋与马皇后的史实姓名及家族"},
        "after": {"en": "Zhu Biao fully wired; historical names and Empress Ma's dynasty preserved in all branches", "zh": "补全朱标阶层与 ID，所有分支均保留朱元璋与马皇后史实姓名及马氏家族"},
    },
    "event_kor_15_yi_seong_gye_else_branch": {
        "title": {"en": "Founding of Joseon (Yi Seong-gye)", "zh": "朝鲜兵变（李成桂）"},
        "before": {"en": "Fallback branch spawns Yi Seong-gye as an unnamed lowborn", "zh": "后备分支生成的李成桂缺少姓名与全州李氏王朝，沦为无名平民"},
        "after": {"en": "Ensures Yi dynasty exists and preserves Yi Seong-gye's name and dynasty", "zh": "确保李氏王朝存在，完整保留李成桂的姓名与家族"},
    },
    "event_nap_210_charles_artus_dynasty": {
        "title": {"en": "The Other Son of the Old King", "zh": "老国王的私生子"},
        "before": {"en": "Charles Artus (son of Robert of Naples) wrongly switched into French House of Artois", "zh": "那不勒斯国王罗伯特私生子查理·阿尔图斯被误改入法国阿图瓦王朝"},
        "after": {"en": "Erroneous Artois dynasty switch removed; keeps his father link and Artus lineage", "zh": "移除错误的阿图瓦王朝变更，保留其生父关联与阿尔图斯姓氏"},
    },
    "event_bra_turmoil_recipient_and_descendants": {
        "title": {"en": "The False Waldemar", "zh": "伪瓦尔德马"},
        "before": {"en": "6 dynasty-change blocks reference undefined scope and convert unrelated foreign-dynasty descendants", "zh": "6 处改朝换代脚本引用未定义作用域，并误将异姓外戚后裔一并改姓"},
        "after": {"en": "Uses valid Askanier/target dynasty scopes and guards same-dynasty descendants only", "zh": "修正为有效的阿斯坎尼与目标王朝作用域，仅转换同姓后裔"},
    },
    "event_jap_21_every_descendant_guard": {
        "title": {"en": "A New Dynasty Rises", "zh": "新参一族"},
        "before": {"en": "Modifies estates of unrelated foreign-dynasty descendants without checking dynasty existence", "zh": "未校验目标王朝是否存在，且会波及异姓后裔的阶层归属"},
        "after": {"en": "Guards same-dynasty/lowborn descendants and checks target dynasty before switching", "zh": "增加同姓与平民校验及目标王朝存在性检查"},
    },
    "event_swe_6_per_brahe_birth_date_syntax": {
        "title": {"en": "Per Brahe the Elder", "zh": "老佩尔·布拉赫"},
        "before": {"en": "Malformed birth date 1520.5 (missing day component)", "zh": "出生日期格式残缺：1520.5（缺少日期）"},
        "after": {"en": "Valid historical birth date 1520.5.1", "zh": "修正为合法史实日期：1520.5.1"},
    },
    "event_tur_18_209_mimar_sinan_dedup": {
        "title": {"en": "The Architect of Felicity (Mimar Sinan)", "zh": "幸福之宅建筑师（米马尔·希南）"},
        "before": {"en": "Two Ottoman events spawn duplicate copies of Mimar Sinan (one left stranded outside court)", "zh": "两个奥斯曼事件会重复生成两份米马尔·希南，且其中一人滞留朝廷之外"},
        "after": {"en": "Unified onto a single canonical Mimar Sinan, reused if alive and moved cleanly to court", "zh": "统一复用同一位米马尔·希南，接纳后正确移入奥斯曼宫廷"},
    },
    "event_tur_1001_skanderbeg_birth_date": {
        "title": {"en": "Skanderbeg (Gjergj Kastrioti)", "zh": "斯坎德培"},
        "before": {"en": "Born 1400.6.3 (5 years too early)", "zh": "出生日期错写为 1400.6.3（早了 5 年）"},
        "after": {"en": "Born 1405.5.6 (historical birth date)", "zh": "修正为史实出生日期 1405.5.6"},
    },
    "event_mor_17_ibn_al_khatib_dedup": {
        "title": {"en": "Ibn al-Khatib in Morocco", "zh": "伊本·哈提卜赴摩洛哥"},
        "before": {"en": "Spawns a clone of Ibn al-Khatib even though he already exists in 1337 Granada", "zh": "无视 1337 年格拉纳达已存在的伊本·哈提卜，重复克隆第二人"},
        "after": {"en": "Reuses the existing living Ibn al-Khatib directly without cloning or killing him on decline", "zh": "直接复用在世的伊本·哈提卜，拒绝时也不再将其误杀"},
    },
    "event_mor_1_muhammad_al_jazuli_birth_date": {
        "title": {"en": "Sufi Scholar Muhammad al-Jazuli", "zh": "苏菲学者穆罕默德·贾祖利"},
        "before": {"en": "Born 1380.6.1 (24 years too early)", "zh": "出生日期错写为 1380.6.1（早了 24 年）"},
        "after": {"en": "Born 1404.1.1 (age 30-46 during the 1434-1450 window)", "zh": "修正为 1404.1.1（1434 至 1450 年间 30 至 46 岁）"},
    },
    "event_lit_30_jan_dlugosz_dedup": {
        "title": {"en": "The Palemonids (Jan Dlugosz in Lithuania)", "zh": "帕莱莫尼德（扬·德乌戈什）"},
        "before": {"en": "Lithuania spawns a separate duplicate Jan Dlugosz with a conflicting script ID", "zh": "立陶宛事件使用不同脚本 ID，会与波兰重复生成扬·德乌戈什"},
        "after": {"en": "Unified script ID and guarded against duplicating existing Jan Dlugosz", "zh": "统一脚本 ID 并增加防重复生成校验"},
    },
    "event_pol_1400_jan_dlugosz_dedup": {
        "title": {"en": "Chronicler Jan Dlugosz (Poland)", "zh": "波兰编年史家扬·德乌戈什"},
        "before": {"en": "Poland spawns a second Jan Dlugosz if Lithuania already spawned him", "zh": "若立陶宛已生成扬·德乌戈什，波兰事件仍会再生成一人"},
        "after": {"en": "Guarded trigger prevents duplicate Jan Dlugosz across Poland and Lithuania", "zh": "触发条件增加存在性检查，杜绝波立两国重复生成"},
    },
    "event_dan_21_tordenskjold_dedup": {
        "title": {"en": "An Unruly Cadet (Peter Tordenskjold, Denmark)", "zh": "桀骜不驯的海军军官（丹麦）"},
        "before": {"en": "Denmark and its subject Norway can both spawn Peter Tordenskjold simultaneously", "zh": "丹麦与其联统国挪威可同时各自生成一位托登舍尔德"},
        "after": {"en": "Guarded against duplicating Norway's Peter Tordenskjold", "zh": "增加防重检查，避免与挪威重复生成"},
    },
    "event_nor_21_tordenskjold_dedup": {
        "title": {"en": "Peter Tordenskjold (Norway)", "zh": "海军名将托登舍尔德（挪威）"},
        "before": {"en": "Norway spawns a duplicate Peter Tordenskjold if Denmark already spawned him", "zh": "若丹麦已生成托登舍尔德，挪威事件仍会重复生成"},
        "after": {"en": "Guarded against duplicating Denmark's Peter Tordenskjold", "zh": "增加防重检查，避免与丹麦重复生成"},
    },
    "event_byz_25_plethon_birth_date": {
        "title": {"en": "Philosopher Gemistos Plethon", "zh": "拜占庭哲学家格米斯托斯·普莱顿"},
        "before": {"en": "Born 1380.8.6 (25 years too late)", "zh": "出生日期错写为 1380.8.6（晚了 25 年）"},
        "after": {"en": "Born 1355.1.1 (age 55-75 during his 1410-1430 Peloponnese reforms)", "zh": "修正为 1355.1.1（1410 至 1430 年间 55 至 75 岁）"},
    },
    "event_cas_32_fonseca_birth_date": {
        "title": {"en": "Archbishop Alonso III de Fonseca", "zh": "大主教阿方索三世·德·丰塞卡"},
        "before": {"en": "Born 1436 (confused with Cisneros) in 1480-1490 window", "zh": "出生年误写为 1436 年且窗口为 1480 至 1490 年"},
        "after": {"en": "Born 1475.1.1 in historical 1505-1525 window (age 30-50)", "zh": "修正出生年为 1475 年，事件窗口调整为 1505 至 1525 年"},
    },
    "event_cas_57_melchor_cano_birth_date": {
        "title": {"en": "Theologian Melchor Cano", "zh": "萨拉曼卡学派神学家梅尔乔·卡诺"},
        "before": {"en": "Born 1523.1.1 (14 years too late)", "zh": "出生日期错写为 1523.1.1（晚了 14 年）"},
        "after": {"en": "Born 1509.1.6 (historical birth date)", "zh": "修正为史实出生日期 1509.1.6"},
    },
    "event_cas_91_quevedo_birth_date": {
        "title": {"en": "Writer Francisco de Quevedo", "zh": "西班牙文学家弗朗西斯科·德·克维多"},
        "before": {"en": "Born 1534.1.1 (46 years too early) in 1560-1600 window", "zh": "出生年错写为 1534 年（早了 46 年），触发窗口 1560 至 1600 年"},
        "after": {"en": "Born 1580.9.14 in historical 1605-1640 window (age 25-60)", "zh": "修正为 1580.9.14，触发窗口调整为 1605 至 1640 年"},
    },
    "event_cas_2701_tupac_amaru_ii_birth_date": {
        "title": {"en": "A Voice from the Highlands (Tupac Amaru II)", "zh": "高地的呼声（图帕克·阿马鲁二世）"},
        "before": {"en": "Given Tupac Amaru I's 1545 birth date (making him 235 years old in 1780!)", "zh": "错填图帕克·阿马鲁一世的 1545 年出生日期（1780 年起义时高达 235 岁）"},
        "after": {"en": "Born 1738.3.19 in 1760-1810 (with age 42 fallback if triggered earlier)", "zh": "修正为 1738.3.19（提前触发时按 42 岁回退）"},
    },
    "event_ira_45_46_qajar_founders": {
        "title": {"en": "Rise of the Qajars (Agha Mohammad Khan & Fath-Ali Shah)", "zh": "卡扎尔王朝建立（阿迦·穆罕默德汗与法特赫-阿里沙）"},
        "before": {"en": "Fath-Ali Shah scripted as son of Agha Mohammad Khan (a castrated eunuch!) + both born 20 years early", "zh": "法特赫-阿里沙被写成宦官阿迦·穆罕默德汗的亲生儿子，且两人出生均提前 20 年"},
        "after": {"en": "Removed impossible father link, fixed both birth dates (1742 & 1772), shifted start to 1785", "zh": "移除不可能的父子关系，修正两人出生年（1742 与 1772），触发起始年调整为 1785 年"},
    },
    "event_rus_31_jagerhorn_birth_date": {
        "title": {"en": "The Anjala Conspiracy (Jagerhorn)", "zh": "安亚拉密谋（耶格霍恩）"},
        "before": {"en": "Born 1752.1.1 (5 years too early)", "zh": "出生日期错写为 1752.1.1（早了 5 年）"},
        "after": {"en": "Born 1757.4.8 (historical birth date)", "zh": "修正为史实出生日期 1757.4.8"},
    },
    "event_sikhism_6_guru_hargobind": {
        "title": {"en": "Guru Hargobind", "zh": "锡克教第六代古鲁·哈尔戈宾德"},
        "before": {"en": "Copy-pasted his father Guru Arjan's 1563 birth date (32 years early) with no father link", "zh": "误照搬其父古鲁·阿尔琼 1563 年出生日期（早了 32 年）且漏连父亲"},
        "after": {"en": "Born 1595.6.19 and linked to father Guru Arjan", "zh": "修正为 1595.6.19 并关联生父古鲁·阿尔琼"},
    },
    "event_hab_19_eugene_savoy_dynasty": {
        "title": {"en": "Prince Eugene of Savoy", "zh": "萨伏伊的欧根亲王"},
        "before": {"en": "References undefined Carignan dynasty (falls back to lowborn)", "zh": "引用了游戏中不存在的卡里尼亚诺王朝定义"},
        "after": {"en": "Assigned to existing House of Savoy", "zh": "修正归入现存萨伏伊王朝"},
    },
    "event_hab_73_esterhazy_undefined_dynasty": {
        "title": {"en": "Miklos Esterhazy", "zh": "米克洛什·埃斯特哈齐"},
        "before": {"en": "References undefined Esterhazy dynasty script key", "zh": "引用了未定义的埃斯特哈齐王朝脚本键"},
        "after": {"en": "Removed broken dynasty reference while retaining the Esterhazy surname", "zh": "移除失效王朝引用，保留埃斯特哈齐姓氏"},
    },
    "event_ara_10_ausias_march_dynasty": {
        "title": {"en": "Valencian Poet Ausias March", "zh": "瓦伦西亚诗人奥西亚斯·马尔克"},
        "before": {"en": "References March dynasty before it is ever created in setup", "zh": "引用了开局未创建的马尔克王朝"},
        "after": {"en": "Creates March dynasty in Valencia if absent before spawning Ausias March", "zh": "生成人物前若马尔克王朝不存在则先于瓦伦西亚创建"},
    },
    "event_rise_of_timur_13_barlas_compat": {
        "title": {"en": "Our Legacy (Rise of Timur Situation)", "zh": "我们的传承（帖木儿崛起局势）"},
        "before": {"en": "Only checks Genghisid Borjigin dynasty (breaks once Timur moves to Barlas)", "zh": "仅检测孛儿只斤王朝，帖木儿改回巴鲁剌思氏后会失效"},
        "after": {"en": "Accepts both Barlas and Borjigin dynasties so Timur's situation stays fully functional", "zh": "同时兼容巴鲁剌思与孛儿只斤王朝，保证帖木儿局势链正常运行"},
    },
    "common_steppe_horde_legacy_of_genghis_barlas_compat": {
        "title": {"en": "Legacy of Genghis Khan (Government Reform)", "zh": "成吉思汗的遗产（政体改革）"},
        "before": {"en": "Locked strictly to Borjigin dynasty (would disqualify Barlas Timur)", "zh": "仅限孛儿只斤王朝使用，帖木儿改为巴鲁剌思氏后会失去该改革"},
        "after": {"en": "Allows Barlas alongside Borjigin so Timur keeps his steppe horde reform", "zh": "新增兼容巴鲁剌思王朝，帖木儿完整保留该草原政体改革"},
    },
}

EU5_COUNTRY_CURATED: dict[str, dict[str, dict[str, str]]] = {
    "byzrus_prk_replace_dead_ruler_alexander": {
        "before": {"en": "1337 ruler Mikhail Yaroslavich (died c. 1303, 34 years dead)", "zh": "1337 开局君主米哈伊尔·雅罗斯拉维奇已于约 1303 年去世（已故 34 年）"},
        "after": {"en": "Replaced by living son Alexander Mikhailovich of Pronsk", "zh": "替换为在世继承人普龙斯克的亚历山大·米哈伊洛维奇"},
    },
    "jap_ksn_country_regency_hisako": {
        "before": {"en": "11-year-old Kusunoki Masatsura triggers child-ruler error with no regent", "zh": "11 岁的楠木正行直接担任君主且无摄政，触发幼主异常"},
        "after": {"en": "Configured historical consort regency under mother Hisako until 1342", "zh": "由其母久子担任 1336 至 1342 年历史摄政直至正行成年"},
    },
    "ibit_cmr_link_consort_gentilesca": {
        "before": {"en": "Camerino wrongly assigned Pitigliano's consort Agostina Gherardesca", "zh": "卡梅里诺错配了皮蒂利亚诺的配偶阿戈斯蒂娜"},
        "after": {"en": "Linked historical consort Gentilesca of Camerino", "zh": "修正为卡梅里诺史实配偶真蒂莱斯卡"},
    },
    "wcn_wtg_replace_dead_ruler_siegfried_ii": {
        "before": {"en": "1337 ruler Werner III of Wittgenstein died in 1322 (15 years dead)", "zh": "1337 开局君主维尔纳三世已于 1322 年去世（已故 15 年）"},
        "after": {"en": "Replaced by living son Siegfried II of Wittgenstein", "zh": "替换为在世之子齐格弗里德二世"},
    },
    "wcn_rbg_replace_dead_ruler_otto_i": {
        "before": {"en": "Rietberg starts 1337 with dead ruler instead of Otto I (r. 1313-1347)", "zh": "里特贝格 1337 开局君主已故，而非实际在位的奥托一世"},
        "after": {"en": "Set living ruler Otto I of Rietberg", "zh": "修正为在位君主里特贝格的奥托一世"},
    },
    "india_jlr_country_ruler_banbir": {
        "before": {"en": "1337 ruler Kanhadadeva died defending Jalore in 1311 (26 years dead)", "zh": "1337 开局君主坎哈达德瓦已于 1311 年阵亡（已故 26 年）"},
        "after": {"en": "Replaced by living nephew Banbir Songara", "zh": "替换为在世的侄子班比尔·松加拉"},
    },
    "india_mar_country_ruler_shesrab": {
        "before": {"en": "1337 ruler Lhachen Rinchen died in 1323 (14 years dead)", "zh": "1337 开局君主仁钦已于 1323 年去世（已故 14 年）"},
        "after": {"en": "Replaced by living son Lhachen Shesrab", "zh": "替换为在世之子拉钦·协绕"},
    },
}


# =============================================================================
# Category Grouping
# =============================================================================

def group_ck3_cat(raw_cat: str, target_type: str) -> str:
    if target_type == "historical_relation" or raw_cat == "historical_relation":
        return "relations"
    if target_type in ("duplicate_merge", "character_add") or raw_cat in ("duplicate_id", "missing_character"):
        return "merges"
    if raw_cat in ("wrong_parent", "missing_parent", "broken_reference"):
        return "parents"
    if raw_cat in ("wrong_spouse", "missing_spouse"):
        return "spouses"
    if raw_cat in ("wrong_date", "sibling_twins", "structural_syntax"):
        return "dates"
    if raw_cat == "wrong_dynasty":
        return "dynasty"
    if raw_cat == "wrong_gender":
        return "gender"
    return "dates"


def group_eu5_cat(raw_cat: str, target_type: str) -> str:
    if target_type in ("event_patch", "common_patch"):
        return "events"
    if target_type == "country_fix" or raw_cat == "country_ruler_fix":
        return "rulers"
    if target_type in ("character_add", "character_remove") or raw_cat in ("duplicate_character", "missing_character"):
        return "merges"
    if target_type == "dynasty_add" or raw_cat in ("wrong_dynasty", "missing_dynasty"):
        return "dynasty"
    if raw_cat in ("wrong_parent", "missing_parent"):
        return "parents"
    if raw_cat in ("wrong_spouse", "missing_spouse"):
        return "spouses"
    if raw_cat == "wrong_gender":
        return "gender"
    return "dates"


def _first_source_url(src) -> str | None:
    if isinstance(src, str):
        return src if src.startswith("http") else None
    if isinstance(src, list):
        for s in src:
            if isinstance(s, str) and s.startswith("http"):
                return s
    return None


def _clean_ck3_name_str(s: str, lang: str) -> str:
    s = re.sub(r"・?Articleblank(?:blank)?・?", "・", s, flags=re.I)
    s = re.sub(r"\bArticleblank(?:blank)?\b", "", s, flags=re.I)
    s = re.sub(r"・{2,}", "・", s).strip("・· ")
    if lang != "zh" and "_" in s and not re.search(r"_[0-9A-Fa-f]{4}", s):
        s = s.replace("_", " ")
    return re.sub(r"\s+", " ", s).strip()


# =============================================================================
# Build CK3 Dataset
# =============================================================================

def build_ck3(live_ck3_idx: dict) -> tuple[dict, dict]:
    print("[Fixes/CK3] Loading CK3 HRF YAML & vanilla 1.21.2 index...")
    hrf_dir = Path(mod_sources.source_dir("ck3-historical-relationships-fix"))
    ver = mod_sources.version("ck3-historical-relationships-fix")
    de_dir = Path(mod_sources.source_dir("ck3-descriptions-expanded"))
    game_new = MODS / "_gamefiles" / "ck3_1.21.2" / "game"
    game_old = MODS / "_gamefiles" / "ck3" / "game"

    fixes = []
    for p in sorted(hrf_dir.glob("data/fixes/**/*.yaml")):
        data = yaml.safe_load(p.read_text(encoding="utf-8"))
        if data and data.get("fixes"):
            fixes.extend(data["fixes"])

    vchars = load_ck3_vanilla(game_new)

    # Exact live sets & canonical names from idx-ck3.json (ZERO-404 guarantee!)
    live_chars: dict[str, tuple[str, str]] = {row[0]: (row[1], row[2]) for row in live_ck3_idx.get("character", [])}
    live_dyns: dict[str, tuple[str, str]] = {row[0]: (row[1], row[2]) for row in live_ck3_idx.get("dynasty", [])}
    live_houses: dict[str, tuple[str, str]] = {row[0]: (row[1], row[2]) for row in live_ck3_idx.get("house", [])}

    de_entities: dict[tuple[str, str], dict] = {}
    with open(de_dir / "data" / "entities.jsonl", encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            de_entities[(d["kind"], d["id"])] = d

    langs = GAME_LANGS["ck3"]
    loc_map = game_loc.load_game("ck3", langs)
    ck3_meta = ck3_names.load_ck3_name_metadata(game_old)
    ck3_meta_new = ck3_names.load_ck3_name_metadata(game_new)
    for k in ck3_meta:
        if isinstance(ck3_meta[k], dict) and isinstance(ck3_meta_new.get(k), dict):
            ck3_meta[k].update(ck3_meta_new[k])

    added_chars = {str(f["target"]): (f.get("changes") or {}) for f in fixes if f["target_type"] == "character_add"}

    char_cache: dict[str, list] = {}
    dyn_cache: dict[str, list] = {}

    def resolve_dyn(did: str, kind: str = "dynasty") -> list:
        key = f"{kind}:{did}"
        if key in dyn_cache:
            return dyn_cache[key]
        if kind == "house" and did in live_houses:
            en, zh = live_houses[did]
            res = [en, zh, 1, "house"]
        elif kind == "dynasty" and did in live_dyns:
            en, zh = live_dyns[did]
            res = [en, zh, 1, "dynasty"]
        else:
            meta_tbl = ck3_meta["house"] if kind == "house" else ck3_meta["dynasty"]
            m = meta_tbl.get(did) or {}
            loc_key = m.get("name") or (f"dynn_{did}" if kind == "house" else did)
            en = game_loc.resolve_name(loc_map, [loc_key, did], "en", did)
            zh = game_loc.resolve_name(loc_map, [loc_key, did], "zh", en)
            res = [_clean_ck3_name_str(en, "en"), _clean_ck3_name_str(zh, "zh"), 0, kind]
        dyn_cache[key] = res
        return res

    def resolve_char(cid: str) -> list:
        if cid in char_cache:
            return char_cache[cid]
        bio = 1 if cid in live_chars else 0
        vc = vchars.get(cid)
        years = _years_label(vc.birth if vc else None, vc.death if vc else None)

        if cid in added_chars:
            ch = added_chars[cid]
            years = _years_label(ch.get("birth"), ch.get("death"))

        if cid in CK3_NAME_OVERRIDES:
            en, zh = CK3_NAME_OVERRIDES[cid]
            char_cache[cid] = [en, zh, bio, years]
            return char_cache[cid]

        if cid in live_chars:
            en, zh = live_chars[cid]
            en = _clean_ck3_name_str(en, "en")
            zh = _clean_ck3_name_str(zh, "zh")
            if vc and vc.culture == "han" and " " not in en and vc.dynasty:
                d_info = resolve_dyn(vc.dynasty, "dynasty")
                d_en = re.sub(r"\s+(?:clan|dynasty|family)$", "", d_info[0], flags=re.I).strip()
                if d_en and not en.lower().startswith(d_en.lower()):
                    en = f"{d_en} {en}"
            char_cache[cid] = [en, zh, 1, years]
            return char_cache[cid]

        if cid in added_chars:
            ch = added_chars[cid]
            loc = ch.get("loc") or ch.get("localization") or {}
            raw_name = ch.get("name", "")
            en = zh = None
            if isinstance(loc, dict):
                if "english" in loc or "en" in loc:
                    en = loc.get("english") or loc.get("en")
                    zh = loc.get("simp_chinese") or loc.get("zh")
                elif raw_name in loc and isinstance(loc[raw_name], dict):
                    en = loc[raw_name].get("english") or loc[raw_name].get("en")
                    zh = loc[raw_name].get("simp_chinese") or loc[raw_name].get("zh")
            if not en:
                en = game_loc.resolve(loc_map, raw_name, "en") or raw_name
            if not zh:
                zh = game_loc.resolve(loc_map, raw_name, "zh") or en
            char_cache[cid] = [_clean_ck3_name_str(en, "en"), _clean_ck3_name_str(zh, "zh"), 0, years]
            return char_cache[cid]

        ent = de_entities.get(("character", cid))
        if ent:
            en_fb = (ent.get("en") or cid).strip()
            zh_fb = (ent.get("zh") or en_fb).strip()
            nm = ck3_names.format_ck3_character_names(cid, ent, en_fb, zh_fb, loc_map, ["en", "zh"], ck3_meta)
            en = _clean_ck3_name_str(nm["en"], "en")
            zh = _clean_ck3_name_str(nm["zh"], "zh")
            if en != cid:
                char_cache[cid] = [en, zh, 0, years]
                return char_cache[cid]

        if vc:
            ent_syn = {"facts": {
                "culture": {"id": vc.culture} if vc.culture else {},
                "dynasty": {"id": vc.dynasty} if vc.dynasty else {},
                "house": {"id": vc.dynasty_house} if vc.dynasty_house else {},
            }}
            raw_name = vc.name or ""
            en_given = game_loc.resolve(loc_map, raw_name, "en") if raw_name else None
            zh_given = game_loc.resolve(loc_map, raw_name, "zh") if raw_name else None
            en_fb = en_given or raw_name or cid
            zh_fb = zh_given or en_fb
            nm = ck3_names.format_ck3_character_names(cid, ent_syn, en_fb, zh_fb, loc_map, ["en", "zh"], ck3_meta)
            en = _clean_ck3_name_str(nm["en"], "en")
            zh = _clean_ck3_name_str(nm["zh"], "zh")
            char_cache[cid] = [en, zh, 0, years]
            return char_cache[cid]

        char_cache[cid] = [cid, cid, 0, years]
        return char_cache[cid]

    def ref_char_or_broken(cid: str | None):
        if not cid:
            return None
        if cid in vchars or cid in added_chars or cid in live_chars:
            resolve_char(cid)
            return cid
        return {"broken": cid}

    items = []
    cat_counts = Counter()
    raw_cat_counts = Counter()
    reg_counts = Counter()
    bm_counts = Counter()
    bio_fix_count = 0

    for f in fixes:
        fid = f["id"]
        reg = f["region"]
        raw_cat = f["category"]
        tt = f["target_type"]
        cat = group_ck3_cat(raw_cat, tt)
        tid = str(f["target"])
        ch = f.get("changes") or {}
        vc = vchars.get(tid)

        resolve_char(tid)
        ops = []
        linked_chars = {tid}

        if tt == "character_patch":
            st = ch.get("set") or {}
            for pfield in ("father", "mother"):
                if pfield in st:
                    b_val = ref_char_or_broken(getattr(vc, pfield) if vc else None)
                    a_val = ref_char_or_broken(str(st[pfield]) if st[pfield] else None)
                    if isinstance(b_val, str):
                        linked_chars.add(b_val)
                    if isinstance(a_val, str):
                        linked_chars.add(a_val)
                    ops.append({"k": pfield, "b": b_val, "a": a_val})
            if "female" in st:
                b_g = "f" if (vc and vc.female) else "m"
                a_g = "f" if st["female"] else "m"
                ops.append({"k": "gender", "b": b_g, "a": a_g})
            if "birth" in st:
                ops.append({"k": "birth", "b": vc.birth if vc else None, "a": str(st["birth"]) if st["birth"] is not None else None})
            if "death" in st:
                ops.append({"k": "death", "b": vc.death if vc else None, "a": str(st["death"]) if st["death"] is not None else None})
            if "death_reason" in st:
                ops.append({"k": "death_reason", "b": None, "a": str(st["death_reason"]) if st["death_reason"] is not None else None})
            if "dynasty" in st:
                b_d = vc.dynasty if (vc and vc.dynasty) else None
                a_d = str(st["dynasty"]) if st["dynasty"] else None
                if b_d:
                    resolve_dyn(b_d, "dynasty")
                if a_d:
                    resolve_dyn(a_d, "dynasty")
                ops.append({"k": "dynasty", "b": f"dynasty:{b_d}" if b_d else None, "a": f"dynasty:{a_d}" if a_d else None})
            if "dynasty_house" in st:
                b_h = vc.dynasty_house if (vc and vc.dynasty_house) else None
                a_h = str(st["dynasty_house"]) if st["dynasty_house"] else None
                if b_h:
                    resolve_dyn(b_h, "house")
                if a_h:
                    resolve_dyn(a_h, "house")
                ops.append({"k": "house", "b": f"house:{b_h}" if b_h else None, "a": f"house:{a_h}" if a_h else None})
            if "name" in st:
                b_nm = game_loc.resolve(loc_map, vc.name, "en") if (vc and vc.name) else (vc.name if vc else None)
                a_nm = game_loc.resolve(loc_map, str(st["name"]), "en") or str(st["name"])
                ops.append({"k": "name", "b": b_nm, "a": a_nm})

            rm_spouse_dates: dict[str, str] = {}
            other_date_rm = []
            for ent in (ch.get("remove_date_entries") or []):
                m = RAW_SPOUSE_MATCH_RE.search(str(ent.get("match", "")))
                if m and m.group(1) in ("add_spouse", "add_matrilineal_spouse"):
                    rm_spouse_dates[m.group(2)] = str(ent.get("date") or "")
                elif m and m.group(1) == "remove_spouse":
                    pass
                else:
                    other_date_rm.append(ent)

            added_spouse_ids = set()
            for sp in (ch.get("add_spouses") or []):
                sid = str(sp["spouse"])
                sdate = str(sp.get("date") or "") or None
                ref = ref_char_or_broken(sid)
                if isinstance(ref, str):
                    linked_chars.add(ref)
                added_spouse_ids.add(sid)
                if sid in rm_spouse_dates:
                    ops.append({"k": "spouse_date", "c": ref, "b": rm_spouse_dates.pop(sid), "a": sdate})
                else:
                    op = {"k": "spouse_add", "c": ref}
                    if sdate:
                        op["d"] = sdate
                    if sp.get("matrilineal"):
                        op["mat"] = True
                    ops.append(op)

            for sid, old_date in rm_spouse_dates.items():
                ref = ref_char_or_broken(sid)
                if isinstance(ref, str):
                    linked_chars.add(ref)
                op = {"k": "spouse_rm", "c": ref}
                if old_date:
                    op["d"] = old_date
                ops.append(op)

            for sp in (ch.get("remove_spouses") or []):
                sid = str(sp["spouse"])
                if sid in added_spouse_ids:
                    continue
                ref = ref_char_or_broken(sid)
                if isinstance(ref, str):
                    linked_chars.add(ref)
                op = {"k": "spouse_rm", "c": ref}
                if sp.get("date"):
                    op["d"] = str(sp["date"])
                ops.append(op)

            for sp in (ch.get("add_concubines") or []):
                sid = str(sp["concubine"])
                ref = ref_char_or_broken(sid)
                if isinstance(ref, str):
                    linked_chars.add(ref)
                op = {"k": "concubine_add", "c": ref}
                if sp.get("date"):
                    op["d"] = str(sp["date"])
                ops.append(op)

            for sp in (ch.get("remove_concubines") or []):
                sid = str(sp["concubine"])
                ref = ref_char_or_broken(sid)
                if isinstance(ref, str):
                    linked_chars.add(ref)
                op = {"k": "concubine_rm", "c": ref}
                if sp.get("date"):
                    op["d"] = str(sp["date"])
                ops.append(op)

            for tr in (ch.get("add_traits") or []):
                ops.append({"k": "trait_add", "v": str(tr)})
            for tr in (ch.get("remove_traits") or []):
                ops.append({"k": "trait_rm", "v": str(tr)})

            if ch.get("rename_to"):
                ops.append({"k": "syntax", "b": "Duplicate character ID", "a": "Split into distinct character"})
            elif ch.get("raw_syntax_fixes"):
                ops.append({"k": "syntax", "b": "Malformed vanilla script entry", "a": "Fixed valid syntax"})
            elif other_date_rm and not ops:
                d_str = str(other_date_rm[0].get("date") or "")
                ops.append({"k": "syntax", "b": f"Invalid history entry ({d_str})", "a": "Removed"})

        elif tt == "duplicate_merge":
            canon = str(ch.get("canonical_id") or ch.get("repoint_to"))
            resolve_char(canon)
            linked_chars.add(canon)
            ops.append({"k": "merge", "into": canon})

        elif tt == "character_add":
            op = {"k": "add_char"}
            if ch.get("father"):
                fref = ref_char_or_broken(str(ch["father"]))
                if isinstance(fref, str):
                    linked_chars.add(fref)
                op["f"] = fref
            if ch.get("mother"):
                mref = ref_char_or_broken(str(ch["mother"]))
                if isinstance(mref, str):
                    linked_chars.add(mref)
                op["m"] = mref
            if ch.get("dynasty"):
                resolve_dyn(str(ch["dynasty"]), "dynasty")
                op["d"] = f"dynasty:{ch['dynasty']}"
            if ch.get("spouses"):
                sps = []
                for sp in ch["spouses"]:
                    sref = ref_char_or_broken(str(sp["spouse"]))
                    if isinstance(sref, str):
                        linked_chars.add(sref)
                    sps.append(sref)
                op["sp"] = sps
            ops.append(op)

        elif tt == "historical_relation":
            other = str(ch["other"])
            resolve_char(other)
            linked_chars.add(other)
            bms = [int(b) for b in (ch.get("bookmarks") or [])]
            ops.append({"k": "rel", "rel": str(ch["relation"]), "other": other, "bm": bms})

        if tt == "historical_relation":
            bms = [int(b) for b in (ch.get("bookmarks") or [])]
        else:
            b_yr = _year_of(vc.birth if vc else ch.get("birth"))
            d_yr = _year_of(vc.death if vc else ch.get("death"))
            bms = [bm for bm in (867, 1066, 1178) if b_yr is not None and b_yr <= bm and (d_yr is None or d_yr >= bm)]

        has_bio = 1 if any(c in live_chars for c in linked_chars) else 0
        if has_bio:
            bio_fix_count += 1

        cat_counts[cat] += 1
        raw_cat_counts[raw_cat] += 1
        reg_counts[reg] += 1
        for bm in bms:
            bm_counts[str(bm)] += 1

        item = {
            "id": fid,
            "reg": reg,
            "cat": cat,
            "tt": tt,
            "t": tid,
            "tk": "c",
            "bm": bms,
            "bio": has_bio,
            "ops": ops,
            "note": _sanitize_text(f.get("reason")),
        }
        src_url = _first_source_url(f.get("source"))
        if src_url:
            item["src"] = src_url
        items.append(item)

    def _c_ref(cid: str, override_en: str | None = None, override_zh: str | None = None) -> dict:
        info = resolve_char(cid)
        return {
            "id": cid,
            "kind": "character",
            "bio": bool(info[2]),
            "n": {"en": override_en or info[0], "zh": override_zh or info[1]},
            "years": info[3],
        }

    spotlights = [
        {
            "id": "ck3_ea_han_lady_helan_mother",
            "reg": "east_asia",
            "cat": "parents",
            "viz": "parent",
            "bm": [],
            "tag": {"en": "Wrong Mother", "zh": "母亲错配"},
            "subject": _c_ref("han_607"),
            "title": {"en": "Wu Zetian's Niece Listed as Her Daughter", "zh": "武则天外甥女被错标为亲生女儿"},
            "before": {"label": {"en": "Mother", "zh": "母亲"}, "text": {"en": "Wu Zetian", "zh": "武则天"}, "ref": _c_ref("han_518", "Wu Zetian", "武则天")},
            "after": {"label": {"en": "Mother", "zh": "母亲"}, "text": {"en": "Wu Shun (Wu Zetian's elder sister)", "zh": "武顺（武则天之姐）"}, "ref": _c_ref("han_wu_taiyuan_68")},
        },
        {
            "id": "ck3_ea_han_add_princess_taiping",
            "reg": "east_asia",
            "cat": "merges",
            "viz": "add",
            "bm": [],
            "tag": {"en": "Added Figure", "zh": "补全人物"},
            "subject": _c_ref("hcrf_han_princess_taiping"),
            "title": {"en": "Princess Taiping Was Missing From Tang History", "zh": "原版唐朝历史漏掉太平公主"},
            "before": {"label": {"en": "Status", "zh": "状态"}, "text": {"en": "Missing from character history", "zh": "原版历史人物库中缺失"}},
            "after": {"label": {"en": "Added", "zh": "已补全"}, "text": {"en": "Daughter of Tang Gaozong & Wu Zetian (665-713)", "zh": "唐高宗与武则天幼女（665-713），嫁武攸暨"}, "refs": [_c_ref("han_538", "Tang Gaozong", "唐高宗"), _c_ref("han_518", "Wu Zetian", "武则天")]},
        },
        {
            "id": "ck3_ea_han_dup_shunzong",
            "reg": "east_asia",
            "cat": "merges",
            "viz": "merge",
            "bm": [],
            "tag": {"en": "Duplicate Ruler", "zh": "合并重复君主"},
            "subject": _c_ref("han_1834"),
            "title": {"en": "Two Copies of Tang Emperor Shunzong", "zh": "唐顺宗在原版中被拆成两个同名分身"},
            "before": {"label": {"en": "Vanilla", "zh": "原版状态"}, "text": {"en": "2 duplicate copies: one held the Empire, the other held his wife and daughters", "zh": "存在两份李诵：一人持有帝位，另一人连着皇后与公主"}},
            "after": {"label": {"en": "Merged", "zh": "合并结果"}, "text": {"en": "1 unified emperor with restored exact dates and family links", "zh": "合并为唯一唐顺宗，完整恢复生卒年与妻女关系"}, "ref": _c_ref("han_1834")},
        },
        {
            "id": "east_asia_japan_minamoto_murakami_118_mother",
            "reg": "east_asia",
            "cat": "parents",
            "viz": "parent",
            "bm": [],
            "tag": {"en": "Wrong Mother", "zh": "跨代错母"},
            "subject": _c_ref("japanese_minamoto_murakami_118"),
            "title": {"en": "Mother Dead 309 Years Before Daughter's Birth", "zh": "生母比女儿早去世 309 年"},
            "before": {"label": {"en": "Mother", "zh": "母亲"}, "text": {"en": "Fujiwara no Tabino (703-771)", "zh": "藤原多比能（703-771）"}, "ref": _c_ref("japanese_fujiwara_2079")},
            "after": {"label": {"en": "Mother", "zh": "母亲"}, "text": {"en": "Fujiwara no Toshiko (1061-1119)", "zh": "藤原俊子（1061-1119）"}, "ref": _c_ref("japanese_fujiwara_2084")},
        },
        {
            "id": "rel_1178_saladin_baldwin_iv_jerusalem",
            "reg": "mena_persia",
            "cat": "relations",
            "viz": "relation",
            "bm": [1178],
            "tag": {"en": "1178 Rival", "zh": "1178 宿敌羁绊"},
            "subject": _c_ref("226000", "Saladin", "萨拉丁"),
            "title": {"en": "Saladin and the Leper King Baldwin IV", "zh": "萨拉丁与麻风王鲍德温四世的宿命对决"},
            "before": {"label": {"en": "1178 Start", "zh": "1178 开局"}, "text": {"en": "No scripted rivalry despite the 1177 Battle of Montgisard", "zh": "虽刚经历蒙吉萨战役，开局却无任何宿敌关系"}},
            "after": {"label": {"en": "Rival", "zh": "宿敌"}, "text": {"en": "Saladin vs. Baldwin IV of Jerusalem (1178)", "zh": "萨拉丁 ↔ 鲍德温四世（1178 剧本宿敌）"}, "refs": [_c_ref("226000", "Saladin", "萨拉丁"), _c_ref("223523", "Baldwin IV", "鲍德温四世")]},
        },
        {
            "id": "mena_khali0009_gender",
            "reg": "mena_persia",
            "cat": "gender",
            "viz": "gender",
            "bm": [867],
            "tag": {"en": "Wrong Gender", "zh": "性别标反"},
            "subject": _c_ref("khali0009"),
            "title": {"en": "Emir Bakr ibn Yahya Scripted as Female", "zh": "法鲁埃米尔巴克尔被错标为女性"},
            "before": {"label": {"en": "Gender", "zh": "性别"}, "text": {"en": "Female", "zh": "女性"}},
            "after": {"label": {"en": "Gender", "zh": "性别"}, "text": {"en": "Male", "zh": "男性"}},
        },
        {
            "id": "steppe_93262_kutlugh_turkan_parent_birth_spouse",
            "reg": "steppe",
            "cat": "parents",
            "viz": "parent",
            "bm": [],
            "tag": {"en": "Impossible Age", "zh": "父女倒挂"},
            "subject": _c_ref("93262"),
            "title": {"en": "Queen 10 Years Older Than Her Own Father", "zh": "女王比自己的原版生父还大 10 岁"},
            "before": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "Muzaffar al-Din (b. 1250; daughter b. 1240)", "zh": "木偰非儿丁（1250 生，女儿却 1240 生）"}, "ref": _c_ref("93261", "Muzaffar al-Din", "木偰非儿丁")},
            "after": {"label": {"en": "Restored", "zh": "修正后"}, "text": {"en": "Born 1208, wed Qutb al-Din, stepmother of Muzaffar al-Din", "zh": "生于 1208 年，嫁忽都不丁，实为木偰非儿丁之继母"}, "ref": _c_ref("93259", "Qutb al-Din", "忽都不丁")},
        },
        {
            "id": "india_189104_vijayaditya_vii_father",
            "reg": "india",
            "cat": "parents",
            "viz": "parent",
            "bm": [1066],
            "tag": {"en": "Father/Son Swapped", "zh": "父子倒置"},
            "subject": _c_ref("189104"),
            "title": {"en": "Eastern Chalukya King Listed as Son of His Own Son", "zh": "东遮娄其国王被写成亲生儿子的儿子"},
            "before": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "Saktivarman II (actually his own son!)", "zh": "铄底跋摩二世（实为其亲生儿子）"}, "ref": _c_ref("189103")},
            "after": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "Vimaladitya (with Saktivarman II restored as son)", "zh": "毗摩罗阿迭多（铄底跋摩二世恢复为子）"}, "ref": _c_ref("189100")},
        },
        {
            "id": "byz_159236_kata_birth_and_spouse",
            "reg": "byzantium_balkans",
            "cat": "dates",
            "viz": "spouse",
            "bm": [],
            "tag": {"en": "Wrong Spouse", "zh": "错婚公公"},
            "subject": _c_ref("159236"),
            "title": {"en": "Married to Her Father-in-Law & Gave Birth at 59", "zh": "同日错嫁公公且 59 岁高龄产子"},
            "before": {"label": {"en": "Vanilla", "zh": "原版状态"}, "text": {"en": "Wed father-in-law Haykaz in 1130; born 1100 (age 59 at son's birth)", "zh": "1130 年同时错嫁公公哈伊卡兹，且 1100 年生导致 59 岁产子"}, "ref": _c_ref("159210")},
            "after": {"label": {"en": "Fixed", "zh": "修正后"}, "text": {"en": "Removed father-in-law marriage; birth adjusted to 1112", "zh": "移除与公公的错误婚姻，出生年修正为 1112 年"}},
        },
        {
            "id": "scandinavia_163109_marry_before_birth",
            "reg": "northern_europe",
            "cat": "spouses",
            "viz": "date",
            "bm": [],
            "tag": {"en": "Time-Travel Wedding", "zh": "未生先婚"},
            "subject": _c_ref("163109"),
            "title": {"en": "Ragnar Lodbrok Married Lagertha 20 Years Before Birth", "zh": "拉格纳与拉格莎在出生前 20 年就结婚离婚"},
            "before": {"label": {"en": "Marriage", "zh": "婚期"}, "text": {"en": "Married 775, divorced 780 (both born in 795!)", "zh": "775 年结婚、780 年离婚（两人 795 年才出生）"}, "ref": _c_ref("306002")},
            "after": {"label": {"en": "Marriage", "zh": "婚期"}, "text": {"en": "Relocated to 812-816 (ages 17-21)", "zh": "调整至 812-816 年（17 至 21 岁）"}, "ref": _c_ref("306002")},
        },
        {
            "id": "rus_222500_yaroslav_osmomysl_birth_marriage",
            "reg": "eastern_europe",
            "cat": "dates",
            "viz": "date",
            "bm": [1178],
            "tag": {"en": "Newborn Wedding", "zh": "出生当天结婚"},
            "subject": _c_ref("222500"),
            "title": {"en": "Prince Yaroslav Married on the Exact Day He Was Born", "zh": "雅罗斯拉夫王公出生当天即与妻子完婚"},
            "before": {"label": {"en": "Vanilla", "zh": "原版日期"}, "text": {"en": "Born 1135.1.2 & married Olga Yuryevna on 1135.1.2", "zh": "1135.1.2 出生，同日即与奥尔加结婚"}, "ref": _c_ref("222501")},
            "after": {"label": {"en": "Fixed", "zh": "修正日期"}, "text": {"en": "Born 1130.1.1 & married Olga Yuryevna in 1150", "zh": "修正为 1130 年出生、1150 年成婚"}, "ref": _c_ref("222501")},
        },
        {
            "id": "france_merge_373_into_127009",
            "reg": "western_europe",
            "cat": "merges",
            "viz": "merge",
            "bm": [],
            "tag": {"en": "Duplicate Merge", "zh": "合并重复人物"},
            "subject": _c_ref("127009"),
            "title": {"en": "Adelaide-Blanche Split Into Two & Made Her Brother's Daughter", "zh": "安茹的阿代拉伊斯被拆成两人，分身还成了亲哥哥的女儿"},
            "before": {"label": {"en": "Vanilla", "zh": "原版状态"}, "text": {"en": "2 copies: copy #1 wrongly listed as daughter of brother Geoffrey I", "zh": "存在两份人物，其中一份被错设为亲兄杰弗里一世之女"}},
            "after": {"label": {"en": "Merged", "zh": "合并结果"}, "text": {"en": "Merged into 1 unified noblewoman with all marriages and children", "zh": "合并为唯一人物，全部婚姻与子女统一归位"}, "ref": _c_ref("127009")},
        },
    ]

    spotlight_rank = {sp["id"]: idx for idx, sp in enumerate(spotlights)}
    ck3_cat_rank = {
        "merges": 0,
        "parents": 1,
        "spouses": 2,
        "gender": 2,
        "relations": 3,
        "dynasty": 4,
        "dates": 7,
    }
    items.sort(
        key=lambda it: (
            0 if it["id"] in spotlight_rank else 1,
            spotlight_rank.get(it["id"], 999),
            1 if it["cat"] == "dates" else 0,
            0 if it["bio"] else 1,
            0 if it["bm"] else 1,
            ck3_cat_rank.get(it["cat"], 5),
            0 if len(it["ops"]) >= 2 else 1,
            it["id"],
        )
    )

    summary = {
        "version": ver,
        "mod_id": CK3_MOD_ID,
        "total": len(items),
        "bio_fixes": bio_fix_count,
        "bio_chars": sum(1 for v in char_cache.values() if v[2]),
        "counts": {
            "cat": dict(cat_counts.most_common()),
            "raw_cat": dict(raw_cat_counts.most_common()),
            "reg": dict(reg_counts.most_common()),
            "bm": dict(bm_counts),
        },
        "spotlights": spotlights,
    }
    full = {
        "game": "ck3",
        "version": ver,
        "mod_id": CK3_MOD_ID,
        "total": len(items),
        "bio_fixes": bio_fix_count,
        "counts": summary["counts"],
        "chars": char_cache,
        "dyns": dyn_cache,
        "items": items,
    }
    print(f"[Fixes/CK3] Built {len(items)} items ({bio_fix_count} bio-linked), {len(char_cache)} chars, {len(dyn_cache)} dyns/houses.")
    return full, summary


# =============================================================================
# Build EU5 Dataset
# =============================================================================

def build_eu5(live_eu5_idx: dict) -> tuple[dict, dict]:
    print("[Fixes/EU5] Loading EU5 HRF YAML & vanilla 1.4.10 index...")
    hrf_dir = Path(mod_sources.source_dir("eu5-historical-relationships-fix"))
    ver = mod_sources.version("eu5-historical-relationships-fix")
    cd_dir = Path(mod_sources.source_dir("eu5-character-descriptions"))
    game_new = MODS / "_gamefiles" / "eu5_1.4.10" / "game"

    fixes = []
    for p in sorted(hrf_dir.glob("data/fixes/**/*.yaml")):
        data = yaml.safe_load(p.read_text(encoding="utf-8"))
        if data and data.get("fixes"):
            fixes.extend(data["fixes"])

    vchars = load_eu5_vanilla(game_new)

    live_chars: dict[str, tuple[str, str]] = {row[0]: (row[1], row[2]) for row in live_eu5_idx.get("chars", [])}
    live_countries: dict[str, tuple[str, str]] = {row[0]: (row[1], row[2]) for row in live_eu5_idx.get("entries", {}).get("country", [])}
    live_dyns: dict[str, tuple[str, str]] = {row[0]: (row[1], row[2]) for row in live_eu5_idx.get("entries", {}).get("dynasty", [])}

    cd_chars: dict[str, tuple[str, str]] = {}
    with open(cd_dir / "data" / "characters.jsonl", encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            g = d.get("game") or {}
            nm = str(g.get("name") or "")
            if nm:
                parts = nm.split(" / ")
                en = parts[0].strip()
                zh = parts[1].strip() if len(parts) > 1 else en
                cd_chars[d["id"]] = (en, zh)
    for yf in glob.glob(str(cd_dir / "out" / "*.yaml")):
        try:
            d = yaml.safe_load(Path(yf).read_text(encoding="utf-8"))
            if d and d.get("id") and d.get("name"):
                nm = d["name"]
                en = nm.get("en")
                zh = nm.get("zh") or nm.get("zh_hans")
                if en:
                    cd_chars[d["id"]] = (en, zh or en)
        except Exception:
            pass

    loc_map = game_loc.load_game("eu5", ["en", "zh"])
    added_chars = {str(f["target"]): (f.get("changes") or {}) for f in fixes if f["target_type"] == "character_add"}
    added_dyns = {str(f["target"]): (f.get("changes") or {}) for f in fixes if f["target_type"] == "dynasty_add"}

    char_cache: dict[str, list] = {}
    dyn_cache: dict[str, list] = {}
    country_cache: dict[str, list] = {}

    def resolve_dyn(did: str) -> list:
        if did in dyn_cache:
            return dyn_cache[did]
        if did in live_dyns:
            en, zh = live_dyns[did]
            dyn_cache[did] = [en, zh, 1, "dynasty"]
            return dyn_cache[did]
        if did in added_dyns:
            ch = added_dyns[did]
            loc = ch.get("loc") or ch.get("localization") or {}
            en = zh = None
            if isinstance(loc, dict):
                if "english" in loc or "en" in loc:
                    en = loc.get("english") or loc.get("en")
                    zh = loc.get("simp_chinese") or loc.get("zh")
                elif did in loc and isinstance(loc[did], dict):
                    en = loc[did].get("english") or loc[did].get("en")
                    zh = loc[did].get("simp_chinese") or loc[did].get("zh")
            en = en or did.replace("_dynasty", "").replace("_", " ").title()
            zh = zh or en
            dyn_cache[did] = [en, zh, 0, "dynasty"]
            return dyn_cache[did]
        en = game_loc.resolve_name(loc_map, [did], "en", did.replace("_dynasty", "").replace("_", " ").title())
        zh = game_loc.resolve_name(loc_map, [did], "zh", en)
        dyn_cache[did] = [en, zh, 0, "dynasty"]
        return dyn_cache[did]

    def resolve_country(tag: str) -> list:
        if tag in country_cache:
            return country_cache[tag]
        if tag in live_countries:
            en, zh = live_countries[tag]
            country_cache[tag] = [en, zh, 1]
            return country_cache[tag]
        en = game_loc.resolve_name(loc_map, [tag], "en", tag)
        zh = game_loc.resolve_name(loc_map, [tag], "zh", en)
        country_cache[tag] = [en, zh, 0]
        return country_cache[tag]

    def resolve_char(cid: str) -> list:
        if cid in char_cache:
            return char_cache[cid]
        bio = 1 if cid in live_chars else 0
        vc = vchars.get(cid)
        years = _years_label(vc.birth_date if vc else None, vc.death_date if vc else None)
        if cid in added_chars:
            ch = added_chars[cid]
            years = _years_label(ch.get("birth_date"), ch.get("death_date"))

        if cid in live_chars:
            en, zh = live_chars[cid]
            char_cache[cid] = [en, zh, 1, years]
            return char_cache[cid]

        if cid in EU5_ADD_CHAR_NAMES:
            en, zh = EU5_ADD_CHAR_NAMES[cid]
            char_cache[cid] = [en, zh, 0, years]
            return char_cache[cid]

        if cid in cd_chars:
            en, zh = cd_chars[cid]
            char_cache[cid] = [en, zh, 0, years]
            return char_cache[cid]

        if cid in added_chars:
            ch = added_chars[cid]
            loc = ch.get("loc") or ch.get("localization") or {}
            fn = ch.get("first_name", "")
            en_fn = zh_fn = None
            if isinstance(loc, dict):
                if "english" in loc or "en" in loc:
                    en_fn = loc.get("english") or loc.get("en")
                    zh_fn = loc.get("simp_chinese") or loc.get("zh")
                elif fn in loc and isinstance(loc[fn], dict):
                    en_fn = loc[fn].get("english") or loc[fn].get("en")
                    zh_fn = loc[fn].get("simp_chinese") or loc[fn].get("zh")
            if not en_fn:
                en_fn = game_loc.resolve(loc_map, fn, "en") or fn.replace("name_", "").replace("_", " ").title()
            if not zh_fn:
                zh_fn = game_loc.resolve(loc_map, fn, "zh") or en_fn
            dyn = ch.get("dynasty")
            if dyn:
                d_en, d_zh = resolve_dyn(dyn)[:2]
                en = f"{en_fn} {d_en}".strip() if d_en and d_en.lower() not in en_fn.lower() else en_fn
                zh = f"{zh_fn}·{d_zh}".strip("·") if d_zh and d_zh not in zh_fn else zh_fn
            else:
                en, zh = en_fn, zh_fn
            char_cache[cid] = [en, zh, 0, years]
            return char_cache[cid]

        if vc:
            fn = vc.first_name or cid
            en_fn = game_loc.resolve(loc_map, fn, "en") or fn.replace("name_", "").replace("_", " ").title()
            zh_fn = game_loc.resolve(loc_map, fn, "zh") or en_fn
            if vc.dynasty:
                d_en, d_zh = resolve_dyn(vc.dynasty)[:2]
                en = f"{en_fn} {d_en}".strip()
                zh = f"{zh_fn}·{d_zh}".strip("·")
            else:
                en, zh = en_fn, zh_fn
            char_cache[cid] = [en, zh, 0, years]
            return char_cache[cid]

        char_cache[cid] = [cid, cid, 0, years]
        return char_cache[cid]

    items = []
    cat_counts = Counter()
    raw_cat_counts = Counter()
    reg_counts = Counter()
    bio_fix_count = 0

    for f in fixes:
        fid = f["id"]
        reg = f["region"]
        raw_cat = f["category"]
        tt = f["target_type"]
        cat = group_eu5_cat(raw_cat, tt)
        tid = str(f["target"])
        ch = f.get("changes") or {}
        ops = []
        linked_chars = set()
        linked_countries = set()
        linked_dyns = set()

        if tt in ("character_patch", "character_add", "character_remove"):
            tk = "c"
            resolve_char(tid)
            linked_chars.add(tid)
            vc = vchars.get(tid)

            if tt == "character_patch":
                st = ch.get("set") or {}
                for pfield in ("father", "mother"):
                    if pfield in st:
                        b_val = getattr(vc, pfield) if vc else None
                        a_val = str(st[pfield]) if st[pfield] else None
                        if b_val:
                            resolve_char(b_val)
                            linked_chars.add(b_val)
                        if a_val:
                            resolve_char(a_val)
                            linked_chars.add(a_val)
                        ops.append({"k": pfield, "b": b_val, "a": a_val})
                if "female" in st:
                    b_g = "f" if (vc and vc.female) else "m"
                    a_g = "f" if st["female"] else "m"
                    ops.append({"k": "gender", "b": b_g, "a": a_g})
                if "birth_date" in st:
                    ops.append({"k": "birth", "b": vc.birth_date if vc else None, "a": str(st["birth_date"]) if st["birth_date"] is not None else None})
                if "death_date" in st:
                    ops.append({"k": "death", "b": vc.death_date if vc else None, "a": str(st["death_date"]) if st["death_date"] is not None else None})
                if "dynasty" in st:
                    b_d = vc.dynasty if (vc and vc.dynasty) else None
                    a_d = str(st["dynasty"]) if st["dynasty"] else None
                    if b_d:
                        resolve_dyn(b_d)
                        linked_dyns.add(b_d)
                    if a_d:
                        resolve_dyn(a_d)
                        linked_dyns.add(a_d)
                    ops.append({"k": "dynasty", "b": b_d, "a": a_d})
                if "first_name" in st:
                    b_raw = vc.first_name if vc else None
                    b_fn = (game_loc.resolve(loc_map, b_raw, "en") or b_raw.replace("name_", "").replace("_", " ").title()) if b_raw else None
                    a_raw = st["first_name"]
                    a_fn = (game_loc.resolve(loc_map, str(a_raw), "en") or str(a_raw).replace("name_", "").replace("_", " ").title()) if a_raw else None
                    ops.append({"k": "name", "b": b_fn, "a": a_fn})
                if "nickname" in st:
                    b_raw = vc.nickname if vc else None
                    b_nn = (game_loc.resolve(loc_map, b_raw, "en") or b_raw.replace("nick_", "").replace("_", " ").title()) if b_raw else None
                    a_raw = st["nickname"]
                    a_nn = (game_loc.resolve(loc_map, str(a_raw), "en") or str(a_raw).replace("nick_", "").replace("_", " ").title()) if a_raw else None
                    ops.append({"k": "nickname", "b": b_nn, "a": a_nn})
                if "birth" in st:
                    b_bp = game_loc.resolve(loc_map, vc.birth, "en") if (vc and vc.birth) else (vc.birth if vc else None)
                    a_bp = game_loc.resolve(loc_map, str(st["birth"]), "en") or str(st["birth"]).title()
                    ops.append({"k": "birthplace", "b": b_bp, "a": a_bp})
                for sid in (ch.get("remove_spouses") or []):
                    sid_s = str(sid)
                    if sid_s == "random":
                        ops.append({"k": "spouse_rm", "c": {"raw": {"en": "Invalid random spouse", "zh": "错配的随机配偶"}}})
                    else:
                        resolve_char(sid_s)
                        linked_chars.add(sid_s)
                        ops.append({"k": "spouse_rm", "c": sid_s})
                for sid in (ch.get("add_spouses") or []):
                    sid_s = str(sid)
                    resolve_char(sid_s)
                    linked_chars.add(sid_s)
                    ops.append({"k": "spouse_add", "c": sid_s})
                for rsf in (ch.get("raw_syntax_fixes") or []):
                    f_str = str(rsf.get("find", "")).strip()
                    r_str = str(rsf.get("replace", "")).strip()
                    b_short = f_str.split("=")[-1].strip() if "=" in f_str else f_str[:40]
                    a_short = r_str.split("=")[-1].strip() if "=" in r_str else r_str[:40]
                    ops.append({"k": "syntax", "b": b_short, "a": a_short})

            elif tt == "character_add":
                op = {"k": "add_char"}
                if ch.get("father"):
                    resolve_char(str(ch["father"]))
                    linked_chars.add(str(ch["father"]))
                    op["f"] = str(ch["father"])
                if ch.get("mother"):
                    resolve_char(str(ch["mother"]))
                    linked_chars.add(str(ch["mother"]))
                    op["m"] = str(ch["mother"])
                if ch.get("dynasty"):
                    resolve_dyn(str(ch["dynasty"]))
                    linked_dyns.add(str(ch["dynasty"]))
                    op["d"] = str(ch["dynasty"])
                if ch.get("spouses"):
                    sps = []
                    for s in ch["spouses"]:
                        resolve_char(str(s))
                        linked_chars.add(str(s))
                        sps.append(str(s))
                    op["sp"] = sps
                ops.append(op)

            elif tt == "character_remove":
                canon = ch.get("canonical_id") or ch.get("repoint_to")
                if canon:
                    resolve_char(str(canon))
                    linked_chars.add(str(canon))
                    ops.append({"k": "merge", "into": str(canon)})
                else:
                    ops.append({"k": "remove_phantom"})

        elif tt == "dynasty_add":
            tk = "d"
            resolve_dyn(tid)
            linked_dyns.add(tid)
            ops.append({"k": "add_dyn", "d": tid})

        elif tt == "country_fix":
            tk = "g"
            resolve_country(tid)
            linked_countries.add(tid)
            curated = EU5_COUNTRY_CURATED[fid]
            op = {
                "k": "country",
                "act": str(ch.get("action") or "custom"),
                "b_txt": curated["before"],
                "a_txt": curated["after"],
            }
            for ck in ("ruler", "consort", "heir", "active_regent"):
                if ch.get(ck):
                    cid = str(ch[ck])
                    resolve_char(cid)
                    linked_chars.add(cid)
                    op[ck] = cid
            ops.append(op)

        elif tt in ("event_patch", "common_patch"):
            tk = "e" if tt == "event_patch" else "r"
            curated = EU5_EVENT_CURATED[fid]
            ops.append({
                "k": "event" if tt == "event_patch" else "reform",
                "title": curated["title"],
                "b_txt": curated["before"],
                "a_txt": curated["after"],
            })

        has_bio = 1 if (
            any(c in live_chars for c in linked_chars)
            or any(g in live_countries for g in linked_countries)
            or any(d in live_dyns for d in linked_dyns)
        ) else 0
        if has_bio:
            bio_fix_count += 1

        cat_counts[cat] += 1
        raw_cat_counts[raw_cat] += 1
        reg_counts[reg] += 1

        item = {
            "id": fid,
            "reg": reg,
            "cat": cat,
            "tt": tt,
            "t": tid,
            "tk": tk,
            "bm": [1337],
            "bio": has_bio,
            "ops": ops,
            "note": _sanitize_text(f.get("reason")),
        }
        src_url = _first_source_url(f.get("source"))
        if src_url:
            item["src"] = src_url
        items.append(item)

    def _c_ref(cid: str, override_en: str | None = None, override_zh: str | None = None) -> dict:
        info = resolve_char(cid)
        return {
            "id": cid,
            "kind": "character",
            "bio": bool(info[2]),
            "n": {"en": override_en or info[0], "zh": override_zh or info[1]},
            "years": info[3],
        }

    def _g_ref(tag: str) -> dict:
        info = resolve_country(tag)
        return {
            "id": tag,
            "kind": "country",
            "bio": bool(info[2]),
            "n": {"en": info[0], "zh": info[1]},
        }

    def _d_ref(did: str) -> dict:
        info = resolve_dyn(did)
        return {
            "id": did,
            "kind": "dynasty",
            "bio": bool(info[2]),
            "n": {"en": info[0], "zh": info[1]},
        }

    spotlights = [
        {
            "id": "steppe_timur_barlas_and_mother",
            "reg": "steppe",
            "cat": "dynasty",
            "viz": "dynasty",
            "bm": [1337],
            "tag": {"en": "Wrong Dynasty", "zh": "王朝错配"},
            "subject": _c_ref("chg_timur_lame_borjigin"),
            "title": {"en": "Timur Restored From Genghisid Borjigin to Barlas Clan", "zh": "帖木儿从孛儿只斤黄金家族归位巴鲁剌思氏"},
            "before": {"label": {"en": "Dynasty", "zh": "王朝"}, "text": {"en": "Borjigin (Genghisid); mother missing", "zh": "孛儿只斤（成吉思汗黄金家族）；母亲缺失"}, "ref": _d_ref("borjigin_dynasty")},
            "after": {"label": {"en": "Dynasty", "zh": "王朝"}, "text": {"en": "Barlas Clan (9 generations and historical succession preserved); mother Tekina Khatun", "zh": "巴鲁剌思氏（含九代先祖，保留史实传承）；母亲铁吉娜可敦"}, "ref": _d_ref("barlas_dynasty")},
        },
        {
            "id": "ibit_cas_beatrix_hohenstaufen_spouse",
            "reg": "iberia",
            "cat": "spouses",
            "viz": "spouse",
            "bm": [1337],
            "tag": {"en": "Wrong Spouse", "zh": "母子错婚"},
            "subject": _c_ref("cas_beatrix_hohenstaufen"),
            "title": {"en": "Beatrice of Swabia Married to Her Own Son", "zh": "士瓦本的贝娅特丽克丝被错配给亲生儿子"},
            "before": {"label": {"en": "Spouse", "zh": "配偶"}, "text": {"en": "Alfonso X of Castile (her own son!)", "zh": "阿方索十世（实为其亲生儿子）"}, "ref": _c_ref("cas_alfonso_x_burgundy")},
            "after": {"label": {"en": "Spouse", "zh": "配偶"}, "text": {"en": "Ferdinand III of Castile", "zh": "斐迪南三世（卡斯蒂利亚国王）"}, "ref": _c_ref("cas_fernando_iii_burgundy")},
        },
        {
            "id": "byzrus_byz_theodora_angelina_wrong_spouse",
            "reg": "byzantium_balkans",
            "cat": "spouses",
            "viz": "spouse",
            "bm": [1337],
            "tag": {"en": "Wrong Spouse", "zh": "错嫁公公"},
            "subject": _c_ref("byz_theodora_angelina_palaiologina"),
            "title": {"en": "Mother of Michael VIII Married to Her Father-in-Law", "zh": "米海尔八世生母被错配给自己的公公"},
            "before": {"label": {"en": "Spouse", "zh": "配偶"}, "text": {"en": "Alexios Palaiologos (her father-in-law)", "zh": "阿莱克修斯·巴列奥略（实为其公公）"}, "ref": _c_ref("byz_alexios_palaiologos")},
            "after": {"label": {"en": "Spouse", "zh": "配偶"}, "text": {"en": "Andronikos Palaiologos", "zh": "安德洛尼卡·巴列奥略"}, "ref": _c_ref("byz_andronikos_palaiologos_senior")},
        },
        {
            "id": "wcn_eng_henry_i_wrong_father",
            "reg": "british_isles",
            "cat": "parents",
            "viz": "parent",
            "bm": [1337],
            "tag": {"en": "Wrong Father", "zh": "父兄混淆"},
            "subject": _c_ref("eng_henry_i"),
            "title": {"en": "Henry I Listed as Son of His Unmarried Brother", "zh": "英格兰亨利一世被写成未婚亲哥的儿子"},
            "before": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "William II Rufus (his unmarried elder brother!)", "zh": "威廉二世（其未婚长兄）"}, "ref": _c_ref("eng_william_ii_rufus")},
            "after": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "William the Conqueror", "zh": "征服者威廉"}, "ref": _c_ref("eng_william_the_conquerer")},
        },
        {
            "id": "event_eng_667_blanche_female",
            "reg": "british_isles",
            "cat": "events",
            "viz": "event",
            "bm": [1337],
            "tag": {"en": "Event Gender Bug", "zh": "事件性别错误"},
            "subject": {"id": "flavor_eng.667", "kind": "event", "bio": False, "n": EU5_EVENT_CURATED["event_eng_667_blanche_female"]["title"]},
            "title": {"en": "Blanche of Lancaster Spawned as a Man", "zh": "布兰奇·兰开斯特在事件中被生成为男性"},
            "before": {"label": {"en": "Event", "zh": "原版事件"}, "text": {"en": "Missing female flag; spawns as male and breaks Lancaster chain", "zh": "漏写女性标记，生成为男性并导致兰开斯特事件判定失效"}},
            "after": {"label": {"en": "Fixed", "zh": "修复后"}, "text": {"en": "Spawns as Female (wife of John of Gaunt, mother of Henry IV)", "zh": "正确生成为女性（冈特的约翰之妻、亨利四世之母）"}},
        },
        {
            "id": "wcn_wls_rhys_ap_tudor_gender",
            "reg": "british_isles",
            "cat": "gender",
            "viz": "gender",
            "bm": [1337],
            "tag": {"en": "Wrong Gender", "zh": "性别标反"},
            "subject": _c_ref("wls_rhys_ap_tudor"),
            "title": {"en": "Tudor Brothers Flagged as Female", "zh": "都铎兄弟被双双错标为女性"},
            "before": {"label": {"en": "Gender", "zh": "性别"}, "text": {"en": "Rhys & Ednyfed ap Tudur both marked Female", "zh": "里斯与埃德尼韦德·阿普·都铎均被标为女性"}, "refs": [_c_ref("wls_rhys_ap_tudor"), _c_ref("wls_ednyfed_ap_tudor")]},
            "after": {"label": {"en": "Gender", "zh": "性别"}, "text": {"en": "Both restored to Male", "zh": "两人均修正为男性"}},
        },
        {
            "id": "china_yua_gi_dynasty",
            "reg": "east_asia",
            "cat": "dynasty",
            "viz": "dynasty",
            "bm": [1337],
            "tag": {"en": "Missing Clan", "zh": "补全家族"},
            "subject": _c_ref("yua_gi"),
            "title": {"en": "Empress Gi & Yuan Noble Clans Restored From Lowborn", "zh": "奇皇后及元廷名门脱离平民身份"},
            "before": {"label": {"en": "Dynasty", "zh": "家族"}, "text": {"en": "Lowborn (no dynasty)", "zh": "平民（无家族归属）"}},
            "after": {"label": {"en": "Dynasty", "zh": "家族"}, "text": {"en": "Haengju Gi Clan (alongside Qongirat, Merkid & Qypchaq)", "zh": "幸州奇氏（同步补全弘吉剌、蔑儿乞与钦察氏）"}, "ref": _d_ref("haengju_gi_dynasty")},
        },
        {
            "id": "jap_kusunoki_masatsura_birth_1326",
            "reg": "east_asia",
            "cat": "dates",
            "viz": "date",
            "bm": [1337],
            "tag": {"en": "Date & Regency", "zh": "年龄与摄政"},
            "subject": _c_ref("jap_kusunoki_masatsura"),
            "title": {"en": "Kusunoki Masatsura Born When Father Was 11", "zh": "楠木正行出生时其父楠木正成才 11 岁"},
            "before": {"label": {"en": "Vanilla", "zh": "原版状态"}, "text": {"en": "Born 1305 (father Kusunoki Masashige b. 1294), assigned an invalid random spouse, child-ruler error", "zh": "1305 年生（父楠木正成 1294 生）、错配了随机配偶，且开局幼主无摄政"}, "ref": _c_ref("jap_kusunoki_masashige", "Kusunoki Masashige", "楠木正成")},
            "after": {"label": {"en": "Fixed", "zh": "修复后"}, "text": {"en": "Born 1326, invalid spouse removed, mother Hisako added as 1337 regent", "zh": "修正为 1326 年生，移除异常配偶，增补生母久子任开局摄政"}, "refs": [_g_ref("KSN"), _c_ref("jap_kusunoki_hisako", "Hisako", "久子")]},
        },
        {
            "id": "event_ira_45_46_qajar_founders",
            "reg": "mena_persia",
            "cat": "events",
            "viz": "event",
            "bm": [1337],
            "tag": {"en": "Event Genealogy Bug", "zh": "事件血缘错误"},
            "subject": {"id": "flavor_ira.45", "kind": "event", "bio": False, "n": EU5_EVENT_CURATED["event_ira_45_46_qajar_founders"]["title"]},
            "title": {"en": "Castrated Qajar Founder Given a Biological Son", "zh": "波斯宦官开国君主竟被写成亲生父亲"},
            "before": {"label": {"en": "Vanilla", "zh": "原版事件"}, "text": {"en": "Fath-Ali Shah scripted as son of Agha Mohammad Khan (a eunuch) + born 20y early", "zh": "法特赫-阿里沙被设为宦官阿迦·穆罕默德汗之子，且出生提前 20 年"}},
            "after": {"label": {"en": "Fixed", "zh": "修复后"}, "text": {"en": "Removed impossible father link, restored 1742 & 1772 births and 1785 start", "zh": "移除错误父子关联，恢复 1742 与 1772 年生辰及 1785 年起始窗口"}},
        },
        {
            "id": "india_jlr_country_ruler_banbir",
            "reg": "india",
            "cat": "rulers",
            "viz": "country",
            "bm": [1337],
            "tag": {"en": "Dead 1337 Ruler", "zh": "已故开局君主"},
            "subject": _g_ref("JLR"),
            "title": {"en": "Jalore Ruled in 1337 by a King Killed in 1311", "zh": "贾洛尔 1337 开局君主已阵亡 26 年"},
            "before": {"label": {"en": "1337 Ruler", "zh": "原版君主"}, "text": {"en": "Kanhadadeva (died defending Jalore in 1311)", "zh": "坎哈达德瓦（已于 1311 年阵亡）"}, "ref": _c_ref("jlr_kanhadadeva_chauhan")},
            "after": {"label": {"en": "1337 Ruler", "zh": "修正君主"}, "text": {"en": "Replaced by living nephew Banbir Songara", "zh": "替换为在世侄子班比尔·松加拉"}, "ref": _c_ref("jlr_banbir_chauhan")},
        },
        {
            "id": "sea_khm_jayavarman_viii_clear_father",
            "reg": "se_asia",
            "cat": "parents",
            "viz": "parent",
            "bm": [1337],
            "tag": {"en": "Age-85 Father Bug", "zh": "高龄错父"},
            "subject": _c_ref("khm_jayavarman_viii"),
            "title": {"en": "Jayavarman VII Fathered a Son at Age 85", "zh": "吴哥名君阇耶跋摩七世 85 岁高龄生子"},
            "before": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "Jayavarman VII (b. 1125; age 85 at Jayavarman VIII's birth)", "zh": "阇耶跋摩七世（1125 生，生育时高达 85 岁）"}, "ref": _c_ref("khm_jayavarman_vii")},
            "after": {"label": {"en": "Father", "zh": "父亲"}, "text": {"en": "Cleared erroneous direct father link (he was a grandson or grandnephew)", "zh": "移除错误的直系父子关联（实为孙辈或侄孙）"}},
        },
        {
            "id": "americas_csu_mayta_qhapaq_death_1320",
            "reg": "americas",
            "cat": "dates",
            "viz": "date",
            "bm": [1337],
            "tag": {"en": "Missing Death Date", "zh": "缺失逝世年份"},
            "subject": _c_ref("csu_mayta_qhapaq"),
            "title": {"en": "Fourth Sapa Inca Still Alive 17 Years After Reign Ended", "zh": "第四代萨帕印卡退位去世 17 年后仍在世"},
            "before": {"label": {"en": "Death", "zh": "逝世"}, "text": {"en": "None (alive at age 75 in 1337 despite reign ending in 1320)", "zh": "缺失（1320 年统治结束却在 1337 年以 75 岁高龄健在）"}},
            "after": {"label": {"en": "Death", "zh": "逝世"}, "text": {"en": "1320.1.1 (aligned with historical reign end)", "zh": "修正为 1320.1.1（与统治结束年份一致）"}},
        },
    ]

    spotlight_rank = {sp["id"]: idx for idx, sp in enumerate(spotlights)}
    eu5_cat_rank = {
        "events": 0,
        "rulers": 1,
        "merges": 2,
        "parents": 3,
        "spouses": 3,
        "gender": 3,
        "dynasty": 4,
        "dates": 7,
    }
    items.sort(
        key=lambda it: (
            0 if it["id"] in spotlight_rank else 1,
            spotlight_rank.get(it["id"], 999),
            1 if it["tt"] == "dynasty_add" else 0,
            1 if it["cat"] == "dates" else 0,
            0 if it["bio"] else 1,
            eu5_cat_rank.get(it["cat"], 5),
            0 if len(it["ops"]) >= 2 else 1,
            it["id"],
        )
    )

    summary = {
        "version": ver,
        "mod_id": EU5_MOD_ID,
        "total": len(items),
        "bio_fixes": bio_fix_count,
        "bio_chars": sum(1 for v in char_cache.values() if v[2]),
        "counts": {
            "cat": dict(cat_counts.most_common()),
            "raw_cat": dict(raw_cat_counts.most_common()),
            "reg": dict(reg_counts.most_common()),
            "bm": {"1337": len(items)},
        },
        "spotlights": spotlights,
    }
    full = {
        "game": "eu5",
        "version": ver,
        "mod_id": EU5_MOD_ID,
        "total": len(items),
        "bio_fixes": bio_fix_count,
        "counts": summary["counts"],
        "chars": char_cache,
        "dyns": dyn_cache,
        "countries": country_cache,
        "items": items,
    }
    print(f"[Fixes/EU5] Built {len(items)} items ({bio_fix_count} bio-linked), {len(char_cache)} chars, {len(dyn_cache)} dyns, {len(country_cache)} countries.")
    return full, summary


def write_json(path: Path, obj: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    path.write_text(raw, encoding="utf-8")
    print(f"  wrote {path.relative_to(ROOT)} ({len(raw.encode('utf-8')):,} bytes)")


def main() -> None:
    live_ck3_idx = json.loads((DATA_OUT / "idx-ck3.json").read_text(encoding="utf-8"))
    live_eu5_idx = json.loads((DATA_OUT / "index.json").read_text(encoding="utf-8"))

    ck3_full, ck3_sum = build_ck3(live_ck3_idx)
    eu5_full, eu5_sum = build_eu5(live_eu5_idx)

    write_json(FIXES_OUT / "ck3.json", ck3_full)
    write_json(FIXES_OUT / "eu5.json", eu5_full)
    write_json(FIXES_OUT / "spotlights.json", {"ck3": ck3_sum, "eu5": eu5_sum})


if __name__ == "__main__":
    main()

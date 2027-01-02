"""Systematic historical alias extraction and curated high-traffic alias engine.

Two-layer architecture across CK3, EU5, Victoria 3, and EU4:
  - Layer 1 (Automatic extraction): extracts clean, high-precision common historical
    names and epithets from entry opening sentences (explicit "better known as /
    famed as / the future / 通称 / 俗称 / 本名" clauses and character opening-subject
    mismatches), plus cross-source alternate names when available.
  - Layer 2 (Curated dictionary): backstops the highest-traffic historical figures,
    rulers, companies, and iconic cities/polities across all four games, guaranteeing
    consistent bilingual search discovery and `<title>` search-intent enrichment.

Only verified existing entry IDs receive aliases during build.
"""
from __future__ import annotations

import re
import unicodedata

# Special Latin letters & punctuation that NFKD alone does not fold to plain ASCII.
_SPECIAL_FOLD = str.maketrans({
    "ł": "l", "Ł": "l",
    "ø": "o", "Ø": "o",
    "đ": "d", "Đ": "d",
    "ð": "d", "Ð": "d",
    "þ": "th", "Þ": "th",
    "ß": "ss",
    "æ": "ae", "Æ": "ae",
    "œ": "oe", "Œ": "oe",
    "ı": "i", "İ": "i",
    "ħ": "h", "Ħ": "h",
    "ŧ": "t", "Ŧ": "t",
    "ŋ": "n", "Ŋ": "n",
    "ĸ": "k", "ſ": "s",
    "‑": "-", "–": "-", "—": "-", "−": "-",
    "’": "'", "‘": "'", "ʻ": "'", "ʼ": "'",
})
_CJK_DOT_RE = re.compile(r"(?<=[\u3040-\u9fff])[·・](?=[\u3040-\u9fff])")
_SPACE_RE = re.compile(r"\s+")


def fold_search_text(text: str | None) -> str:
    """Fold diacritics, special Latin letters, CJK middle dots, and hyphens for matching."""
    if not text:
        return ""
    s = str(text).translate(_SPECIAL_FOLD)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = _CJK_DOT_RE.sub("", s)
    return _SPACE_RE.sub(" ", s).strip().lower()


# ---------- Layer 1: High-Precision Automatic Extraction ----------

_EN_EXPLICIT_RES = [
    # "Karl, better known as Charlemagne," / "Richard I, famed as Richard the Lionheart for..."
    re.compile(
        r"^[^.!?\n]{2,75}?(?:,\s*|\(\s*)(?:better|commonly|popularly|widely|also|later|historically|best|usually|often)?\s*"
        r"(?:known|remembered|famed|styled|called|nicknamed)\s+(?:as\s+)?['‘\"“]?([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’\- ]{2,38}?)['’\"”]?"
        r"(?:\s*(?:,|\.|;|\)| for | in | who | after | by | or | and (?:was|ruled|reigned|became|is|as|King|Emperor|Queen|Duke|Count)))"
    ),
    # "Temüjin, the future Genghis Khan,"
    re.compile(
        r"^[^.!?\n]{2,45}?,\s*the future\s+([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’\- ]{2,38}?)(?:\s*(?:,|\.|;))"
    ),
    # "Zhu Yuanzhang (1328–1398), the Hongwu Emperor,"
    re.compile(
        r"^[^.!?\n]{2,48}?,\s*the\s+([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'\- ]{3,32}?\s+"
        r"(?:Emperor|Empress|Conqueror|Magnificent|Lionheart|Terrible|Impaler|Confessor|Great|Bald|Bold|Fair|Pious|Good|Wise|Just|Cruel|Black Prince|Leper King|Bulgar-Slayer))(?:\s*(?:,|\.|;))"
    ),
]

_EN_SUBJECT_RE = re.compile(
    r"^([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’\-]+(?:\s+(?:of|the|de|du|d'|da|di|del|della|von|van|al-|el-|ibn|bin|bint|no|af|le|la|mac|mc|ap|ab|fitz|[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’\-]+)){0,4})"
    r"(?:\s*\([^)]{2,42}\))?"
    r"(?:\s*,\s*(?:born|died|circa|c\.|son|daughter|eldest|youngest|second|third|ruler|king|queen|emperor|empress|duke|duchess|count|countess|prince|princess|sultan|caliph|khan|tsar|emir|founder|a |an |the |known|called|famed|remembered|nicknamed|better|styled|later|also|of |who )|"
    r"\s+(?:was|ruled|reigned|succeeded|rose|became|led|forged|served|held|inherited|founded|conquered|fought|married|governed|claimed|emerged|stood|is ))"
)

_EN_BAD_START = re.compile(
    r"^(?:The |A |An |In |On |At |As |By |From |Born |After |Before |During |Under |Among |Across |"
    r"Within |Through |Known |Called |Named |Raised |Entering |Carrying |Reigning |Remembered |Hailing |"
    r"Serving |Ruling |Son |Daughter |Grandson |Granddaughter |Eldest |Youngest |Second |Third |Fourth |"
    r"Fifth |One |Another |Both |His |Her |Their |Its |This |That |These |Those |When |While |Although |"
    r"Though |Because |Since |Despite |Following |According |Out |Over |Near |Into |Once |Later |Early |"
    r"Medieval |Ancient |Modern |Founded |Located |Situated |Built |Constructed |Established )",
    re.I,
)

_EN_GENERIC_WORDS = frozenset({
    "king", "queen", "emperor", "empress", "prince", "princess", "duke", "duchess",
    "count", "countess", "baron", "baroness", "viscount", "margrave", "earl", "lord", "lady",
    "bishop", "archbishop", "pope", "patriarch", "cardinal", "abbot", "monk", "priest", "saint",
    "sultan", "caliph", "khan", "khagan", "shah", "tsar", "czar", "emir", "bey", "pasha", "vizier",
    "ruler", "founder", "son", "daughter", "brother", "sister", "father", "mother", "wife", "husband",
    "nephew", "niece", "uncle", "grandfather", "grandson", "general", "commander", "nobleman", "noblewoman",
    "warrior", "scholar", "poet", "merchant", "soldier", "knight", "chief", "leader", "member",
    "heir", "regent", "chancellor", "minister", "governor", "admiral", "hero", "legend", "figure",
    "man", "woman", "boy", "girl", "child", "family", "house", "dynasty", "clan", "empire", "kingdom",
    "duchy", "county", "city", "town", "village", "castle", "church", "abbey", "monastery", "battle",
    "war", "reign", "court", "army", "throne", "crown", "land", "realm", "state", "region", "world",
    "history", "century", "era", "period", "age", "year", "time", "life", "death", "birth", "name",
    "title", "great", "holy", "roman", "byzantine", "frankish", "english", "french", "german",
    "russian", "chinese", "japanese", "turkish", "persian", "arab", "mongol", "viking", "norman",
    "scottish", "irish", "welsh", "spanish", "italian", "greek", "polish", "hungarian", "swedish",
    "danish", "norwegian", "first", "second", "third", "elder", "younger", "sir", "st",
})

_EN_TRAILING_STOP = frozenset({
    "of", "the", "and", "or", "in", "on", "at", "to", "for", "by", "with", "from",
    "de", "du", "da", "di", "del", "della", "von", "van", "no", "af", "le", "la",
    "a", "an", "as", "is", "was", "who", "whose",
})

_ZH_EXPLICIT_RES = [
    re.compile(
        r"^[^。！？\n]{1,42}?(?:通称|俗称|史称|又称|又名|亦称|亦作|号称|后世称|人称)[「『“\"‘]?([\u4e00-\u9fff·]{2,10}?)[」』”\"’]?(?=[，。、；！？（）\s]|或|与|和|乃|是|为|生|卒|于|$)"
    ),
    re.compile(r"^([\u4e00-\u9fff·]{2,8}?)本名([\u4e00-\u9fff·]{2,8}?)"),
]

_ZH_SUBJECT_RE = re.compile(
    r"^([\u4e00-\u9fff·]{2,12}?)(?:（[^）]{2,26}）)?(?:约?生于|约?卒于|约?于\d|至迟|生卒|出身|是|乃|为|自\d|通称|俗称|史称|又称|又名|人称|号称|，字|，号|，又称|，俗称|，通称|，绰号|，\d)"
)

_ZH_BAD_PREFIX = (
    "作为", "出身", "私生子", "公元", "据", "传闻", "在", "自", "约", "从", "于", "经",
    "因", "为", "以", "其", "他", "她", "此", "该", "本", "原", "后", "前", "早期", "晚期",
    "中世纪", "古代", "现代", "近代", "第", "末代", "首位", "著名", "传奇", "历史", "史载",
    "相传", "年幼", "生于", "卒于", "统治", "继位", "即位", "入主", "原名", "位于", "坐落",
    "地处", "始建", "建于", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "百", "千", "万",
)

_ZH_BAD_WHOLE = frozenset({
    "皇帝", "国王", "女王", "皇后", "太后", "亲王", "公主", "公爵", "伯爵", "男爵", "骑士",
    "主教", "教皇", "教宗", "苏丹", "哈里发", "可汗", "大汗", "将军", "统帅", "大臣", "宰相",
    "学者", "诗人", "商人", "修士", "圣人", "首领", "贵族", "人物", "君主", "统治者", "创建者",
    "创始人", "继承人", "摄政", "总督", "刺史", "太守", "进士", "状元", "皇子", "王子", "长子",
    "次子", "幼子", "长女", "次女", "幼女", "庶子", "嫡子", "独子", "兄长", "弟弟", "妹妹",
    "姐姐", "父亲", "母亲", "妻子", "丈夫", "后裔", "先祖", "家族", "王朝", "帝国", "王国",
    "公国", "伯国", "城市", "城镇", "地区", "省份", "国家", "民族", "文化", "宗教", "神圣",
    "大帝", "圣人", "烈士", "智者", "勇者", "美男子", "无地王",
})

_ZH_FORBIDDEN_CHARS = set("的是在了和与及之以其这那将把被由向从对为乃而则即若或且但")


def _clean_en_candidate(cand: str, blocked_folded: set[str]) -> str | None:
    c = re.sub(r"\s+", " ", (cand or "").strip(" ,.;:'\"‘’“”()[]"))
    if not c or len(c) < 3 or len(c) > 40:
        return None
    if _EN_BAD_START.match(c):
        return None
    if re.search(r"\d{3,}", c):
        return None
    words = c.split()
    if len(words) > 5:
        return None
    if words[-1].lower().strip(".,'") in _EN_TRAILING_STOP:
        return None
    if all(w.lower().strip(".,'") in _EN_GENERIC_WORDS for w in words):
        return None
    if len(words) == 1 and (len(c) < 4 or c.lower() in _EN_GENERIC_WORDS):
        return None
    fc = fold_search_text(c)
    if not fc or len(fc) < 3:
        return None
    for blk in blocked_folded:
        if blk and (fc == blk or fc in blk):
            return None
    return c


def _clean_zh_candidate(cand: str, blocked_folded: set[str]) -> str | None:
    c = (cand or "").strip(" ，。、；：「」『』“”（）·・")
    c = re.sub(r"(?:约生|约卒|约于|至迟|约|原|曾|本)$", "", c).strip("·・")
    if not c or len(c) < 2 or len(c) > 10:
        return None
    if any(c.startswith(p) for p in _ZH_BAD_PREFIX) or c in _ZH_BAD_WHOLE:
        return None
    if any(ch in _ZH_FORBIDDEN_CHARS for ch in c):
        return None
    if re.search(r"[0-9A-Za-z]", c):
        return None
    fc = fold_search_text(c)
    if not fc or len(fc) < 2:
        return None
    for blk in blocked_folded:
        if blk and (fc == blk or fc in blk):
            return None
    return c


def _strip_links_plain(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"⟪[^|⟫]+\|([^⟫]+)⟫", r"\1", str(text)).strip()


def extract_auto_aliases(
    kind: str,
    primary_en: str,
    primary_zh: str,
    text_en: str = "",
    text_zh: str = "",
    extra_en: list[str] | None = None,
    extra_zh: list[str] | None = None,
) -> tuple[list[str], list[str], str | None, str | None]:
    """Extract Layer 1 automatic aliases from opening prose & metadata.

    Returns: (aliases_en, aliases_zh, explicit_title_en, explicit_title_zh)
    """
    plain_en = _strip_links_plain(text_en)[:240]
    plain_zh = _strip_links_plain(text_zh)[:130]

    blk_en = {fold_search_text(primary_en)}
    blk_zh = {fold_search_text(primary_zh)}

    out_en: list[str] = []
    out_zh: list[str] = []
    seen_en: set[str] = set()
    seen_zh: set[str] = set()
    title_en: str | None = None
    title_zh: str | None = None

    def add_en(val: str, promote_title: bool = False) -> None:
        nonlocal title_en
        c = _clean_en_candidate(val, blk_en)
        if not c:
            return
        fc = fold_search_text(c)
        if fc in seen_en:
            return
        seen_en.add(fc)
        out_en.append(c)
        if promote_title and title_en is None and len(c) <= 32:
            title_en = c

    def add_zh(val: str, promote_title: bool = False) -> None:
        nonlocal title_zh
        c = _clean_zh_candidate(val, blk_zh)
        if not c:
            return
        fc = fold_search_text(c)
        if fc in seen_zh:
            return
        seen_zh.add(fc)
        out_zh.append(c)
        if promote_title and title_zh is None and 2 <= len(c) <= 8:
            title_zh = c

    # 1. Explicit "better known as / famed as / the future / 通称 / 俗称 / 本名" (all non-event kinds)
    if kind != "event":
        for rx in _EN_EXPLICIT_RES:
            m = rx.search(plain_en)
            if m:
                is_strong = bool(re.search(r"better known|commonly known|popularly known|famed as|the future", m.group(0), re.I))
                add_en(m.group(1), promote_title=is_strong and kind == "character")
        for rx in _ZH_EXPLICIT_RES:
            m = rx.search(plain_zh)
            if m:
                is_strong = bool(re.search(r"通称|俗称|史称|本名", m.group(0)))
                add_zh(m.group(1), promote_title=is_strong and kind == "character")

    # 2. Opening subject name mismatch (characters only, where game names often omit regnal numbers/exonyms)
    if kind == "character":
        m = _EN_SUBJECT_RE.match(plain_en)
        if m:
            add_en(m.group(1), promote_title=False)
        m = _ZH_SUBJECT_RE.match(plain_zh)
        if m:
            add_zh(m.group(1), promote_title=False)

    # 3. Clean extra metadata aliases (e.g. EU5 yaml name vs localized name)
    for v in extra_en or ():
        add_en(v, promote_title=False)
    for v in extra_zh or ():
        add_zh(v, promote_title=False)

    return out_en[:3], out_zh[:3], title_en, title_zh


# ---------- Layer 2: Curated High-Traffic Historical Alias Dictionary ----------
# Keyed by (game, kind, id). Every ID is verified against the real dataset.
# Fields:
#   en: list of common EN search aliases (most prominent first)
#   zh: list of common ZH search aliases (most prominent first)
#   title_en / title_zh: optional crisp alias for `<title>` (defaults to en[0] / zh[0])
CURATED_ALIASES: dict[tuple[str, str, str], dict] = {
    # ===== CK3 Iconic Characters =====
    ("ck3", "character", "6392"): {
        "en": ["Charlemagne", "Charles the Great"],
        "zh": ["查理曼", "查理大帝"],
        "title_en": "Charlemagne",
        "title_zh": "查理曼",
    },
    ("ck3", "character", "140"): {
        "en": ["William the Conqueror", "William I of England"],
        "zh": ["征服者威廉", "威廉一世"],
        "title_en": "William the Conqueror",
        "title_zh": "征服者威廉",
    },
    ("ck3", "character", "226000"): {
        "en": ["Saladin", "Salah al-Din"],
        "zh": ["萨拉丁", "萨拉赫丁"],
        "title_en": "Saladin",
        "title_zh": "萨拉丁",
    },
    ("ck3", "character", "125501"): {
        "en": ["Genghis Khan", "Chinggis Khan"],
        "zh": ["成吉思汗", "元太祖"],
        "title_en": "Genghis Khan",
        "title_zh": "成吉思汗",
    },
    ("ck3", "character", "204510"): {
        "en": ["Richard the Lionheart", "Richard I"],
        "zh": ["狮心王理查", "理查一世"],
        "title_en": "Richard the Lionheart",
        "title_zh": "狮心王理查",
    },
    ("ck3", "character", "212501"): {
        "en": ["Frederick Barbarossa", "Frederick I Barbarossa", "Barbarossa"],
        "zh": ["红胡子腓特烈", "巴巴罗萨", "腓特烈一世"],
        "title_en": "Frederick Barbarossa",
        "title_zh": "巴巴罗萨",
    },
    ("ck3", "character", "212513"): {
        "en": ["Frederick II", "Stupor Mundi"],
        "zh": ["腓特烈二世", "世界之惊奇"],
        "title_en": "Frederick II",
        "title_zh": "腓特烈二世",
    },
    ("ck3", "character", "7627"): {
        "en": ["Alfred the Great"],
        "zh": ["阿尔弗雷德大帝"],
        "title_en": "Alfred the Great",
        "title_zh": "阿尔弗雷德大帝",
    },
    ("ck3", "character", "217266"): {
        "en": ["Kublai Khan", "Emperor Shizu of Yuan"],
        "zh": ["忽必烈", "元世祖"],
        "title_en": "Kublai Khan",
        "title_zh": "元世祖",
    },
    ("ck3", "character", "107590"): {
        "en": ["El Cid", "Rodrigo Díaz de Vivar"],
        "zh": ["熙德", "罗德里戈·迪亚斯·德维瓦尔"],
        "title_en": "El Cid",
        "title_zh": "熙德",
    },
    ("ck3", "character", "122"): {
        "en": ["Harold Godwinson", "Harold II"],
        "zh": ["哈罗德·戈德温森", "哈罗德二世"],
        "title_en": "Harold Godwinson",
        "title_zh": "哈罗德·戈德温森",
    },
    ("ck3", "character", "223523"): {
        "en": ["Baldwin IV", "Baldwin IV of Jerusalem", "The Leper King"],
        "zh": ["麻风王鲍德温", "鲍德温四世", "博杜安四世"],
        "title_en": "Baldwin IV",
        "title_zh": "麻风王鲍德温",
    },
    ("ck3", "character", "70512"): {
        "en": ["Justinian I", "Justinian the Great"],
        "zh": ["查士丁尼一世", "查士丁尼大帝"],
        "title_en": "Justinian the Great",
        "title_zh": "查士丁尼一世",
    },
    ("ck3", "character", "70523"): {
        "en": ["Constantine the Great", "Constantine I"],
        "zh": ["君士坦丁大帝", "君士坦丁一世"],
        "title_en": "Constantine the Great",
        "title_zh": "君士坦丁大帝",
    },
    ("ck3", "character", "102531"): {
        "en": ["Harald Hardrada", "Harald III of Norway"],
        "zh": ["无情者哈拉尔", "哈拉尔三世"],
        "title_en": "Harald Hardrada",
        "title_zh": "无情者哈拉尔",
    },
    ("ck3", "character", "101510"): {
        "en": ["Cnut the Great", "Canute the Great"],
        "zh": ["克努特大帝"],
        "title_en": "Cnut the Great",
        "title_zh": "克努特大帝",
    },
    ("ck3", "character", "131721"): {
        "en": ["Charles Martel"],
        "zh": ["查理·马特", "铁锤查理"],
        "title_en": "Charles Martel",
        "title_zh": "查理·马特",
    },
    ("ck3", "character", "1282"): {
        "en": ["Otto the Great", "Otto I"],
        "zh": ["奥托大帝", "奥托一世"],
        "title_en": "Otto the Great",
        "title_zh": "奥托大帝",
    },
    ("ck3", "character", "114"): {
        "en": ["Edward the Confessor"],
        "zh": ["忏悔者爱德华"],
        "title_en": "Edward the Confessor",
        "title_zh": "忏悔者爱德华",
    },
    ("ck3", "character", "1716"): {
        "en": ["Basil II", "Basil the Bulgar-Slayer"],
        "zh": ["巴西尔二世", "保加利亚屠夫"],
        "title_en": "Basil II",
        "title_zh": "巴西尔二世",
    },
    ("ck3", "character", "1742"): {
        "en": ["Alexios I Komnenos", "Alexius I"],
        "zh": ["阿莱克修斯一世"],
        "title_en": "Alexios I Komnenos",
        "title_zh": "阿莱克修斯一世",
    },
    ("ck3", "character", "242"): {
        "en": ["Rollo", "Rollo of Normandy"],
        "zh": ["罗洛"],
        "title_en": "Rollo",
        "title_zh": "罗洛",
    },
    ("ck3", "character", "6878"): {
        "en": ["Haesteinn", "Hastein"],
        "zh": ["海斯泰因"],
        "title_en": "Haesteinn",
    },
    ("ck3", "character", "7757"): {
        "en": ["Matilda of Tuscany", "Matilda of Canossa"],
        "zh": ["卡诺萨的玛蒂尔达", "托斯卡纳的玛蒂尔达"],
        "title_en": "Matilda of Tuscany",
        "title_zh": "卡诺萨的玛蒂尔达",
    },
    ("ck3", "character", "453501"): {
        "en": ["Robert the Bruce", "Robert I of Scotland"],
        "zh": ["罗伯特·布鲁斯", "布鲁斯一世"],
        "title_en": "Robert the Bruce",
        "title_zh": "罗伯特·布鲁斯",
    },
    ("ck3", "character", "204500"): {
        "en": ["Henry II", "Henry II of England"],
        "zh": ["亨利二世"],
        "title_en": "Henry II",
        "title_zh": "亨利二世",
    },
    ("ck3", "character", "454520"): {
        "en": ["Edward I", "Edward Longshanks"],
        "zh": ["爱德华一世", "长腿爱德华"],
        "title_en": "Edward I",
        "title_zh": "爱德华一世",
    },
    ("ck3", "character", "455404"): {
        "en": ["Louis IX", "Saint Louis"],
        "zh": ["路易九世", "圣路易"],
        "title_en": "Saint Louis",
        "title_zh": "圣路易",
    },
    ("ck3", "character", "10072"): {
        "en": ["Godfrey of Bouillon"],
        "zh": ["布永的戈弗雷", "布永的戈德弗鲁瓦"],
        "title_en": "Godfrey of Bouillon",
        "title_zh": "布永的戈弗雷",
    },
    ("ck3", "character", "163111"): {
        "en": ["Ivar the Boneless"],
        "zh": ["无骨者伊瓦尔"],
        "title_en": "Ivar the Boneless",
        "title_zh": "无骨者伊瓦尔",
    },
    ("ck3", "character", "163108"): {
        "en": ["Björn Ironside", "Bjorn Ironside"],
        "zh": ["铁骨比约恩"],
        "title_en": "Björn Ironside",
        "title_zh": "铁骨比约恩",
    },
    ("ck3", "character", "125503"): {
        "en": ["Batu Khan"],
        "zh": ["拔都汗"],
    },
    ("ck3", "character", "478011"): {
        "en": ["Hulagu Khan", "Hülegü"],
        "zh": ["旭烈兀"],
    },
    ("ck3", "character", "34850"): {
        "en": ["Subutai", "Subedei"],
        "zh": ["速不台"],
    },
    ("ck3", "character", "hi_cm_e_timurid"): {
        "en": ["Tamerlane"],
        "zh": ["帖木儿大帝"],
        "title_en": "Tamerlane",
    },
    ("ck3", "character", "han_518"): {
        "en": ["Wu Zetian", "Empress Wu"],
        "zh": ["武则天"],
        "title_en": "Wu Zetian",
        "title_zh": "武则天",
    },
    ("ck3", "character", "han_cao_qiaojun_4"): {
        "en": ["Cao Cao"],
        "zh": ["魏武帝", "曹孟德"],
        "title_en": "Cao Cao",
    },
    ("ck3", "character", "han_377"): {
        "en": ["Emperor Taizong of Tang"],
        "zh": ["唐太宗"],
        "title_en": "Emperor Taizong of Tang",
        "title_zh": "唐太宗",
    },
    ("ck3", "character", "han_4622"): {
        "en": ["Emperor Taizu of Song"],
        "zh": ["宋太祖"],
        "title_en": "Emperor Taizu of Song",
        "title_zh": "宋太祖",
    },
    ("ck3", "character", "su_82CF_1"): {
        "en": ["Su Dongpo"],
        "zh": ["苏东坡"],
        "title_en": "Su Dongpo",
        "title_zh": "苏东坡",
    },
    ("ck3", "character", "japanese_minamoto_seiwa_10"): {
        "en": ["Minamoto no Yoritomo"],
        "zh": ["源赖朝"],
        "title_en": "Minamoto no Yoritomo",
        "title_zh": "源赖朝",
    },
    ("ck3", "character", "japanese_minamoto_seiwa_139"): {
        "en": ["Minamoto no Yoshitsune"],
        "zh": ["源义经"],
        "title_en": "Minamoto no Yoshitsune",
        "title_zh": "源义经",
    },
    ("ck3", "character", "easteregg_henry_of_skalitz"): {
        "en": ["KCD Henry", "Henry of Skalitz"],
        "zh": ["天国拯救亨利", "斯卡利茨的亨利"],
    },
    # CK3 Iconic Places & Titles
    ("ck3", "county", "c_byzantion"): {
        "en": ["Constantinople", "Istanbul"],
        "zh": ["君士坦丁堡", "伊斯坦布尔"],
        "title_en": "Constantinople",
        "title_zh": "君士坦丁堡",
    },
    ("ck3", "barony", "b_constantinople"): {
        "en": ["Byzantium", "Istanbul"],
        "zh": ["拜占庭", "伊斯坦布尔"],
    },
    ("ck3", "empire", "e_byzantium"): {
        "en": ["Eastern Roman Empire", "Byzantium"],
        "zh": ["东罗马帝国", "拜占庭"],
    },
    ("ck3", "county", "c_roma_urbs"): {
        "en": ["Rome"],
        "zh": ["罗马城"],
    },

    # ===== EU5 Iconic Characters, Events & Places =====
    ("eu5", "character", "mos_ivan_the_terrible"): {
        "en": ["Ivan the Terrible", "Ivan IV"],
        "zh": ["伊凡雷帝", "伊凡四世"],
        "title_en": "Ivan the Terrible",
        "title_zh": "伊凡雷帝",
    },
    ("eu5", "character", "rus_sophie_of_anhalt_zerbst"): {
        "en": ["Catherine II", "Catherine the Great"],
        "zh": ["叶卡捷琳娜大帝"],
        "title_zh": "叶卡捷琳娜大帝",
    },
    ("eu5", "character", "joan_of_arc"): {
        "en": ["Jeanne d'Arc", "Maid of Orleans"],
        "zh": ["贞德"],
    },
    ("eu5", "character", "fra_napoleon_bonaparte"): {
        "en": ["Napoleon", "Napoleon I"],
        "zh": ["拿破仑", "拿破仑一世"],
    },
    ("eu5", "character", "mng_yuanzhang_zhu"): {
        "en": ["Hongwu Emperor", "Emperor Taizu of Ming"],
        "zh": ["洪武帝", "明太祖"],
        "title_en": "Hongwu Emperor",
        "title_zh": "明太祖",
    },
    ("eu5", "character", "chg_timur_lame_borjigin"): {
        "en": ["Tamerlane"],
        "zh": ["帖木儿大帝"],
        "title_en": "Tamerlane",
    },
    ("eu5", "character", "wal_vlad_tepes"): {
        "en": ["Vlad III", "Vlad Dracula", "Dracula"],
        "zh": ["穿刺公弗拉德", "德古拉"],
        "title_zh": "穿刺公弗拉德",
    },
    ("eu5", "character", "rt_imperial_examination_events_6_yang_ming_wang"): {
        "en": ["Wang Shouren"],
        "zh": ["王守仁"],
        "title_zh": "王守仁",
    },
    ("eu5", "character", "chi_zheng_he"): {
        "en": ["Ma He"],
        "zh": ["三宝太监", "马和"],
    },
    ("eu5", "character", "pol_casimir_iii_piast"): {
        "en": ["Kazimierz III"],
        "zh": ["卡齐米日大帝"],
        "title_zh": "卡齐米日大帝",
    },
    ("eu5", "event", "mhe_characters.4012"): {
        "en": ["Mehmed the Conqueror", "Mehmed II"],
        "zh": ["征服者穆罕默德", "穆罕默德二世"],
    },
    ("eu5", "event", "mhe_characters.4013"): {
        "en": ["Suleiman the Magnificent", "Suleiman I"],
        "zh": ["苏莱曼大帝", "立法者苏莱曼"],
    },
    ("eu5", "event", "mhe_characters.4021"): {
        "en": ["Tokugawa Ieyasu", "Edo Shogunate"],
        "zh": ["德川家康", "江户幕府"],
    },
    ("eu5", "dynasty", "oda_dynasty"): {
        "en": ["Oda Nobunaga"],
        "zh": ["织田信长"],
    },
    ("eu5", "location", "constantinople"): {
        "en": ["Istanbul", "Byzantium", "Kostantiniyye"],
        "zh": ["伊斯坦布尔", "拜占庭"],
        "title_en": "Istanbul",
        "title_zh": "伊斯坦布尔",
    },
    ("eu5", "country", "BYZ"): {
        "en": ["Byzantine Empire", "Eastern Roman Empire"],
        "zh": ["拜占庭帝国", "东罗马帝国"],
    },
    ("eu5", "country", "TUR"): {
        "en": ["Ottoman Empire"],
        "zh": ["奥斯曼帝国"],
    },
    ("eu5", "country", "MNG"): {
        "en": ["Ming Dynasty", "Great Ming"],
        "zh": ["明朝", "大明"],
    },
    ("eu5", "country", "YUA"): {
        "en": ["Yuan Dynasty", "Great Yuan"],
        "zh": ["元朝", "大元"],
    },

    # ===== Victoria 3 Iconic Characters & Companies =====
    ("v3", "character", "gbr_queen_victoria_template"): {
        "en": ["Queen Victoria"],
        "zh": ["维多利亚女王"],
        "title_en": "Queen Victoria",
        "title_zh": "维多利亚女王",
    },
    ("v3", "character", "RUS_iosif_dzhugashvili"): {
        "en": ["Joseph Stalin", "Stalin"],
        "zh": ["斯大林", "约瑟夫·斯大林"],
        "title_en": "Joseph Stalin",
        "title_zh": "斯大林",
    },
    ("v3", "character", "rus_lenin_character_template"): {
        "en": ["Lenin", "Vladimir Ulyanov"],
        "zh": ["列宁"],
    },
    ("v3", "character", "PRU_otto_von_bismarck"): {
        "en": ["Bismarck", "Iron Chancellor"],
        "zh": ["俾斯麦", "铁血宰相"],
    },
    ("v3", "character", "ruler_abraham_lincoln"): {
        "en": ["Lincoln"],
        "zh": ["林肯"],
    },
    ("v3", "character", "usa_lincoln_character_template"): {
        "en": ["Lincoln"],
        "zh": ["林肯"],
    },
    ("v3", "character", "agitator_karl_marx"): {
        "en": ["Marx"],
        "zh": ["马克思"],
    },
    ("v3", "character", "ruler_karl_marx"): {
        "en": ["Marx"],
        "zh": ["马克思"],
    },
    ("v3", "character", "chi_sun_yat_sen_character_template"): {
        "en": ["Sun Zhongshan", "Sun Yat-sen"],
        "zh": ["孙中山", "孙逸仙"],
        "title_zh": "孙中山",
    },
    ("v3", "character", "JAP_meiji_yamato"): {
        "en": ["Emperor Meiji", "Meiji"],
        "zh": ["明治天皇", "明治"],
        "title_en": "Emperor Meiji",
        "title_zh": "明治天皇",
    },
    ("v3", "character", "fra_napoleon_iii_character_template"): {
        "en": ["Napoleon III"],
        "zh": ["拿破仑三世"],
        "title_en": "Napoleon III",
        "title_zh": "拿破仑三世",
    },
    ("v3", "character", "chi_cixi_template"): {
        "en": ["Empress Dowager Cixi"],
        "zh": ["慈禧太后"],
        "title_en": "Empress Dowager Cixi",
        "title_zh": "慈禧太后",
    },
    ("v3", "character", "chi_general_yuan_shikai"): {
        "en": ["Yuan Shikai"],
        "zh": ["袁世凯"],
        "title_en": "Yuan Shikai",
        "title_zh": "袁世凯",
    },
    ("v3", "character", "TPG_hong_xiuquan"): {
        "en": ["Hong Xiuquan"],
        "zh": ["洪秀全"],
        "title_en": "Hong Xiuquan",
        "title_zh": "洪秀全",
    },
    ("v3", "character", "chi_general_zeng_guofan"): {
        "en": ["Zeng Guofan"],
        "zh": ["曾国藩"],
        "title_en": "Zeng Guofan",
        "title_zh": "曾国藩",
    },
    ("v3", "character", "JAP_sakamoto_ryoma"): {
        "en": ["Sakamoto Ryoma"],
        "zh": ["坂本龙马"],
        "title_zh": "坂本龙马",
    },
    ("v3", "character", "agitator_saigo_takamori"): {
        "en": ["Saigo Takamori"],
        "zh": ["西乡隆盛"],
        "title_zh": "西乡隆盛",
    },
    ("v3", "character", "RUS_alexander_ii"): {
        "en": ["Alexander II"],
        "zh": ["亚历山大二世"],
        "title_en": "Alexander II",
        "title_zh": "亚历山大二世",
    },
    ("v3", "character", "RUS_nicholas_ii"): {
        "en": ["Nicholas II"],
        "zh": ["尼古拉二世"],
        "title_en": "Nicholas II",
        "title_zh": "尼古拉二世",
    },
    ("v3", "company", "company_Mazda"): {
        "en": ["Mazda", "Toyo Kogyo"],
        "zh": ["东洋工业"],
        "title_en": "Mazda",
        "title_zh": "东洋工业",
    },

    # ===== EU4 Iconic Provinces =====
    ("eu4", "province", "151"): {
        "en": ["Istanbul", "Byzantium", "Kostantiniyye"],
        "zh": ["伊斯坦布尔", "拜占庭"],
        "title_en": "Istanbul",
        "title_zh": "伊斯坦布尔",
    },
    ("eu4", "province", "225"): {
        "en": ["Cordova"],
        "zh": ["哥多华"],
    },
}


def resolve_entry_aliases(
    game: str,
    kind: str,
    eid: str,
    primary_en: str,
    primary_zh: str,
    text_en: str = "",
    text_zh: str = "",
    extra_en: list[str] | None = None,
    extra_zh: list[str] | None = None,
) -> tuple[dict[str, list[str]], dict[str, str]]:
    """Combine Layer 2 curated aliases + Layer 1 automatic aliases for one entry.

    Returns:
      - search_aliases: {"en": [...], "zh": [...]} (deduped against primary names, <= 3 per lang)
      - title_aliases: {"en": "...", "zh": "..."} (only prominent high-confidence aliases not in primary)
    """
    cur = CURATED_ALIASES.get((game, kind, str(eid))) or {}
    auto_en, auto_zh, auto_t_en, auto_t_zh = extract_auto_aliases(
        kind, primary_en, primary_zh, text_en, text_zh, extra_en=extra_en, extra_zh=extra_zh
    )

    f_pri_en = fold_search_text(primary_en)
    f_pri_zh = fold_search_text(primary_zh)

    def merge_list(cur_vals, auto_vals, f_pri):
        merged: list[str] = []
        seen: set[str] = set()
        for v in list(cur_vals or ()) + list(auto_vals or ()):
            s = (v or "").strip()
            if not s:
                continue
            fs = fold_search_text(s)
            if not fs or fs == f_pri or fs in f_pri or fs in seen:
                continue
            seen.add(fs)
            merged.append(s)
            if len(merged) >= 3:
                break
        return merged

    al_en = merge_list(cur.get("en"), auto_en, f_pri_en)
    al_zh = merge_list(cur.get("zh"), auto_zh, f_pri_zh)

    search_aliases: dict[str, list[str]] = {}
    if al_en:
        search_aliases["en"] = al_en
    if al_zh:
        search_aliases["zh"] = al_zh

    title_aliases: dict[str, str] = {}
    t_en = cur.get("title_en") or (cur.get("en")[0] if cur.get("en") else None) or auto_t_en
    t_zh = cur.get("title_zh") or (cur.get("zh")[0] if cur.get("zh") else None) or auto_t_zh
    if t_en and fold_search_text(t_en) not in f_pri_en:
        title_aliases["en"] = t_en
    if t_zh and fold_search_text(t_zh) not in f_pri_zh:
        title_aliases["zh"] = t_zh

    return search_aliases, title_aliases


def aliases_for_lang(search_aliases: dict[str, list[str]] | None, lang: str, primary: str, alt: str) -> str:
    """Serialize compact pipe-separated alias string for one search shard language."""
    if not search_aliases:
        return ""
    if lang == "zh":
        raw = list(search_aliases.get("zh") or ()) + list(search_aliases.get("en") or ())[:1]
    elif lang == "en":
        raw = list(search_aliases.get("en") or ())
    else:
        raw = list(search_aliases.get("en") or ())
    f_pri = fold_search_text(primary)
    f_alt = fold_search_text(alt)
    out: list[str] = []
    seen: set[str] = set()
    for a in raw:
        fa = fold_search_text(a)
        if not fa or fa in seen or fa in f_pri or (f_alt and fa in f_alt):
            continue
        seen.add(fa)
        out.append(a)
        if len(out) >= 3:
            break
    return "|".join(out)

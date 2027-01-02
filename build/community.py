"""社区贡献与荣誉致谢墙数据源：覆盖全部 8 款旗舰模组工坊页致谢与网站/GitHub 贡献者。

每条贡献记录既是词条页「社区贡献」挂件的来源（向后兼容 build/build_data.py），
也是百科站独立页面 /{lang}/community（社区荣誉致谢墙）的完整结构化数据源。
输出：
  - web/public/data/community.json
  - web/public/avatars/community/<id>.webp（如本地存在 _tools/thanks_wall/avatars/ 则自动同步压缩）
"""
import csv
import json
import os
import shutil
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _find_mods_root():
    env = os.environ.get("PARADOX_MODS_ROOT")
    if env and os.path.isdir(env):
        return os.path.abspath(env)
    cur = os.path.dirname(ROOT)
    for _ in range(4):
        if os.path.isdir(os.path.join(cur, "eu5-location-descriptions")):
            return cur
        parent = os.path.dirname(cur)
        if parent == cur:
            break
        cur = parent
    return os.path.dirname(ROOT)


MODS = _find_mods_root()
LATER = os.path.join(MODS, "eu5-location-descriptions", "tasks", "later_cities.tsv")
ANCIENT = os.path.join(MODS, "eu5-location-descriptions", "tasks", "ancient_cities.tsv")
EU4_WONDERS = os.path.join(MODS, "eu4-province-descriptions", "data", "wonders.jsonl")
AVATAR_SRC_DIR = os.path.join(MODS, "_tools", "thanks_wall", "avatars")
AVATAR_OUT_DIR = os.path.join(ROOT, "web", "public", "avatars", "community")

WORKSHOP = {"zh": "创意工坊", "en": "Workshop"}
REDDIT = {"zh": "Reddit", "en": "Reddit"}
BILIBILI = {"zh": "B 站", "en": "Bilibili"}
GITHUB = {"zh": "GitHub", "en": "GitHub"}
QQ = {"zh": "QQ 群", "en": "QQ"}

MOD_ID_MAP = {
    "location": "3830305546",
    "character": "3833397845",
    "expanded": "3838927963",
    "eu5_events": "3864936534",
    "eu4": "3833082096",
    "ck3": "3846107142",
    "ck3_events": "3865758641",
    "v3": "3845677160",
}

STEAM_DEFAULT_AVATAR_HASH = "fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb"

# 16 位已验证拥有真实非默认非纯色头像的贡献者 -> _tools/thanks_wall/avatars/ 源文件
AVATAR_SOURCES = {
    "jiangze-niko": "00.img",
    "miaoqian": "03.img",
    "tricolore-royal": "04.img",
    "apocalypto": "05.img",
    "hinokey": "06.img",
    "pop": "07.img",
    "dglab-jiaolang": "08.img",
    "serenisima": "11.img",
    "ren": "13.img",
    "huaxin": "14.img",
    "agwic": "15.img",
    "hydrargyrum": "16.img",
    "changrand": "19.img",
    "chouxiang-yidian": "21.img",
    "goosehunter-bre": "25.img",
    "schimotzki": "schimotzki_gh.png",
}


def pick_monogram(name):
    clean = (name or "").lstrip("@").strip()
    if not clean:
        return "?"
    first = clean[0]
    if ("\u4e00" <= first <= "\u9fff") or ("\u3040" <= first <= "\u30ff") or ("\uac00" <= first <= "\ud7af"):
        return first
    tokens = []
    cur = []
    for ch in clean:
        if ch.isascii() and ch.isalpha():
            cur.append(ch)
        else:
            if cur:
                tokens.append("".join(cur))
                cur = []
    if cur:
        tokens.append("".join(cur))
    if not tokens:
        return clean[0].upper()
    if tokens[0].lower() == "mygo":
        return "MY"
    if len(tokens) >= 2 and len(tokens[0]) <= 3:
        return (tokens[0][0] + tokens[1][0]).upper()
    tok = tokens[0]
    uppers = [c for c in tok[1:] if c.isupper()]
    return (tok[0] + uppers[0]).upper() if uppers else tok[:2].upper()


def ancient_city_tiles():
    if not os.path.exists(ANCIENT):
        return []
    with open(ANCIENT, encoding="utf-8") as fh:
        return sorted({r["地块id"] for r in csv.DictReader(fh, delimiter="\t") if r["结果"].startswith("已写入")})


def later_city_tiles():
    if not os.path.exists(LATER):
        return []
    with open(LATER, encoding="utf-8") as fh:
        return [r["地块id"] for r in csv.DictReader(fh, delimiter="\t") if r["状态"] == "已写入"]


def eu4_wonder_keys():
    if not os.path.exists(EU4_WONDERS):
        return []
    keys = []
    with open(EU4_WONDERS, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            d = json.loads(line)
            k = d.get("key") or d.get("id")
            if k:
                keys.append(k)
    return sorted(set(keys))


def _fe(game, kind, eid, en, zh):
    return {"game": game, "kind": kind, "id": eid, "en": en, "zh": zh}


ANCIENT_ITEM = {
    "game": "eu5",
    "mod": "location",
    "category": "ideas",
    "version": "1.3.1",
    "zh": "建议写出地块上曾有的古城，方便改名和扮演古代文明",
    "en": "Suggested naming the ancient cities that stood on each tile for renaming and roleplay",
    "entries": "ancient_cities",
    "featured_entries": [
        _fe("eu5", "location", "baghdad", "Baghdad", "巴格达"),
        _fe("eu5", "location", "canakkale", "Abidos / Troy", "阿比多斯 / 特洛伊"),
        _fe("eu5", "location", "maan", "Ma'an / Petra", "马安 / 佩特拉"),
    ],
}


CREDITS = [
    # ==================== EU5 ====================
    {
        "id": "tricolore-royal",
        "name": "Tricolore Royal",
        "url": "https://steamcommunity.com/profiles/76561198344948094",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu5",
                "mod": "location",
                "category": "ideas",
                "version": "1.1.0",
                "zh": "建议注明部族地名的后世城市",
                "en": "Suggested naming later cities on tribal-named tiles",
                "entries": "later_cities",
            },
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.1.3",
                "zh": "指出阿斯托里亚、塞勒姆、威尔明顿等错漏",
                "en": "Found the Astoria, Salem, and Wilmington errors",
                "entries": [
                    ["location", "chinook"],
                    ["location", "atfalati"],
                    ["location", "minguannan"],
                    ["location", "tappahanna"],
                ],
                "featured_entries": [
                    _fe("eu5", "location", "chinook", "Chinook", "奇努克"),
                    _fe("eu5", "location", "atfalati", "Atfalati", "阿特法拉蒂"),
                    _fe("eu5", "location", "minguannan", "Minguannan", "明关南"),
                    _fe("eu5", "location", "tappahanna", "Tappahanna", "塔帕汉纳"),
                ],
            },
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.2.1",
                "zh": "指出尼亚尼专名太多、传说与历史混写",
                "en": "Pointed out that Niani had too many names and mixed legend with history",
                "entries": [["location", "niani"]],
                "featured_entries": [
                    _fe("eu5", "location", "niani", "Niani", "尼亚尼"),
                ],
            },
            ANCIENT_ITEM,
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.5.11",
                "zh": "持续提供阿拉斯加、新英格兰、加拿大及美国多地后世城市与历史地标反馈（持续至 v1.5.11）",
                "en": "Provided sustained North American city and landmark feedback across Alaska, New England, Canada, and the US through v1.5.11",
                "entries": [],
                "list_link": {"game": "eu5", "kind": "location"},
            },
            {
                "game": "eu5",
                "mod": "character",
                "category": "historical_review",
                "version": "1.0.8",
                "zh": "指出纪尧姆三世的长幼、约翰五世的共治表述和其姐姐玛丽亚的生平有误",
                "en": "Found errors in the biographies of Guillaume III Roger, John V, and his sister Maria",
                "entries": [
                    ["character", "fra_guilhem_iii_roger"],
                    ["character", "byz_john_v_palaiologos"],
                    ["character", "bul_irene_palaiologos"],
                ],
                "featured_entries": [
                    _fe("eu5", "character", "fra_guilhem_iii_roger", "Guillaume III Roger", "纪尧姆三世·罗歇"),
                    _fe("eu5", "character", "byz_john_v_palaiologos", "John V Palaiologos", "约翰五世"),
                    _fe("eu5", "character", "bul_irene_palaiologos", "Maria-Irene Palaiologina", "玛丽亚-伊琳娜"),
                ],
            },
        ],
    },
    {
        "id": "jiangze-niko",
        "name": "江澤にこ",
        "url": "https://steamcommunity.com/profiles/76561198086804904",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu5",
                "mod": "location",
                "category": "entries",
                "version": "1.0.1",
                "zh": "发现利古里亚海和圣港没有介绍，由此查出漏掉的 62 个地块",
                "en": "Noticed the Ligurian Sea and Porto Santo had no description, uncovering 62 missing locations",
                "entries": [
                    ["location", "ligurian_sea_location_1"],
                    ["location", "porto_santo"],
                ],
                "featured_entries": [
                    _fe("eu5", "location", "ligurian_sea_location_1", "Ligurian Sea", "利古里亚海"),
                    _fe("eu5", "location", "porto_santo", "Porto Santo", "圣港"),
                ],
            },
            {
                "game": "eu5",
                "mod": "expanded",
                "category": "ui",
                "version": "1.5.2",
                "zh": "反馈国家浮窗显示排版与滚动体验建议",
                "en": "Provided feedback on country tooltip layout and scrolling",
                "entries": [],
            },
        ],
    },
    {
        "id": "hinokey",
        "name": "Hinokey",
        "url": "https://steamcommunity.com/profiles/76561198069063870",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.5.6",
                "zh": "反馈朝鲜地名拼写统一建议，推动全系列拉丁字母语种规范为修订罗马字",
                "en": "Provided Korean place-name spelling consistency feedback, standardizing English and Latin-script entries to Revised Romanization",
                "entries": [],
            },
            {
                "game": "eu5",
                "mod": "character",
                "category": "historical_review",
                "version": "1.4.1",
                "zh": "反馈朝鲜历史人名罗马字拼写统一建议",
                "en": "Provided Korean historical character name spelling consistency feedback",
                "entries": [],
            },
            {
                "game": "eu5",
                "mod": "expanded",
                "category": "historical_review",
                "version": "1.6.2",
                "zh": "反馈朝鲜国家、文化与王朝词条拼写统一建议",
                "en": "Provided Korean spelling consistency feedback across expanded country, culture, and dynasty entries",
                "entries": [],
            },
        ],
    },
    {
        "id": "bandageshi",
        "name": "bandageshi",
        "url": "https://steamcommunity.com/id/bandageshi",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu5",
                "mod": "character",
                "category": "perf",
                "version": "1.0.14",
                "zh": "反馈人物浮窗悬停性能问题，推动查询优化",
                "en": "Provided feedback on character tooltip hover performance",
                "entries": [],
            },
            {
                "game": "eu5",
                "mod": "expanded",
                "category": "perf",
                "version": "1.2.5",
                "zh": "反馈扩展浮窗悬停性能问题，推动底层架构优化",
                "en": "Provided feedback on expanded tooltip hover performance",
                "entries": [],
            },
        ],
    },
    {
        "id": "apocalypto",
        "name": "Apocalypto",
        "url": "https://steamcommunity.com/id/mcp1992",
        "platform": WORKSHOP,
        "items": [ANCIENT_ITEM],
    },
    {
        "id": "al-asak",
        "name": "al-aSak",
        "url": "https://www.reddit.com/user/al-aSak/",
        "platform": REDDIT,
        "items": [
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.0.3",
                "zh": "指出瓦勒方根的颜料应叫 Wallerfanger blue",
                "en": "Corrected that the pigment from Wallerfangen is called Wallerfanger blue",
                "entries": [["location", "wallerfangen"]],
                "featured_entries": [
                    _fe("eu5", "location", "wallerfangen", "Wallerfangen", "瓦勒方让"),
                ],
            },
        ],
    },
    {
        "id": "tijian-yuanyou",
        "name": "提剑远游",
        "url": "https://space.bilibili.com/1340226306",
        "platform": BILIBILI,
        "items": [
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.0.4",
                "zh": "指出无锡“锡矿采尽而得名”是附会之说",
                "en": "Pointed out that the tin-mine origin of Wuxi's name is a later invention",
                "entries": [["location", "wuxi"]],
                "featured_entries": [
                    _fe("eu5", "location", "wuxi", "Wuxi", "无锡"),
                ],
            },
        ],
    },
    {
        "id": "miaoqian",
        "name": "渺仟",
        "url": "https://steamcommunity.com/profiles/76561199184839333",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu5",
                "mod": "location",
                "category": "historical_review",
                "version": "1.0.5",
                "zh": "指出游戏里的武昌是今天的鄂州",
                "en": "Pointed out that the in-game Wuchang corresponds to modern Ezhou",
                "entries": [["location", "wuchang"]],
                "featured_entries": [
                    _fe("eu5", "location", "wuchang", "Wuchang", "武昌"),
                ],
            },
        ],
    },
    {
        "id": "chuan-leisi-kaier",
        "name": "穿蕾丝的凯尔",
        "url": None,
        "platform": BILIBILI,
        "items": [
            {
                "game": "eu5",
                "mod": "expanded",
                "category": "entries",
                "version": "1.3.0",
                "zh": "反馈拜占庭词条正文超链接问题",
                "en": "Reported the Byzantium tooltip link issue",
                "entries": [["country", "BYZ"]],
                "featured_entries": [
                    _fe("eu5", "country", "BYZ", "Byzantium", "拜占庭"),
                ],
            },
        ],
    },
    {
        "id": "johnny-5",
        "name": "Johnny 5",
        "url": "https://steamcommunity.com/profiles/76561197972319247",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu5",
                "mod": "eu5_events",
                "category": "ideas",
                "version": "1.0.4",
                "zh": "反馈前期历史事件弹窗频率偏高，推动优化事件节奏与冷却",
                "en": "Provided feedback on early-game event frequency, helping refine pacing and cooldowns",
                "entries": [],
                "list_link": {"game": "eu5", "kind": "event"},
            },
        ],
    },
    # ==================== CK3 ====================
    {
        "id": "virgel",
        "name": "Virgel",
        "url": None,
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.4.1",
                "zh": "作为当地人热心投稿并扩写沃里克郡历史介绍",
                "en": "Contributed a local write-up expanding the County of Warwickshire description",
                "entries": [["county", "c_warwickshire"]],
                "featured_entries": [
                    _fe("ck3", "county", "c_warwickshire", "Warwickshire", "沃里克郡"),
                ],
            },
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.8.0",
                "zh": "投稿扩写斯旺西（Abertawe）与莫甘努格地区历史介绍",
                "en": "Contributed local write-ups for Abertawe (Swansea) and Glamorgan",
                "entries": [["barony", "b_swansea"], ["county", "c_glamorgan"]],
                "featured_entries": [
                    _fe("ck3", "barony", "b_swansea", "Abertawe (Swansea)", "斯旺西（陶埃河口）"),
                    _fe("ck3", "county", "c_glamorgan", "Morgannwg (Glamorgan)", "莫甘努格"),
                ],
            },
        ],
    },
    {
        "id": "jianmudian",
        "name": "菅牧典",
        "url": None,
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "historical_review",
                "version": "1.15.0",
                "zh": "反馈日本古代历史人物缺失、奥州与京都安倍氏归属区分，并建议补充橘氏、土师氏、源氏等氏族词条",
                "en": "Spotted missing historical Japanese figures, flagged the Oshu and Kyoto Abe split, and suggested Tachibana, Haji, and Minamoto clan additions",
                "entries": [
                    ["dynasty", "japanese_abe"],
                    ["dynasty", "japanese_abe_oshu"],
                    ["dynasty", "japanese_tachibana"],
                    ["dynasty", "japanese_haji"],
                    ["dynasty", "japanese_minamoto_seiwa"],
                ],
                "featured_entries": [
                    _fe("ck3", "dynasty", "japanese_abe", "Abe (Kyoto)", "安倍氏（京都）"),
                    _fe("ck3", "dynasty", "japanese_abe_oshu", "Abe (Oshu)", "安倍氏（奥州）"),
                    _fe("ck3", "dynasty", "japanese_tachibana", "Tachibana", "橘氏"),
                    _fe("ck3", "dynasty", "japanese_haji", "Haji", "土师氏"),
                    _fe("ck3", "dynasty", "japanese_minamoto_seiwa", "Minamoto", "源氏"),
                ],
            },
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "ideas",
                "version": "1.24.0",
                "zh": "提议加入《天国：拯救》联动彩蛋（三个开局的亨利、私生子大队营地及斯卡利茨/科比拉家族）",
                "en": "Suggested adding the Kingdom Come: Deliverance crossover easter eggs (Henry across all three start dates, the Band of Bastards camp, and House of Skalitz / House Kobyla)",
                "entries": [
                    ["character", "easteregg_henry_of_skalitz"],
                    ["character", "easteregg_henry_kobyla"],
                    ["character", "easteregg_henry_kobyla_late"],
                    ["titular_duchy", "d_laamp_henry_of_skalitz"],
                    ["house", "house_of_skalitz"],
                    ["house", "house_kobyla_late"],
                    ["house", "house_kobyla"],
                ],
                "featured_entries": [
                    _fe("ck3", "character", "easteregg_henry_of_skalitz", "Henry of Skalitz", "斯卡利茨的亨利"),
                    _fe("ck3", "titular_duchy", "d_laamp_henry_of_skalitz", "Band of Bastards", "私生子大队"),
                    _fe("ck3", "house", "house_of_skalitz", "House of Skalitz", "斯卡利茨家族"),
                    _fe("ck3", "house", "house_kobyla", "House Kobyla", "科比拉家族"),
                ],
            },
        ],
    },
    {
        "id": "pablomarti354",
        "name": "pablomarti354",
        "url": "https://steamcommunity.com/profiles/76561198169637481",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.9.0",
                "zh": "指出塞尔达尼亚伯爵拉蒙一世与乌赫尔伯爵埃门戈尔一至四世词条缺失",
                "en": "Spotted missing Counts of Cerdanya (Ramon I) and Urgell (Ermengol I to IV)",
                "entries": [
                    ["character", "70163"],
                    ["character", "110571"],
                    ["character", "110570"],
                    ["character", "110560"],
                    ["character", "110550"],
                ],
                "featured_entries": [
                    _fe("ck3", "character", "70163", "Ramon I of Cerdanya", "拉蒙一世（塞尔达尼亚）"),
                    _fe("ck3", "character", "110571", "Ermengol I of Urgell", "埃门戈尔一世（乌赫尔）"),
                    _fe("ck3", "character", "110550", "Ermengol IV of Urgell", "埃门戈尔四世（乌赫尔）"),
                ],
            },
        ],
    },
    {
        "id": "changrand",
        "name": "changrand",
        "url": "https://steamcommunity.com/profiles/76561198142325458",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.9.0",
                "zh": "反馈加洛林旁支伯恩哈德家系及创始主家族浮窗介绍缺失",
                "en": "Reported the missing Carolingian branch (Bernhard-Karling) and founding-house tooltip descriptions",
                "entries": [
                    ["house", "house_bernhard_karling"],
                    ["dynasty", "25061"],
                ],
                "featured_entries": [
                    _fe("ck3", "house", "house_bernhard_karling", "Bernhard-Karling", "伯恩哈德-加洛林"),
                    _fe("ck3", "dynasty", "25061", "Karling", "加洛林王朝"),
                ],
            },
        ],
    },
    {
        "id": "shaohua-weixin",
        "name": "韶华未歆",
        "url": None,
        "platform": QQ,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.9.4",
                "zh": "反馈普瓦捷、吕西尼昂、霍亨索伦等多支欧洲王朝词条缺失",
                "en": "Spotted missing European dynasties such as Poitiers, Lusignan, and Hohenzollern",
                "entries": [
                    ["dynasty", "413"],
                    ["dynasty", "93"],
                    ["dynasty", "12476"],
                ],
                "featured_entries": [
                    _fe("ck3", "dynasty", "413", "Poitiers", "普瓦捷王朝"),
                    _fe("ck3", "dynasty", "93", "Lusignan", "吕西尼昂王朝"),
                    _fe("ck3", "dynasty", "12476", "Hohenzollern", "霍亨索伦王朝"),
                ],
            },
        ],
    },
    {
        "id": "chouxiang-yidian",
        "name": "抽象一点",
        "url": "https://steamcommunity.com/profiles/76561199567353851",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.14.0",
                "zh": "反馈唐僖宗李儇词条缺失",
                "en": "Spotted the missing Emperor Xizong of Tang (Li Xuan) entry",
                "entries": [["character", "han_4057"]],
                "featured_entries": [
                    _fe("ck3", "character", "han_4057", "Emperor Xizong of Tang (Li Xuan)", "唐僖宗李儇"),
                ],
            },
        ],
    },
    {
        "id": "laoma",
        "name": "老马啊，老马",
        "url": "https://steamcommunity.com/profiles/76561199135903489",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3_events",
                "category": "ideas",
                "version": "1.2.0",
                "zh": "建议补充英法百年战争相关历史事件",
                "en": "Suggested adding Hundred Years' War historical events",
                "entries": [
                    ["event", "ck3he_v120_a.0006"],
                    ["event", "ck3he_v120_a.0007"],
                    ["event", "ck3he_v120_a.0008"],
                ],
                "featured_entries": [
                    _fe("ck3", "event", "ck3he_v120_a.0006", "Rain of Bodkins Over Muddy Plowland", "泥泞田野上的长弓雨"),
                    _fe("ck3", "event", "ck3he_v120_a.0007", "Bastilles on the Loire and the White Banner", "卢瓦尔河围城与白旗少女的传说"),
                    _fe("ck3", "event", "ck3he_v120_a.0008", "Truce Envoys and Bells Across Scorched Fields", "海峡两岸的停战使节与和平钟声"),
                ],
            },
        ],
    },
    {
        "id": "huaxin",
        "name": "华歆",
        "url": "https://steamcommunity.com/profiles/76561198863037493",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "ideas",
                "version": "1.7.0",
                "zh": "建议新增王朝历史介绍，并持续反馈缺失家族词条",
                "en": "Suggested adding dynasty descriptions and followed up on missing house entries",
                "entries": [],
                "list_link": {"game": "ck3", "kind": "dynasty"},
            },
        ],
    },
    {
        "id": "agwic",
        "name": "Agwic",
        "url": "https://steamcommunity.com/profiles/76561198032048853",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "entries",
                "version": "1.6.0",
                "zh": "反馈三剧本历史人物缺失及建筑界面兼容问题",
                "en": "Spotted missing historical rulers and reported a UI compatibility issue",
                "entries": [],
                "list_link": {"game": "ck3", "kind": "character"},
            },
        ],
    },
    {
        "id": "hydrargyrum",
        "name": "hydrargyrum",
        "url": "https://steamcommunity.com/profiles/76561198329523041",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "historical_review",
                "version": "1.1.0",
                "zh": "为核心词条改写与词源补充提供建议",
                "en": "Provided feedback for core entry revisions and etymology notes",
                "entries": [],
            },
        ],
    },
    {
        "id": "ren",
        "name": "Ren",
        "url": "https://steamcommunity.com/profiles/76561198280043596",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "compat",
                "version": "1.7.1",
                "zh": "上线后第一时间反馈建筑界面兼容问题",
                "en": "Reported a building UI compatibility issue right after launch",
                "entries": [],
            },
        ],
    },
    {
        "id": "warmachine-5074",
        "name": "Warmachine_5074",
        "url": None,
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "historical_review",
                "version": "1.0.1",
                "zh": "指出成就兼容说明笔误",
                "en": "Caught a typo in the achievement-compatibility note",
                "entries": [],
            },
        ],
    },
    {
        "id": "xingzhi",
        "name": "XINGZHI",
        "url": None,
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "ideas",
                "version": "1.15.0",
                "zh": "持续提供两宋与辽夏金元历史人物选题建议",
                "en": "Suggested Song, Liao, Xia, Jin, and Mongol character additions",
                "entries": [],
                "list_link": {"game": "ck3", "kind": "character"},
            },
        ],
    },
    {
        "id": "mygo-soyorin",
        "name": "mygo 战队的soyorin本人",
        "url": None,
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "ideas",
                "version": "1.16.0",
                "zh": "整理并分享 CK3 历史女性与男性人物清单",
                "en": "Curated and shared lists of historical women and men in CK3",
                "entries": [],
                "list_link": {"game": "ck3", "kind": "character"},
            },
        ],
    },
    {
        "id": "goosehunter-bre",
        "name": "Goosehunter.BRE",
        "url": "https://steamcommunity.com/profiles/76561198846899220",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "compat",
                "version": "1.18.0",
                "zh": "反馈旧档文化描述错位问题，推动改为按模板键匹配",
                "en": "Reported culture description misalignment on ongoing saves",
                "entries": [],
            },
        ],
    },
    {
        "id": "osz",
        "name": "OsZ",
        "url": None,
        "platform": WORKSHOP,
        "items": [
            {
                "game": "ck3",
                "mod": "ck3",
                "category": "compat",
                "version": "1.19.0",
                "zh": "建议原生适配 Historic Invasions（历史入侵）模组",
                "en": "Suggested native support for Historic Invasions",
                "entries": [],
            },
        ],
    },
    # ==================== Victoria 3 ====================
    {
        "id": "schimotzki",
        "name": "Schimotzki",
        "url": "https://github.com/Schimotzki",
        "platform": GITHUB,
        "items": [
            {
                "game": "v3",
                "mod": "v3",
                "category": "historical_review",
                "version": "1.8.2",
                "zh": "校订汉阳铁厂、东洋工业、中国通商银行、高千穗制作所、川崎造船所与瑞记洋行等 6 家东亚历史公司史实与译名",
                "en": "Corrected historical facts and naming for 6 East Asian company entries (Hanyang Ironworks, Toyo Kogyo, Imperial Bank of China, Takachiho Seisakusho, Kawasaki Dockyard, and Arnhold, Karberg & Co.)",
                "entries": [
                    ["company", "company_Chongqing"],
                    ["company", "company_Mazda"],
                    ["company", "company_Bank_IBC"],
                    ["company", "company_Olympus"],
                    ["company", "company_Kawasaki"],
                    ["company", "company_Arnhold"],
                ],
                "featured_entries": [
                    _fe("v3", "company", "company_Chongqing", "Hanyang Ironworks", "汉阳铁厂"),
                    _fe("v3", "company", "company_Mazda", "Toyo Kogyo", "东洋工业"),
                    _fe("v3", "company", "company_Bank_IBC", "Imperial Bank of China", "中国通商银行"),
                    _fe("v3", "company", "company_Olympus", "Takachiho Seisakusho", "高千穗制作所"),
                    _fe("v3", "company", "company_Kawasaki", "Kawasaki Dockyard", "川崎造船所"),
                    _fe("v3", "company", "company_Arnhold", "Arnhold, Karberg & Co.", "瑞记洋行"),
                ],
            },
            {
                "game": "v3",
                "mod": "v3",
                "category": "historical_review",
                "version": "1.9.1",
                "zh": "连续三批提交 51 条历史公司、人物、地域与城市的史实、年代及中文译名校订（累计四批共 57 条）",
                "en": "Submitted three further batches of historical, chronological, and translation corrections across 51 companies, characters, states, and cities (57 entries total across four batches)",
                "entries": [
                    ["character", "CHI_guanwen_wanggiya"],
                    ["character", "CHI_zizhen_gong"],
                    ["character", "JAP_dan_takuma"],
                    ["character", "JAP_kodama_gentaro"],
                    ["character", "JAP_terauchi_masatake"],
                    ["character", "JAP_tokugawa_yoshikatsu"],
                    ["character", "usa_general_grant"],
                    ["character", "usa_henry_ford"],
                    ["company", "company_ASWatson"],
                    ["company", "company_BIC"],
                    ["company", "company_BankOfIndochina"],
                    ["company", "company_Bank_of_Brazil"],
                    ["company", "company_Bayerische_FlugzeugAG"],
                    ["company", "company_BeneAG"],
                    ["company", "company_Bosch"],
                    ["company", "company_Charoen"],
                    ["company", "company_Chohung_Bank"],
                    ["company", "company_Churin"],
                    ["company", "company_Citroen"],
                    ["company", "company_DDB"],
                    ["company", "company_ECOMAgroindustrial"],
                    ["company", "company_GitaPress"],
                    ["company", "company_Izhorskiye_Zavody"],
                    ["company", "company_Kaiserliche_Werften"],
                    ["company", "company_Labatt"],
                    ["company", "company_Li"],
                    ["company", "company_MontBlanc"],
                    ["company", "company_Montreal_LHPC"],
                    ["company", "company_Peugeot"],
                    ["company", "company_Pindad"],
                    ["company", "company_RIV"],
                    ["company", "company_TelecomEgypt"],
                    ["company", "company_VFC"],
                    ["company", "company_VRailways"],
                    ["company", "company_Xie_Zhi"],
                    ["company", "company_Yahata"],
                    ["company", "company_Yanchang"],
                    ["company", "company_Zsolnay"],
                    ["company", "company_bank_of_Japan"],
                    ["company", "company_bank_of_java"],
                    ["company", "company_ford_motor"],
                    ["company", "company_hofbrauhaus"],
                    ["company", "company_mauser"],
                    ["company", "company_siemens_and_halske"],
                    ["company", "company_supermarine_aircrafts"],
                    ["company", "company_werkspoor"],
                    ["hub", "xC041E0"],
                    ["hub", "xCF46D1"],
                    ["state", "STATE_NORTH_CAROLINA"],
                    ["state", "STATE_TOKAI"],
                    ["state", "STATE_YUNNAN"],
                ],
                "featured_entries": [
                    _fe("v3", "company", "company_bank_of_Japan", "Bank of Japan", "日本银行"),
                    _fe("v3", "company", "company_Peugeot", "Peugeot", "标致"),
                    _fe("v3", "character", "usa_henry_ford", "Henry Ford", "亨利·福特"),
                    _fe("v3", "character", "CHI_zizhen_gong", "Gong Zizhen", "龚自珍"),
                    _fe("v3", "state", "STATE_YUNNAN", "Yunnan", "云南"),
                ],
            },
        ],
    },
    {
        "id": "serenisima",
        "name": "Serenisima",
        "url": "https://steamcommunity.com/profiles/76561198826988441",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "v3",
                "mod": "v3",
                "category": "compat",
                "version": "1.5.0",
                "zh": "建议原生适配热门 Mod《More Unique Companies》（新增 620 家历史公司）",
                "en": "Suggested native support for More Unique Companies (+620 historical companies)",
                "entries": [],
                "list_link": {"game": "v3", "kind": "company"},
            },
        ],
    },
    # ==================== EU4 ====================
    {
        "id": "dglab-jiaolang",
        "name": "DGLAB-郊狼",
        "url": "https://space.bilibili.com/3546773974944196",
        "platform": BILIBILI,
        "items": [
            {
                "game": "eu4",
                "mod": "eu4",
                "category": "ideas",
                "version": "1.3.1",
                "zh": "建议加入全部 139 座伟大工程的历史介绍",
                "en": "Suggested adding descriptions for all 139 Great Projects",
                "entries": "eu4_wonders",
                "featured_entries": [
                    _fe("eu4", "wonder", "alhambra", "Alhambra", "阿尔罕布拉宫"),
                    _fe("eu4", "wonder", "hagia_sophia", "Hagia Sophia", "圣索菲亚大教堂"),
                    _fe("eu4", "wonder", "forbidden_city", "The Forbidden City", "紫禁城"),
                ],
                "list_link": {"game": "eu4", "kind": "wonder"},
            },
        ],
    },
    {
        "id": "pop",
        "name": "POP",
        "url": "https://steamcommunity.com/id/lemon_pop",
        "platform": WORKSHOP,
        "items": [
            {
                "game": "eu4",
                "mod": "eu4",
                "category": "compat",
                "version": "1.3.1",
                "zh": "反馈并推动适配 EU4 UTF-8 汉化 Mod",
                "en": "Requested support for the EU4 UTF-8 Chinese localization mod",
                "entries": [],
            },
        ],
    },
]


def sync_avatars():
    """把 _tools/thanks_wall/avatars/ 里已验证的真实头像压缩同步为 96x96 WebP。"""
    os.makedirs(AVATAR_OUT_DIR, exist_ok=True)
    cwebp = shutil.which("cwebp")
    synced = 0
    for cid, src_name in AVATAR_SOURCES.items():
        dst = os.path.join(AVATAR_OUT_DIR, f"{cid}.webp")
        src = os.path.join(AVATAR_SRC_DIR, src_name)
        if os.path.isfile(src) and cwebp:
            if not os.path.isfile(dst) or os.path.getmtime(src) > os.path.getmtime(dst):
                subprocess.run(
                    [cwebp, "-quiet", "-q", "84", "-resize", "96", "96", src, "-o", dst],
                    check=True,
                )
                synced += 1
    return synced


def build_records():
    tiles = later_city_tiles()
    ancient = ancient_city_tiles()
    wonders = eu4_wonder_keys()
    out = []
    for c in CREDITS:
        cid = c["id"]
        av_file = os.path.join(AVATAR_OUT_DIR, f"{cid}.webp")
        avatar_path = f"/avatars/community/{cid}.webp" if os.path.isfile(av_file) else None
        items = []
        games = []
        mods = []
        for raw_it in c["items"]:
            it = dict(raw_it)
            game = it.get("game", "eu5")
            it["game"] = game
            mod_key = it["mod"]
            mod_id = it.get("mod_id") or MOD_ID_MAP.get(mod_key, "")
            if mod_id:
                it["mod_id"] = mod_id
            raw_entries = it.get("entries", [])
            if raw_entries == "later_cities":
                it["entries"] = [["location", t] for t in tiles]
            elif raw_entries == "ancient_cities":
                it["entries"] = [["location", t] for t in ancient]
            elif raw_entries == "eu4_wonders":
                it["entries"] = [["wonder", k] for k in wonders]
            else:
                it["entries"] = list(raw_entries)
            it["entry_count"] = len(it["entries"])
            items.append(it)
            if game not in games:
                games.append(game)
            if mod_id and mod_id not in mods:
                mods.append(mod_id)
        out.append({
            "id": cid,
            "name": c["name"],
            "url": c["url"],
            "platform": c["platform"],
            "avatar": avatar_path,
            "monogram": pick_monogram(c["name"]),
            "games": games,
            "mods": mods,
            "items": items,
        })
    return out


def main():
    synced = sync_avatars()
    out = build_records()
    path = os.path.join(ROOT, "web", "public", "data", "community.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    total_entries = sum(len(i["entries"]) for c in out for i in c["items"])
    av_count = sum(1 for c in out if c["avatar"])
    print(f"{path}: {len(out)} contributors ({av_count} avatars, {synced} synced), {total_entries} entry links")


if __name__ == "__main__":
    main()

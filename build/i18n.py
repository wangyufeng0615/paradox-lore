"""四款 P 社游戏、6 款 Mod 与 11 种官方语言的统一元数据。"""

LANGS = [
    ("zh", "simp_chinese", "简体中文", "zh-Hans"),
    ("en", "english", "English", "en"),
    ("fr", "french", "Français", "fr"),
    ("de", "german", "Deutsch", "de"),
    ("es", "spanish", "Español", "es"),
    ("pt", "braz_por", "Português", "pt-BR"),
    ("pl", "polish", "Polski", "pl"),
    ("ru", "russian", "Русский", "ru"),
    ("tr", "turkish", "Türkçe", "tr"),
    ("ja", "japanese", "日本語", "ja"),
    ("ko", "korean", "한국어", "ko"),
]

LANG_CODES = [x[0] for x in LANGS]
PDX_TO_CODE = {x[1]: x[0] for x in LANGS}
CODE_TO_PDX = {x[0]: x[1] for x in LANGS}
CODE_TO_NATIVE = {x[0]: x[2] for x in LANGS}
CODE_TO_BCP47 = {x[0]: x[3] for x in LANGS}

GAME_LANGS = {
    "eu5": ["zh", "en", "fr", "de", "es", "pt", "pl", "ru", "tr", "ja", "ko"],
    "eu4": ["zh", "en"],
    "ck3": ["zh", "en", "fr", "de", "es", "pl", "ru", "ja", "ko"],
    "v3":  ["zh", "en", "fr", "de", "es", "pt", "pl", "ru", "tr", "ja", "ko"],
}

GAMES = {
    "eu5": {
        "prefix": "eu5/",
        "short": {"zh": "EU5", "en": "EU5"},
        "name": {
            "zh": "欧陆风云 5", "en": "Europa Universalis V", "fr": "Europa Universalis V",
            "de": "Europa Universalis V", "es": "Europa Universalis V", "pt": "Europa Universalis V",
            "pl": "Europa Universalis V", "ru": "Europa Universalis V", "tr": "Europa Universalis V",
            "ja": "Europa Universalis V", "ko": "Europa Universalis V",
        },
        "collection": "3838947253",
        "mods": ["3830305546", "3833397845", "3838927963"],
        "kinds": [
            "location", "character", "country", "dynasty", "culture", "culture_group",
            "language", "language_family", "religion", "religion_group",
            "religious_school", "religious_aspect", "god", "holy_site", "chivalric_order",
        ],
    },
    "eu4": {
        "prefix": "eu4/",
        "short": {"zh": "EU4", "en": "EU4"},
        "name": {
            "zh": "欧陆风云 4", "en": "Europa Universalis IV", "fr": "Europa Universalis IV",
            "de": "Europa Universalis IV", "es": "Europa Universalis IV", "pt": "Europa Universalis IV",
            "pl": "Europa Universalis IV", "ru": "Europa Universalis IV", "tr": "Europa Universalis IV",
            "ja": "Europa Universalis IV", "ko": "Europa Universalis IV",
        },
        "mods": ["3833082096"],
        "kinds": ["province", "wonder"],
    },
    "ck3": {
        "prefix": "ck3/",
        "short": {"zh": "CK3", "en": "CK3"},
        "name": {
            "zh": "十字军之王 3", "en": "Crusader Kings III", "fr": "Crusader Kings III",
            "de": "Crusader Kings III", "es": "Crusader Kings III", "pt": "Crusader Kings III",
            "pl": "Crusader Kings III", "ru": "Crusader Kings III", "tr": "Crusader Kings III",
            "ja": "Crusader Kings III", "ko": "Crusader Kings III",
        },
        "mods": ["3846107142"],
        "kinds": [
            "empire", "titular_empire", "kingdom", "titular_kingdom", "duchy", "titular_duchy",
            "county", "barony", "character", "dynasty", "house", "culture", "heritage", "language",
            "holy_site", "project",
        ],
    },
    "v3": {
        "prefix": "v3/",
        "short": {"zh": "维多利亚 3", "en": "Victoria 3"},
        "name": {
            "zh": "维多利亚 3", "en": "Victoria 3", "fr": "Victoria 3", "de": "Victoria 3",
            "es": "Victoria 3", "pt": "Victoria 3", "pl": "Victoria 3", "ru": "Victoria 3",
            "tr": "Victoria 3", "ja": "Victoria 3", "ko": "Victoria 3",
        },
        "mods": ["3845677160"],
        "kinds": [
            "region", "state", "hub", "starting_country", "formable_country", "other_country",
            "character", "trait", "company", "good", "monument", "culture", "religion",
        ],
    },
}

MODS = {
    "3830305546": {
        "game": "eu5", "repo": "eu5-location-descriptions", "version": "1.5.0",
        "zh": "EU5 所有地块的描述", "en": "EU5 Descriptions for Every Tile",
        "kinds": ["location"],
    },
    "3833397845": {
        "game": "eu5", "repo": "eu5-character-descriptions", "version": "1.2.0",
        "zh": "EU5 所有历史人物的描述", "en": "EU5 Descriptions for Every Historical Character",
        "kinds": ["character"],
    },
    "3838927963": {
        "game": "eu5", "repo": "eu5-descriptions-expanded", "version": "1.5.0",
        "zh": "EU5 描述扩展：国家、文化、王朝及更多", "en": "EU5 Descriptions Expanded: Countries, Cultures, Dynasties & More",
        "kinds": [
            "country", "dynasty", "culture", "culture_group", "language", "language_family",
            "religion", "religion_group", "religious_school", "religious_aspect",
            "god", "holy_site", "chivalric_order",
        ],
    },
    "3833082096": {
        "game": "eu4", "repo": "eu4-province-descriptions", "version": "1.3.2",
        "zh": "EU4 每省历史与奇观介绍", "en": "EU4 Province & Great Project Descriptions",
        "kinds": ["province", "wonder"],
    },
    "3846107142": {
        "game": "ck3", "repo": "ck3-descriptions-expanded", "version": "1.4.0",
        "zh": "CK3 更多词条描述", "en": "CK3 Descriptions Expanded",
        "kinds": GAMES["ck3"]["kinds"],
    },
    "3845677160": {
        "game": "v3", "repo": "v3-descriptions-expanded", "version": "1.3.0",
        "zh": "维多利亚 3 更多词条描述", "en": "Victoria 3 Descriptions Expanded",
        "kinds": GAMES["v3"]["kinds"],
    },
}

# 分片配置：保证每片约 40–220 KB raw（15–75 KB brotli），且总文件数远低于 20,000
def bucket_of(game, kind):
    if game == "eu5":
        if kind == "location":
            return "location"
        if kind == "character":
            return "character"
        return "other"
    return "all"


META_SHARDS = {
    ("eu5", "location"): 128,
    ("eu5", "character"): 32,
    ("eu5", "other"): 32,
    ("eu4", "all"): 16,
    ("ck3", "all"): 32,
    ("v3", "all"): 16,
}


def tx_shards(game, bucket, lang):
    if game == "eu5" and bucket == "location":
        return 128 if lang in ("zh", "en") else 64
    return 16


def fnv(s):
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


def entry_key(game, kind, eid):
    if game == "eu5" and kind in ("location", "character"):
        return eid
    return f"{kind}:{eid}"

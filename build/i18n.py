"""四款 P 社游戏、10 款 Mod 与 11 种官方语言的统一元数据。"""

CK3_EVENTS_MOD_ID = "3865758641"
CK3_FIXES_MOD_ID = "3868481531"
EU5_FIXES_MOD_ID = "3868481988"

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

CK3_TITLE_KINDS = frozenset({
    "hegemony", "empire", "titular_empire", "kingdom", "titular_kingdom",
    "duchy", "titular_duchy", "county", "barony",
})
CK3_TITLE_RANKS = frozenset({"hegemony", "empire", "kingdom", "duchy", "county", "barony"})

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
        "mods": ["3830305546", "3833397845", "3838927963", "3864936534", EU5_FIXES_MOD_ID],
        "kinds": [
            "location", "character", "event", "country", "dynasty", "culture", "culture_group",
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
        "mods": ["3846107142", CK3_EVENTS_MOD_ID, CK3_FIXES_MOD_ID],
        "kinds": [
            "hegemony", "event", "empire", "titular_empire", "kingdom", "titular_kingdom", "duchy", "titular_duchy",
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

KIND_LABELS = {
    # EU5
    "location": {"zh": "地块", "en": "Locations", "fr": "Lieux", "de": "Orte", "es": "Ubicaciones", "pt": "Locais", "pl": "Lokacje", "ru": "Локации", "tr": "Konumlar", "ja": "ロケーション", "ko": "지역"},
    "character": {"zh": "人物", "en": "Characters", "fr": "Personnages", "de": "Charaktere", "es": "Personajes", "pt": "Personagens", "pl": "Postacie", "ru": "Персонажи", "tr": "Karakterler", "ja": "人物", "ko": "인물"},
    "event": {"zh": "历史事件", "en": "Historical Events", "fr": "Événements historiques", "de": "Historische Ereignisse", "es": "Eventos históricos", "pt": "Eventos históricos", "pl": "Wydarzenia historyczne", "ru": "Исторические события", "tr": "Tarihsel Olaylar", "ja": "歴史イベント", "ko": "역사 이벤트"},
    "country": {"zh": "国家", "en": "Countries", "fr": "Pays", "de": "Länder", "es": "Países", "pt": "Países", "pl": "Państwa", "ru": "Страны", "tr": "Ülkeler", "ja": "国家", "ko": "국가"},
    "dynasty": {"zh": "王朝", "en": "Dynasties", "fr": "Dynasties", "de": "Dynastien", "es": "Dinastías", "pt": "Dinastias", "pl": "Dynastie", "ru": "Династии", "tr": "Hanedanlar", "ja": "王朝", "ko": "왕조"},
    "culture": {"zh": "文化", "en": "Cultures", "fr": "Cultures", "de": "Kulturen", "es": "Culturas", "pt": "Culturas", "pl": "Kultury", "ru": "Культуры", "tr": "Kültürler", "ja": "文化", "ko": "문화"},
    "culture_group": {"zh": "文化组", "en": "Culture groups", "fr": "Groupes culturels", "de": "Kulturgruppen", "es": "Grupos culturales", "pt": "Grupos culturais", "pl": "Grupy kulturowe", "ru": "Культурные группы", "tr": "Kültür grupları", "ja": "文化グループ", "ko": "문화권"},
    "language": {"zh": "语言", "en": "Languages", "fr": "Langues", "de": "Sprachen", "es": "Idiomas", "pt": "Idiomas", "pl": "Języki", "ru": "Языки", "tr": "Diller", "ja": "言語", "ko": "언어"},
    "language_family": {"zh": "语族", "en": "Language families", "fr": "Familles linguistiques", "de": "Sprachfamilien", "es": "Familias lingüísticas", "pt": "Famílias linguísticas", "pl": "Rodziny językowe", "ru": "Языковые семьи", "tr": "Dil aileleri", "ja": "語族", "ko": "어족"},
    "religion": {"zh": "宗教", "en": "Religions", "fr": "Religions", "de": "Religionen", "es": "Religiones", "pt": "Religiões", "pl": "Religie", "ru": "Религии", "tr": "Dinler", "ja": "宗教", "ko": "종교"},
    "religion_group": {"zh": "宗教组", "en": "Religion groups", "fr": "Groupes religieux", "de": "Religionsgruppen", "es": "Grupos religiosos", "pt": "Grupos religiosos", "pl": "Grupy religijne", "ru": "Религиозные группы", "tr": "Din grupları", "ja": "宗教グループ", "ko": "종교권"},
    "religious_school": {"zh": "教派学派", "en": "Religious schools", "fr": "Écoles religieuses", "de": "Religiöse Schulen", "es": "Escuelas religiosas", "pt": "Escolas religiosas", "pl": "Szkoły religijne", "ru": "Религиозные школы", "tr": "Dinî ekoller", "ja": "宗派・学派", "ko": "종파"},
    "religious_aspect": {"zh": "宗教教义", "en": "Religious aspects", "fr": "Aspects religieux", "de": "Religiöse Aspekte", "es": "Aspectos religiosos", "pt": "Aspectos religiosos", "pl": "Aspekty religijne", "ru": "Религиозные аспекты", "tr": "Dinî öğretiler", "ja": "教義", "ko": "교리"},
    "god": {"zh": "神祇", "en": "Gods", "fr": "Dieux", "de": "Götter", "es": "Dioses", "pt": "Deuses", "pl": "Bóstwa", "ru": "Божества", "tr": "Tanrılar", "ja": "神々", "ko": "신격"},
    "holy_site": {"zh": "圣地", "en": "Holy sites", "fr": "Lieux saints", "de": "Heilige Stätten", "es": "Lugares sagrados", "pt": "Lugares sagrados", "pl": "Miejsca święte", "ru": "Святые места", "tr": "Kutsal yerler", "ja": "聖地", "ko": "성지"},
    "chivalric_order": {"zh": "骑士团", "en": "Chivalric orders", "fr": "Ordres chevaleresques", "de": "Ritterorden", "es": "Órdenes caballerescas", "pt": "Ordens de cavalaria", "pl": "Zakony rycerskie", "ru": "Рыцарские ордены", "tr": "Şövalye tarikatları", "ja": "騎士団", "ko": "기사단"},
    "community": {"zh": "社区贡献", "en": "Community", "fr": "Communauté", "de": "Community", "es": "Comunidad", "pt": "Comunidade", "pl": "Społeczność", "ru": "Сообщество", "tr": "Topluluk", "ja": "コミュニティ", "ko": "커뮤니티"},
    # EU4
    "province": {"zh": "省份", "en": "Provinces", "fr": "Provinces", "de": "Provinzen", "es": "Provincias", "pt": "Províncias", "pl": "Prowincje", "ru": "Провинции", "tr": "Eyaletler", "ja": "プロヴィンス", "ko": "프로빈스"},
    "wonder": {"zh": "伟大工程与奇观", "en": "Great Projects", "fr": "Grands projets", "de": "Großprojekte", "es": "Grandes proyectos", "pt": "Grandes projetos", "pl": "Wielkie projekty", "ru": "Великие проекты", "tr": "Büyük Projeler", "ja": "大事業", "ko": "위대한 기념물"},
    # CK3
    "hegemony": {"zh": "霸权", "en": "Hegemonies", "fr": "Hégémonies", "de": "Hegemonien", "es": "Hegemonías", "pt": "Hegemonias", "pl": "Hegemonie", "ru": "Гегемонии", "tr": "Hegemonyalar", "ja": "覇権国", "ko": "패권국"},
    "empire": {"zh": "帝国", "en": "Empires", "fr": "Empires", "de": "Kaiserreiche", "es": "Imperios", "pt": "Impérios", "pl": "Cesarstwa", "ru": "Империи", "tr": "İmparatorluklar", "ja": "帝国", "ko": "제국"},
    "titular_empire": {"zh": "名义帝国", "en": "Titular empires", "fr": "Empires titulaires", "de": "Titularkaiserreiche", "es": "Imperios titulares", "pt": "Impérios titulares", "pl": "Cesarstwa tytularne", "ru": "Титулярные империи", "tr": "Unvansal imparatorluklar", "ja": "名目帝国", "ko": "명목 제국"},
    "kingdom": {"zh": "王国", "en": "Kingdoms", "fr": "Royaumes", "de": "Königreiche", "es": "Reinos", "pt": "Reinos", "pl": "Królestwa", "ru": "Королевства", "tr": "Krallıklar", "ja": "王国", "ko": "왕국"},
    "titular_kingdom": {"zh": "名义王国", "en": "Titular kingdoms", "fr": "Royaumes titulaires", "de": "Titularkönigreiche", "es": "Reinos titulares", "pt": "Reinos titulares", "pl": "Królestwa tytularne", "ru": "Титулярные королевства", "tr": "Unvansal krallıklar", "ja": "名目王国", "ko": "명목 왕국"},
    "duchy": {"zh": "公国", "en": "Duchies", "fr": "Duchés", "de": "Herzogtümer", "es": "Ducados", "pt": "Ducados", "pl": "Księstwa", "ru": "Герцогства", "tr": "Dükalıklar", "ja": "公爵領", "ko": "공작령"},
    "titular_duchy": {"zh": "名义公国", "en": "Titular duchies", "fr": "Duchés titulaires", "de": "Titularherzogtümer", "es": "Ducados titulares", "pt": "Ducados titulares", "pl": "Księstwa tytularne", "ru": "Титулярные герцогства", "tr": "Unvansal dükalıklar", "ja": "名目公爵領", "ko": "명목 공작령"},
    "county": {"zh": "伯爵领", "en": "Counties", "fr": "Comtés", "de": "Grafschaften", "es": "Condados", "pt": "Condados", "pl": "Hrabstwa", "ru": "Графства", "tr": "Kontluklar", "ja": "伯爵領", "ko": "백작령"},
    "barony": {"zh": "男爵领", "en": "Baronies", "fr": "Baronnies", "de": "Baronien", "es": "Baronías", "pt": "Baronias", "pl": "Baronie", "ru": "Баронства", "tr": "Baronluklar", "ja": "男爵領", "ko": "남작령"},
    "house": {"zh": "家族", "en": "Houses", "fr": "Maisons", "de": "Häuser", "es": "Casas", "pt": "Casas", "pl": "Rody", "ru": "Дома", "tr": "Haneler", "ja": "家門", "ko": "가문"},
    "heritage": {"zh": "文化传承", "en": "Heritages", "fr": "Héritages", "de": "Abstammungen", "es": "Herencias", "pt": "Heranças", "pl": "Dziedzictwa", "ru": "Наследия", "tr": "Miraslar", "ja": "系統", "ko": "유산"},
    "project": {"zh": "伟大工程", "en": "Great Projects", "fr": "Grands projets", "de": "Großprojekte", "es": "Grandes proyectos", "pt": "Grandes projetos", "pl": "Wielkie projekty", "ru": "Великие проекты", "tr": "Büyük Projeler", "ja": "大事業", "ko": "대규모 사업"},
    # Victoria 3
    "region": {"zh": "战略地区", "en": "Strategic regions", "fr": "Régions stratégiques", "de": "Strategische Regionen", "es": "Regiones estratégicas", "pt": "Regiões estratégicas", "pl": "Regiony strategiczne", "ru": "Стратегические регионы", "tr": "Stratejik bölgeler", "ja": "戦略地域", "ko": "전략 지역"},
    "state": {"zh": "州", "en": "States", "fr": "États", "de": "Staaten", "es": "Estados", "pt": "Estados", "pl": "Stany", "ru": "Области", "tr": "Eyaletler", "ja": "州", "ko": "주"},
    "hub": {"zh": "城市与枢纽", "en": "Cities & Hubs", "fr": "Villes et pôles", "de": "Städte & Knoten", "es": "Ciudades y núcleos", "pt": "Cidades e polos", "pl": "Miasta i węzły", "ru": "Города и узлы", "tr": "Şehirler", "ja": "都市・拠点", "ko": "도시 및 거점"},
    "starting_country": {"zh": "开局国家", "en": "Starting countries", "fr": "Pays initiaux", "de": "Startländer", "es": "Países iniciales", "pt": "Países iniciais", "pl": "Państwa początkowe", "ru": "Стартовые страны", "tr": "Başlangıç ülkeleri", "ja": "初期国家", "ko": "시작 국가"},
    "formable_country": {"zh": "可成立国家", "en": "Formable countries", "fr": "Pays formables", "de": "Gründbare Länder", "es": "Países formables", "pt": "Países formáveis", "pl": "Państwa do utworzenia", "ru": "Формируемые страны", "tr": "Kurulabilir ülkeler", "ja": "建国可能国家", "ko": "형성 가능 국가"},
    "other_country": {"zh": "其他国家", "en": "Other countries", "fr": "Autres pays", "de": "Weitere Länder", "es": "Otros países", "pt": "Outros países", "pl": "Inne państwa", "ru": "Прочие страны", "tr": "Diğer ülkeler", "ja": "その他の国家", "ko": "기타 국가"},
    "trait": {"zh": "州特质", "en": "State traits", "fr": "Traits d’État", "de": "Staatseigenschaften", "es": "Rasgos estatales", "pt": "Traços de Estado", "pl": "Cechy stanów", "ru": "Особенности областей", "tr": "Eyalet özellikleri", "ja": "州特性", "ko": "주 특성"},
    "company": {"zh": "历史公司", "en": "Companies", "fr": "Compagnies", "de": "Unternehmen", "es": "Compañías", "pt": "Companhias", "pl": "Kompanie", "ru": "Компании", "tr": "Şirketler", "ja": "企業", "ko": "기업"},
    "good": {"zh": "特产与商品", "en": "Prestige goods", "fr": "Biens de prestige", "de": "Prestigegüter", "es": "Bienes de prestigio", "pt": "Bens de prestígio", "pl": "Towary prestiżowe", "ru": "Престижные товары", "tr": "Prestij malları", "ja": "名産品", "ko": "명품"},
    "monument": {"zh": "奇观建筑", "en": "Monuments", "fr": "Monuments", "de": "Monumente", "es": "Monumentos", "pt": "Monumentos", "pl": "Monumenty", "ru": "Монументы", "tr": "Anıtlar", "ja": "モニュメント", "ko": "기념물"},
}


def humanize_kind(kind: str) -> str:
    return " ".join(part.capitalize() for part in str(kind or "").split("_") if part)


def kind_label(kind: str, lang: str = "en") -> str:
    labels = KIND_LABELS.get(kind)
    if labels:
        return labels.get(lang) or labels.get("en") or humanize_kind(kind)
    return humanize_kind(kind)


def resolve_game_kinds(game: str, discovered_kinds) -> tuple[list[str], list[str]]:
    """按注册顺序排列当前数据里真实出现的类目，并保留上游新增的未注册类目，避免静默丢弃。"""
    discovered = set(discovered_kinds)
    canonical = GAMES[game]["kinds"]
    canonical_set = set(canonical)
    ordered = [k for k in canonical if k in discovered]
    unregistered = sorted(k for k in discovered if k not in canonical_set)
    ordered.extend(unregistered)
    return ordered, unregistered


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
    "3864936534": {
        "game": "eu5", "repo": "eu5-more-historical-events", "version": "1.0.0",
        "zh": "EU5 更多历史事件", "en": "EU5 More Historical Events",
        "kinds": ["event"],
    },
    EU5_FIXES_MOD_ID: {
        "game": "eu5", "repo": "eu5-historical-relationships-fix", "version": "1.0.0",
        "zh": "EU5 历史人物关系修正", "en": "EU5 Historical Relationships Fix",
        "kinds": [], "showcase": "fixes",
    },
    "3833082096": {
        "game": "eu4", "repo": "eu4-province-descriptions", "version": "1.3.2",
        "zh": "EU4 每省历史与奇观介绍", "en": "EU4 Province & Great Project Descriptions",
        "kinds": ["province", "wonder"],
    },
    "3846107142": {
        "game": "ck3", "repo": "ck3-descriptions-expanded", "version": "1.4.0",
        "zh": "CK3 更多词条描述", "en": "CK3 Descriptions Expanded",
        "kinds": [k for k in GAMES["ck3"]["kinds"] if k != "event"],
    },
    CK3_EVENTS_MOD_ID: {
        "game": "ck3", "repo": "ck3-historical-echoes", "version": "1.0.0",
        "zh": "CK3 更多历史事件", "en": "CK3 More Historical Events",
        "kinds": ["event"],
    },
    CK3_FIXES_MOD_ID: {
        "game": "ck3", "repo": "ck3-historical-relationships-fix", "version": "1.0.0",
        "zh": "CK3 历史人物关系修正", "en": "CK3 Historical Relationships Fix",
        "kinds": [], "showcase": "fixes",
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
        if kind == "event":
            return "event"
        return "other"
    if game == "ck3" and kind == "event":
        return "event"
    return "all"


META_SHARDS = {
    ("eu5", "location"): 128,
    ("eu5", "character"): 32,
    ("eu5", "event"): 16,
    ("eu5", "other"): 32,
    ("eu4", "all"): 16,
    ("ck3", "all"): 32,
    ("ck3", "event"): 16,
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

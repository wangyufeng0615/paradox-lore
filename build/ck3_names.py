"""CK3 historical character full-name formatter across all 9 official CK3 languages.

Combines vanilla CK3 given names with dynasty/house surnames and prefixes while
respecting East Asian surname-first conventions, curated extra_characters full
names, branch-label exclusions, and strict anti-duplication guards.
"""
from __future__ import annotations

import os
import re
import unicodedata
from pathlib import Path

import game_loc

# Cultures where surname precedes given name with NO separator in zh/ja (and space in Latin/Cyrillic).
CJK_SURNAME_FIRST_CULTURES = frozenset({
    'han', 'japanese', 'yamato', 'emishi', 'ainu', 'ryukyuan',
    'korean', 'goryeo', 'balhae', 'goguryeo', 'baekje', 'silla',
    'khitan', 'jurchen', 'tangut', 'shatuo', 'viet',
    'bai', 'qiang', 'yi', 'hmong', 'bouxcuengh', 'hlai', 'yao',
    'mohe', 'nivkh', 'serbi', 'shiwei',
})

# Sinosphere cultures where CK3 dynasty_house stores a choronym/branch label
# (e.g. 大房崔, 鸡田李, 河南长孙) instead of a surname -> always use dynasty.
HAN_SPHERE_IGNORE_HOUSE_CULTURES = frozenset({
    'han', 'khitan', 'tangut', 'jurchen', 'shatuo',
    'korean', 'goryeo', 'balhae', 'goguryeo', 'baekje', 'silla',
    'viet', 'bai', 'qiang', 'yi', 'hmong', 'bouxcuengh', 'hlai', 'yao',
    'serbi', 'shiwei',
})

JAPANESE_CULTURES = frozenset({'japanese', 'yamato', 'emishi', 'ainu', 'ryukyuan'})

# Japanese house names that are lineage/branch descriptors rather than family surnames (myoji).
_JP_BRANCH_EN_RE = re.compile(r'(?:-ry[uū]|-ke)$', re.I)
_JP_BRANCH_CJK_SUFFIXES = ('流', '家')

# Raw unlocalized script key guard.
_RAW_KEY_RE = re.compile(r'^(?:dynn|dyn|house|nick|char|name)_', re.I)

# Trailing clan wrapper words that must never appear inside a personal name.
_EN_CLAN_WRAPPER_RE = re.compile(r'\s+(?:clan|family|dynasty|house)$', re.I)
_CJK_CLAN_WRAPPER_SUFFIXES = ('氏', '家', '朝', '族')
_CJK_RE = re.compile(r'[\u3040-\u30ff\u3400-\u9fff]')
_HANZI_RE = re.compile(r'[\u4e00-\u9fff]')

# Common European/Mediterranean patronymic/dynastic suffixes for anti-duplication (Zengi/Zengid, Trajan/Traianus, etc.)
_DYN_STEM_SUFFIXES = (
    'd', 'ds', 'den', 'id', 'ids', 'iden', 'ing', 'ings', 'iner',
    'en', 'nen', 'onen', 'idi', 'nidi', 'onidi', 'idon', 'on',
    'us', 'anus', 'ianus', 'os', 'es', 's', 'a', 'ovich', 'evich', 'ich',
)

_HEX_NAME_RE = re.compile(r'^([A-Za-z]+)((?:_[0-9A-Fa-f]{4})+)$')


def _strip_diacritics(text: str) -> str:
    norm = unicodedata.normalize('NFKD', text or '')
    return ''.join(ch for ch in norm if not unicodedata.combining(ch))


def _fold_latin(text: str) -> str:
    s = _strip_diacritics(text).casefold()
    s = re.sub(r'[^a-z0-9\u0400-\u04ff]+', ' ', s).strip()
    return s


def _is_usable_label(val: str | None) -> bool:
    if not val or not isinstance(val, str):
        return False
    v = val.strip()
    if not v or v.lower() in ('null', 'none', 'unknown'):
        return False
    if '$' in v or '[' in v or ']' in v:
        return False
    if _RAW_KEY_RE.match(v):
        return False
    return True


def _clean_family_label(val: str | None, lang: str) -> str:
    if not _is_usable_label(val):
        return ''
    v = val.strip()
    if lang in ('zh', 'ja'):
        if len(v) >= 2 and v[-1] in _CJK_CLAN_WRAPPER_SUFFIXES:
            v = v[:-1].strip()
    else:
        v = _EN_CLAN_WRAPPER_RE.sub('', v).strip()
    return v if _is_usable_label(v) else ''


def _clean_prefix(raw_prefix: str | None, loc_map: dict, lang: str) -> str:
    if not raw_prefix:
        return ''
    tbl = loc_map.get(lang) or {}
    val = tbl.get(raw_prefix)
    if val is None and lang not in ('zh', 'ja', 'ko'):
        val = (loc_map.get('en') or {}).get(raw_prefix)
    if not val:
        return ''
    expanded = game_loc.expand(loc_map, val, lang)
    expanded = re.sub(r'\barticleblank_\w+\b', '', expanded, flags=re.I)
    if '$' in expanded or '[' in expanded:
        return ''
    if lang == 'zh':
        expanded = re.sub(r'\s+', '', expanded).strip('·')
        return f'{expanded}·' if expanded else ''
    if lang == 'ja':
        expanded = re.sub(r'\s+', '', expanded).strip('・')
        if not expanded:
            return ''
        return expanded if expanded.endswith(('＝', '=')) else f'{expanded}・'
    s = expanded.strip()
    if not s:
        return ''
    if s.endswith(("'", '’', '-', '=')):
        return s
    return s + ' '


def _parse_top_blocks(folder: Path, fields: tuple[str, ...]) -> dict[str, dict[str, str]]:
    """Fast parser for top-level Clausewitz blocks extracting selected scalar fields."""
    out: dict[str, dict[str, str]] = {}
    if not folder.is_dir():
        return out
    field_res = {f: re.compile(rf'(?m)^\s*{f}\s*=\s*"?([^"\s#{{}}]+)"?') for f in fields}
    for path in sorted(folder.rglob('*.txt')):
        txt = path.read_text(encoding='utf-8-sig', errors='replace')
        for m in re.finditer(r'(?m)^([A-Za-z0-9_.-]+)\s*=\s*\{', txt):
            ident = m.group(1)
            depth = 0
            i = m.end() - 1
            n = len(txt)
            while i < n:
                ch = txt[i]
                if ch == '#':
                    nl = txt.find('\n', i)
                    i = n if nl == -1 else nl + 1
                    continue
                if ch == '{':
                    depth += 1
                elif ch == '}':
                    depth -= 1
                    if depth == 0:
                        break
                i += 1
            body = txt[m.end():i]
            rec: dict[str, str] = {}
            for f, rx in field_res.items():
                fm = rx.search(body)
                if fm:
                    rec[f] = fm.group(1)
            if rec:
                out[ident] = rec
    return out


def load_ck3_name_metadata(game_dir: str | Path) -> dict:
    """Load vanilla CK3 character name keys, dynasty/house loc+prefix+culture, and culture metadata."""
    gd = Path(game_dir)
    if not gd.is_dir():
        return {'char_name': {}, 'dynasty': {}, 'house': {}, 'dynasty_name_first': set()}

    char_blocks = _parse_top_blocks(gd / 'history/characters', ('name',))
    char_name = {k: v['name'] for k, v in char_blocks.items() if 'name' in v}
    dyn_blocks = _parse_top_blocks(gd / 'common/dynasties', ('name', 'prefix', 'culture'))
    house_blocks = _parse_top_blocks(gd / 'common/dynasty_houses', ('name', 'prefix', 'dynasty'))

    nl_first: set[str] = set()
    nl_dir = gd / 'common/culture/name_lists'
    if nl_dir.is_dir():
        for p in sorted(nl_dir.rglob('*.txt')):
            txt = p.read_text(encoding='utf-8-sig', errors='replace')
            for m in re.finditer(r'(?m)^(name_list_[A-Za-z0-9_]+)\s*=\s*\{', txt):
                end = txt.find('\nname_list_', m.end())
                chunk = txt[m.end():end if end != -1 else len(txt)]
                if re.search(r'^\s*dynasty_name_first\s*=\s*yes', chunk, re.M):
                    nl_first.add(m.group(1))

    cult_blocks = _parse_top_blocks(gd / 'common/culture/cultures', ('name_list',))
    dnf_cultures = {c for c, v in cult_blocks.items() if v.get('name_list') in nl_first}

    return {
        'char_name': char_name,
        'dynasty': dyn_blocks,
        'house': house_blocks,
        'dynasty_name_first': dnf_cultures,
    }


def _decode_hex_cjk(name_key: str) -> tuple[str | None, str | None]:
    m = _HEX_NAME_RE.fullmatch(name_key or '')
    if not m:
        return None, None
    return m.group(1), ''.join(chr(int(h, 16)) for h in m.group(2).split('_')[1:])


def _is_duplicate_given_surname(given: str, surname: str, lang: str, surname_first: bool) -> bool:
    if not given or not surname:
        return True
    if surname_first:
        if lang in ('zh', 'ja', 'ko'):
            if given.startswith(surname) and len(given) > len(surname):
                return True
            if given == surname and len(surname) >= 2:
                return True
            return False
        fg, fs = _fold_latin(given), _fold_latin(surname)
        if not fs:
            return True
        return fg == fs or fg.startswith(fs + ' ')

    # Given-first (European, MENA, Steppe, etc.)
    if lang in ('zh', 'ja'):
        if given == surname:
            return True
        if len(surname) >= 2 and (surname in given or given in surname):
            return True
        return False

    fg, fs = _fold_latin(given), _fold_latin(surname)
    if not fg or not fs:
        return True
    if fg == fs:
        return True
    if re.search(rf'(?<!\w){re.escape(fs)}(?!\w)', fg):
        return True
    g_tokens = fg.split()
    s_tokens = fs.split()
    if len(g_tokens) == 1 and len(s_tokens) == 1:
        g0 = g_tokens[0].replace('j', 'i')
        s0 = s_tokens[0].replace('j', 'i')
        if g0 == s0:
            return True
        if len(g0) >= 4 and s0.startswith(g0) and s0[len(g0):] in _DYN_STEM_SUFFIXES:
            return True
        if len(s0) >= 4 and g0.startswith(s0) and g0[len(s0):] in _DYN_STEM_SUFFIXES:
            return True
        if len(g0) >= 4 and len(s0) >= 4:
            common = os.path.commonprefix([g0, s0])
            if len(common) >= max(len(g0) - 2, 4) and (
                s0[len(common):] in _DYN_STEM_SUFFIXES or g0[len(common):] in _DYN_STEM_SUFFIXES
            ):
                return True
    return False


def _select_family_source(culture_id: str, dyn_culture: str, dyn: dict, house: dict) -> tuple[str | None, dict | None]:
    """Choose whether to use house or dynasty for a character's surname."""
    has_house = bool(house and house.get('id'))
    has_dyn = bool(dyn and dyn.get('id'))
    if not has_house and not has_dyn:
        return None, None
    if culture_id in HAN_SPHERE_IGNORE_HOUSE_CULTURES or dyn_culture in HAN_SPHERE_IGNORE_HOUSE_CULTURES:
        return ('dynasty', dyn) if has_dyn else (None, None)
    if culture_id in JAPANESE_CULTURES or dyn_culture in JAPANESE_CULTURES:
        if has_house:
            h_en = (house.get('en') or '').strip()
            h_zh = (house.get('zh') or '').strip()
            if _JP_BRANCH_EN_RE.search(h_en) or (h_zh and h_zh[-1] in _JP_BRANCH_CJK_SUFFIXES):
                return ('dynasty', dyn) if has_dyn else (None, None)
            return 'house', house
        return ('dynasty', dyn) if has_dyn else (None, None)
    if has_house:
        return 'house', house
    return 'dynasty', dyn


def format_ck3_character_names(
    eid: str,
    ent: dict,
    en_fb: str,
    zh_fb: str,
    loc_map: dict,
    langs: list[str],
    meta: dict,
) -> dict[str, str]:
    """Return {lang_code: full_display_name} for a CK3 character across all CK3 languages."""
    facts = (ent or {}).get('facts') or {}
    clean_en_fb = game_loc.expand(loc_map, en_fb, 'en').strip()
    clean_zh_fb = game_loc.expand(loc_map, zh_fb, 'zh').strip()

    # 1. Curated full names from extra_characters.json (marked by facts.given_name):
    #    preserve exact curated EN/ZH without double-prepending surnames.
    if facts.get('given_name'):
        return {code: (clean_zh_fb if code == 'zh' else clean_en_fb) for code in langs}

    culture_id = ((facts.get('culture') or {}).get('id') or '').casefold()

    # 2. Tibetan traditional multi-word royal/noble names (e.g. Songtsen Gampo / 松赞干布, Tongtsen Yulsung / 禄东赞)
    if culture_id == 'bodpa' and (' ' in clean_en_fb or len(clean_zh_fb) >= 3):
        return {code: (clean_zh_fb if code == 'zh' else clean_en_fb) for code in langs}

    dyn = facts.get('dynasty') or {}
    house = facts.get('house') or {}
    dyn_id = dyn.get('id')
    dyn_culture = ((meta.get('dynasty') or {}).get(dyn_id or '', {}).get('culture') or '').casefold()
    fam_kind, fam_ref = _select_family_source(culture_id, dyn_culture, dyn, house)

    name_key = (meta.get('char_name') or {}).get(eid)
    hex_en, hex_cjk = _decode_hex_cjk(name_key) if name_key else (None, None)

    fam_id = fam_ref.get('id') if fam_ref else None
    fam_info = (meta.get(fam_kind or '') or {}).get(fam_id, {}) if fam_id else {}
    fam_loc_key = fam_info.get('name') or (f'house_{fam_id}' if fam_kind == 'house' and fam_id else None)
    fam_prefix_key = fam_info.get('prefix')

    # Treat as CJK surname-first if character culture OR dynasty culture is CJK surname-first,
    # OR if the character uses a Paradox hex-encoded Hanzi given name (e.g. Sogdian An Lushan / Shi Chaoyi).
    is_cjk_dnf = (
        culture_id in CJK_SURNAME_FIRST_CULTURES
        or dyn_culture in CJK_SURNAME_FIRST_CULTURES
        or bool(hex_cjk)
    )

    out: dict[str, str] = {}
    for code in langs:
        if code == 'en':
            given = clean_en_fb
        elif code == 'zh':
            given = clean_zh_fb
        else:
            resolved_given = game_loc.resolve(loc_map, name_key, code) if name_key else None
            if resolved_given:
                given = resolved_given
            elif code == 'ja' and hex_cjk:
                given = hex_cjk
            else:
                given = clean_en_fb

        if not fam_ref:
            out[code] = given
            continue

        fam_fb = (fam_ref.get('zh') if code == 'zh' else fam_ref.get('en')) or ''
        fam_fb = game_loc.expand(loc_map, fam_fb, code) if fam_fb else ''
        raw_fam = (game_loc.resolve(loc_map, fam_loc_key, code) if fam_loc_key else None) or fam_fb

        surname = _clean_family_label(raw_fam, code)
        if not surname:
            out[code] = given
            continue

        if code == 'ja' and is_cjk_dnf:
            if bool(_CJK_RE.search(given)) != bool(_CJK_RE.search(surname)):
                out[code] = out.get('en') or given
                continue

        if _is_duplicate_given_surname(given, surname, code, is_cjk_dnf):
            out[code] = given
            continue

        if is_cjk_dnf:
            if code == 'zh':
                out[code] = f'{surname}{given}'
            elif code == 'ja':
                # Pure Kanji surname + Kanji given -> no dot (折克行, 伴善男, 藤原頼通);
                # katakana surname or given (ツァイ + ティン, イェルー + ダーシー) -> dot separator.
                if _HANZI_RE.search(surname) and _HANZI_RE.search(given):
                    out[code] = f'{surname}{given}'
                else:
                    out[code] = f'{surname}・{given}'
            elif code == 'ko' and not re.search(r'[A-Za-z]', surname + given):
                out[code] = f'{surname} {given}' if (len(surname) >= 3 or len(given) >= 3) else f'{surname}{given}'
            else:
                out[code] = f'{surname} {given}'
        else:
            px = _clean_prefix(fam_prefix_key, loc_map, code)
            if code == 'zh':
                full = f'{given}·{px}{surname}'
                full = re.sub(r'\s*·\s*', '·', full)
                full = re.sub(r'·{2,}', '·', full).strip('·')
                out[code] = full
            elif code == 'ja':
                full = f'{given}・{px}{surname}'
                full = re.sub(r'\s*・\s*', '・', full)
                full = re.sub(r'・{2,}', '・', full).strip('・')
                out[code] = full
            else:
                full = f'{given} {px}{surname}'
                full = re.sub(r'\s{2,}', ' ', full).strip()
                out[code] = full

    return out

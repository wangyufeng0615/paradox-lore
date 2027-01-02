"""从 _gamefiles 读取 EU5 / CK3 / V3 官方全语种本地化字符串，用于官方词条名和超链接显示名。"""
import glob
import os
import re

import mod_sources
import yaml
from i18n import CODE_TO_PDX, GAME_LANGS, PDX_TO_CODE

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODS = mod_sources.MOD_ROOT
GAMEFILES = os.path.join(MODS, "_gamefiles")

LOC_ROOTS = {
    "eu5": os.path.join(GAMEFILES, "eu5", "main_menu", "localization"),
    "ck3": os.path.join(GAMEFILES, "ck3", "game", "localization"),
    "v3":  os.path.join(GAMEFILES, "v3", "game", "localization"),
}

MOD_FIX_REPOS = {
    "eu5": ("eu5-historical-relationships-fix",),
    "ck3": ("ck3-historical-relationships-fix",),
}

LINE_RE = re.compile(r'^\s+([^\s:#][^:\s]*):\d*\s+"(.*)"\s*$')
# 行尾带注释的写法：key: "值" # 注释（注释里没有引号）
LINE_COMMENT_RE = re.compile(r'^\s+([^\s:#][^:\s]*):\d*\s+"(.*)"\s*#[^"]*$')
REF_RE = re.compile(r"\$([^$\s|]+)(?:\|[^$]*)?\$")
ICON_RE = re.compile(r"@[\w-]+!")
FMT_OPEN_RE = re.compile(r"#[A-Za-z0-9_;:+,.-]+(?:\s+)")
FMT_CLOSE_RE = re.compile(r"#!")
BRACKET_CONCEPT_RE = re.compile(r"\[Concept\(\s*'[^']+'\s*,\s*'([^']+)'\s*\)\|?[A-Za-z]*\]")


def _clean(val):
    val = val.replace('\\"', '"').replace("\\n", "\n")
    val = ICON_RE.sub("", val)
    val = BRACKET_CONCEPT_RE.sub(r"\1", val)
    val = FMT_OPEN_RE.sub("", val)
    val = FMT_CLOSE_RE.sub("", val)
    val = re.sub(r"§[A-Za-z!]", "", val)
    return val.strip()


def load_game(game, langs=None):
    """返回 {lang_code: {key: raw_value}}。"""
    base = LOC_ROOTS.get(game)
    if not base or not os.path.isdir(base):
        return {}
    wanted = langs or GAME_LANGS.get(game, ["en", "zh"])
    out = {}
    for code in wanted:
        pdx = CODE_TO_PDX[code]
        lang_dir = os.path.join(base, pdx)
        if not os.path.isdir(lang_dir):
            out[code] = {}
            continue
        table = {}
        normal, replace = [], []
        for f in sorted(glob.glob(os.path.join(lang_dir, "**", "*.yml"), recursive=True)):
            if "/replace/" in f.replace("\\", "/"):
                replace.append(f)
            else:
                normal.append(f)
        for f in normal + replace:
            try:
                with open(f, encoding="utf-8-sig", errors="replace") as fh:
                    for line in fh:
                        m = LINE_RE.match(line) or LINE_COMMENT_RE.match(line)
                        if m:
                            table[m.group(1)] = m.group(2)
            except OSError:
                continue
        out[code] = table
    _overlay_mod_fix_localizations(game, wanted, out)
    return out


def _overlay_mod_fix_localizations(game, wanted, out):
    """叠加关系修正 Mod 新增王朝/人物的多语本地化（从已发布标签读取，不覆盖原版已有键）。"""
    wanted_set = set(wanted)
    for repo in MOD_FIX_REPOS.get(game, ()):
        try:
            src_dir, _ = mod_sources.source_dir(repo)
        except Exception:
            src_dir = mod_sources.repo_dir(repo)
        fixes_root = os.path.join(src_dir, "data", "fixes")
        if not os.path.isdir(fixes_root):
            continue
        for yf in sorted(glob.glob(os.path.join(fixes_root, "**", "*.yaml"), recursive=True)):
            try:
                with open(yf, encoding="utf-8") as fh:
                    doc = yaml.safe_load(fh)
            except Exception:
                continue
            fixes = doc.get("fixes") if isinstance(doc, dict) else None
            if not isinstance(fixes, list):
                continue
            for fix in fixes:
                if not isinstance(fix, dict):
                    continue
                ch = fix.get("changes") or {}
                loc = ch.get("localization") if isinstance(ch, dict) else None
                if not isinstance(loc, dict) or not loc:
                    continue
                # Format A: flat {pdx_lang: text} (e.g. EU5 dynasty_add / character_add)
                if any(k in PDX_TO_CODE for k in loc):
                    keys = []
                    tt = fix.get("target_type")
                    if tt == "dynasty_add":
                        for k in (ch.get("name"), fix.get("target")):
                            if k and k not in keys:
                                keys.append(str(k))
                    elif ch.get("first_name"):
                        keys.append(str(ch["first_name"]))
                    elif fix.get("target"):
                        keys.append(str(fix["target"]))
                    for pdx_lang, val in loc.items():
                        code = PDX_TO_CODE.get(pdx_lang)
                        if code in wanted_set and isinstance(val, str) and val.strip():
                            tbl = out.setdefault(code, {})
                            for k in keys:
                                tbl.setdefault(k, val.strip())
                else:
                    # Format B: nested {loc_key: {pdx_lang: text}} (e.g. CK3 character_add)
                    for sub_key, lang_map in loc.items():
                        if not isinstance(lang_map, dict):
                            continue
                        for pdx_lang, val in lang_map.items():
                            code = PDX_TO_CODE.get(pdx_lang)
                            if code in wanted_set and isinstance(val, str) and val.strip():
                                out.setdefault(code, {}).setdefault(str(sub_key), val.strip())


def resolve(loc_map, key, lang, depth=5):
    """解析键及其 $ref$ 嵌套引用；不含未展开动态脚本时返回干净字符串。"""
    tbl = loc_map.get(lang)
    if not tbl or key not in tbl:
        return None
    v = tbl[key]
    if depth > 0 and "$" in v:
        def sub(m):
            r = resolve(loc_map, m.group(1), lang, depth - 1)
            return r if r is not None else m.group(0)
        v = REF_RE.sub(sub, v)
    v = _clean(v)
    if not v or "$" in v or "[" in v:
        return None
    return v


HEX_SUFFIX_RE = re.compile(r"_[0-9A-F]{4}$")


def _readable_key(key):
    """本地化里查不到的键还原成可读名（如王朝键 Laval、dynn_Cui_5D14）。"""
    k = re.sub(r"^(dynn|dyn|house|nick)_", "", key)
    k = HEX_SUFFIX_RE.sub("", k).replace("_", " ").strip()
    return k[:1].upper() + k[1:] if k else key


def expand(loc_map, text, lang, names=None, depth=5):
    """展开文本里的 $key$ 引用（游戏本地化常用这种写法引用别的键）。

    依次查当前语言的本地化、调用方给的 names(key, lang)（如地块编号到地块名）、
    英文本地化；都查不到时把键还原成可读名，保证页面上不出现 $key$。
    """
    if not text or "$" not in text:
        return text

    def lookup(key, lg, d):
        raw = (loc_map.get(lg) or {}).get(key)
        if raw is None or not raw.strip():
            return None
        v = _clean(expand(loc_map, raw, lg, names, d - 1)) if d > 0 else _clean(raw)
        return v if v and "$" not in v and "[" not in v else None

    def sub(m):
        key = m.group(1)
        v = lookup(key, lang, depth)
        if v is None and names:
            v = names(key, lang)
        if v is None and lang != "en":
            v = lookup(key, "en", depth)
            if v is None and names:
                v = names(key, "en")
        return v if v else _readable_key(key)

    return REF_RE.sub(sub, text)


def resolve_name(loc_map, keys, lang, fallback=None):
    """按候选键顺序查官方译名，找不到返回 fallback（其中的 $key$ 引用会被展开）。"""
    for k in keys:
        if not k:
            continue
        v = resolve(loc_map, k, lang)
        if v:
            return v
    if not isinstance(fallback, str):
        return fallback
    # 回退名整串就是一个 $key$ 时按目标语言展开；否则回退名本身是中文或英文，
    # 按它自己的语言展开，避免出现“英文前缀 + 法文名”这种混搭
    if REF_RE.fullmatch(fallback.strip()):
        return expand(loc_map, fallback, lang)
    return expand(loc_map, fallback, "zh" if lang == "zh" else "en")

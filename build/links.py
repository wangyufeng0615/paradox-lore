"""从各 Mod 的最新 dist/ 本地化 .yml 读取带游戏内超链接的正文，转换为 Wiki 站内超链接格式 ⟪kind:id|surface⟫。"""
import glob
import os
import re

import game_loc

YML_LINE_RE = re.compile(r'^\s+([^\s:#][^:\s]*):\d*\s+"(.*)"\s*$')

# #TOOLTIP:TYPE,[Func('id')...],X #L surface#!#!
TOOLTIP_RE = re.compile(
    r"#TOOLTIP:([A-Z_]+),\[([A-Za-z_][A-Za-z0-9_]*)\(\s*'([^']+)'\s*\)[^\]]*\],[^#\s]+\s+#L\s+(.*?)#!#!"
)

# [Concept('concept_id','surface')|E] -> surface
CONCEPT_RE = re.compile(r"\[Concept\(\s*'[^']*'\s*,\s*'([^']*)'\s*\)(?:\|[^\]]*)?\]")

# [Func('id')...]
BRACKET_RE = re.compile(
    r"\[([A-Za-z_][A-Za-z0-9_]*)\(\s*'([^']+)'\s*\)([^\]]*)\]"
)

FMT_L_RE = re.compile(r"#[A-Za-z0-9_;:+,.-]+\s+(.*?)#!")
LEAK_RE = re.compile(r"\[(?:Get|Show|Concept|GuiScope|ROOT|Culture|Dynasty|Character|PROVINCE|Localize)|#TOOLTIP:")

EU5_FUNC_TO_KIND = {
    "ShowLocationName": "location",
    "ShowLocationNameWithNoTooltip": "location",
    "GetCountry": "country",
    "ShowCultureName": "culture",
    "ShowCultureGroupName": "culture_group",
    "ShowDynastyName": "dynasty",
    "ShowReligionName": "religion",
    "ShowReligionGroupName": "religion_group",
    "ShowReligiousSchoolName": "religious_school",
    "ShowReligiousAspectName": "religious_aspect",
    "ShowGodName": "god",
    "ShowGodNameWithNoTooltip": "god",
    "ShowLanguageName": "language",
    "ShowLanguageFamilyName": "language_family",
    "GetCharacter": "character",
}

V3_FUNC_TO_KIND = {
    "GetStateRegion": "state",
    "GetStrategicRegion": "region",
    "GetCulture": "culture",
    "GetReligion": "religion",
    "GetGoods": "good",
    "GetBuildingType": "monument",
}


def unescape_yml(val):
    return val.replace("\\n", "\n").replace('\\"', '"').replace("\\'", "'")


def load_yml_dir(root_dir, pdx_lang):
    pattern = os.path.join(root_dir, "**", f"*_l_{pdx_lang}.yml")
    files = sorted(glob.glob(pattern, recursive=True))
    normal, replace = [], []
    for f in files:
        if "/replace/" in f.replace("\\", "/"):
            replace.append(f)
        else:
            normal.append(f)
    out = {}
    for f in normal + replace:
        try:
            with open(f, encoding="utf-8-sig", errors="replace") as fh:
                for line in fh:
                    m = YML_LINE_RE.match(line)
                    if m:
                        out[m.group(1)] = unescape_yml(m.group(2))
        except OSError:
            continue
    return out


def strip_official_prefix(yml_text, plain_text):
    if not yml_text:
        return ""
    if not plain_text:
        return yml_text.strip()
    yp = [p.strip() for p in re.split(r"\n\s*\n", yml_text.strip()) if p.strip()]
    pp = [p.strip() for p in re.split(r"\n\s*\n", plain_text.strip()) if p.strip()]
    if len(yp) > len(pp) and len(pp) > 0:
        yp = yp[-len(pp):]
    return "\n\n".join(yp)


class LinkConverter:
    def __init__(self, game, loc_map, valid_entries, entry_names, extra_maps=None):
        self.game = game
        self.loc_map = loc_map
        self.valid = valid_entries
        self.names = entry_names
        self.extra = extra_maps or {}
        self.stats = {"links": 0, "plain_resolved": 0, "fallbacks": 0}

    def _resolve_target(self, func, tid):
        if self.game == "eu5":
            return EU5_FUNC_TO_KIND.get(func), tid
        if self.game == "ck3":
            if func == "GetTitleByKey":
                return self.extra.get("title_kind", {}).get(tid), tid
            if func == "GetCultureByKey":
                return "culture", tid
            if func == "GetCulturePillar":
                return self.extra.get("pillar_kind", {}).get(tid), tid
            if func == "GetDynastyByID":
                return "dynasty", tid
            if func == "GetDynastyHouseByID":
                mapped = self.extra.get("house_id_by_key", {}).get(tid, tid)
                return "house", mapped
            if func == "GetBuildingType":
                if ("project", tid) in self.valid:
                    return "project", tid
                return None, tid
            return None, tid
        if self.game == "v3":
            k = V3_FUNC_TO_KIND.get(func)
            if k and (k, tid) in self.valid:
                return k, tid
            return None, tid
        return None, tid

    def _surface(self, func, target_kind, tid, lang):
        # 1. 优先用本站词条官方当前语种名
        if target_kind and (target_kind, tid) in self.names:
            nm = self.names[(target_kind, tid)]
            if nm.get(lang):
                return nm[lang]
        # 2. 查官方 _gamefiles 本地化表
        cand = [tid]
        if self.game == "eu5":
            if func == "GetCountry":
                ov = self.extra.get("country_override", {}).get(tid)
                if ov:
                    cand.insert(0, ov)
            elif func == "ShowReligionAdjective":
                cand = [f"{tid}_adj", tid]
        elif self.game == "ck3":
            if func in ("GetDynastyByID", "GetDynastyHouseByID"):
                dyn_loc = self.extra.get("dynasty_loc", {}).get(tid)
                cand = ([dyn_loc] if dyn_loc else []) + [f"dynn_{tid}", tid]
            elif func == "GetCulturePillar":
                cand = [f"{tid}_name", tid]
            elif func == "GetCultureByKey":
                cand = [tid, f"{tid}_name"]
            elif func == "GetBuildingType":
                cand = [f"building_{tid}", tid]
            elif func == "GetFaithByKey":
                cand = [tid, f"{tid}_name"]
        elif self.game == "v3":
            if func == "GetGoods":
                cand = [tid, f"goods_{tid}"]
            elif func == "GetBuildingType":
                cand = [tid, f"{tid}_name"]
        v = game_loc.resolve_name(self.loc_map, cand, lang)
        if v:
            return v
        # 3. 查 extra fallback_names（如 CK3 dynasty/house/title 实体表）
        fb_tbl = self.extra.get("fallback_names", {}).get(tid)
        if fb_tbl:
            if fb_tbl.get(lang):
                return fb_tbl[lang]
            if fb_tbl.get("en"):
                return fb_tbl["en"]
        # 4. 退回英文词条名或英文官方名
        if target_kind and (target_kind, tid) in self.names:
            nm = self.names[(target_kind, tid)]
            if nm.get("en"):
                return nm["en"]
        return game_loc.resolve_name(self.loc_map, cand, "en")

    def convert(self, yml_text, plain_text, self_kind, self_id, lang):
        if not yml_text:
            return plain_text or ""
        text = strip_official_prefix(yml_text, plain_text)
        if "[" not in text and "#TOOLTIP:" not in text:
            return text.strip()

        # 先展开 Concept('k','surface') -> surface
        text = CONCEPT_RE.sub(r"\1", text)
        unresolved = False

        def repl_tooltip(m):
            tt_type, func, tid, surface = m.group(1), m.group(2), m.group(3), m.group(4).strip()
            target_kind, mapped_id = self._resolve_target(func, tid)
            if not target_kind and tt_type == "CHARACTER":
                target_kind, mapped_id = "character", tid
            if target_kind and (target_kind, mapped_id) in self.valid and (target_kind, mapped_id) != (self_kind, self_id):
                self.stats["links"] += 1
                return f"⟪{target_kind}:{mapped_id}|{surface}⟫"
            self.stats["plain_resolved"] += 1
            return surface

        text = TOOLTIP_RE.sub(repl_tooltip, text)

        def repl_bracket(m):
            nonlocal unresolved
            func, tid = m.group(1), m.group(2)
            target_kind, mapped_id = self._resolve_target(func, tid)
            surface = self._surface(func, target_kind, mapped_id if target_kind else tid, lang)
            if not surface:
                unresolved = True
                return m.group(0)
            surface = surface.replace("⟪", "(").replace("⟫", ")").replace("|", "/")
            if target_kind and (target_kind, mapped_id) in self.valid and (target_kind, mapped_id) != (self_kind, self_id):
                self.stats["links"] += 1
                return f"⟪{target_kind}:{mapped_id}|{surface}⟫"
            self.stats["plain_resolved"] += 1
            return surface

        text = BRACKET_RE.sub(repl_bracket, text)
        text = FMT_L_RE.sub(r"\1", text).replace("#!", "")

        if unresolved or LEAK_RE.search(text):
            self.stats["fallbacks"] += 1
            return (plain_text or "").strip()
        return text.strip()

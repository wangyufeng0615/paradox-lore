"""Generate per-game x EN/ZH 1200x630 JPEG Open Graph social share cards.

Outputs:
  - web/public/og/{slug}-{lang}.jpg  (slug in site, eu5, ck3, v3, eu4, fixes, eu5-events, ck3-events; lang in en, zh)
  - web/public/og.jpg                (legacy fallback, identical to og/site-en.jpg)

Run:
  uv run --with pillow --with numpy python build/og_image.py
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1200, 630
S = 2  # 2x supersampling for crisp typography, hairlines, and vector coastlines
SW, SH = W * S, H * S
R_EARTH = 6378137.0

OG_SLUGS = (
    "site",
    "eu5",
    "ck3",
    "v3",
    "eu4",
    "fixes",
    "eu5-events",
    "ck3-events",
)
OG_LANGS = ("en", "zh")

# Card typography and theme specification (zero em-dashes; zero CJK in EN specs)
CARD_SPECS: dict[str, dict[str, Any]] = {
    "site": {
        "style": "light_atlas",
        "bg": (245, 241, 232),
        "bg2": (236, 229, 214),
        "ink": (28, 25, 22),
        "muted": (82, 74, 64),
        "faint": (116, 106, 94),
        "accent": (158, 42, 43),
        "gold": (176, 134, 58),
        "pill_bg": (250, 247, 240, 225),
        "pill_border": (176, 134, 58, 175),
        "pill_text": (132, 34, 36),
        "map_kind": "eu5_1337_light",
        "en": {
            "eyebrow": "PARADOX GRAND STRATEGY ARCHIVE",
            "title": ("H2O's Paradox", "Mod Wiki"),
            "subtitle": "EU5 · CK3 · Victoria 3 · EU4",
            "footer_left": "lore.wangyufeng.org",
            "footer_right": "4 Games · 11 Languages",
        },
        "zh": {
            "eyebrow": "P 社大战略历史资料库",
            "title": ("H2O 的 P 社", "Mod 百科"),
            "subtitle": "欧陆风云 5 · 十字军之王 3 · 维多利亚 3 · 欧陆风云 4",
            "footer_left": "lore.wangyufeng.org",
            "footer_right": "四作合集 · 11 种语言",
        },
    },
    "eu5": {
        "style": "dark_atlas",
        "bg": (16, 29, 46),
        "bg2": (25, 46, 72),
        "ink": (247, 243, 234),
        "muted": (197, 208, 221),
        "faint": (144, 162, 184),
        "accent": (214, 170, 86),
        "gold": (214, 170, 86),
        "pill_bg": (22, 40, 64, 215),
        "pill_border": (214, 170, 86, 175),
        "pill_text": (236, 204, 134),
        "map_kind": "eu5_1337_dark",
        "en": {
            "eyebrow": "EU5 · 1337",
            "title": ("Europa", "Universalis V"),
            "subtitle": "Interactive Map & Historical Lore",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "EU5 · 1337",
            "title": ("欧陆风云 5",),
            "subtitle": "交互地图与全量历史词条",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
    "ck3": {
        "style": "dark_atlas",
        "bg": (40, 17, 23),
        "bg2": (64, 27, 36),
        "ink": (249, 242, 232),
        "muted": (218, 198, 188),
        "faint": (172, 144, 136),
        "accent": (223, 181, 98),
        "gold": (223, 181, 98),
        "pill_bg": (56, 22, 31, 215),
        "pill_border": (223, 181, 98, 175),
        "pill_text": (241, 210, 142),
        "map_kind": "land_ck3",
        "en": {
            "eyebrow": "CK3 · 867 · 1066 · 1178",
            "title": ("Crusader", "Kings III"),
            "subtitle": "Titles, Dynasties & Historical Figures",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "CK3 · 867 · 1066 · 1178",
            "title": ("十字军之王 3",),
            "subtitle": "头衔、王朝与历史人物百科",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
    "v3": {
        "style": "dark_atlas",
        "bg": (20, 36, 38),
        "bg2": (31, 56, 58),
        "ink": (246, 242, 233),
        "muted": (195, 212, 209),
        "faint": (140, 166, 164),
        "accent": (217, 164, 93),
        "gold": (217, 164, 93),
        "pill_bg": (26, 48, 50, 215),
        "pill_border": (217, 164, 93, 175),
        "pill_text": (237, 198, 138),
        "map_kind": "land_v3",
        "en": {
            "eyebrow": "VICTORIA 3 · 1836",
            "title": ("Victoria 3",),
            "subtitle": "States, Nations, Companies & Figures",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "维多利亚 3 · 1836",
            "title": ("维多利亚 3",),
            "subtitle": "地区、国家、公司与历史人物",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
    "eu4": {
        "style": "dark_atlas",
        "bg": (37, 27, 19),
        "bg2": (58, 42, 29),
        "ink": (249, 243, 232),
        "muted": (218, 203, 184),
        "faint": (171, 152, 129),
        "accent": (222, 175, 92),
        "gold": (222, 175, 92),
        "pill_bg": (50, 36, 25, 215),
        "pill_border": (222, 175, 92, 175),
        "pill_text": (240, 204, 134),
        "map_kind": "land_eu4",
        "en": {
            "eyebrow": "EU4 · 1444",
            "title": ("Europa", "Universalis IV"),
            "subtitle": "Provinces & Great Projects",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "EU4 · 1444",
            "title": ("欧陆风云 4",),
            "subtitle": "每省历史与伟大工程介绍",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
    "fixes": {
        "style": "dark_fixes",
        "bg": (19, 31, 26),
        "bg2": (30, 48, 40),
        "ink": (247, 243, 234),
        "muted": (198, 212, 204),
        "faint": (144, 166, 155),
        "accent": (216, 167, 79),
        "gold": (216, 167, 79),
        "pill_bg": (26, 44, 36, 215),
        "pill_border": (216, 167, 79, 175),
        "pill_text": (237, 202, 128),
        "map_kind": "genealogy",
        "en": {
            "eyebrow": "CK3 & EU5 · HISTORICAL FIXES",
            "title": ("Historical", "Relationships Fix"),
            "subtitle": "Before & After Genealogy Corrections",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "CK3 & EU5 · 史实修正",
            "title": ("历史人物", "关系修正"),
            "subtitle": "原版与修正后家谱关系对照",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
    "eu5-events": {
        "style": "dark_gallery",
        "bg": (18, 22, 31),
        "bg2": (29, 36, 50),
        "ink": (248, 244, 236),
        "muted": (200, 208, 220),
        "faint": (148, 160, 178),
        "accent": (221, 180, 99),
        "gold": (221, 180, 99),
        "pill_bg": (25, 32, 46, 215),
        "pill_border": (221, 180, 99, 175),
        "pill_text": (240, 209, 140),
        "map_kind": "eu5_events_plate",
        "art_file": "art_webp/xf_1116_delacroix_liberty.webp",
        "art_crop": (218, 0, 582, 320),
        "en": {
            "eyebrow": "EU5 · ILLUSTRATED EVENTS",
            "title": ("EU5 More", "Historical Events"),
            "subtitle": "Museum Artworks & Historical Chronicles",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "EU5 · 历史事件",
            "title": ("EU5 更多", "历史事件"),
            "subtitle": "馆藏名画与历史背景全览",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
    "ck3-events": {
        "style": "dark_gallery",
        "bg": (34, 16, 22),
        "bg2": (54, 24, 34),
        "ink": (249, 243, 233),
        "muted": (218, 198, 189),
        "faint": (171, 144, 138),
        "accent": (224, 182, 97),
        "gold": (224, 182, 97),
        "pill_bg": (48, 22, 31, 215),
        "pill_border": (224, 182, 97, 175),
        "pill_text": (242, 210, 139),
        "map_kind": "ck3_events_plate",
        "art_file": "art_webp_ck3/ck3_m8_b1066_anglo_norman_embroidery.webp",
        "art_crop": (28, 0, 772, 320),
        "en": {
            "eyebrow": "CK3 · ILLUSTRATED EVENTS",
            "title": ("CK3 More", "Historical Events"),
            "subtitle": "Medieval Artworks & Historical Echoes",
            "footer_left": "H2O's Paradox Mod Wiki",
            "footer_right": "lore.wangyufeng.org",
        },
        "zh": {
            "eyebrow": "CK3 · 历史事件",
            "title": ("CK3 更多", "历史事件"),
            "subtitle": "中世纪名画与历史回响全览",
            "footer_left": "H2O 的 P 社 Mod 百科",
            "footer_right": "lore.wangyufeng.org",
        },
    },
}

FONT_CANDIDATES = {
    "en_serif_bold": [
        ("/System/Library/Fonts/Supplemental/Baskerville.ttc", 1),
        ("/System/Library/Fonts/Palatino.ttc", 2),
        ("/System/Library/Fonts/Supplemental/PTSerif.ttc", 3),
        ("/System/Library/Fonts/Supplemental/Georgia Bold.ttf", 0),
        ("/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf", 0),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 0),
    ],
    "en_serif_reg": [
        ("/System/Library/Fonts/Supplemental/Baskerville.ttc", 4),
        ("/System/Library/Fonts/Palatino.ttc", 0),
        ("/System/Library/Fonts/Supplemental/Georgia.ttf", 0),
        ("/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf", 0),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", 0),
    ],
    "en_sans_bold": [
        ("/System/Library/Fonts/Optima.ttc", 1),
        ("/System/Library/Fonts/HelveticaNeue.ttc", 1),
        ("/System/Library/Fonts/SFNS.ttf", 0),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 0),
    ],
    "en_sans_reg": [
        ("/System/Library/Fonts/Optima.ttc", 0),
        ("/System/Library/Fonts/HelveticaNeue.ttc", 0),
        ("/System/Library/Fonts/SFNS.ttf", 0),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 0),
    ],
    "zh_serif_bold": [
        ("/System/Library/Fonts/Supplemental/Songti.ttc", 1),
        ("/System/Library/Fonts/Supplemental/Songti.ttc", 0),
        ("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", 0),
        ("/System/Library/Fonts/STHeiti Medium.ttc", 1),
    ],
    "zh_sans_med": [
        ("/System/Library/Fonts/STHeiti Medium.ttc", 1),
        ("/System/Library/Fonts/Supplemental/Songti.ttc", 6),
        ("/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc", 0),
    ],
}


def load_font(role: str, size_px: int) -> ImageFont.FreeTypeFont:
    for path, index in FONT_CANDIDATES[role]:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size_px, index=index)
            except Exception:
                continue
    return ImageFont.load_default()


def merc_xy(lon: np.ndarray, lat: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    lat_c = np.clip(lat, -82.0, 82.0)
    x = np.radians(lon) * R_EARTH
    y = np.log(np.tan(np.pi / 4.0 + np.radians(lat_c) / 2.0)) * R_EARTH
    return x, y


def project_ring(ring: list[list[float]], bbox_m: tuple[float, float, float, float], w: int, h: int) -> list[tuple[float, float]]:
    arr = np.asarray(ring, dtype=np.float64)
    if arr.ndim != 2 or len(arr) < 3:
        return []
    mx, my = merc_xy(arr[:, 0], arr[:, 1])
    x0, y0, x1, y1 = bbox_m
    px = (mx - x0) / (x1 - x0) * w
    py = (1.0 - (my - y0) / (y1 - y0)) * h
    if px.max() < -20 or px.min() > w + 20 or py.max() < -20 or py.min() > h + 20:
        return []
    return list(zip(px.tolist(), py.tolist()))


def merc_bbox(lon0: float, lat0: float, lon1: float, lat1: float) -> tuple[float, float, float, float]:
    mx, my = merc_xy(np.array([lon0, lon1]), np.array([lat0, lat1]))
    return (float(mx[0]), float(my[0]), float(mx[1]), float(my[1]))


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def blend_rgb(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(int(round(a[i] * (1.0 - t) + b[i] * t)) for i in range(3))


def make_vertical_gradient(w: int, h: int, top_rgb: tuple[int, int, int], bot_rgb: tuple[int, int, int]) -> Image.Image:
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    a = np.array(top_rgb, dtype=np.float32)[None, None, :]
    b = np.array(bot_rgb, dtype=np.float32)[None, None, :]
    arr = np.clip(a * (1.0 - y) + b * y, 0, 255).astype(np.uint8)
    arr = np.broadcast_to(arr, (h, w, 3)).copy()
    return Image.fromarray(arr, mode="RGB")


def draw_graticule(
    draw: ImageDraw.ImageDraw,
    bbox_m: tuple[float, float, float, float],
    lon_step: int,
    lat_step: int,
    line_rgba: tuple[int, int, int, int],
    w: int = SW,
    h: int = SH,
    width: int = 2,
) -> None:
    x0, y0, x1, y1 = bbox_m
    for lon in range(-180, 181, lon_step):
        mx, _ = merc_xy(np.array([float(lon)]), np.array([0.0]))
        px = (float(mx[0]) - x0) / (x1 - x0) * w
        if 0 <= px <= w:
            draw.line([(px, 0), (px, h)], fill=line_rgba, width=width)
    for lat in range(-60, 81, lat_step):
        _, my = merc_xy(np.array([0.0]), np.array([float(lat)]))
        py = (1.0 - (float(my[0]) - y0) / (y1 - y0)) * h
        if 0 <= py <= h:
            draw.line([(0, py), (w, py)], fill=line_rgba, width=width)


def draw_portolan_rhumbs(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    radius: float,
    color_rgba: tuple[int, int, int, int],
) -> None:
    for i in range(16):
        ang = i * (math.pi / 8.0)
        ex = cx + math.cos(ang) * radius
        ey = cy + math.sin(ang) * radius
        w = 3 if i % 4 == 0 else 2
        draw.line([(cx, cy), (ex, ey)], fill=color_rgba, width=w)
    for r in (44, 72, 118):
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color_rgba, width=2)


class GeoCache:
    """Lazy loader for optional cartography caches so rendering stays fast and reusable."""

    def __init__(self, cache_dir: Path, data_dir: Path):
        self.cache_dir = cache_dir
        self.data_dir = data_dir
        self._land_rings: list[list[list[float]]] | None = None
        self._eu5_cells: dict[str, Any] | None = None
        self._eu5_idx: dict[str, Any] | None = None
        self._eu5_colors: list[str] | None = None

    def land_rings(self) -> list[list[list[float]]]:
        if self._land_rings is not None:
            return self._land_rings
        p = self.cache_dir / "land-10m.geojson"
        rings: list[list[list[float]]] = []
        if p.exists():
            data = json.loads(p.read_text(encoding="utf-8"))
            for feat in data.get("features", []):
                geom = feat.get("geometry") or {}
                gtype = geom.get("type")
                coords = geom.get("coordinates") or []
                if gtype == "Polygon":
                    if coords:
                        rings.append(coords[0])
                elif gtype == "MultiPolygon":
                    for poly in coords:
                        if poly:
                            rings.append(poly[0])
        self._land_rings = rings
        return rings

    def eu5_map_data(self) -> tuple[dict[str, Any] | None, dict[str, Any] | None, list[str] | None]:
        if self._eu5_cells is not None:
            return self._eu5_cells, self._eu5_idx, self._eu5_colors
        cells_p = self.cache_dir / "cells-exact.geojson"
        idx_p = self.data_dir / "index.json"
        col_p = self.data_dir / "colors.json"
        if not col_p.exists():
            col_p = self.cache_dir / "colors.json"
        if cells_p.exists() and idx_p.exists() and col_p.exists():
            self._eu5_cells = json.loads(cells_p.read_text(encoding="utf-8"))
            self._eu5_idx = json.loads(idx_p.read_text(encoding="utf-8"))
            self._eu5_colors = json.loads(col_p.read_text(encoding="utf-8"))
        return self._eu5_cells, self._eu5_idx, self._eu5_colors


def render_eu5_1337_layer(geo: GeoCache, mode: str) -> Image.Image:
    """Render the authentic 1337 political map in light-parchment or dark-imperial palette."""
    cells, idx, raw_colors = geo.eu5_map_data()
    if mode == "light":
        sea_col = (210, 223, 232)
        waste_col = (214, 207, 194)
        unowned_col = (229, 224, 212)
        edge_col = (248, 245, 238)
        bbox = merc_bbox(-40.0, 26.0, 50.0, 61.0)
    else:
        sea_col = (18, 33, 52)
        waste_col = (38, 52, 69)
        unowned_col = (48, 63, 82)
        edge_col = (20, 34, 52)
        bbox = merc_bbox(-40.0, 26.0, 50.0, 61.0)

    canvas = Image.new("RGB", (SW, SH), sea_col)
    draw = ImageDraw.Draw(canvas, "RGBA")

    if cells and idx and raw_colors:
        cats = idx["tables"]["category"]
        locs = idx["locs"]
        palette = []
        for h in raw_colors:
            rgb = hex_to_rgb(h)
            if mode == "light":
                palette.append(blend_rgb(rgb, (242, 237, 226), 0.34))
            else:
                muted = blend_rgb(rgb, (172, 152, 122), 0.24)
                palette.append(blend_rgb(muted, (30, 48, 70), 0.30))

        for feat in cells["features"]:
            loc = locs[feat["properties"]["i"]]
            cat = cats[loc[3]]
            if cat in ("sea", "lake"):
                fill = sea_col
            elif cat in ("impassable_land", "non_ownable_land"):
                fill = waste_col
            elif loc[6] >= 0:
                fill = palette[loc[6]]
            else:
                fill = unowned_col
            g = feat["geometry"]
            polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
            for p in polys:
                pts = project_ring(p[0], bbox, SW, SH)
                if len(pts) >= 3:
                    draw.polygon(pts, fill=fill, outline=edge_col)
    else:
        draw_graticule(draw, bbox, 10, 10, (180, 165, 130, 45))

    grat_col = (120, 108, 88, 34) if mode == "light" else (214, 178, 108, 28)
    draw_graticule(draw, bbox, 15, 15, grat_col)
    return canvas


def render_land_atlas_layer(
    geo: GeoCache,
    bbox_lonlat: tuple[float, float, float, float],
    sea_top: tuple[int, int, int],
    sea_bot: tuple[int, int, int],
    land_fill: tuple[int, int, int],
    coast_stroke: tuple[int, int, int, int],
    grat_rgba: tuple[int, int, int, int],
    rhumb_center: tuple[float, float] | None = None,
    rhumb_rgba: tuple[int, int, int, int] | None = None,
) -> Image.Image:
    bbox_m = merc_bbox(*bbox_lonlat)
    canvas = make_vertical_gradient(SW, SH, sea_top, sea_bot)
    draw = ImageDraw.Draw(canvas, "RGBA")
    draw_graticule(draw, bbox_m, 15, 15, grat_rgba, width=2)
    if rhumb_center and rhumb_rgba:
        draw_portolan_rhumbs(draw, rhumb_center[0] * SW, rhumb_center[1] * SH, SW * 0.65, rhumb_rgba)

    rings = geo.land_rings()
    if rings:
        for ring in rings:
            pts = project_ring(ring, bbox_m, SW, SH)
            if len(pts) >= 3:
                draw.polygon(pts, fill=land_fill)
                draw.line(pts + [pts[0]], fill=coast_stroke, width=3)
    return canvas


def render_genealogy_layer(spec: dict[str, Any], geo: GeoCache) -> Image.Image:
    """Crisp editorial genealogy / before-after archival diagram for Historical Relationships Fix."""
    canvas = make_vertical_gradient(SW, SH, spec["bg"], spec["bg2"])
    bbox_m = merc_bbox(-20.0, 20.0, 118.0, 62.0)
    overlay = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay, "RGBA")
    draw_graticule(od, bbox_m, 15, 15, (216, 178, 102, 18), width=2)
    for ring in geo.land_rings():
        pts = project_ring(ring, bbox_m, SW, SH)
        if len(pts) >= 3:
            od.polygon(pts, fill=(38, 60, 49, 95))
            od.line(pts + [pts[0]], fill=(216, 178, 102, 42), width=2)

    cx = int(SW * 0.755)
    top_y = int(SH * 0.24)
    mid_y = int(SH * 0.50)
    bot_y = int(SH * 0.75)

    for r, a in ((410, 14), (310, 20), (210, 26)):
        od.ellipse((cx - r, mid_y - r, cx + r, mid_y + r), outline=(216, 175, 92, a), width=2)

    def draw_node(x: int, y: int, nw: int, nh: int, fill_c, border_c, accent_bar=None):
        box = (x - nw // 2, y - nh // 2, x + nw // 2, y + nh // 2)
        od.rounded_rectangle(box, radius=14, fill=fill_c, outline=border_c, width=3)
        if accent_bar:
            od.rounded_rectangle((box[0] + 18, box[1] + 22, box[0] + nw - 18, box[1] + 34), radius=6, fill=accent_bar)
            od.rounded_rectangle(
                (box[0] + 18, box[1] + 50, box[0] + int(nw * 0.68), box[1] + 60),
                radius=5,
                fill=(accent_bar[0], accent_bar[1], accent_bar[2], 120),
            )

    left_x = int(SW * 0.625)
    right_x = int(SW * 0.865)
    y_stem = top_y + 78
    for seg in range(0, 140, 24):
        od.line(
            [(cx - 40 - seg * 1.4, y_stem + seg * 1.2), (cx - 40 - (seg + 12) * 1.4, y_stem + (seg + 12) * 1.2)],
            fill=(206, 94, 88, 170),
            width=4,
        )
    mx, my = int((cx + left_x) / 2), int((top_y + mid_y) / 2)
    od.ellipse((mx - 22, my - 22, mx + 22, my + 22), fill=(68, 28, 28, 220), outline=(218, 108, 100, 210), width=3)
    od.line([(mx - 9, my - 9), (mx + 9, my + 9)], fill=(238, 134, 126, 235), width=4)
    od.line([(mx + 9, my - 9), (mx - 9, my + 9)], fill=(238, 134, 126, 235), width=4)

    gold_line = (224, 180, 92, 225)
    od.line([(cx, top_y + 44), (cx, top_y + 110)], fill=gold_line, width=5)
    od.line([(cx, top_y + 110), (right_x, top_y + 110)], fill=gold_line, width=5)
    od.line([(right_x, top_y + 110), (right_x, mid_y - 46)], fill=gold_line, width=5)
    c1_x, c2_x = int(SW * 0.755), int(SW * 0.895)
    od.line([(right_x, mid_y + 46), (right_x, mid_y + 116)], fill=(122, 206, 152, 215), width=5)
    od.line([(c1_x, mid_y + 116), (c2_x, mid_y + 116)], fill=(122, 206, 152, 215), width=5)
    od.line([(c1_x, mid_y + 116), (c1_x, bot_y - 42)], fill=(122, 206, 152, 215), width=5)
    od.line([(c2_x, mid_y + 116), (c2_x, bot_y - 42)], fill=(122, 206, 152, 215), width=5)

    vx, vy = int((cx + right_x) / 2), top_y + 110
    od.ellipse((vx - 24, vy - 24, vx + 24, vy + 24), fill=(26, 68, 46, 240), outline=(132, 214, 160, 235), width=3)
    od.line([(vx - 10, vy + 1), (vx - 2, vy + 9), (vx + 11, vy - 8)], fill=(160, 238, 186, 250), width=5)

    draw_node(cx, top_y, 260, 86, (30, 50, 41, 235), (224, 180, 92, 220), (224, 180, 92, 210))
    draw_node(left_x, mid_y, 230, 82, (48, 28, 30, 210), (194, 98, 92, 175), (206, 114, 108, 165))
    draw_node(right_x, mid_y, 240, 86, (28, 56, 44, 240), (132, 214, 160, 220), (138, 220, 166, 220))
    draw_node(c1_x, bot_y, 200, 78, (25, 46, 38, 235), (216, 175, 92, 195), (216, 175, 92, 190))
    draw_node(c2_x, bot_y, 190, 78, (25, 46, 38, 235), (216, 175, 92, 195), (216, 175, 92, 190))

    return Image.alpha_composite(canvas.convert("RGBA"), overlay).convert("RGB")


def render_gallery_plate_layer(spec: dict[str, Any], geo: GeoCache, cache_dir: Path) -> Image.Image:
    """Museum-framed historical artwork plate over subtle tinted atlas backdrop (zero pillarboxes)."""
    canvas = make_vertical_gradient(SW, SH, spec["bg"], spec["bg2"])
    overlay = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay, "RGBA")

    bbox_m = merc_bbox(-38.0, 24.0, 56.0, 60.0)
    draw_graticule(od, bbox_m, 15, 15, (224, 182, 98, 20), width=2)
    for ring in geo.land_rings():
        pts = project_ring(ring, bbox_m, SW, SH)
        if len(pts) >= 3:
            od.polygon(pts, fill=(spec["bg2"][0] + 12, spec["bg2"][1] + 12, spec["bg2"][2] + 14, 95))
            od.line(pts + [pts[0]], fill=(224, 182, 98, 48), width=2)

    base = Image.alpha_composite(canvas.convert("RGBA"), overlay)

    art_rel = spec.get("art_file", "")
    art_path = cache_dir / art_rel if art_rel else None
    if art_path and art_path.exists():
        art = Image.open(art_path).convert("RGB")
        crop = spec.get("art_crop")
        if crop:
            art = art.crop(crop)

        aw, ah = art.size
        aspect = aw / ah
        if aspect > 1.55:
            pw = 1040
            ph = int(round(pw / aspect))
            px = SW - pw - 104
            py = (SH - ph) // 2 - 48
        else:
            ph = 750
            pw = int(round(ph * aspect))
            px = SW - pw - 118
            py = (SH - ph) // 2 - 44

        art_resized = art.resize((pw, ph), Image.Resampling.LANCZOS)
        art_resized = ImageEnhance.Contrast(art_resized).enhance(1.06)
        art_resized = ImageEnhance.Sharpness(art_resized).enhance(1.08)

        mat = 22
        shadow = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        sd.rounded_rectangle(
            (px - mat + 12, py - mat + 18, px + pw + mat + 12, py + ph + mat + 18),
            radius=12,
            fill=(0, 0, 0, 145),
        )
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=22))
        base = Image.alpha_composite(base, shadow)

        fd = ImageDraw.Draw(base, "RGBA")
        mat_col = (max(8, spec["bg"][0] - 4), max(8, spec["bg"][1] - 4), max(8, spec["bg"][2] - 4), 245)
        fd.rounded_rectangle(
            (px - mat, py - mat, px + pw + mat, py + ph + mat),
            radius=8,
            fill=mat_col,
            outline=(spec["gold"][0], spec["gold"][1], spec["gold"][2], 215),
            width=4,
        )
        fd.rectangle(
            (px - 6, py - 6, px + pw + 6, py + ph + 6),
            outline=(spec["gold"][0], spec["gold"][1], spec["gold"][2], 125),
            width=2,
        )
        base.paste(art_resized, (px, py))
        fd.rectangle((px, py, px + pw - 1, py + ph - 1), outline=(255, 240, 200, 75), width=2)

    return base.convert("RGB")


def apply_left_scrim(img: Image.Image, bg_rgb: tuple[int, int, int], style: str) -> Image.Image:
    """Smooth left-to-right editorial gradient veil so typography is razor-readable while artwork breathes."""
    x = np.linspace(0.0, 1.0, SW, dtype=np.float32)
    if style == "light_atlas":
        alpha = np.clip((0.76 - x) / 0.34, 0.0, 1.0)
        alpha = (alpha ** 1.45) * 0.94 + 0.04
    elif style == "dark_gallery":
        alpha = np.clip((0.58 - x) / 0.22, 0.0, 1.0)
        alpha = (alpha ** 1.35) * 0.90 + 0.04
    elif style == "dark_fixes":
        alpha = np.clip((0.62 - x) / 0.24, 0.0, 1.0)
        alpha = (alpha ** 1.35) * 0.92 + 0.05
    else:
        alpha = np.clip((0.80 - x) / 0.42, 0.0, 1.0)
        alpha = (alpha ** 1.5) * 0.93 + 0.08

    y = np.linspace(0.0, 1.0, SH, dtype=np.float32)[:, None]
    bot_v = np.clip((y - 0.78) / 0.14, 0.0, 1.0) * (0.86 if style != "light_atlas" else 0.92)

    a2d = np.maximum(alpha[None, :], bot_v)
    a2d = np.clip(a2d, 0.0, 0.97)[:, :, None]

    src = np.asarray(img.convert("RGB"), dtype=np.float32)
    bg = np.array(bg_rgb, dtype=np.float32)[None, None, :]
    out = np.clip(src * (1.0 - a2d) + bg * a2d, 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode="RGB")


def draw_editorial_frame(draw: ImageDraw.ImageDraw, spec: dict[str, Any]) -> None:
    """Folio double-hairline frame with subtle corner accents."""
    g = spec["gold"]
    is_light = spec["style"] == "light_atlas"
    outer_a = 115 if is_light else 95
    inner_a = 55 if is_light else 45
    pad = 44
    draw.rectangle((pad, pad, SW - pad, SH - pad), outline=(g[0], g[1], g[2], outer_a), width=3)
    draw.rectangle((pad + 12, pad + 12, SW - pad - 12, SH - pad - 12), outline=(g[0], g[1], g[2], inner_a), width=2)

    cs = 12
    for cx, cy in ((pad, pad), (SW - pad - cs, pad), (pad, SH - pad - cs), (SW - pad - cs, SH - pad - cs)):
        draw.rectangle((cx, cy, cx + cs, cy + cs), fill=(g[0], g[1], g[2], outer_a))


def fit_font_for_lines(
    draw: ImageDraw.ImageDraw,
    lines: tuple[str, ...],
    role: str,
    start_size: int,
    max_width: int,
    min_size: int = 80,
) -> ImageFont.FreeTypeFont:
    size = start_size
    while size >= min_size:
        font = load_font(role, size)
        widest = 0
        for ln in lines:
            bb = draw.textbbox((0, 0), ln, font=font)
            widest = max(widest, bb[2] - bb[0])
        if widest <= max_width:
            return font
        size -= 4
    return load_font(role, min_size)


def draw_tracked_text(
    draw: ImageDraw.ImageDraw,
    xy: tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, ...],
    tracking: float = 0.0,
) -> float:
    if tracking <= 0.0:
        draw.text(xy, text, font=font, fill=fill)
        bb = draw.textbbox(xy, text, font=font)
        return float(bb[2] - bb[0])
    x, y = xy
    start_x = x
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        adv = draw.textlength(ch, font=font)
        x += adv + tracking
    return x - start_x - tracking


def render_card(slug: str, lang: str, geo: GeoCache, cache_dir: Path) -> Image.Image:
    spec = CARD_SPECS[slug]
    copy = spec[lang]
    map_kind = spec["map_kind"]

    if map_kind == "eu5_1337_light":
        bg_layer = render_eu5_1337_layer(geo, "light")
    elif map_kind == "eu5_1337_dark":
        bg_layer = render_eu5_1337_layer(geo, "dark")
    elif map_kind == "land_ck3":
        bg_layer = render_land_atlas_layer(
            geo,
            bbox_lonlat=(-36.0, 22.0, 62.0, 60.0),
            sea_top=(36, 15, 21),
            sea_bot=(52, 22, 30),
            land_fill=(88, 38, 49),
            coast_stroke=(227, 185, 102, 195),
            grat_rgba=(223, 181, 98, 30),
        )
    elif map_kind == "land_v3":
        bg_layer = render_land_atlas_layer(
            geo,
            bbox_lonlat=(-82.0, -34.0, 148.0, 62.0),
            sea_top=(18, 33, 35),
            sea_bot=(26, 47, 50),
            land_fill=(47, 78, 79),
            coast_stroke=(220, 168, 96, 190),
            grat_rgba=(217, 164, 93, 30),
            rhumb_center=(0.76, 0.46),
            rhumb_rgba=(217, 164, 93, 26),
        )
    elif map_kind == "land_eu4":
        bg_layer = render_land_atlas_layer(
            geo,
            bbox_lonlat=(-72.0, -10.0, 68.0, 60.0),
            sea_top=(34, 24, 17),
            sea_bot=(49, 36, 25),
            land_fill=(84, 61, 42),
            coast_stroke=(226, 179, 96, 190),
            grat_rgba=(222, 175, 92, 30),
            rhumb_center=(0.69, 0.44),
            rhumb_rgba=(222, 175, 92, 38),
        )
    elif map_kind == "genealogy":
        bg_layer = render_genealogy_layer(spec, geo)
    elif map_kind in ("eu5_events_plate", "ck3_events_plate"):
        bg_layer = render_gallery_plate_layer(spec, geo, cache_dir)
    else:
        bg_layer = make_vertical_gradient(SW, SH, spec["bg"], spec["bg2"])

    base = apply_left_scrim(bg_layer, spec["bg"], spec["style"]).convert("RGBA")
    draw = ImageDraw.Draw(base, "RGBA")
    draw_editorial_frame(draw, spec)

    is_zh = lang == "zh"
    is_gallery = spec["style"] in ("dark_gallery", "dark_fixes")
    left_x = 136
    max_text_w = 1020 if is_gallery else 1320

    # 1. Eyebrow pill
    eyebrow = copy["eyebrow"]
    eyebrow_font = load_font("zh_sans_med" if is_zh else "en_sans_bold", 36 if is_zh else 32)
    tracking = 1.6 if is_zh else 4.2
    eb_w = sum(draw.textlength(ch, font=eyebrow_font) for ch in eyebrow) + tracking * max(0, len(eyebrow) - 1)
    eb_bb = draw.textbbox((0, 0), eyebrow, font=eyebrow_font)
    eb_h = eb_bb[3] - eb_bb[1]
    px_pad, py_pad = 32, 17
    pill_y = 144
    pill_box = (left_x, pill_y, left_x + eb_w + px_pad * 2, pill_y + eb_h + py_pad * 2)
    draw.rounded_rectangle(pill_box, radius=10, fill=spec["pill_bg"], outline=spec["pill_border"], width=3)
    draw_tracked_text(
        draw,
        (left_x + px_pad, pill_y + py_pad - eb_bb[1]),
        eyebrow,
        eyebrow_font,
        spec["pill_text"],
        tracking=tracking,
    )

    # 2. Hero Title (large editorial serif, measured to prevent clipping)
    title_lines = copy["title"]
    title_role = "zh_serif_bold" if is_zh else "en_serif_bold"
    base_title_sz = (186 if len(title_lines) == 1 else 156) if is_zh else (182 if len(title_lines) == 1 else 152)
    if is_gallery and len(title_lines) > 1:
        base_title_sz = 140 if is_zh else 130
    title_font = fit_font_for_lines(draw, title_lines, title_role, base_title_sz, max_text_w, min_size=92)

    cur_y = pill_box[3] + (60 if len(title_lines) == 2 else 92)
    line_gap = 22 if is_zh else 18
    for ln in title_lines:
        bb = draw.textbbox((0, 0), ln, font=title_font)
        lh = bb[3] - bb[1]
        if spec["style"] != "light_atlas":
            draw.text((left_x + 3, cur_y - bb[1] + 4), ln, font=title_font, fill=(0, 0, 0, 110))
        draw.text((left_x, cur_y - bb[1]), ln, font=title_font, fill=spec["ink"])
        cur_y += lh + line_gap

    # 3. Crisp accent bar + single-line subtitle
    rule_y = cur_y + 28
    draw.rounded_rectangle((left_x, rule_y, left_x + 132, rule_y + 7), radius=3, fill=spec["accent"])

    sub_text = copy["subtitle"]
    sub_role = "zh_sans_med" if is_zh else "en_serif_reg"
    sub_start = 52 if is_zh else 58
    sub_max_w = max_text_w + (20 if is_gallery else 200)
    sub_font = fit_font_for_lines(draw, (sub_text,), sub_role, sub_start, sub_max_w, min_size=36)
    sub_bb = draw.textbbox((0, 0), sub_text, font=sub_font)
    sub_y = rule_y + 38
    draw.text((left_x, sub_y - sub_bb[1]), sub_text, font=sub_font, fill=spec["muted"])

    # 4. Crisp bottom footer anchor inside frame
    foot_rule_y = SH - 186
    rule_col = (spec["gold"][0], spec["gold"][1], spec["gold"][2], 105 if spec["style"] == "light_atlas" else 95)
    draw.line([(left_x, foot_rule_y), (SW - left_x, foot_rule_y)], fill=rule_col, width=2)

    foot_y = foot_rule_y + 34
    fl_font = load_font("zh_sans_med" if is_zh and any(ord(c) > 127 for c in copy["footer_left"]) else "en_sans_bold", 38)
    fr_font = load_font("zh_sans_med" if is_zh and any(ord(c) > 127 for c in copy["footer_right"]) else "en_sans_bold", 36)

    fl_bb = draw.textbbox((0, 0), copy["footer_left"], font=fl_font)
    draw.text((left_x, foot_y - fl_bb[1]), copy["footer_left"], font=fl_font, fill=spec["ink"])

    fr_bb = draw.textbbox((0, 0), copy["footer_right"], font=fr_font)
    fr_w = fr_bb[2] - fr_bb[0]
    draw.text((SW - left_x - fr_w, foot_y - fr_bb[1]), copy["footer_right"], font=fr_font, fill=spec["muted"])

    return base.convert("RGB").resize((W, H), Image.Resampling.LANCZOS)


def generate_all(
    out_dir: Path | None = None,
    cache_dir: Path | None = None,
    data_dir: Path | None = None,
) -> list[Path]:
    pub_dir = Path(out_dir) if out_dir else ROOT / "web" / "public"
    og_dir = pub_dir / "og"
    og_dir.mkdir(parents=True, exist_ok=True)
    c_dir = Path(cache_dir) if cache_dir else ROOT / "build" / "cache"
    d_dir = Path(data_dir) if data_dir else ROOT / "web" / "public" / "data"

    geo = GeoCache(c_dir, d_dir)
    written: list[Path] = []
    for slug in OG_SLUGS:
        for lang in OG_LANGS:
            img = render_card(slug, lang, geo, c_dir)
            dest = og_dir / f"{slug}-{lang}.jpg"
            img.save(dest, format="JPEG", quality=89, optimize=True, progressive=True, subsampling=0)
            written.append(dest)

    # Keep legacy /og.jpg working (universal EN site card so global crawlers never see wrong-language text)
    legacy = pub_dir / "og.jpg"
    shutil.copyfile(og_dir / "site-en.jpg", legacy)
    written.append(legacy)
    return written


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate per-game EN/ZH 1200x630 JPEG OG cards.")
    parser.add_argument("--out-dir", type=Path, default=ROOT / "web" / "public", help="Public directory root (writes og/*.jpg and og.jpg)")
    parser.add_argument("--cache-dir", type=Path, default=ROOT / "build" / "cache", help="Build cache directory (geojson + art_webp)")
    parser.add_argument("--data-dir", type=Path, default=ROOT / "web" / "public" / "data", help="Built data directory (index.json + colors.json)")
    args = parser.parse_args()
    written = generate_all(args.out_dir, args.cache_dir, args.data_dir)
    for p in written:
        print(f"wrote {p.relative_to(args.out_dir)} ({p.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

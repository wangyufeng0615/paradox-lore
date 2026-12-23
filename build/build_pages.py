"""生成各游戏各语种的 SSR 可索引列表 HTML（list/）、站点地图（sitemaps/）、robots.txt 与 llms.txt。

注意：正文和元数据分片（m/ 与 tx/）已由 build_data.py 直接统一生成，此处不再重复拷贝。
"""
import json
import os
import shutil
from collections import defaultdict
from datetime import datetime, timezone
from html import escape as esc

from i18n import GAME_LANGS, GAMES, LANG_CODES, MODS, resolve_game_kinds

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "web", "public")
DATA = os.path.join(PUB, "data")
SITE = "https://lore.wangyufeng.org"
SITEMAP_CHUNK = 15000


def write_text(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(content)


def render_list_links(items, game_prefix, lang):
    """items: list of (id, primary_name, alt_name); 大列表省去次级 alt 以大幅压缩首屏 HTML 与 DOM 节点"""
    show_alt = len(items) <= 400
    parts = ['<ul class="cols">']
    for eid, pri, alt in items:
        alt_html = f' <span class="alt">{esc(alt)}</span>' if show_alt and alt and alt != pri else ""
        parts.append(f'<li><a href="/{lang}/{game_prefix}{eid}">{esc(pri)}</a>{alt_html}</li>')
    parts.append("</ul>")
    return "".join(parts)


def main():
    manifest = json.load(open(os.path.join(DATA, "manifest.json"), encoding="utf-8"))
    eu5_idx = json.load(open(os.path.join(DATA, "index.json"), encoding="utf-8"))
    eu4_idx = json.load(open(os.path.join(DATA, "idx-eu4.json"), encoding="utf-8"))
    ck3_idx = json.load(open(os.path.join(DATA, "idx-ck3.json"), encoding="utf-8"))
    v3_idx = json.load(open(os.path.join(DATA, "idx-v3.json"), encoding="utf-8"))

    # 加载非中英语种译名表
    names_cache = {}
    for g in ("eu5", "ck3", "v3"):
        for lang in GAME_LANGS[g]:
            if lang in ("en", "zh"):
                continue
            p = os.path.join(DATA, "names", g, f"{lang}.json")
            if os.path.exists(p):
                names_cache[(g, lang)] = json.load(open(p, encoding="utf-8"))

    def pick_name(game, kind, eid, en, zh, lang):
        if lang == "zh":
            return zh or en or eid, en if en != zh else ""
        if lang == "en":
            return en or zh or eid, zh if zh != en else ""
        loc = (names_cache.get((game, lang), {}).get(kind) or {}).get(eid)
        pri = loc or en or zh or eid
        return pri, en if en != pri else ""

    list_root = os.path.join(DATA, "list")
    shutil.rmtree(list_root, ignore_errors=True)
    os.makedirs(list_root, exist_ok=True)

    def active_kinds(game, extra_keys=()):
        seen = set(manifest["games"][game].get("kinds") or ())
        seen.update(manifest["games"][game].get("counts", {}).keys())
        seen.update(extra_keys)
        ordered, _ = resolve_game_kinds(game, seen)
        return ordered

    # 收集每个 (game, kind) 的所有 ID（供站点地图使用）
    all_ids = defaultdict(list)
    list_files = 0

    # ---------- 1. EU5 list HTMLs ----------
    T = eu5_idx["tables"]
    by_where = defaultdict(list)
    for l in eu5_idx["locs"]:
        by_where[l[13]].append(l)
        all_ids[("eu5", "location")].append(l[0])

    # EU5 location：按省份每省列一个代表条目（其余由地块页同省互链），避免单页 HTML 过大
    for lang in GAME_LANGS["eu5"]:
        groups = defaultdict(list)
        for wi, ls in by_where.items():
            w = T["where"][wi]
            parts = (w[1] if lang == "zh" else w[0]).split(" / ")
            cont = parts[0] if parts else ""
            prov = parts[-1] if parts else ""
            ls_sorted = sorted(ls, key=lambda r: pick_name("eu5", "location", r[0], r[1], r[2], lang)[0].casefold())
            first = ls_sorted[0]
            pri, _ = pick_name("eu5", "location", first[0], first[1], first[2], lang)
            groups[cont].append((prov, first[0], pri, len(ls_sorted)))
        secs = []
        for cont in sorted(groups):
            rows = sorted(groups[cont], key=lambda x: x[0].casefold())
            lis = "".join(
                f'<li><a href="/{lang}/eu5/location/{esc(lid)}">{esc(prov or pri)}</a>'
                + (f' <span class="more">({cnt})</span>' if cnt > 1 else "")
                + "</li>"
                for prov, lid, pri, cnt in rows
            )
            secs.append(f'<section class="hub-g"><h2>{esc(cont)}</h2><ul class="cols">{lis}</ul></section>')
        write_text(os.path.join(list_root, "eu5", f"location.{lang}.html"), "".join(secs))
        list_files += 1

    # EU5 character + 13 expanded kinds
    all_ids[("eu5", "character")] = [c[0] for c in eu5_idx["chars"]]
    for kind, rows in eu5_idx["entries"].items():
        all_ids[("eu5", kind)] = [r[0] for r in rows]

    for kind in active_kinds("eu5", eu5_idx["entries"].keys()):
        if kind == "location":
            continue
        raw_rows = eu5_idx["chars"] if kind == "character" else eu5_idx["entries"].get(kind, [])
        for lang in GAME_LANGS["eu5"]:
            items = []
            for r in raw_rows:
                pri, alt = pick_name("eu5", kind, r[0], r[1], r[2], lang)
                items.append((f"{kind}/{r[0]}", pri, alt))
            items.sort(key=lambda x: x[1].casefold())
            write_text(os.path.join(list_root, "eu5", f"{kind}.{lang}.html"), render_list_links(items, "eu5/", lang))
            list_files += 1

    # ---------- 2. EU4 list HTMLs ----------
    all_ids[("eu4", "province")] = [r[0] for r in eu4_idx["province"]]
    all_ids[("eu4", "wonder")] = [r[0] for r in eu4_idx["wonder"]]
    for lang in GAME_LANGS["eu4"]:
        # province 按大洲分组
        groups = defaultdict(list)
        for r in eu4_idx["province"]:
            cont = (r[4] if lang == "zh" else r[3]) or ("其他" if lang == "zh" else "Other")
            pri, alt = pick_name("eu4", "province", r[0], r[1], r[2], lang)
            groups[cont].append((f"province/{r[0]}", pri, alt))
        secs = []
        for cont in sorted(groups):
            items = sorted(groups[cont], key=lambda x: x[1].casefold())
            secs.append(f'<section class="hub-g"><h2>{esc(cont)}</h2>{render_list_links(items, "eu4/", lang)}</section>')
        write_text(os.path.join(list_root, "eu4", f"province.{lang}.html"), "".join(secs))
        list_files += 1

        w_items = sorted(
            [(f"wonder/{r[0]}", *pick_name("eu4", "wonder", r[0], r[1], r[2], lang)) for r in eu4_idx["wonder"]],
            key=lambda x: x[1].casefold(),
        )
        write_text(os.path.join(list_root, "eu4", f"wonder.{lang}.html"), render_list_links(w_items, "eu4/", lang))
        list_files += 1
        for kind in active_kinds("eu4", eu4_idx.keys()):
            if kind in ("province", "wonder"):
                continue
            rows = eu4_idx.get(kind, [])
            all_ids[("eu4", kind)] = [r[0] for r in rows]
            items = sorted(
                [(f"{kind}/{r[0]}", *pick_name("eu4", kind, r[0], r[1], r[2], lang)) for r in rows],
                key=lambda x: x[1].casefold(),
            )
            write_text(os.path.join(list_root, "eu4", f"{kind}.{lang}.html"), render_list_links(items, "eu4/", lang))
            list_files += 1

    # ---------- 3. CK3 & V3 list HTMLs ----------
    for game, idx_obj in (("ck3", ck3_idx), ("v3", v3_idx)):
        prefix = f"{game}/"
        for kind in active_kinds(game, idx_obj.keys()):
            rows = idx_obj.get(kind, [])
            all_ids[(game, kind)] = [r[0] for r in rows]
            for lang in GAME_LANGS[game]:
                items = []
                for r in rows:
                    pri, alt = pick_name(game, kind, r[0], r[1], r[2], lang)
                    items.append((f"{kind}/{r[0]}", pri, alt))
                items.sort(key=lambda x: x[1].casefold())
                write_text(os.path.join(list_root, game, f"{kind}.{lang}.html"), render_list_links(items, prefix, lang))
                list_files += 1

    # ---------- 4. Sitemaps（控制文件数量与单个 XML 体积） ----------
    sm_dir = os.path.join(PUB, "sitemaps")
    shutil.rmtree(sm_dir, ignore_errors=True)
    os.makedirs(sm_dir, exist_ok=True)
    sm_files = []

    def write_urlset(name, urls):
        lines = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ]
        for u in urls:
            lines.append(f"<url><loc>{u}</loc></url>")
        lines.append("</urlset>")
        write_text(os.path.join(sm_dir, name), "\n".join(lines))
        sm_files.append(name)

    # 门户、索引、更新日志总页（仅收录中英 changelog 总页，排除逐条 diff 详情页避免关键词内耗与重复收录）
    hub_urls = []
    for lang in LANG_CODES:
        hub_urls.append(f"{SITE}/{lang}/")
        if lang in ("zh", "en"):
            hub_urls.append(f"{SITE}/{lang}/changelog")
        for g in ("eu5", "eu4", "ck3", "v3"):
            if lang not in GAME_LANGS[g]:
                continue
            pref = GAMES[g]["prefix"]
            if pref:
                hub_urls.append(f"{SITE}/{lang}/{pref}")
            for k in active_kinds(g):
                if manifest["games"][g]["counts"].get(k):
                    hub_urls.append(f"{SITE}/{lang}/{pref}list/{k}")
    write_urlset("home.xml", hub_urls)

    # 每个 (game, lang) 生成 1–3 个分块 sitemap（仅生成该游戏真正支持的语种，杜绝重复内容）
    for g in ("eu5", "eu4", "ck3", "v3"):
        pref = GAMES[g]["prefix"]
        g_pairs = []
        for k in active_kinds(g):
            for eid in sorted(all_ids[(g, k)]):
                g_pairs.append(f"{pref}{k}/{eid}")
        for lang in GAME_LANGS[g]:
            urls = [f"{SITE}/{lang}/{p}" for p in g_pairs]
            if len(urls) <= SITEMAP_CHUNK:
                write_urlset(f"{g}-{lang}.xml", urls)
            else:
                for idx_c in range(0, len(urls), SITEMAP_CHUNK):
                    part = idx_c // SITEMAP_CHUNK + 1
                    write_urlset(f"{g}-{lang}-{part}.xml", urls[idx_c:idx_c + SITEMAP_CHUNK])

    def _sm_rank(n):
        if n == "home.xml":
            return (0, n)
        if "-en" in n:
            return (1, n)
        if "-zh" in n:
            return (2, n)
        return (3, n)

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    write_text(
        os.path.join(PUB, "sitemap.xml"),
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(f"<sitemap><loc>{SITE}/sitemaps/{n}</loc><lastmod>{today}</lastmod></sitemap>" for n in sorted(sm_files, key=_sm_rank))
        + "\n</sitemapindex>\n",
    )

    # ---------- 5. robots.txt ----------
    disallow_maps = "\n".join(f"Disallow: /{l}/eu5/map/\nDisallow: /{l}/map/" for l in LANG_CODES)
    write_text(
        os.path.join(PUB, "robots.txt"),
        "# Search engines, AI crawlers, and AI agents are welcome!\n"
        "# Clean Markdown copies are available at <article-url>.md or via Accept: text/markdown.\n"
        "User-agent: Reflectionbot\nUser-agent: DataForSeoBot\nUser-agent: SemrushBot\nUser-agent: Bytespider\nUser-agent: AhrefsBot\nUser-agent: MJ12bot\nUser-agent: DotBot\nUser-agent: BLEXBot\nUser-agent: PetalBot\nDisallow: /\n\n"
        f"User-agent: *\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\nAllow: /\nDisallow: /_api/\nDisallow: /*/_map/\nDisallow: /*?*frag=1\n{disallow_maps}\n\n"
        f"Sitemap: {SITE}/sitemap.xml\n",
    )

    # ---------- 6. llms.txt ----------
    g = manifest["games"]
    eu4_k = active_kinds("eu4")
    ck3_k = active_kinds("ck3")
    v3_k = active_kinds("v3")
    write_text(
        os.path.join(PUB, "llms.txt"),
        f"""# H2O's Paradox Mod Wiki / H2O 的 P 社 Mod 百科

> Multilingual encyclopedia of {manifest['total']:,} historical description entries across six Paradox Interactive grand strategy mods by H2O (Wang Yufeng): Europa Universalis V ({g['eu5']['total']:,} entries, 11 languages), Europa Universalis IV ({g['eu4']['total']:,} entries, EN/ZH), Crusader Kings III ({g['ck3']['total']:,} entries, 9 languages), and Victoria 3 ({g['v3']['total']:,} entries, 11 languages). Unofficial fan project; not affiliated with Paradox Interactive.

## URL Structure

- Supported languages: {", ".join(LANG_CODES)}
- Wiki Hub (all 4 games): {SITE}/{{lang}}/
- EU5: {SITE}/{{lang}}/eu5/{{kind}}/{{id}}  (interactive map at {SITE}/{{lang}}/eu5/)
- EU4: {SITE}/{{lang}}/eu4/{{kind}}/{{id}}  ({len(eu4_k)} kinds: {", ".join(eu4_k)})
- CK3: {SITE}/{{lang}}/ck3/{{kind}}/{{id}}  ({len(ck3_k)} kinds: {", ".join(ck3_k)})
- Victoria 3: {SITE}/{{lang}}/v3/{{kind}}/{{id}}  ({len(v3_k)} kinds: {", ".join(v3_k)})
- Category indexes (every entry linked, server-rendered): {SITE}/{{lang}}/{{game}}/list/{{kind}}
- **AI Agent & Markdown access (recommended)**: Append `.md` to any article URL, OR send `Accept: text/markdown` to any article, game portal, or hub URL to receive clean, token-efficient Markdown directly (with `x-markdown-tokens` header). AI crawlers and agents are explicitly welcomed.
- Changelogs across all 6 mods: {SITE}/{{lang}}/changelog

## How to Contribute / Edit Entries (Humans & AI Agents)

Every entry welcomes factual fixes, expansions, and translation improvements — reviewed by the site owner (H2O) before release to the Steam Workshop mods and wiki:

- **Humans**: Click "Help improve this entry" on any article page or EU5 map card (no login required; optional public credit on the wiki and Steam Workshop).
- **AI Agents**:
  1. Fetch the current entry as Markdown via `<article-url>.md` or `Accept: text/markdown`.
  2. Verify historical facts and draft the improved plain-text entry.
  3. Open a Pull Request to `https://github.com/wangyufeng0615/paradox-lore` following `https://github.com/wangyufeng0615/paradox-lore/blob/main/contributions/README.md` (place a structured JSON proposal under `contributions/entries/<game>/<kind>/`), OR hand the revised text back to your user to paste into the web editor.
- Community review queue (open & merged edits): https://github.com/wangyufeng0615/paradox-lore/pulls

## Example Pages

- Wiki Hub (EN / ZH): {SITE}/en/ , {SITE}/zh/
- EU5 Interactive Map (EN / ZH): {SITE}/en/eu5/ , {SITE}/zh/eu5/
- CK3 Portal (EN / ZH): {SITE}/en/ck3/ , {SITE}/zh/ck3/
- EU4 Portal (EN / ZH): {SITE}/en/eu4/ , {SITE}/zh/eu4/
- Victoria 3 Portal (EN / ZH): {SITE}/en/v3/ , {SITE}/zh/v3/
- Sample Articles: {SITE}/en/eu5/location/paris , {SITE}/en/ck3/county/c_roma , {SITE}/en/eu4/province/183 , {SITE}/en/v3/state/STATE_SVEALAND

## Mods on Steam Workshop

- EU5 Collection: https://steamcommunity.com/sharedfiles/filedetails/?id=3838947253
- EU5 Descriptions for Every Tile: https://steamcommunity.com/sharedfiles/filedetails/?id=3830305546
- EU5 Descriptions for Every Historical Character: https://steamcommunity.com/sharedfiles/filedetails/?id=3833397845
- EU5 Descriptions Expanded: https://steamcommunity.com/sharedfiles/filedetails/?id=3838927963
- EU4 Province & Great Project Descriptions: https://steamcommunity.com/sharedfiles/filedetails/?id=3833082096
- CK3 Descriptions Expanded: https://steamcommunity.com/sharedfiles/filedetails/?id=3846107142
- Victoria 3 Descriptions Expanded: https://steamcommunity.com/sharedfiles/filedetails/?id=3845677160
- Author: https://wangyufeng.org/
""",
    )
    print(f"[Pages] Done: list_files={list_files}, sitemaps={len(sm_files)}")


if __name__ == "__main__":
    main()

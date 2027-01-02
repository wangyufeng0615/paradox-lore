"""社区贡献：三个模组工坊页「致谢」一节里的玩家反馈，对应到受影响的条目。

文字照抄 2026-11-14 各模组工坊介绍（description.zh-CN.txt / description.en.txt）的致谢段；
条目对应关系按研究工程的提交记录和 tasks/later_cities.tsv 核对。新增致谢时在 CREDITS 里加一条再重跑。
输出 web/public/data/community.json。
"""
import csv
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODS = os.path.dirname(ROOT)
LATER = f"{MODS}/eu5-location-descriptions/tasks/later_cities.tsv"
ANCIENT = f"{MODS}/eu5-location-descriptions/tasks/ancient_cities.tsv"

WORKSHOP = {"zh": "创意工坊", "en": "Workshop"}
REDDIT = {"zh": "Reddit", "en": "Reddit"}
BILIBILI = {"zh": "B 站", "en": "Bilibili"}
GITHUB = {"zh": "GitHub", "en": "GitHub"}


def ancient_city_tiles():
    with open(ANCIENT, encoding="utf-8") as fh:
        return sorted({r["地块id"] for r in csv.DictReader(fh, delimiter="\t") if r["结果"].startswith("已写入")})


ANCIENT_ITEM = {"mod": "location", "version": "1.3.1",
                "zh": "建议写出地块上曾有的古城，方便改名和扮演古代文明",
                "en": "suggested naming the ancient cities that stood on each tile, for renaming and roleplay",
                "entries": "ancient_cities"}


def later_city_tiles():
    with open(LATER, encoding="utf-8") as fh:
        return [r["地块id"] for r in csv.DictReader(fh, delimiter="\t") if r["状态"] == "已写入"]


CREDITS = [
    {"name": "江澤にこ", "url": "https://steamcommunity.com/profiles/76561198086804904", "platform": WORKSHOP, "items": [
        {"mod": "location", "version": "1.0.1",
         "zh": "发现利古里亚海和圣港没有介绍，由此查出漏掉的 62 个地块",
         "en": "noticed the Ligurian Sea and Porto Santo had no description, which uncovered 62 missing locations",
         "entries": [["location", "ligurian_sea_location_1"], ["location", "porto_santo"]]},
    ]},
    {"name": "al-aSak", "url": "https://www.reddit.com/user/al-aSak/", "platform": REDDIT, "items": [
        {"mod": "location", "version": "1.0.3",
         "zh": "指出瓦勒方根的颜料应叫 Wallerfanger blue",
         "en": "the pigment from Wallerfangen is called Wallerfanger blue",
         "entries": [["location", "wallerfangen"]]},
    ]},
    {"name": "提剑远游", "url": "https://space.bilibili.com/1340226306", "platform": BILIBILI, "items": [
        {"mod": "location", "version": "1.0.4",
         "zh": "指出无锡“锡矿采尽而得名”是附会之说",
         "en": "the tin-mine origin of Wuxi's name is a later invention",
         "entries": [["location", "wuxi"]]},
    ]},
    {"name": "渺仟", "url": "https://steamcommunity.com/profiles/76561199184839333", "platform": WORKSHOP, "items": [
        {"mod": "location", "version": "1.0.5",
         "zh": "指出游戏里的武昌是今天的鄂州",
         "en": "the in-game Wuchang is today's Ezhou",
         "entries": [["location", "wuchang"]]},
    ]},
    {"name": "Tricolore Royal", "url": "https://steamcommunity.com/profiles/76561198344948094", "platform": WORKSHOP, "items": [
        {"mod": "location", "version": "1.1.0",
         "zh": "建议注明部族地名的后世城市",
         "en": "suggested naming later cities on tribal-named tiles",
         "entries": "later_cities"},
        {"mod": "location", "version": "1.1.3",
         "zh": "指出阿斯托里亚、塞勒姆、威尔明顿等错漏",
         "en": "found the Astoria, Salem and Wilmington errors",
         "entries": [["location", "chinook"], ["location", "atfalati"], ["location", "minguannan"], ["location", "tappahanna"]]},
        {"mod": "location", "version": "1.2.1",
         "zh": "指出尼亚尼专名太多、传说与历史混写",
         "en": "pointed out that Niani had too many names and mixed legend with history",
         "entries": [["location", "niani"]]},
        {"mod": "character", "version": "1.0.8",
         "zh": "指出纪尧姆三世的长幼、约翰五世的共治表述和其姐姐玛丽亚的生平有误",
         "en": "found errors in the biographies of Guillaume III Roger, John V and his sister Maria",
         "entries": [["character", "fra_guilhem_iii_roger"], ["character", "byz_john_v_palaiologos"], ["character", "bul_irene_palaiologos"]]},
        ANCIENT_ITEM,
    ]},
    {"name": "Apocalypto", "url": "https://steamcommunity.com/id/mcp1992", "platform": WORKSHOP, "items": [ANCIENT_ITEM]},
    # CK3 更多词条描述工坊页致谢段（2026-12-02，1.4.1）；工坊页只写了 @Virgel，没有主页链接
    {"name": "Virgel", "url": None, "platform": WORKSHOP, "items": [
        {"game": "ck3", "mod": "ck3", "version": "1.4.1",
         "zh": "作为当地人热心投稿并扩写沃里克郡历史介绍",
         "en": "local community write-up expanding the County of Warwickshire description",
         "entries": [["county", "c_warwickshire"]]},
    ]},
    {"name": "Schimotzki", "url": "https://github.com/Schimotzki", "platform": GITHUB, "items": [
        {"game": "v3", "mod": "v3", "version": "1.8.2",
         "zh": "校订汉阳铁厂、东洋工业、中国通商银行、高千穗制作所、川崎造船所与瑞记洋行等 6 家东亚历史公司史实与译名",
         "en": "corrected historical facts and naming for 6 East Asian company entries (Hanyang Ironworks, Toyo Kogyo, Imperial Bank of China, Takachiho Seisakusho, Kawasaki Dockyard, and Arnhold, Karberg & Co.)",
         "entries": [
             ["company", "company_Chongqing"],
             ["company", "company_Mazda"],
             ["company", "company_Bank_IBC"],
             ["company", "company_Olympus"],
             ["company", "company_Kawasaki"],
             ["company", "company_Arnhold"],
         ]},
        {"game": "v3", "mod": "v3", "version": "1.9.1",
         "zh": "分三批校订 51 条东亚与欧美历史公司、人物、地域与城市的史实、年代及中文译名（含 PR #3/#4/#5）",
         "en": "corrected historical facts, timelines, anachronisms, and Chinese translations across 51 companies, characters, states, and cities (PRs #3, #4, #5)",
         "entries": [
             ["character", "CHI_guanwen_wanggiya"],
             ["character", "CHI_zizhen_gong"],
             ["character", "JAP_dan_takuma"],
             ["character", "JAP_kodama_gentaro"],
             ["character", "JAP_terauchi_masatake"],
             ["character", "JAP_tokugawa_yoshikatsu"],
             ["company", "company_ASWatson"],
             ["company", "company_BankOfIndochina"],
             ["company", "company_Charoen"],
             ["company", "company_Chohung_Bank"],
             ["company", "company_Churin"],
             ["company", "company_Li"],
             ["company", "company_Xie_Zhi"],
             ["company", "company_Yahata"],
             ["company", "company_BIC"],
             ["company", "company_Bank_of_Brazil"],
             ["company", "company_Bayerische_FlugzeugAG"],
             ["company", "company_BeneAG"],
             ["company", "company_Bosch"],
             ["company", "company_Citroen"],
             ["company", "company_DDB"],
             ["company", "company_ECOMAgroindustrial"],
             ["company", "company_GitaPress"],
             ["company", "company_Kaiserliche_Werften"],
             ["company", "company_Labatt"],
             ["company", "company_Montreal_LHPC"],
             ["company", "company_Pindad"],
             ["company", "company_RIV"],
             ["company", "company_TelecomEgypt"],
             ["company", "company_VFC"],
             ["company", "company_VRailways"],
             ["company", "company_Yanchang"],
             ["company", "company_Zsolnay"],
             ["company", "company_bank_of_Japan"],
             ["character", "usa_general_grant"],
             ["character", "usa_henry_ford"],
             ["company", "company_Izhorskiye_Zavody"],
             ["company", "company_MontBlanc"],
             ["company", "company_Peugeot"],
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
         ]},
    ]},
    {"name": "菅牧典", "url": None, "platform": WORKSHOP, "items": [
        {"game": "ck3", "mod": "ck3", "version": "1.24.0",
         "zh": "提议加入《天国：拯救》联动彩蛋（三个开局的亨利、私生子大队营地及斯卡利茨/科比拉家族）",
         "en": "suggested adding the Kingdom Come: Deliverance crossover easter eggs (Henry across all three start dates, the Band of Bastards camp, and House of Skalitz / House Kobyla)",
         "entries": [
             ["character", "easteregg_henry_of_skalitz"],
             ["character", "easteregg_henry_kobyla"],
             ["character", "easteregg_henry_kobyla_late"],
             ["titular_duchy", "d_laamp_henry_of_skalitz"],
             ["house", "house_of_skalitz"],
             ["house", "house_kobyla_late"],
             ["house", "house_kobyla"],
         ]},
    ]},
]


def main():
    tiles = later_city_tiles()
    ancient = ancient_city_tiles()
    out = []
    for c in CREDITS:
        items = []
        for it in c["items"]:
            it = dict(it)
            if it["entries"] == "later_cities":
                it["entries"] = [["location", t] for t in tiles]
            elif it["entries"] == "ancient_cities":
                it["entries"] = [["location", t] for t in ancient]
            items.append(it)
        out.append({**c, "items": items})
    path = f"{ROOT}/web/public/data/community.json"
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print(path, sum(len(i["entries"]) for c in out for i in c["items"]), "entries")


if __name__ == "__main__":
    main()

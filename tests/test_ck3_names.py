"""Unit tests for CK3 character full-name formatting (build/ck3_names.py) and site outputs."""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'build'))

import ck3_names
from i18n import GAME_LANGS


class Ck3FullNameUnitTests(unittest.TestCase):
    def setUp(self):
        self.langs = GAME_LANGS['ck3']
        self.loc = {
            'en': {
                'dynnp_de': 'de ',
                'dynnp_von': 'von ',
                'dynnp_d_': "d'",
                'dynnp_of': 'of ',
                'dynnp_al-': 'al-',
                'dynnp_af': 'af ',
                'dynn_Cai': 'Cài',
                'dynn_Tomo': 'Tomo',
                'dynn_Fujiwara': 'Fujiwara',
                'house_wada': 'Wada',
                'house_ononomiya': 'Ononomiya-ryū',
                'house_boling_cui': 'Dàfáng Cuī',
                'dynn_Cui': 'Cuī',
                'dynn_Normandie': 'Normandie',
                'dynn_Hohenstaufen': 'Hohenstaufen',
                'dynn_Anjou': 'Anjou',
                'house_plantagenet': 'Plantagenet',
                'dynn_Marshal': 'Marshal',
                'dynn_Zengid': 'Zengid',
                'dynn_Traianus': 'Traianus',
                'dynn_NyaungU': 'Nyaung-U',
                'dynn_Shi': 'Shi',
                'William': 'William',
                'Friedrich': 'Friedrich',
                'Yoshio': 'Yoshio',
                'Yoshimori': 'Yoshimori',
                'Michitoshi': 'Michitoshi',
            },
            'zh': {
                'articleblank_article': '',
                'articleblank_blank': '',
                'dynnp_de': '德· ',
                'dynnp_von': '冯· ',
                'dynnp_d_': '德·',
                'dynnp_of': ' ',
                'dynnp_al-': '$articleblank_article$',
                'dynnp_af': '$articleblank_article$ ',
                'dynn_Cai': '蔡',
                'dynn_Tomo': '伴',
                'dynn_Fujiwara': '藤原',
                'house_wada': '和田',
                'house_ononomiya': '小野宫流',
                'house_boling_cui': '大房崔',
                'dynn_Cui': '崔',
                'dynn_Normandie': '诺曼底',
                'dynn_Hohenstaufen': '霍恩施陶芬',
                'dynn_Anjou': '安茹',
                'house_plantagenet': '金雀花',
                'dynn_Marshal': '马歇尔',
                'dynn_Zengid': '赞吉',
                'dynn_Traianus': '图拉真',
                'dynn_NyaungU': '良吴',
                'dynn_Shi': '史',
                'William': '威廉',
                'Friedrich': '弗里德里希',
                'Yoshio': '善男',
                'Yoshimori': '义盛',
                'Michitoshi': '通俊',
            },
            'ja': {
                'articleblank_blank': '',
                'dynnp_de': 'ド・ ',
                'dynnp_von': 'フォン・ ',
                'dynnp_al-': 'アル＝',
                'dynn_Cai': 'ツァイ',
                'dynn_Tomo': '伴',
                'dynn_Fujiwara': '藤原',
                'house_wada': '和田',
                'dynn_Normandie': 'ノルマンディー',
                'dynn_Hohenstaufen': 'ホーエンシュタウフェン',
                'William': 'ウィリアム',
                'Friedrich': 'フリードリヒ',
                'Yoshio': '善男',
                'Yoshimori': '義盛',
                'Ting_633A': 'ティン',
            },
            'de': {
                'dynnp_von': 'von ',
                'dynn_Hohenstaufen': 'Hohenstaufen',
                'dynn_Zengid': 'Zengiden',
                'Friedrich': 'Friedrich',
            },
        }
        self.meta = {
            'char_name': {
                'han_7057': 'Ting_633A',
                'han_cui': 'Qun_7FA4',
                'shi_chaoyi': 'Chaoyi_671D_7FA9',
                'japanese_tomo_4': 'Yoshio',
                'japanese_wada': 'Yoshimori',
                'japanese_ono': 'Michitoshi',
                '140': 'William',
                '212513': 'Friedrich',
                '204514': 'John',
                '204540': 'William',
            },
            'dynasty': {
                'cai': {'name': 'dynn_Cai', 'culture': 'han'},
                'cui': {'name': 'dynn_Cui', 'culture': 'han'},
                'tomo': {'name': 'dynn_Tomo', 'culture': 'japanese'},
                'fujiwara': {'name': 'dynn_Fujiwara', 'culture': 'japanese'},
                'taira': {'name': 'dynn_Taira', 'culture': 'japanese'},
                'normandie': {'name': 'dynn_Normandie', 'prefix': 'dynnp_de'},
                'hohenstaufen': {'name': 'dynn_Hohenstaufen', 'prefix': 'dynnp_von'},
                'anjou': {'name': 'dynn_Anjou', 'prefix': 'dynnp_d_'},
                'marshal': {'name': 'dynn_Marshal'},
                'zengid': {'name': 'dynn_Zengid'},
                'traianus': {'name': 'dynn_Traianus'},
                'nyaung': {'name': 'dynn_NyaungU'},
                'dyn_shi': {'name': 'dynn_Shi', 'culture': 'sogdian'},
            },
            'house': {
                'house_wada': {'name': 'house_wada', 'dynasty': 'taira'},
                'house_ononomiya': {'name': 'house_ononomiya', 'dynasty': 'fujiwara'},
                'house_boling_cui': {'name': 'house_boling_cui', 'dynasty': 'cui'},
                'house_plantagenet': {'name': 'house_plantagenet', 'dynasty': 'anjou'},
            },
            'dynasty_name_first': {'han', 'japanese'},
        }

    def test_east_asia_surname_first_and_house_rules(self):
        cai = {'facts': {'culture': {'id': 'han'}, 'dynasty': {'id': 'cai', 'en': 'Cài', 'zh': '蔡'}}}
        nm = ck3_names.format_ck3_character_names('han_7057', cai, 'Ting', '挺', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '蔡挺')
        self.assertEqual(nm['en'], 'Cài Ting')
        self.assertEqual(nm['ja'], 'ツァイ・ティン')

        cui = {'facts': {'culture': {'id': 'han'}, 'dynasty': {'id': 'cui', 'en': 'Cuī', 'zh': '崔'},
                         'house': {'id': 'house_boling_cui', 'en': 'Dàfáng Cuī', 'zh': '大房崔'}}}
        nm = ck3_names.format_ck3_character_names('han_cui', cui, 'Qún', '群', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '崔群')
        self.assertEqual(nm['en'], 'Cuī Qún')

        shi = {'facts': {'culture': {'id': 'sogdian'}, 'dynasty': {'id': 'dyn_shi', 'en': 'Shi', 'zh': '史'}}}
        nm = ck3_names.format_ck3_character_names('shi_chaoyi', shi, 'Cháoyì', '朝义', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '史朝义')
        self.assertEqual(nm['en'], 'Shi Cháoyì')

        tomo = {'facts': {'culture': {'id': 'japanese'}, 'dynasty': {'id': 'tomo', 'en': 'Tomo', 'zh': '伴'}}}
        nm = ck3_names.format_ck3_character_names('japanese_tomo_4', tomo, 'Yoshio', '善男', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '伴善男')
        self.assertEqual(nm['ja'], '伴善男')
        self.assertEqual(nm['en'], 'Tomo Yoshio')

        wada = {'facts': {'culture': {'id': 'japanese'}, 'dynasty': {'id': 'taira', 'en': 'Taira', 'zh': '平'},
                          'house': {'id': 'house_wada', 'en': 'Wada', 'zh': '和田'}}}
        nm = ck3_names.format_ck3_character_names('japanese_wada', wada, 'Yoshimori', '义盛', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '和田义盛')
        self.assertEqual(nm['en'], 'Wada Yoshimori')

        ono = {'facts': {'culture': {'id': 'japanese'}, 'dynasty': {'id': 'fujiwara', 'en': 'Fujiwara', 'zh': '藤原'},
                         'house': {'id': 'house_ononomiya', 'en': 'Ononomiya-ryū', 'zh': '小野宫流'}}}
        nm = ck3_names.format_ck3_character_names('japanese_ono', ono, 'Michitoshi', '通俊', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '藤原通俊')
        self.assertEqual(nm['en'], 'Fujiwara Michitoshi')

    def test_curated_extra_characters_and_clan_wrapper_stripping(self):
        seimei = {'facts': {'culture': {'id': 'japanese'}, 'dynasty': {'id': 'abe', 'en': 'Abe', 'zh': '安倍'},
                            'given_name': {'en': 'Haruakira', 'zh': '晴明'}}}
        nm = ck3_names.format_ck3_character_names('japanese_abe_11', seimei, 'Abe no Seimei', '安倍晴明', self.loc, self.langs, self.meta)
        self.assertEqual(nm['zh'], '安倍晴明')
        self.assertEqual(nm['en'], 'Abe no Seimei')

        self.assertEqual(ck3_names._clean_family_label('蔡氏', 'zh'), '蔡')
        self.assertEqual(ck3_names._clean_family_label('苏我氏', 'zh'), '苏我')
        self.assertEqual(ck3_names._clean_family_label('Abe clan', 'en'), 'Abe')
        self.assertEqual(ck3_names._clean_family_label('房', 'zh'), '房')
        self.assertEqual(ck3_names._clean_family_label('dynn_missing', 'en'), '')
        self.assertEqual(ck3_names._clean_family_label('null', 'en'), '')

    def test_european_prefixes_house_precedence_lowborn_and_antidup(self):
        wil = {'facts': {'culture': {'id': 'norman'}, 'dynasty': {'id': 'normandie', 'en': 'Normandie', 'zh': '诺曼底'}}}
        nm = ck3_names.format_ck3_character_names('140', wil, 'William', '威廉', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'William de Normandie')
        self.assertEqual(nm['zh'], '威廉·德·诺曼底')
        self.assertEqual(nm['ja'], 'ウィリアム・ド・ノルマンディー')

        fred = {'facts': {'culture': {'id': 'swabian'}, 'dynasty': {'id': 'hohenstaufen', 'en': 'Hohenstaufen', 'zh': '霍恩施陶芬'}}}
        nm = ck3_names.format_ck3_character_names('212513', fred, 'Friedrich', '弗里德里希', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'Friedrich von Hohenstaufen')
        self.assertEqual(nm['zh'], '弗里德里希·冯·霍恩施陶芬')
        self.assertEqual(nm['de'], 'Friedrich von Hohenstaufen')

        john = {'facts': {'culture': {'id': 'norman'}, 'dynasty': {'id': 'anjou', 'en': 'Anjou', 'zh': '安茹'},
                          'house': {'id': 'house_plantagenet', 'en': 'Plantagenet', 'zh': '金雀花'}}}
        nm = ck3_names.format_ck3_character_names('204514', john, 'John', '约翰', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'John Plantagenet')
        self.assertEqual(nm['zh'], '约翰·金雀花')

        lowborn = {'facts': {'culture': {'id': 'english'}}}
        nm = ck3_names.format_ck3_character_names('low_1', lowborn, 'Antony', '安东尼', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'Antony')
        self.assertEqual(nm['zh'], '安东尼')

        zengi = {'facts': {'culture': {'id': 'turkish'}, 'dynasty': {'id': 'zengid', 'en': 'Zengid', 'zh': '赞吉'}}}
        nm = ck3_names.format_ck3_character_names('144029', zengi, 'Zengi', '赞吉', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'Zengi')
        self.assertEqual(nm['zh'], '赞吉')
        self.assertEqual(nm['de'], 'Zengi')

        trajan = {'facts': {'culture': {'id': 'roman'}, 'dynasty': {'id': 'traianus', 'en': 'Traianus', 'zh': '图拉真'}}}
        nm = ck3_names.format_ck3_character_names('145279', trajan, 'Trajan', '图拉真', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'Trajan')
        self.assertEqual(nm['zh'], '图拉真')

        burman = {'facts': {'culture': {'id': 'burmese'}, 'dynasty': {'id': 'nyaung', 'en': 'Nyaung-U', 'zh': '良吴'}}}
        nm = ck3_names.format_ck3_character_names('earlyburman005', burman, 'Nyaung-u Sawrahan', '良吴苏罗汉', self.loc, self.langs, self.meta)
        self.assertEqual(nm['en'], 'Nyaung-u Sawrahan')
        self.assertEqual(nm['zh'], '良吴苏罗汉')

    def test_built_site_data_and_changelogs_use_full_names(self):
        data_dir = ROOT / 'web' / 'public' / 'data'
        ck3_idx = json.loads((data_dir / 'idx-ck3.json').read_text(encoding='utf-8'))
        by_id = {r[0]: (r[1], r[2]) for r in ck3_idx['character']}

        self.assertEqual(by_id['han_7057'][1], '蔡挺')
        self.assertEqual(by_id['han_6870'][1], '折克行')
        self.assertEqual(by_id['han_9067'], ('Zhong Shidao', '种师道'))
        self.assertEqual(by_id['han_6778'], ('Yan Jidao', '晏几道'))
        self.assertEqual(by_id['japanese_abe_11'], ('Abe no Seimei', '安倍晴明'))
        self.assertEqual(by_id['japanese_soga_5'], ('Soga no Umako', '苏我马子'))
        self.assertEqual(by_id['japanese_tomo_4'], ('Tomo Yoshio', '伴善男'))
        self.assertEqual(by_id['japanese_yamato_200'], ('Prince Shotoku', '圣德太子'))
        self.assertEqual(by_id['japanese_lowborn_6'], ('Shizuka Gozen', '静御前'))
        self.assertEqual(by_id['1282'], ('Otto Ludolfing', '奥托·卢多尔夫'))
        self.assertEqual(by_id['212513'], ('Friedrich von Hohenstaufen', '弗里德里希·冯·霍恩施陶芬'))
        self.assertEqual(by_id['204540'], ('William Marshal', '威廉·马歇尔'))
        self.assertEqual(by_id['140'], ('William de Normandie', '威廉·德·诺曼底'))
        self.assertEqual(by_id['shi_chaoyi'][1], '史朝义')
        self.assertEqual(by_id['an_lushan'][1], '安禄山')

        for cid, (en, zh) in by_id.items():
            self.assertFalse(re.search(r'(?:^|\s)(?:dynn_|dyn_|house_|null|None)(?:\b|$)', en), f'{cid}: {en}')
            self.assertFalse(re.search(r'(?:^|\s)(?:dynn_|dyn_|house_|null|None)(?:\b|$)', zh), f'{cid}: {zh}')
            self.assertNotIn('$', en, cid)
            self.assertNotIn('$', zh, cid)
            self.assertNotIn('··', zh, cid)
            self.assertNotIn('  ', en, cid)
            if '·' in zh:
                parts = zh.split('·')
                self.assertNotEqual(parts[0], parts[-1], f'Duplicate zh segment in {cid}: {zh}')

        cl_zh = ''.join(p.read_text(encoding='utf-8') for p in sorted((data_dir / 'changelog').glob('ck3-1.15.0.zh*.html')))
        cl_en = ''.join(p.read_text(encoding='utf-8') for p in sorted((data_dir / 'changelog').glob('ck3-1.15.0.en*.html')))
        self.assertIn('>蔡挺<', cl_zh)
        self.assertIn('>折克行<', cl_zh)
        self.assertIn('>伴善男<', cl_zh)
        self.assertIn('>安倍晴明<', cl_zh)
        self.assertIn('>奥托·卢多尔夫<', cl_zh)
        self.assertIn('>Tomo Yoshio<', cl_en)
        self.assertIn('>Otto Ludolfing<', cl_en)
        self.assertIn('>Friedrich von Hohenstaufen<', cl_en)


if __name__ == '__main__':
    unittest.main()

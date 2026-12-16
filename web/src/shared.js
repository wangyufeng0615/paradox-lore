import MOD_VERSIONS from './mod-versions.js'
// 四作 11 语共享元数据、翻译词典、分片寻址与站内超链接渲染（Worker 与浏览器共用）

export const SITE = 'https://lore.wangyufeng.org'

export const LANGS = [
  { code: 'zh', native: '简体中文', bcp47: 'zh-Hans', locale: 'zh_CN' },
  { code: 'en', native: 'English', bcp47: 'en', locale: 'en_US' },
  { code: 'fr', native: 'Français', bcp47: 'fr', locale: 'fr_FR' },
  { code: 'de', native: 'Deutsch', bcp47: 'de', locale: 'de_DE' },
  { code: 'es', native: 'Español', bcp47: 'es', locale: 'es_ES' },
  { code: 'pt', native: 'Português', bcp47: 'pt-BR', locale: 'pt_BR' },
  { code: 'pl', native: 'Polski', bcp47: 'pl', locale: 'pl_PL' },
  { code: 'ru', native: 'Русский', bcp47: 'ru', locale: 'ru_RU' },
  { code: 'tr', native: 'Türkçe', bcp47: 'tr', locale: 'tr_TR' },
  { code: 'ja', native: '日本語', bcp47: 'ja', locale: 'ja_JP' },
  { code: 'ko', native: '한국어', bcp47: 'ko', locale: 'ko_KR' },
]

export const LANG_CODES = LANGS.map((l) => l.code)
export const LANG_SET = new Set(LANG_CODES)
export const LANG_MAP = Object.fromEntries(LANGS.map((l) => [l.code, l]))

export const GAME_LANGS = {
  eu5: ['zh', 'en', 'fr', 'de', 'es', 'pt', 'pl', 'ru', 'tr', 'ja', 'ko'],
  eu4: ['zh', 'en'],
  ck3: ['zh', 'en', 'fr', 'de', 'es', 'pl', 'ru', 'ja', 'ko'],
  v3:  ['zh', 'en', 'fr', 'de', 'es', 'pt', 'pl', 'ru', 'tr', 'ja', 'ko'],
}

export const GAME_LIST = ['eu5', 'eu4', 'ck3', 'v3']

export const GAMES = {
  eu5: {
    id: 'eu5', prefix: 'eu5/', short: { zh: 'EU5', en: 'EU5' },
    name: { zh: '欧陆风云 5', en: 'Europa Universalis V', ja: 'Europa Universalis V', ko: '유로파 유니버설리스 V' },
    collection: '3838947253',
    mods: ['3830305546', '3833397845', '3838927963'],
    defaultKind: 'location',
    kinds: ['location', 'character', 'country', 'dynasty', 'culture', 'culture_group', 'language', 'language_family',
      'religion', 'religion_group', 'religious_school', 'religious_aspect', 'god', 'holy_site', 'chivalric_order'],
  },
  eu4: {
    id: 'eu4', prefix: 'eu4/', short: { zh: 'EU4', en: 'EU4' },
    name: { zh: '欧陆风云 4', en: 'Europa Universalis IV', ja: 'Europa Universalis IV', ko: '유로파 유니버설리스 IV' },
    mods: ['3833082096'],
    defaultKind: 'province',
    kinds: ['province', 'wonder'],
  },
  ck3: {
    id: 'ck3', prefix: 'ck3/', short: { zh: 'CK3', en: 'CK3' },
    name: { zh: '十字军之王 3', en: 'Crusader Kings III', ja: 'Crusader Kings III', ko: '크루세이더 킹즈 III' },
    mods: ['3846107142'],
    defaultKind: 'county',
    kinds: ['hegemony', 'empire', 'titular_empire', 'kingdom', 'titular_kingdom', 'duchy', 'titular_duchy', 'county', 'barony',
      'character', 'dynasty', 'house', 'culture', 'heritage', 'language', 'holy_site', 'project'],
  },
  v3: {
    id: 'v3', prefix: 'v3/', short: { zh: '维多利亚 3', en: 'Victoria 3', ja: 'Victoria 3', ko: '빅토리아 3' },
    name: { zh: '维多利亚 3', en: 'Victoria 3', ja: 'Victoria 3', ko: '빅토리아 3' },
    mods: ['3845677160'],
    defaultKind: 'state',
    kinds: ['region', 'state', 'hub', 'starting_country', 'formable_country', 'other_country',
      'character', 'trait', 'company', 'good', 'monument', 'culture', 'religion'],
  },
}

export const MODS = {
  3830305546: { game: 'eu5', repo: 'eu5-location-descriptions', ver: '1.5.0', zh: 'EU5 所有地块的描述', en: 'EU5 Descriptions for Every Tile', kinds: ['location'] },
  3833397845: { game: 'eu5', repo: 'eu5-character-descriptions', ver: '1.2.0', zh: 'EU5 所有历史人物的描述', en: 'EU5 Descriptions for Every Historical Character', kinds: ['character'] },
  3838927963: { game: 'eu5', repo: 'eu5-descriptions-expanded', ver: '1.5.0', zh: 'EU5 描述扩展：国家、文化、王朝及更多', en: 'EU5 Descriptions Expanded: Countries, Cultures, Dynasties & More',
    kinds: ['country', 'dynasty', 'culture', 'culture_group', 'language', 'language_family', 'religion', 'religion_group',
      'religious_school', 'religious_aspect', 'god', 'holy_site', 'chivalric_order'] },
  3833082096: { game: 'eu4', repo: 'eu4-province-descriptions', ver: '1.3.2', zh: 'EU4 每省历史与奇观介绍', en: 'EU4 Province & Great Project Descriptions', kinds: ['province', 'wonder'] },
  3846107142: { game: 'ck3', repo: 'ck3-descriptions-expanded', ver: '1.4.1', zh: 'CK3 更多词条描述', en: 'CK3 Descriptions Expanded', kinds: GAMES.ck3.kinds },
  3845677160: { game: 'v3', repo: 'v3-descriptions-expanded', ver: '1.3.0', zh: '维多利亚 3 更多词条描述', en: 'Victoria 3 Descriptions Expanded', kinds: GAMES.v3.kinds },
}
// 版本号由 build/build_data.py 按各仓库最新发布标签生成，覆盖上面的占位值
for (const [id, ver] of Object.entries(MOD_VERSIONS)) if (MODS[id]) MODS[id].ver = ver

export const UI = {
  zh: {
    site: 'H2O 的 P 社 Mod 百科', list: '条目索引', random: '随机', changelog: '更新日志', search: '跨四作搜索词条…',
    allGames: '全部', sources: '参考资料', from: '出自模组', onMap: '在地图上查看', community: '社区贡献',
    notfound: '没有找到这个条目', workshop: '创意工坊', collection: 'EU5 三件套合集', home: '首页',
    map: '地图', mapLoading: '正在加载矢量地图', mapDetails: '正在加载矢量地图', mapDetailError: '矢量图层暂时无法载入', mapTilesLoading: '正在加载地块图层', openMap: '交互地图', openPortal: '进入百科',
    mapFinding: '正在查询地块', mapEmpty: '这里没有地块', mapPickError: '查询失败，点击地块可重试',
    zoomIn: '放大地图', zoomOut: '缩小地图', coast: '海岸线：Natural Earth',
    entriesN: '篇', locsN: '个地块', peopleN: '位人物', readMore: '阅读全文', more: '显示全部',
    changes: (n) => `${n.toLocaleString('en-US')} 个条目`, unchanged: '这一版没有改动正文。',
    pages: '分页', prev: '上一页', next: '下一页',
    fallbackNotice: (avail) => `该模组暂未覆盖当前语言（已支持：${avail}），以下展示英文正文。`,
    siteDesc: 'H2O 制作的六款 P 社历史描述 Mod 全量多语种百科：涵盖《欧陆风云 5》《欧陆风云 4》《十字军之王 3》《维多利亚 3》共 66,907 条词条。',
    eu5Lead: (n) => `收录 H2O 为《欧陆风云 5》制作的三款描述 Mod 全部 ${n.toLocaleString()} 篇条目（11 种官方语言），点击地图任意地块即可查看相关介绍。`,
    portalLead: (game, n, langs) => `收录《${game}》描述 Mod 全部 ${n.toLocaleString()} 篇词条（支持 ${langs} 种官方语言），支持分类浏览、筛选表格与站内词条互链。`,
    changelogDesc: '六款 P 社描述 Mod 历次更新的逐条正文对比。',
    pickHint: '点击地图上的任意地块，这里会列出模组里与它相关的全部条目。',
    noresult: '没有匹配的词条', loading: '正在载入', filterAll: '搜索全部列…', rowsCount: (a, b) => `${a.toLocaleString()} / ${b.toLocaleString()}`,
    supportedLangs: '支持语种', langsN: (n) => `${n} 种语言`, browseAll: '查看全部',
    hubTitle: 'H2O 的 P 社 Mod 百科 — 欧陆风云5交互地图、CK3、EU4 与维多利亚3历史词条',
    homeTitle: '欧陆风云 5 交互地图与词条百科',
    portalTitle: (g) => `${g} 历史词条百科`,
    articleTitle: (name, _short, game) => `${name} — 历史背景与词条（${game}）| H2O P社百科`,
    listDesc: (g, k, cnt) => `浏览《${g}》全部 ${cnt} 篇${k}历史词条，含背景介绍、参考资料与站内关联。`,
    editNotice: '发现史实错漏或想润色此词条？直接在线编辑，提交后会自动生成 GitHub PR。修改采纳发版后，你的署名与主页链接将写入本词条页及 Steam 创意工坊致谢名单。',
    editEntryBtn: '编辑此词条',
    editNoticeBtn: '创意工坊留言',
    editModalTitle: '编辑词条',
    editCreditBanner: '修改采纳并随 Mod 发版后，你的署名与主页链接将展示在本词条页及 Steam 创意工坊致谢名单中（取消下方勾选即可匿名）。',
    editWriteTab: '编辑正文',
    editDiffTab: '对比差异',
    editNoDiff: '正文尚未发生改动',
    editCatCorrection: '史实纠错',
    editCatImprovement: '润色扩写',
    editCatTranslation: '翻译改进',
    editCatOther: '其他',
    editReasonPh: '修改理由或背景说明（选填）',
    editSourcesPh: '参考资料链接，每行一条 https://...（选填）',
    editCreditConsent: '采纳后公开署名致谢',
    editCreditNamePh: '致谢署名（如 Steam / B站 / Reddit 昵称）',
    editCreditUrlPh: '个人主页链接 https://...（选填）',
    editPlatWorkshop: 'Steam 创意工坊',
    editPlatBilibili: 'B 站',
    editPlatReddit: 'Reddit',
    editPlatGithub: 'GitHub',
    editPlatWiki: 'Lore 百科',
    editPlatOther: '其他',
    editSubmit: '提交修改（生成 PR）',
    editSubmitting: '正在创建 PR…',
    editCancel: '取消',
    editViewGhPrs: '在 GitHub 查看贡献 PR',
    editSuccessPrTitle: '已自动创建 GitHub PR',
    editSuccessQueueTitle: '修改建议已提交',
    editSuccessPrDesc: '你的修改已提交为 GitHub PR 并触发自动校验。审核采纳发版后，致谢信息将同步展示在本页与 Steam 创意工坊。',
    editSuccessQueueDesc: '你的修改已安全保存并通知作者审核。采纳发版后，致谢信息将同步展示在本页与 Steam 创意工坊。',
    editViewPrBtn: '查看 GitHub PR',
    editClose: '完成',
    editErrNoChange: '请先修改词条正文再提交',
    editErrShort: '词条正文至少需要 5 个字符',
    editErrName: '勾选公开致谢时请填写署名，或取消勾选匿名提交',
    editErrTurnstile: '请先完成人机验证',
    editErrTurnstileBlocked: '人机验证脚本未能加载（可能被广告拦截插件或网络屏蔽）。请暂时放行 challenges.cloudflare.com 后重试，或直接通过创意工坊 / GitHub 反馈。',
    homeDesc: (loc, eu5, all) => `《欧陆风云 5》交互地图：点开 ${loc.toLocaleString()} 个地块中的任意一个即可阅读历史介绍；另收录人物、国家、文化、王朝等，EU5 共 ${eu5.toLocaleString()} 篇（11 种语言），连同欧陆风云 4、十字军之王 3、维多利亚 3 合计 ${all.toLocaleString()} 篇词条。`,
  },
  en: {
    site: "H2O's Paradox Mod Wiki", list: 'Index', random: 'Random', changelog: 'Changelog', search: 'Search all 4 games…',
    allGames: 'All', sources: 'References', from: 'From the mod', onMap: 'View on map', community: 'Community',
    notfound: 'No such entry', workshop: 'Steam Workshop', collection: 'EU5 Mod Collection', home: 'Home',
    map: 'Map', mapLoading: 'Loading vector map', mapDetails: 'Loading vector map', mapDetailError: 'Vector layers unavailable', mapTilesLoading: 'Loading map tiles', openMap: 'Interactive map', openPortal: 'Open wiki',
    mapFinding: 'Looking up location', mapEmpty: 'No location here', mapPickError: 'Lookup failed. Click to retry.',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', coast: 'Coastlines: Natural Earth',
    entriesN: 'entries', locsN: 'locations', peopleN: 'characters', readMore: 'Read full entry', more: 'Show all',
    changes: (n) => `${n.toLocaleString('en-US')} entries`, unchanged: 'No text changes in this version.',
    pages: 'Pages', prev: 'Previous', next: 'Next',
    fallbackNotice: (avail) => `This mod is not yet translated into this language (available: ${avail}). Showing English text.`,
    siteDesc: "Multilingual wiki of 66,907 historical descriptions across H2O's six Paradox grand strategy mods for EU5, EU4, CK3, and Victoria 3.",
    eu5Lead: (n) => `All ${n.toLocaleString()} entries from H2O's three Europa Universalis V description mods in 11 official languages. Click any location on the map to explore.`,
    portalLead: (game, n, langs) => `All ${n.toLocaleString()} entries from the ${game} description mod (${langs} languages), with category index, filterable tables and cross-links.`,
    changelogDesc: 'Entry-by-entry diffs across all six Paradox description mods.',
    pickHint: 'Click any location on the map to see every related mod entry.',
    noresult: 'No matching entries', loading: 'Loading', filterAll: 'Filter all columns…', rowsCount: (a, b) => `${a.toLocaleString()} / ${b.toLocaleString()}`,
    supportedLangs: 'Languages', langsN: (n) => `${n} languages`, browseAll: 'Browse all',
    hubTitle: "H2O's Paradox Mod Wiki — EU5 Map, CK3, EU4 & Victoria 3 Lore",
    homeTitle: 'Europa Universalis V Interactive Map & Wiki',
    portalTitle: (g) => `${g} Historical Descriptions Wiki`,
    articleTitle: (name, short) => `${name} — History & Lore (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `Browse all ${cnt} ${k} in ${g} with historical descriptions, sources, and cross-links on H2O's Paradox Mod Wiki.`,
    editNotice: 'Spot an error or want to improve this entry? Edit it directly here to open a GitHub PR. Once accepted and released, your name and profile link will be credited on this page and the Steam Workshop.',
    editEntryBtn: 'Edit this entry',
    editNoticeBtn: 'Workshop comments',
    editModalTitle: 'Edit Entry',
    editCreditBanner: 'Once accepted and released in the mod, your display name and profile link will be credited on this wiki entry and the Steam Workshop acknowledgments (uncheck below to stay anonymous).',
    editWriteTab: 'Edit text',
    editDiffTab: 'Compare diff',
    editNoDiff: 'No changes yet',
    editCatCorrection: 'Factual fix',
    editCatImprovement: 'Polish / expand',
    editCatTranslation: 'Translation',
    editCatOther: 'Other',
    editReasonPh: 'Reason or historical context (optional)',
    editSourcesPh: 'Reference URLs, one https://... per line (optional)',
    editCreditConsent: 'Credit me publicly when accepted',
    editCreditNamePh: 'Display name (Steam / Reddit / GitHub handle)',
    editCreditUrlPh: 'Profile URL https://... (optional)',
    editPlatWorkshop: 'Steam Workshop',
    editPlatBilibili: 'Bilibili',
    editPlatReddit: 'Reddit',
    editPlatGithub: 'GitHub',
    editPlatWiki: 'Lore Wiki',
    editPlatOther: 'Other',
    editSubmit: 'Submit edit (Open PR)',
    editSubmitting: 'Creating PR…',
    editCancel: 'Cancel',
    editViewGhPrs: 'Browse edit PRs on GitHub',
    editSuccessPrTitle: 'GitHub PR created',
    editSuccessQueueTitle: 'Edit submitted',
    editSuccessPrDesc: 'Your edit opened a GitHub PR with automated checks. Once accepted and released, your credit will appear on this page and the Steam Workshop.',
    editSuccessQueueDesc: 'Your edit has been saved and sent to the author for review. Once accepted and released, your credit will appear on this page and the Steam Workshop.',
    editViewPrBtn: 'View GitHub PR',
    editClose: 'Done',
    editErrNoChange: 'Please edit the entry text before submitting',
    editErrShort: 'Entry text must be at least 5 characters',
    editErrName: 'Please enter a display name for credit, or uncheck to submit anonymously',
    editErrTurnstile: 'Please complete human verification first',
    editErrTurnstileBlocked: 'Human verification failed to load (possibly blocked by an ad blocker or network filter). Please allow challenges.cloudflare.com and retry, or submit via Steam Workshop / GitHub.',
    homeDesc: (loc, eu5, all) => `Interactive Europa Universalis V map: click any of ${loc.toLocaleString()} locations to read its history. ${eu5.toLocaleString()} EU5 entries in 11 languages (characters, countries, cultures, dynasties and more), plus EU4, CK3 and Victoria 3, ${all.toLocaleString()} entries in total.`,
  },
  fr: {
    site: 'Wiki Mods Paradox de H2O', list: 'Index', random: 'Aléatoire', changelog: 'Journal', search: 'Rechercher (4 jeux)…',
    allGames: 'Tous', sources: 'Sources', from: 'Issu du mod', onMap: 'Voir sur la carte', community: 'Communauté',
    notfound: 'Article introuvable', workshop: 'Steam Workshop', collection: 'Collection EU5', home: 'Accueil',
    map: 'Carte', entriesN: 'articles', readMore: "Lire l'article", more: 'Tout afficher',
    fallbackNotice: (avail) => `Ce mod n'est pas encore traduit dans cette langue (disponible : ${avail}). Texte affiché en anglais.`,
    noresult: 'Aucun résultat', loading: 'Chargement', filterAll: 'Filtrer…', browseAll: 'Tout voir',
    hubTitle: 'Wiki Mods Paradox de H2O — Carte EU5, CK3, EU4 et Victoria 3',
    homeTitle: "Carte interactive et wiki d'Europa Universalis V",
    portalTitle: (g) => `Wiki de descriptions historiques pour ${g}`,
    articleTitle: (name, short) => `${name} — Histoire & Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Parcourez les ${cnt} entrées « ${k} » de ${g} avec descriptions historiques, sources et liens croisés.`,
    editNotice: "Une erreur ou une amélioration pour cet article ? Modifiez-le directement ici pour ouvrir une PR GitHub. Une fois acceptée et publiée, votre nom sera crédité sur cette page et sur le Steam Workshop.",
    editEntryBtn: 'Modifier cet article',
    editNoticeBtn: 'Steam Workshop',
    homeDesc: (loc, eu5, all) => `Carte interactive d'Europa Universalis V : cliquez sur l'un des ${loc.toLocaleString()} lieux pour lire son histoire. ${eu5.toLocaleString()} articles EU5 en 11 langues (personnages, pays, cultures, dynasties…), plus EU4, CK3 et Victoria 3 : ${all.toLocaleString()} articles au total.`,
    eu5Lead: (n) => `Les ${n.toLocaleString()} articles des trois mods de descriptions d'Europa Universalis V de H2O, en 11 langues officielles. Cliquez sur n'importe quel lieu de la carte pour l'explorer.`,
    portalLead: (game, n, langs) => `Les ${n.toLocaleString()} articles du mod de descriptions de ${game} (${langs} langues), avec index par catégorie, tableaux filtrables et liens croisés.`,
    changelogDesc: 'Différences article par article pour les six mods de descriptions Paradox.',
    mapLoading: 'Chargement de la carte', mapDetails: 'Chargement des couches détaillées', mapDetailError: 'Couches détaillées indisponibles',
    mapFinding: 'Recherche du lieu', mapEmpty: 'Aucun lieu ici', mapPickError: 'Échec de la recherche. Cliquez pour réessayer.',
    zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière', coast: 'Littoraux : Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} articles`, unchanged: 'Aucune modification du texte dans cette version.',
    pages: 'Pages', prev: 'Précédent', next: 'Suivant',
  },
  de: {
    site: 'H2Os Paradox-Mod-Wiki', list: 'Index', random: 'Zufällig', changelog: 'Änderungen', search: 'Alle 4 Spiele durchsuchen…',
    allGames: 'Alle', sources: 'Quellen', from: 'Aus dem Mod', onMap: 'Auf Karte zeigen', community: 'Community',
    notfound: 'Eintrag nicht gefunden', workshop: 'Steam Workshop', collection: 'EU5-Kollektion', home: 'Start',
    map: 'Karte', entriesN: 'Einträge', readMore: 'Weiterlesen', more: 'Alle anzeigen',
    fallbackNotice: (avail) => `Dieser Mod ist in dieser Sprache noch nicht verfügbar (${avail}). Englischer Text wird angezeigt.`,
    noresult: 'Keine Treffer', loading: 'Laden', filterAll: 'Filtern…', browseAll: 'Alle anzeigen',
    hubTitle: 'H2Os Paradox-Mod-Wiki — EU5-Karte, CK3, EU4 & Victoria 3 Lore',
    homeTitle: 'Europa Universalis V – interaktive Karte & Wiki',
    portalTitle: (g) => `${g} – Historisches Beschreibungs-Wiki`,
    articleTitle: (name, short) => `${name} — Geschichte & Lore (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `Alle ${cnt} Einträge zu ${k} in ${g} mit historischen Beschreibungen, Quellen und Querverweisen.`,
    editNotice: 'Einen Fehler entdeckt oder einen Verbesserungsvorschlag? Bearbeite diesen Eintrag direkt hier als GitHub-PR. Nach Übernahme wirst du auf dieser Seite und im Steam Workshop namentlich gewürdigt.',
    editEntryBtn: 'Eintrag bearbeiten',
    editNoticeBtn: 'Steam Workshop',
    homeDesc: (loc, eu5, all) => `Interaktive Karte zu Europa Universalis V: Klicke auf einen der ${loc.toLocaleString()} Orte, um seine Geschichte zu lesen. ${eu5.toLocaleString()} EU5-Einträge in 11 Sprachen (Charaktere, Länder, Kulturen, Dynastien u. v. m.), dazu EU4, CK3 und Victoria 3 – insgesamt ${all.toLocaleString()} Einträge.`,
    eu5Lead: (n) => `Alle ${n.toLocaleString()} Einträge aus H2Os drei Beschreibungs-Mods für Europa Universalis V in 11 offiziellen Sprachen. Klicke auf einen beliebigen Ort der Karte.`,
    portalLead: (game, n, langs) => `Alle ${n.toLocaleString()} Einträge des Beschreibungs-Mods für ${game} (${langs} Sprachen) mit Kategorie-Index, filterbaren Tabellen und Querverweisen.`,
    changelogDesc: 'Änderungen Eintrag für Eintrag in allen sechs Paradox-Beschreibungs-Mods.',
    mapLoading: 'Karte wird geladen', mapDetails: 'Detailebenen werden geladen', mapDetailError: 'Detailebenen nicht verfügbar',
    mapFinding: 'Ort wird gesucht', mapEmpty: 'Hier liegt kein Ort', mapPickError: 'Suche fehlgeschlagen. Zum Wiederholen klicken.',
    zoomIn: 'Vergrößern', zoomOut: 'Verkleinern', coast: 'Küstenlinien: Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} Einträge`, unchanged: 'In dieser Version wurde kein Text geändert.',
    pages: 'Seiten', prev: 'Zurück', next: 'Weiter',
  },
  es: {
    site: 'Wiki de Mods Paradox de H2O', list: 'Índice', random: 'Aleatorio', changelog: 'Cambios', search: 'Buscar en los 4 juegos…',
    allGames: 'Todos', sources: 'Referencias', from: 'Del mod', onMap: 'Ver en el mapa', community: 'Comunidad',
    notfound: 'Entrada no encontrada', workshop: 'Steam Workshop', collection: 'Colección EU5', home: 'Inicio',
    map: 'Mapa', entriesN: 'entradas', readMore: 'Leer completo', more: 'Mostrar todo',
    fallbackNotice: (avail) => `Este mod aún no está traducido a este idioma (disponible: ${avail}). Mostrando texto en inglés.`,
    noresult: 'Sin resultados', loading: 'Cargando', filterAll: 'Filtrar…', browseAll: 'Ver todo',
    hubTitle: 'Wiki de Mods Paradox de H2O — Mapa EU5, CK3, EU4 y Victoria 3',
    homeTitle: 'Mapa interactivo y wiki de Europa Universalis V',
    portalTitle: (g) => `Wiki de descripciones históricas de ${g}`,
    articleTitle: (name, short) => `${name} — Historia y Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Explora las ${cnt} entradas de ${k} en ${g} con descripciones históricas, referencias y enlaces cruzados.`,
    editNotice: '¿Ves algún error o quieres mejorar esta entrada? Edítala directamente aquí para abrir un PR en GitHub. Al publicarse, tu nombre aparecerá en los créditos de esta página y en Steam Workshop.',
    editEntryBtn: 'Editar entrada',
    editNoticeBtn: 'Steam Workshop',
    homeDesc: (loc, eu5, all) => `Mapa interactivo de Europa Universalis V: haz clic en cualquiera de las ${loc.toLocaleString()} ubicaciones para leer su historia. ${eu5.toLocaleString()} entradas de EU5 en 11 idiomas (personajes, países, culturas, dinastías y más), además de EU4, CK3 y Victoria 3: ${all.toLocaleString()} entradas en total.`,
    eu5Lead: (n) => `Las ${n.toLocaleString()} entradas de los tres mods de descripciones de Europa Universalis V de H2O, en 11 idiomas oficiales. Haz clic en cualquier ubicación del mapa.`,
    portalLead: (game, n, langs) => `Las ${n.toLocaleString()} entradas del mod de descripciones de ${game} (${langs} idiomas), con índice por categorías, tablas filtrables y enlaces cruzados.`,
    changelogDesc: 'Diferencias entrada por entrada de los seis mods de descripciones de Paradox.',
    mapLoading: 'Cargando mapa', mapDetails: 'Cargando capas detalladas', mapDetailError: 'Capas detalladas no disponibles',
    mapFinding: 'Buscando ubicación', mapEmpty: 'No hay ninguna ubicación aquí', mapPickError: 'Error en la búsqueda. Haz clic para reintentar.',
    zoomIn: 'Acercar', zoomOut: 'Alejar', coast: 'Costas: Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} entradas`, unchanged: 'Esta versión no cambia ningún texto.',
    pages: 'Páginas', prev: 'Anterior', next: 'Siguiente',
  },
  pt: {
    site: 'Wiki de Mods Paradox de H2O', list: 'Índice', random: 'Aleatório', changelog: 'Alterações', search: 'Buscar nos 4 jogos…',
    allGames: 'Todos', sources: 'Referências', from: 'Do mod', onMap: 'Ver no mapa', community: 'Comunidade',
    notfound: 'Artigo não encontrado', workshop: 'Steam Workshop', collection: 'Coleção EU5', home: 'Início',
    map: 'Mapa', entriesN: 'artigos', readMore: 'Ler completo', more: 'Mostrar tudo',
    fallbackNotice: (avail) => `Este mod ainda não está disponível neste idioma (disponível: ${avail}). Exibindo texto em inglês.`,
    noresult: 'Nenhum resultado', loading: 'Carregando', filterAll: 'Filtrar…', browseAll: 'Ver tudo',
    hubTitle: 'Wiki de Mods Paradox de H2O — Mapa EU5, CK3, EU4 e Victoria 3',
    homeTitle: 'Mapa interativo e wiki de Europa Universalis V',
    portalTitle: (g) => `Wiki de descrições históricas de ${g}`,
    articleTitle: (name, short) => `${name} — História e Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Explore os ${cnt} artigos de ${k} em ${g} com descrições históricas, referências e links cruzados.`,
    editNotice: 'Encontrou algum erro ou quer melhorar este artigo? Edite diretamente aqui para abrir um PR no GitHub. Após publicado, seu nome aparecerá nos créditos desta página e na Oficina Steam.',
    editEntryBtn: 'Editar artigo',
    editNoticeBtn: 'Oficina Steam',
    homeDesc: (loc, eu5, all) => `Mapa interativo de Europa Universalis V: clique em qualquer um dos ${loc.toLocaleString()} locais para ler sua história. ${eu5.toLocaleString()} artigos de EU5 em 11 idiomas (personagens, países, culturas, dinastias e mais), além de EU4, CK3 e Victoria 3: ${all.toLocaleString()} artigos no total.`,
    eu5Lead: (n) => `Todos os ${n.toLocaleString()} artigos dos três mods de descrições de Europa Universalis V de H2O, em 11 idiomas oficiais. Clique em qualquer local do mapa.`,
    portalLead: (game, n, langs) => `Todos os ${n.toLocaleString()} artigos do mod de descrições de ${game} (${langs} idiomas), com índice por categoria, tabelas filtráveis e links cruzados.`,
    changelogDesc: 'Diferenças artigo por artigo dos seis mods de descrições da Paradox.',
    mapLoading: 'Carregando mapa', mapDetails: 'Carregando camadas detalhadas', mapDetailError: 'Camadas detalhadas indisponíveis',
    mapFinding: 'Procurando local', mapEmpty: 'Nenhum local aqui', mapPickError: 'Falha na busca. Clique para tentar de novo.',
    zoomIn: 'Aproximar', zoomOut: 'Afastar', coast: 'Litorais: Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} artigos`, unchanged: 'Esta versão não altera nenhum texto.',
    pages: 'Páginas', prev: 'Anterior', next: 'Próxima',
  },
  pl: {
    site: 'Wiki Modów Paradox H2O', list: 'Indeks', random: 'Losowy', changelog: 'Zmiany', search: 'Szukaj w 4 grach…',
    allGames: 'Wszystkie', sources: 'Źródła', from: 'Z moda', onMap: 'Zobacz na mapie', community: 'Społeczność',
    notfound: 'Nie znaleziono wpisu', workshop: 'Steam Workshop', collection: 'Kolekcja EU5', home: 'Start',
    map: 'Mapa', entriesN: 'wpisów', readMore: 'Czytaj całość', more: 'Pokaż wszystko',
    fallbackNotice: (avail) => `Ten mod nie jest jeszcze przetłumaczony na ten język (dostępne: ${avail}). Wyświetlono tekst angielski.`,
    noresult: 'Brak wyników', loading: 'Ładowanie', filterAll: 'Filtruj…', browseAll: 'Zobacz wszystkie',
    hubTitle: 'Wiki Modów Paradox H2O — Mapa EU5, CK3, EU4 i Victoria 3',
    homeTitle: 'Interaktywna mapa i wiki Europa Universalis V',
    portalTitle: (g) => `${g} – wiki opisów historycznych`,
    articleTitle: (name, short) => `${name} — Historia i Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Przeglądaj wszystkie ${cnt} wpisów w kategorii ${k} (${g}) z opisami historycznymi i źródłami.`,
    editNotice: 'Widzisz błąd lub chcesz poprawić ten wpis? Edytuj go bezpośrednio tutaj jako PR na GitHubie. Po przyjęciu Twoje imię pojawi się w podziękowaniach na tej stronie i w Warsztacie Steam.',
    editEntryBtn: 'Edytuj wpis',
    editNoticeBtn: 'Warsztat Steam',
    homeDesc: (loc, eu5, all) => `Interaktywna mapa Europa Universalis V: kliknij dowolną z ${loc.toLocaleString()} lokacji, aby poznać jej historię. ${eu5.toLocaleString()} wpisów EU5 w 11 językach (postacie, państwa, kultury, dynastie i więcej), a także EU4, CK3 i Victoria 3 – łącznie ${all.toLocaleString()} wpisów.`,
    eu5Lead: (n) => `Wszystkie ${n.toLocaleString()} wpisów z trzech modów opisowych H2O do Europa Universalis V w 11 oficjalnych językach. Kliknij dowolną lokację na mapie.`,
    portalLead: (game, n, langs) => `Wszystkie ${n.toLocaleString()} wpisów z moda opisowego do ${game} (${langs} języków), z indeksem kategorii, filtrowanymi tabelami i odnośnikami.`,
    changelogDesc: 'Zmiany wpis po wpisie we wszystkich sześciu modach opisowych Paradox.',
    mapLoading: 'Wczytywanie mapy', mapDetails: 'Wczytywanie szczegółowych warstw', mapDetailError: 'Szczegółowe warstwy niedostępne',
    mapFinding: 'Szukanie lokacji', mapEmpty: 'Brak lokacji w tym miejscu', mapPickError: 'Wyszukiwanie nie powiodło się. Kliknij, aby ponowić.',
    zoomIn: 'Przybliż', zoomOut: 'Oddal', coast: 'Linie brzegowe: Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} wpisów`, unchanged: 'Ta wersja nie zmienia żadnego tekstu.',
    pages: 'Strony', prev: 'Poprzednia', next: 'Następna',
  },
  ru: {
    site: 'Вики модов Paradox от H2O', list: 'Индекс', random: 'Случайная', changelog: 'Обновления', search: 'Поиск по 4 играм…',
    allGames: 'Все', sources: 'Источники', from: 'Из мода', onMap: 'На карте', community: 'Сообщество',
    notfound: 'Статья не найдена', workshop: 'Steam Workshop', collection: 'Коллекция EU5', home: 'Главная',
    map: 'Карта', entriesN: 'статей', readMore: 'Читать полностью', more: 'Показать все',
    fallbackNotice: (avail) => `Этот мод пока не переведён на этот язык (доступно: ${avail}). Показан английский текст.`,
    noresult: 'Ничего не найдено', loading: 'Загрузка', filterAll: 'Фильтр…', browseAll: 'Смотреть все',
    hubTitle: 'Вики модов Paradox от H2O — карта EU5, CK3, EU4 и Victoria 3',
    homeTitle: 'Europa Universalis V: интерактивная карта и вики',
    portalTitle: (g) => `${g}: вики исторических описаний`,
    articleTitle: (name, short) => `${name} — История и лор (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `Все ${cnt} статей категории «${k}» для ${g}: исторические описания, источники и перекрёстные ссылки.`,
    editNotice: 'Заметили ошибку или хотите улучшить статью? Отредактируйте её прямо здесь, чтобы создать PR на GitHub. После принятия ваше имя появится в благодарностях на этой странице и в Мастерской Steam.',
    editEntryBtn: 'Редактировать статью',
    editNoticeBtn: 'Мастерская Steam',
    homeDesc: (loc, eu5, all) => `Интерактивная карта Europa Universalis V: нажмите на любую из ${loc.toLocaleString()} локаций, чтобы прочитать её историю. ${eu5.toLocaleString()} статей по EU5 на 11 языках (персонажи, страны, культуры, династии и другое), а также EU4, CK3 и Victoria 3 — всего ${all.toLocaleString()} статей.`,
    eu5Lead: (n) => `Все ${n.toLocaleString()} статей из трёх модов-описаний H2O для Europa Universalis V на 11 официальных языках. Нажмите на любую локацию на карте.`,
    portalLead: (game, n, langs) => `Все ${n.toLocaleString()} статей мода-описаний для ${game} (${langs} яз.) с указателем по категориям, фильтруемыми таблицами и перекрёстными ссылками.`,
    changelogDesc: 'Постатейные изменения во всех шести модах-описаниях для игр Paradox.',
    mapLoading: 'Загрузка карты', mapDetails: 'Загрузка подробных слоёв', mapDetailError: 'Подробные слои недоступны',
    mapFinding: 'Поиск локации', mapEmpty: 'Здесь нет локации', mapPickError: 'Не удалось найти. Нажмите, чтобы повторить.',
    zoomIn: 'Приблизить', zoomOut: 'Отдалить', coast: 'Береговые линии: Natural Earth',
    changes: (n) => `статей: ${n.toLocaleString('en-US')}`, unchanged: 'В этой версии текст не менялся.',
    pages: 'Страницы', prev: 'Назад', next: 'Далее',
  },
  tr: {
    site: 'H2O Paradox Mod Vikisi', list: 'Dizin', random: 'Rastgele', changelog: 'Değişiklikler', search: '4 oyunda ara…',
    allGames: 'Tümü', sources: 'Kaynaklar', from: 'Mod', onMap: 'Haritada gör', community: 'Topluluk',
    notfound: 'Madde bulunamadı', workshop: 'Steam Atölye', collection: 'EU5 Koleksiyonu', home: 'Ana Sayfa',
    map: 'Harita', entriesN: 'madde', readMore: 'Tamamını oku', more: 'Tümünü göster',
    fallbackNotice: (avail) => `Bu mod henüz bu dile çevrilmedi (mevcut: ${avail}). İngilizce metin gösteriliyor.`,
    noresult: 'Sonuç bulunamadı', loading: 'Yükleniyor', filterAll: 'Filtrele…', browseAll: 'Tümünü gör',
    hubTitle: 'H2O Paradox Mod Vikisi — EU5 Haritası, CK3, EU4 ve Victoria 3',
    homeTitle: 'Europa Universalis V etkileşimli harita ve viki',
    portalTitle: (g) => `${g} tarihsel açıklamalar vikisi`,
    articleTitle: (name, short) => `${name} — Tarih & Arka Plan (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `${g} için ${cnt} ${k} maddesini tarihsel açıklamalar, kaynaklar ve çapraz bağlantılarla inceleyin.`,
    editNotice: "Bu maddede bir hata mı gördünüz veya geliştirmek mi istiyorsunuz? Doğrudan burada düzenleyerek GitHub PR oluşturabilirsiniz. Kabul edilip yayınlandığında adınız bu sayfada ve Steam Atölye teşekkürlerinde yer alır.",
    editEntryBtn: 'Maddeyi düzenle',
    editNoticeBtn: 'Steam Atölye',
    homeDesc: (loc, eu5, all) => `Etkileşimli Europa Universalis V haritası: ${loc.toLocaleString()} konumdan herhangi birine tıklayıp tarihini okuyun. 11 dilde ${eu5.toLocaleString()} EU5 maddesi (karakterler, ülkeler, kültürler, hanedanlar ve dahası), ayrıca EU4, CK3 ve Victoria 3 ile toplam ${all.toLocaleString()} madde.`,
    eu5Lead: (n) => `H2O'nun üç Europa Universalis V açıklama modundaki ${n.toLocaleString()} maddenin tamamı, 11 resmî dilde. Haritada herhangi bir konuma tıklayın.`,
    portalLead: (game, n, langs) => `${game} açıklama modundaki ${n.toLocaleString()} maddenin tamamı (${langs} dil); kategori dizini, filtrelenebilir tablolar ve çapraz bağlantılarla.`,
    changelogDesc: 'Altı Paradox açıklama modunun madde madde değişiklikleri.',
    mapLoading: 'Harita yükleniyor', mapDetails: 'Ayrıntılı katmanlar yükleniyor', mapDetailError: 'Ayrıntılı katmanlar kullanılamıyor',
    mapFinding: 'Konum aranıyor', mapEmpty: 'Burada konum yok', mapPickError: 'Arama başarısız. Yeniden denemek için tıklayın.',
    zoomIn: 'Yakınlaştır', zoomOut: 'Uzaklaştır', coast: 'Kıyı şeritleri: Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} madde`, unchanged: 'Bu sürümde metin değişikliği yok.',
    pages: 'Sayfalar', prev: 'Önceki', next: 'Sonraki',
  },
  ja: {
    site: 'H2O Paradox Mod Wiki', list: '索引', random: 'ランダム', changelog: '更新履歴', search: '4作品を横断検索…',
    allGames: 'すべて', sources: '出典', from: '収録MOD', onMap: '地図で見る', community: 'コミュニティ',
    notfound: '記事が見つかりません', workshop: 'Steam ワークショップ', collection: 'EU5 コレクション', home: 'ホーム',
    map: '地図', entriesN: '件', readMore: '全文を読む', more: 'すべて表示',
    fallbackNotice: (avail) => `このMODは現在この言語に未対応です（対応：${avail}）。英語本文を表示しています。`,
    noresult: '一致する記事がありません', loading: '読み込み中', filterAll: '絞り込み…', browseAll: '一覧を見る',
    hubTitle: 'H2O Paradox Mod Wiki — EU5マップ・CK3・EU4・Victoria 3 歴史解説',
    homeTitle: 'Europa Universalis V インタラクティブマップ＆Wiki',
    portalTitle: (g) => `${g} 歴史解説 Wiki`,
    articleTitle: (name, short) => `${name} — 歴史・解説（${short}）| H2O Wiki`,
    listDesc: (g, k, cnt) => `${g} の「${k}」全 ${cnt} 件を歴史解説・出典・相互リンク付きで一覧表示。`,
    editNotice: 'この記事の誤りの修正や改善提案がありますか？ここから直接編集して GitHub PR を作成できます。採用・公開後、お名前とリンクを本ページと Steam ワークショップの謝辞に掲載します。',
    editEntryBtn: 'この記事を編集',
    editNoticeBtn: 'ワークショップ',
    homeDesc: (loc, eu5, all) => `Europa Universalis V のインタラクティブマップ。${loc.toLocaleString()} のロケーションのどれかをクリックすると、その歴史を読めます。人物・国家・文化・王朝などを含む EU5 の記事 ${eu5.toLocaleString()} 件（11 言語）に加え、EU4・CK3・Victoria 3 も収録し、合計 ${all.toLocaleString()} 件。`,
    eu5Lead: (n) => `H2O の Europa Universalis V 向け説明MOD 3 本の全 ${n.toLocaleString()} 件を 11 の公式言語で収録。地図上の任意のロケーションをクリックしてください。`,
    portalLead: (game, n, langs) => `${game} 説明MOD の全 ${n.toLocaleString()} 件（${langs} 言語）。カテゴリ索引、絞り込み表、相互リンク付き。`,
    changelogDesc: 'Paradox 説明MOD 6 本の記事ごとの変更差分。',
    mapLoading: '地図を読み込み中', mapDetails: '詳細レイヤーを読み込み中', mapDetailError: '詳細レイヤーを読み込めません',
    mapFinding: 'ロケーションを検索中', mapEmpty: 'ここにはロケーションがありません', mapPickError: '検索に失敗しました。クリックで再試行します。',
    zoomIn: '拡大', zoomOut: '縮小', coast: '海岸線：Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')} 件`, unchanged: 'この版では本文の変更はありません。',
    pages: 'ページ', prev: '前へ', next: '次へ',
  },
  ko: {
    site: 'H2O 패러독스 모드 위키', list: '색인', random: '무작위', changelog: '변경 기록', search: '4개 게임 통합 검색…',
    allGames: '전체', sources: '참고 자료', from: '수록 모드', onMap: '지도에서 보기', community: '커뮤니티',
    notfound: '항목을 찾을 수 없습니다', workshop: 'Steam 창작마당', collection: 'EU5 모음집', home: '홈',
    map: '지도', entriesN: '항목', readMore: '전문 보기', more: '모두 보기',
    fallbackNotice: (avail) => `이 모드는 아직 해당 언어를 지원하지 않습니다(지원: ${avail}). 영문 본문을 표시합니다.`,
    noresult: '검색 결과 없음', loading: '불러오는 중', filterAll: '필터…', browseAll: '전체 보기',
    hubTitle: 'H2O 패러독스 모드 위키 — EU5 지도, CK3, EU4, 빅토리아 3 역사 해설',
    homeTitle: '유로파 유니버설리스 V 인터랙티브 지도 및 위키',
    portalTitle: (g) => `${g} 역사 설명 위키`,
    articleTitle: (name, short) => `${name} — 역사 및 배경 (${short}) | H2O 위키`,
    listDesc: (g, k, cnt) => `${g}의 ${k} 항목 ${cnt}개 전체를 역사 설명, 참고 자료, 상호 링크와 함께 살펴보세요.`,
    editNotice: '이 항목의 오류를 수정하거나 개선하고 싶으신가요? 여기에서 바로 편집해 GitHub PR을 보낼 수 있습니다. 채택되어 배포되면 이름과 링크가 이 페이지와 Steam 창작마당 감사의 글에 기재됩니다.',
    editEntryBtn: '이 항목 편집',
    editNoticeBtn: '창작마당',
    homeDesc: (loc, eu5, all) => `유로파 유니버설리스 V 인터랙티브 지도: ${loc.toLocaleString()}개 지역 중 아무 곳이나 클릭하면 그 역사를 읽을 수 있습니다. 인물·국가·문화·왕조 등 EU5 항목 ${eu5.toLocaleString()}개(11개 언어)와 EU4·CK3·빅토리아 3까지 모두 ${all.toLocaleString()}개 항목.`,
    eu5Lead: (n) => `H2O의 유로파 유니버설리스 V 설명 모드 3종에 수록된 ${n.toLocaleString()}개 항목 전체를 11개 공식 언어로 제공합니다. 지도에서 아무 지역이나 클릭해 보세요.`,
    portalLead: (game, n, langs) => `${game} 설명 모드의 ${n.toLocaleString()}개 항목 전체(${langs}개 언어). 분류 색인, 필터 표, 상호 링크를 제공합니다.`,
    changelogDesc: '패러독스 설명 모드 6종의 항목별 변경 내역.',
    mapLoading: '지도 불러오는 중', mapDetails: '세부 레이어 불러오는 중', mapDetailError: '세부 레이어를 불러올 수 없습니다',
    mapFinding: '지역 찾는 중', mapEmpty: '이곳에는 지역이 없습니다', mapPickError: '검색에 실패했습니다. 클릭하면 다시 시도합니다.',
    zoomIn: '확대', zoomOut: '축소', coast: '해안선: Natural Earth',
    changes: (n) => `${n.toLocaleString('en-US')}개 항목`, unchanged: '이 버전에서는 본문 변경이 없습니다.',
    pages: '페이지', prev: '이전', next: '다음',
  },
}

export function ui(lang) {
  return { ...UI.en, ...(UI[lang] || {}) }
}

export const KINDS = {
  // EU5
  location: { zh: '地块', en: 'Locations', fr: 'Lieux', de: 'Orte', es: 'Ubicaciones', pt: 'Locais', pl: 'Lokacje', ru: 'Локации', tr: 'Konumlar', ja: 'ロケーション', ko: '지역' },
  character: { zh: '人物', en: 'Characters', fr: 'Personnages', de: 'Charaktere', es: 'Personajes', pt: 'Personagens', pl: 'Postacie', ru: 'Персонажи', tr: 'Karakterler', ja: '人物', ko: '인물' },
  country: { zh: '国家', en: 'Countries', fr: 'Pays', de: 'Länder', es: 'Países', pt: 'Países', pl: 'Państwa', ru: 'Страны', tr: 'Ülkeler', ja: '国家', ko: '국가' },
  dynasty: { zh: '王朝', en: 'Dynasties', fr: 'Dynasties', de: 'Dynastien', es: 'Dinastías', pt: 'Dinastias', pl: 'Dynastie', ru: 'Династии', tr: 'Hanedanlar', ja: '王朝', ko: '왕조' },
  culture: { zh: '文化', en: 'Cultures', fr: 'Cultures', de: 'Kulturen', es: 'Culturas', pt: 'Culturas', pl: 'Kultury', ru: 'Культуры', tr: 'Kültürler', ja: '文化', ko: '문화' },
  culture_group: { zh: '文化组', en: 'Culture groups', fr: 'Groupes culturels', de: 'Kulturgruppen', es: 'Grupos culturales', pt: 'Grupos culturais', pl: 'Grupy kulturowe', ru: 'Культурные группы', tr: 'Kültür grupları', ja: '文化グループ', ko: '문화권' },
  language: { zh: '语言', en: 'Languages', fr: 'Langues', de: 'Sprachen', es: 'Idiomas', pt: 'Idiomas', pl: 'Języki', ru: 'Языки', tr: 'Diller', ja: '言語', ko: '언어' },
  language_family: { zh: '语族', en: 'Language families', fr: 'Familles linguistiques', de: 'Sprachfamilien', es: 'Familias lingüísticas', pt: 'Famílias linguísticas', pl: 'Rodziny językowe', ru: 'Языковые семьи', tr: 'Dil aileleri', ja: '語族', ko: '어족' },
  religion: { zh: '宗教', en: 'Religions', fr: 'Religions', de: 'Religionen', es: 'Religiones', pt: 'Religiões', pl: 'Religie', ru: 'Религии', tr: 'Dinler', ja: '宗教', ko: '종교' },
  religion_group: { zh: '宗教组', en: 'Religion groups', fr: 'Groupes religieux', de: 'Religionsgruppen', es: 'Grupos religiosos', pt: 'Grupos religiosos', pl: 'Grupy religijne', ru: 'Религиозные группы', tr: 'Din grupları', ja: '宗教グループ', ko: '종교권' },
  religious_school: { zh: '教派学派', en: 'Religious schools', fr: 'Écoles religieuses', de: 'Religiöse Schulen', es: 'Escuelas religiosas', pt: 'Escolas religiosas', pl: 'Szkoły religijne', ru: 'Религиозные школы', tr: 'Dinî ekoller', ja: '宗派・学派', ko: '종파' },
  religious_aspect: { zh: '宗教教义', en: 'Religious aspects', fr: 'Aspects religieux', de: 'Religiöse Aspekte', es: 'Aspectos religiosos', pt: 'Aspectos religiosos', pl: 'Aspekty religijne', ru: 'Религиозные аспекты', tr: 'Dinî öğretiler', ja: '教義', ko: '교리' },
  god: { zh: '神祇', en: 'Gods', fr: 'Dieux', de: 'Götter', es: 'Dioses', pt: 'Deuses', pl: 'Bóstwa', ru: 'Божества', tr: 'Tanrılar', ja: '神々', ko: '신격' },
  holy_site: { zh: '圣地', en: 'Holy sites', fr: 'Lieux saints', de: 'Heilige Stätten', es: 'Lugares sagrados', pt: 'Lugares sagrados', pl: 'Miejsca święte', ru: 'Святые места', tr: 'Kutsal yerler', ja: '聖地', ko: '성지' },
  chivalric_order: { zh: '骑士团', en: 'Chivalric orders', fr: 'Ordres chevaleresques', de: 'Ritterorden', es: 'Órdenes caballerescas', pt: 'Ordens de cavalaria', pl: 'Zakony rycerskie', ru: 'Рыцарские ордены', tr: 'Şövalye tarikatları', ja: '騎士団', ko: '기사단' },
  community: { zh: '社区贡献', en: 'Community', fr: 'Communauté', de: 'Community', es: 'Comunidad', pt: 'Comunidade', pl: 'Społeczność', ru: 'Сообщество', tr: 'Topluluk', ja: 'コミュニティ', ko: '커뮤니티' },
  // EU4
  province: { zh: '省份', en: 'Provinces', fr: 'Provinces', de: 'Provinzen', es: 'Provincias', pt: 'Províncias', pl: 'Prowincje', ru: 'Провинции', tr: 'Eyaletler', ja: 'プロヴィンス', ko: '프로빈스' },
  wonder: { zh: '伟大工程与奇观', en: 'Great Projects', fr: 'Grands projets', de: 'Großprojekte', es: 'Grandes proyectos', pt: 'Grandes projetos', pl: 'Wielkie projekty', ru: 'Великие проекты', tr: 'Büyük Projeler', ja: '大事業', ko: '위대한 기념물' },
  // CK3
  hegemony: { zh: '霸权', en: 'Hegemonies', fr: 'Hégémonies', de: 'Hegemonien', es: 'Hegemonías', pt: 'Hegemonias', pl: 'Hegemonie', ru: 'Гегемонии', tr: 'Hegemonyalar', ja: '覇権国', ko: '패권국' },
  empire: { zh: '帝国', en: 'Empires', fr: 'Empires', de: 'Kaiserreiche', es: 'Imperios', pt: 'Impérios', pl: 'Cesarstwa', ru: 'Империи', tr: 'İmparatorluklar', ja: '帝国', ko: '제국' },
  titular_empire: { zh: '名义帝国', en: 'Titular empires', fr: 'Empires titulaires', de: 'Titularkaiserreiche', es: 'Imperios titulares', pt: 'Impérios titulares', pl: 'Cesarstwa tytularne', ru: 'Титулярные империи', tr: 'Unvansal imparatorluklar', ja: '名目帝国', ko: '명목 제국' },
  kingdom: { zh: '王国', en: 'Kingdoms', fr: 'Royaumes', de: 'Königreiche', es: 'Reinos', pt: 'Reinos', pl: 'Królestwa', ru: 'Королевства', tr: 'Krallıklar', ja: '王国', ko: '왕국' },
  titular_kingdom: { zh: '名义王国', en: 'Titular kingdoms', fr: 'Royaumes titulaires', de: 'Titularkönigreiche', es: 'Reinos titulares', pt: 'Reinos titulares', pl: 'Królestwa tytularne', ru: 'Титулярные королевства', tr: 'Unvansal krallıklar', ja: '名目王国', ko: '명목 왕국' },
  duchy: { zh: '公国', en: 'Duchies', fr: 'Duchés', de: 'Herzogtümer', es: 'Ducados', pt: 'Ducados', pl: 'Księstwa', ru: 'Герцогства', tr: 'Dükalıklar', ja: '公爵領', ko: '공작령' },
  titular_duchy: { zh: '名义公国', en: 'Titular duchies', fr: 'Duchés titulaires', de: 'Titularherzogtümer', es: 'Ducados titulares', pt: 'Ducados titulares', pl: 'Księstwa tytularne', ru: 'Титулярные герцогства', tr: 'Unvansal dükalıklar', ja: '名目公爵領', ko: '명목 공작령' },
  county: { zh: '伯爵领', en: 'Counties', fr: 'Comtés', de: 'Grafschaften', es: 'Condados', pt: 'Condados', pl: 'Hrabstwa', ru: 'Графства', tr: 'Kontluklar', ja: '伯爵領', ko: '백작령' },
  barony: { zh: '男爵领', en: 'Baronies', fr: 'Baronnies', de: 'Baronien', es: 'Baronías', pt: 'Baronias', pl: 'Baronie', ru: 'Баронства', tr: 'Baronluklar', ja: '男爵領', ko: '남작령' },
  house: { zh: '家族', en: 'Houses', fr: 'Maisons', de: 'Häuser', es: 'Casas', pt: 'Casas', pl: 'Rody', ru: 'Дома', tr: 'Haneler', ja: '家門', ko: '가문' },
  heritage: { zh: '文化传承', en: 'Heritages', fr: 'Héritages', de: 'Abstammungen', es: 'Herencias', pt: 'Heranças', pl: 'Dziedzictwa', ru: 'Наследия', tr: 'Miraslar', ja: '系統', ko: '유산' },
  project: { zh: '伟大工程', en: 'Great Projects', fr: 'Grands projets', de: 'Großprojekte', es: 'Grandes proyectos', pt: 'Grandes projetos', pl: 'Wielkie projekty', ru: 'Великие проекты', tr: 'Büyük Projeler', ja: '大事業', ko: '대규모 사업' },
  // Victoria 3
  region: { zh: '战略地区', en: 'Strategic regions', fr: 'Régions stratégiques', de: 'Strategische Regionen', es: 'Regiones estratégicas', pt: 'Regiões estratégicas', pl: 'Regiony strategiczne', ru: 'Стратегические регионы', tr: 'Stratejik bölgeler', ja: '戦略地域', ko: '전략 지역' },
  state: { zh: '州', en: 'States', fr: 'États', de: 'Staaten', es: 'Estados', pt: 'Estados', pl: 'Stany', ru: 'Области', tr: 'Eyaletler', ja: '州', ko: '주' },
  hub: { zh: '城市与枢纽', en: 'Cities & Hubs', fr: 'Villes et pôles', de: 'Städte & Knoten', es: 'Ciudades y núcleos', pt: 'Cidades e polos', pl: 'Miasta i węzły', ru: 'Города и узлы', tr: 'Şehirler', ja: '都市・拠点', ko: '도시 및 거점' },
  starting_country: { zh: '开局国家', en: 'Starting countries', fr: 'Pays initiaux', de: 'Startländer', es: 'Países iniciales', pt: 'Países iniciais', pl: 'Państwa początkowe', ru: 'Стартовые страны', tr: 'Başlangıç ülkeleri', ja: '初期国家', ko: '시작 국가' },
  formable_country: { zh: '可成立国家', en: 'Formable countries', fr: 'Pays formables', de: 'Gründbare Länder', es: 'Países formables', pt: 'Países formáveis', pl: 'Państwa do utworzenia', ru: 'Формируемые страны', tr: 'Kurulabilir ülkeler', ja: '建国可能国家', ko: '형성 가능 국가' },
  other_country: { zh: '其他国家', en: 'Other countries', fr: 'Autres pays', de: 'Weitere Länder', es: 'Otros países', pt: 'Outros países', pl: 'Inne państwa', ru: 'Прочие страны', tr: 'Diğer ülkeler', ja: 'その他の国家', ko: '기타 국가' },
  trait: { zh: '州特质', en: 'State traits', fr: 'Traits d’État', de: 'Staatseigenschaften', es: 'Rasgos estatales', pt: 'Traços de Estado', pl: 'Cechy stanów', ru: 'Особенности областей', tr: 'Eyalet özellikleri', ja: '州特性', ko: '주 특성' },
  company: { zh: '历史公司', en: 'Companies', fr: 'Compagnies', de: 'Unternehmen', es: 'Compañías', pt: 'Companhias', pl: 'Kompanie', ru: 'Компании', tr: 'Şirketler', ja: '企業', ko: '기업' },
  good: { zh: '特产与商品', en: 'Prestige goods', fr: 'Biens de prestige', de: 'Prestigegüter', es: 'Bienes de prestigio', pt: 'Bens de prestígio', pl: 'Towary prestiżowe', ru: 'Престижные товары', tr: 'Prestij malları', ja: '名産品', ko: '명품' },
  monument: { zh: '奇观建筑', en: 'Monuments', fr: 'Monuments', de: 'Monumente', es: 'Monumentos', pt: 'Monumentos', pl: 'Monumenty', ru: 'Монументы', tr: 'Anıtlar', ja: 'モニュメント', ko: '기념물' },
}

export const FIELDS = {
  id: { zh: '编号', en: 'ID' },
  category: { zh: '类型', en: 'Type' },
  owner: { zh: '1337 年归属', en: 'Owner (1337)' },
  owner_1444: { zh: '1444 年归属', en: 'Owner (1444)' },
  owner_1836: { zh: '1836 年归属', en: 'Owner (1836)' },
  culture: { zh: '文化', en: 'Culture' },
  religion: { zh: '宗教', en: 'Religion' },
  faith: { zh: '信仰', en: 'Faith' },
  life: { zh: '生卒', en: 'Life' },
  country: { zh: '国家', en: 'Country' },
  birth: { zh: '出生地', en: 'Birthplace' },
  dynasty: { zh: '王朝', en: 'Dynasty' },
  capital: { zh: '首府', en: 'Capital' },
  overlord: { zh: '宗主', en: 'Overlord' },
  liege: { zh: '上级法理', en: 'De jure liege' },
  holder_1066: { zh: '1066 年领主', en: 'Holder (1066)' },
  group: { zh: '所属', en: 'Group' },
  heritage: { zh: '文化传承', en: 'Heritage' },
  language: { zh: '语言', en: 'Language' },
  location: { zh: '位置', en: 'Location' },
  province: { zh: '所属省份', en: 'Province' },
  state: { zh: '所属州', en: 'State' },
  region: { zh: '战略地区', en: 'Strategic region' },
  type: { zh: '类型', en: 'Type' },
  home: { zh: '发源地', en: 'Home' },
  count: { zh: '1337 年地块数', en: 'Locations (1337)' },
  trade_goods: { zh: '商品', en: 'Trade goods' },
  development: { zh: '发展度', en: 'Development' },
  starting_tier: { zh: '初始等级', en: 'Starting tier' },
  arable_land: { zh: '可耕地', en: 'Arable land' },
  wikidata: { zh: 'Wikidata', en: 'Wikidata' },
}

export const RELS = {
  characters: { zh: '人物', en: 'Characters' },
  members: { zh: '成员', en: 'Members' },
  capital_of: { zh: '以此为首都的国家', en: 'Capital of' },
  holy_here: { zh: '这里的圣地', en: 'Holy sites here' },
  countries: { zh: '国家', en: 'Countries' },
  owned: { zh: '1337 年领有的地块', en: 'Locations held in 1337' },
  siblings: { zh: '同省其他地块', en: 'Other locations in this province' },
  neighbors: { zh: '相邻省份', en: 'Neighboring provinces' },
  wonders_here: { zh: '本省奇观', en: 'Great projects here' },
  sub_titles: { zh: '下辖法理领地', en: 'De jure vassal titles' },
  titles: { zh: '相关头衔', en: 'Titles held' },
  states: { zh: '包含州 / 相关州', en: 'States' },
  hubs: { zh: '州内城市与枢纽', en: 'Cities & hubs' },
  traits: { zh: '州特质', en: 'State traits' },
}

export const humanizeKind = (k) => String(k || '').split('_').filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join(' ')
export const kindLabel = (k, lang) => KINDS[k]?.[lang] || KINDS[k]?.en || humanizeKind(k)

export function gameKinds(game, buildGames = null) {
  const base = GAMES[game]?.kinds || []
  const dyn = buildGames?.[game]?.kinds || Object.keys(buildGames?.[game]?.counts || {})
  if (!dyn.length) return base
  const seen = new Set(base)
  const out = [...base]
  for (const k of dyn) {
    if (!seen.has(k)) {
      seen.add(k)
      out.push(k)
    }
  }
  return out
}

export function modKinds(mid, buildGames = null) {
  const m = MODS[mid]
  if (!m) return []
  const g = GAMES[m.game]
  if (!g) return m.kinds || []
  if (g.mods.length === 1) return gameKinds(m.game, buildGames)
  if (String(mid) === '3838927963') {
    return gameKinds('eu5', buildGames).filter((k) => k !== 'location' && k !== 'character')
  }
  return m.kinds || []
}
export const fieldLabel = (k, lang) => FIELDS[k]?.[lang] || FIELDS[k]?.en || k
export const relLabel = (k, lang) => RELS[k]?.[lang] || RELS[k]?.en || k
export const gameName = (g, lang) => GAMES[g]?.name?.[lang] || GAMES[g]?.name?.en || g
export const gameShort = (g, lang) => GAMES[g]?.short?.[lang] || GAMES[g]?.short?.en || g.toUpperCase()
export const modName = (id, lang) => MODS[id]?.[lang] || MODS[id]?.en || String(id)

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export function fnv(s) {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return h
}

export function bucketOf(game, kind) {
  if (game === 'eu5') return kind === 'location' ? 'location' : kind === 'character' ? 'character' : 'other'
  return 'all'
}

export function entryKey(game, kind, id) {
  return (game === 'eu5' && (kind === 'location' || kind === 'character')) ? id : `${kind}:${id}`
}

export function entryPath(lang, game, kind, id) {
  const pref = GAMES[game]?.prefix || ''
  return `/${lang}/${pref}${kind}/${encodeURIComponent(id)}`
}

export function gameHomePath(lang, game) {
  const pref = GAMES[game]?.prefix || ''
  return `/${lang}/${pref}`
}

export function listPath(lang, game, kind) {
  const pref = GAMES[game]?.prefix || ''
  return `/${lang}/${pref}list/${kind}`
}

export function effectiveLang(game, lang) {
  return GAME_LANGS[game]?.includes(lang) ? lang : 'en'
}

// 渲染内嵌站内超链接 ⟪kind:id|surface⟫ -> <a class="wl" href="...">surface</a>
const LINK_RE = /⟪([a-z_]+):([^|⟫]+)\|([^⟫]+)⟫/g

export function renderRichText(text, lang, game) {
  let out = ''
  let last = 0
  for (const m of String(text || '').matchAll(LINK_RE)) {
    out += esc(text.slice(last, m.index))
    const [, kind, id, surface] = m
    out += `<a class="wl" href="${entryPath(lang, game, kind, id)}">${esc(surface)}</a>`
    last = m.index + m[0].length
  }
  out += esc(String(text || '').slice(last))
  return out
}

export function stripLinks(text) {
  return String(text || '').replace(LINK_RE, '$3')
}

export function markdownLinks(text, lang, game) {
  return String(text || '').replace(LINK_RE, (_, kind, id, surface) => `[${surface}](${SITE}${entryPath(lang, game, kind, id)})`)
}

export function paras(text) {
  return String(text || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
}

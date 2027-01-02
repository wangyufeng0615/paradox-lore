import MOD_VERSIONS from './mod-versions.js'
// 四作 11 语共享元数据、翻译词典、分片寻址与站内超链接渲染（Worker 与浏览器共用）

export const SITE = 'https://lore.wangyufeng.org'
export const CK3_EVENTS_MOD_ID = '3865758641'
export const CK3_FIXES_MOD_ID = '3868481531'
export const EU5_FIXES_MOD_ID = '3868481988'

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
    mods: ['3830305546', '3833397845', '3838927963', '3864936534', EU5_FIXES_MOD_ID],
    defaultKind: 'location',
    kinds: ['location', 'character', 'event', 'country', 'dynasty', 'culture', 'culture_group', 'language', 'language_family',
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
    mods: ['3846107142', CK3_EVENTS_MOD_ID, CK3_FIXES_MOD_ID],
    defaultKind: 'county',
    kinds: ['hegemony', 'event', 'empire', 'titular_empire', 'kingdom', 'titular_kingdom', 'duchy', 'titular_duchy', 'county', 'barony',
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
  3864936534: { game: 'eu5', repo: 'eu5-more-historical-events', ver: '1.0.0', zh: 'EU5 更多历史事件', en: 'EU5 More Historical Events', kinds: ['event'] },
  3868481988: { game: 'eu5', repo: 'eu5-historical-relationships-fix', ver: '1.0.0', showcase: 'fixes', kinds: [],
    zh: 'EU5 历史人物关系修正', en: 'EU5 Historical Relationships Fix', fr: 'EU5 Correction des relations historiques',
    de: 'EU5 Korrektur historischer Beziehungen', es: 'EU5 Corrección de relaciones históricas', pt: 'EU5 Correção de Relações Históricas',
    pl: 'EU5 Poprawka relacji historycznych', ru: 'EU5 Исправление исторических связей', tr: 'EU5 Tarihsel İlişkiler Düzeltmesi',
    ja: 'EU5 歴史的人物関係の修正', ko: 'EU5 역사적 인물 관계 수정' },
  3833082096: { game: 'eu4', repo: 'eu4-province-descriptions', ver: '1.3.2', zh: 'EU4 每省历史与奇观介绍', en: 'EU4 Province & Great Project Descriptions', kinds: ['province', 'wonder'] },
  3846107142: { game: 'ck3', repo: 'ck3-descriptions-expanded', ver: '1.4.1', zh: 'CK3 更多词条描述', en: 'CK3 Descriptions Expanded', kinds: GAMES.ck3.kinds.filter((k) => k !== 'event') },
  3865758641: { game: 'ck3', repo: 'ck3-historical-echoes', ver: '1.0.0', zh: 'CK3 更多历史事件', en: 'CK3 More Historical Events', kinds: ['event'] },
  3868481531: { game: 'ck3', repo: 'ck3-historical-relationships-fix', ver: '1.0.0', showcase: 'fixes', kinds: [],
    zh: 'CK3 历史人物关系修正', en: 'CK3 Historical Relationships Fix', fr: 'CK3 Correction des relations historiques',
    de: 'CK3 Korrektur historischer Beziehungen', es: 'CK3 Corrección de relaciones históricas', pt: 'CK3 Correção de Relações Históricas',
    pl: 'CK3 Poprawka relacji historycznych', ru: 'CK3 Исправление исторических связей', tr: 'CK3 Tarihsel İlişkiler Düzeltmesi',
    ja: 'CK3 歴史的人物関係の修正', ko: 'CK3 역사적 인물 관계 수정' },
  3845677160: { game: 'v3', repo: 'v3-descriptions-expanded', ver: '1.3.0', zh: '维多利亚 3 更多词条描述', en: 'Victoria 3 Descriptions Expanded', kinds: GAMES.v3.kinds },
}
// 版本号由 build/build_data.py 按各仓库最新发布标签生成，覆盖上面的占位值
for (const [id, ver] of Object.entries(MOD_VERSIONS)) if (MODS[id]) MODS[id].ver = ver

export const UI = {
  zh: {
    site: 'H2O 的 P 社 Mod 百科', list: '条目索引', random: '随机', changelog: '更新日志', search: '跨四作搜索词条…',
    allGames: '全部', sources: '参考资料', from: '出自模组', onMap: '在地图上查看', community: '社区贡献',
    notfound: '没有找到这个条目', workshop: '创意工坊', subscribeSteam: 'Steam 订阅 Mod', collection: 'EU5 三件套合集', home: '首页',
    map: '地图', mapLoading: '正在加载矢量地图', mapDetails: '正在加载矢量地图', mapDetailError: '矢量图层暂时无法载入', mapTilesLoading: '正在加载地块图层', openMap: '交互地图', openPortal: '进入百科',
    mapFinding: '正在查询地块', mapEmpty: '这里没有地块', mapPickError: '查询失败，点击地块可重试',
    zoomIn: '放大地图', zoomOut: '缩小地图', coast: '海岸线：Natural Earth',
    entriesN: '篇', locsN: '个地块', peopleN: '位人物', readMore: '阅读全文', more: '显示全部',
    changes: (n) => `${n.toLocaleString('en-US')} 个条目`, unchanged: '这一版没有改动正文。',
    pages: '分页', prev: '上一页', next: '下一页',
    fallbackNotice: (avail) => `该模组暂未覆盖当前语言（已支持：${avail}），以下展示英文正文。`,
    siteDesc: 'H2O 制作的八款 P 社历史与描述 Mod 全量多语种百科：涵盖《欧陆风云 5》《欧陆风云 4》《十字军之王 3》《维多利亚 3》全部历史词条与古画事件。',
    eu5Lead: (n) => `收录 H2O 为《欧陆风云 5》制作的四款历史与描述 Mod 全部 ${n.toLocaleString()} 篇条目（11 种官方语言），涵盖地图词条与 2,300+ 历史事件古画。`,
    evHistorical: '史实背景', evChoices: '事件抉择', evHistBadge: '史实选项', evArtSource: '画作档案', evAllPacks: '全部地区与主题', evAllEras: '全部时期', evAllTracks: '全部事件类型', evSearchPlaceholder: '搜索事件名、国家、年份、画作或画家…', evCk3SearchPlaceholder: '搜索事件名、领地、年份、画作、馆藏或画家…',
    portalLead: (game, n, langs) => `收录《${game}》历史与描述 Mod 全部 ${n.toLocaleString()} 篇词条（支持 ${langs} 种官方语言），支持分类浏览、筛选表格与站内词条互链。`,
    changelogDesc: '八款 P 社历史与描述 Mod 历次更新的逐条正文对比。',
    pickHint: '点击地图上的任意地块，这里会列出模组里与它相关的全部条目。',
    noresult: '没有匹配的词条', loading: '正在载入', filterAll: '搜索全部列…', rowsCount: (a, b) => `${a.toLocaleString()} / ${b.toLocaleString()}`,
    supportedLangs: '支持语种', langsN: (n) => `${n} 种语言`, browseAll: '查看全部',
    hubTitle: 'H2O 的 P 社 Mod 百科 — 欧陆风云5交互地图、CK3、EU4 与维多利亚3历史词条',
    homeTitle: '欧陆风云 5 交互地图与词条百科',
    portalTitle: (g) => `${g} 历史词条百科`,
    articleTitle: (name, _short, game) => `${name} — 历史背景与词条（${game}）| H2O P社百科`,
    listDesc: (g, k, cnt) => `浏览《${g}》全部 ${cnt} 篇${k}历史词条，含背景介绍、参考资料与站内关联。`,
    editNotice: '欢迎一起打磨这条历史词条！你可以直接在页面上修改，也可以让你的 AI Agent 帮你核查史实并提交，最后由站主审核合入游戏与百科，采纳后署名致谢。',
    editEntryBtn: '一起完善词条',
    editAgentBtn: '用 AI Agent 帮改',
    editNoticeBtn: '创意工坊留言',
    editCopyLink: '复制词条链接',
    editLinkCopied: '已复制',
    hubContribText: '欢迎一起完善百科！任意词条都支持直接在页面上编辑，也支持交给你的 AI Agent 帮忙修订，最终由站主审核并同步进游戏 Mod。',
    hubContribLink: '社区提交记录',
    hubAgentLink: 'AI Agent 指南',
    editModalTitle: '一起完善词条',
    editFallbackWarn: (ln) => `当前编辑的是${ln}版正文（该语种暂以此版本显示）。`,
    editWriteTab: '页面直接改',
    editDiffTab: '查看改动',
    editAgentTab: '用 AI Agent 改',
    editNoDiff: '还没有改动正文，试着在上面修改几个字吧',
    editCatCorrection: '史实纠错',
    editCatImprovement: '润色扩写',
    editCatTranslation: '翻译改进',
    editCatOther: '其他',
    editReasonPh: '简单说明改了什么或原因（选填，例如：修正年份、补充背景）',
    editMoreOptions: '补充修改类型或参考资料链接（选填）',
    editSourcesPh: '参考资料链接，每行一条 https://...（选填）',
    editCreditNamePh: '署名致谢（选填，留空则匿名提交）',
    editCreditHint: '采纳随 Mod 发版后，你的署名与链接会展示在本词条页及 Steam 创意工坊致谢名单中。',
    editCreditUrlPh: '个人主页链接 https://...（选填）',
    editPlatWorkshop: 'Steam 创意工坊',
    editPlatBilibili: 'B 站',
    editPlatReddit: 'Reddit',
    editPlatGithub: 'GitHub',
    editPlatWiki: 'Lore 百科',
    editPlatOther: '其他',
    editSubmit: '提交修改建议',
    editSubmitting: '正在提交…',
    editCancel: '取消',
    editFooterHint: '站主审核通过后同步进游戏与百科',
    editViewGhPrs: '审核记录',
    editDraftRestored: '已为你恢复上次未提交的草稿',
    editResetDraft: '还原原文',
    editConfirmDiscard: '你还有未提交的修改，确定放弃并关闭吗？',
    editSuccessPrTitle: '修改建议已收到！',
    editSuccessQueueTitle: '修改建议已收到！',
    editSuccessPrDesc: '感谢你一起完善百科！站主会尽快审核，采纳后将随 Mod 发版同步进游戏与本词条页。',
    editSuccessQueueDesc: '感谢你一起完善百科！站主会尽快审核，采纳后将随 Mod 发版同步进游戏与本词条页。',
    editViewPrBtn: '查看审核进度',
    editClose: '返回词条',
    editAgentLead: '不想手动逐字改？把下面这段指令一键复制发给你的 AI Agent（如 Claude、ChatGPT、Codex、Cursor 等），它会自动读取词条原文、核查史实并帮你起草或直接提交修改，最后由站主审核把关。',
    editAgentCopyBtn: '一键复制给 AI Agent',
    editAgentCopied: '已复制指令',
    editAgentCopyMd: '复制原文 .md 链接',
    editAgentDocs: 'Agent 协作规范',
    editAgentBack: '把 AI 改好的正文贴回编辑页 →',
    editErrNoChange: '正文还没有变动，请修改后再提交',
    editErrShort: '词条正文至少需要 5 个字符',
    editErrTurnstile: '请先勾选下方的人机验证',
    editErrTurnstileBlocked: '人机验证未能加载（可能被广告拦截或网络屏蔽）。请放行 challenges.cloudflare.com 后重试，或切到「用 AI Agent 改」/ 创意工坊反馈。',
    homeDesc: (loc, eu5, all) => `《欧陆风云 5》交互地图：点开 ${loc.toLocaleString()} 个地块中的任意一个即可阅读历史介绍；另收录人物、国家、文化、王朝等，EU5 共 ${eu5.toLocaleString()} 篇（11 种语言），连同欧陆风云 4、十字军之王 3、维多利亚 3 合计 ${all.toLocaleString()} 篇词条。`,
  },
  en: {
    site: "H2O's Paradox Mod Wiki", list: 'Index', random: 'Random', changelog: 'Changelog', search: 'Search all 4 games…',
    allGames: 'All', sources: 'References', from: 'From the mod', onMap: 'View on map', community: 'Community',
    notfound: 'No such entry', workshop: 'Steam Workshop', subscribeSteam: 'Subscribe on Steam', collection: 'EU5 Mod Collection', home: 'Home',
    map: 'Map', mapLoading: 'Loading vector map', mapDetails: 'Loading vector map', mapDetailError: 'Vector layers unavailable', mapTilesLoading: 'Loading map tiles', openMap: 'Interactive map', openPortal: 'Open wiki',
    mapFinding: 'Looking up location', mapEmpty: 'No location here', mapPickError: 'Lookup failed. Click to retry.',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', coast: 'Coastlines: Natural Earth',
    entriesN: 'entries', locsN: 'locations', peopleN: 'characters', readMore: 'Read full entry', more: 'Show all',
    changes: (n) => `${n.toLocaleString('en-US')} entries`, unchanged: 'No text changes in this version.',
    pages: 'Pages', prev: 'Previous', next: 'Next',
    fallbackNotice: (avail) => `This mod is not yet translated into this language (available: ${avail}). Showing English text.`,
    siteDesc: "Multilingual wiki of historical descriptions and illustrated events across H2O's eight Paradox grand strategy mods for EU5, EU4, CK3, and Victoria 3.",
    eu5Lead: (n) => `All ${n.toLocaleString()} entries from H2O's four Europa Universalis V lore & event mods in 11 official languages, including interactive map entries and 2,300+ illustrated historical events.`,
    evHistorical: 'Historical Context', evChoices: 'Event Choices', evHistBadge: 'Historical', evArtSource: 'Artwork archive', evAllPacks: 'All regions & themes', evAllEras: 'All eras', evAllTracks: 'All event types', evSearchPlaceholder: 'Search events, countries, years, paintings, or artists…', evCk3SearchPlaceholder: 'Search events, titles, years, artworks, museums, or artists…',
    portalLead: (game, n, langs) => `All ${n.toLocaleString()} entries from H2O's ${game} lore mods (${langs} languages), with category index, filterable tables and cross-links.`,
    changelogDesc: 'Entry-by-entry diffs across all Paradox lore & event mods.',
    pickHint: 'Click any location on the map to see every related mod entry.',
    noresult: 'No matching entries', loading: 'Loading', filterAll: 'Filter all columns…', rowsCount: (a, b) => `${a.toLocaleString()} / ${b.toLocaleString()}`,
    supportedLangs: 'Languages', langsN: (n) => `${n} languages`, browseAll: 'Browse all',
    hubTitle: "H2O's Paradox Mod Wiki — EU5 Map, CK3, EU4 & Victoria 3 Lore",
    homeTitle: 'Europa Universalis V Interactive Map & Wiki',
    portalTitle: (g) => `${g} Historical Descriptions Wiki`,
    articleTitle: (name, short) => `${name} — History & Lore (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `Browse all ${cnt} ${k} in ${g} with historical descriptions, sources, and cross-links on H2O's Paradox Mod Wiki.`,
    editNotice: 'Welcome to help improve this entry! Edit directly on the page or let your AI Agent research and suggest edits. The site owner reviews every change before syncing it to the mod and wiki with your credit.',
    editEntryBtn: 'Help improve this entry',
    editAgentBtn: 'Edit with AI Agent',
    editNoticeBtn: 'Workshop comments',
    editCopyLink: 'Copy link',
    editLinkCopied: 'Copied',
    hubContribText: 'Welcome to help shape this wiki! Edit any entry right on the page or ask your AI Agent to help — the site owner reviews and syncs accepted edits into the mods.',
    hubContribLink: 'Community edits',
    hubAgentLink: 'AI Agent guide',
    editModalTitle: 'Help improve this entry',
    editFallbackWarn: (ln) => `You are editing the ${ln} entry text (shown as fallback for this language).`,
    editWriteTab: 'Edit here',
    editDiffTab: 'Preview changes',
    editAgentTab: 'Use AI Agent',
    editNoDiff: 'No changes yet — edit the text above to preview your diff.',
    editCatCorrection: 'Factual fix',
    editCatImprovement: 'Polish / expand',
    editCatTranslation: 'Translation',
    editCatOther: 'Other',
    editReasonPh: 'Short note on what changed or why (optional)',
    editMoreOptions: 'Add edit type or reference links (optional)',
    editSourcesPh: 'Reference URLs, one https://... per line (optional)',
    editCreditNamePh: 'Credit name (optional, leave blank to submit anonymously)',
    editCreditHint: 'If accepted and released, your name and link will be credited on this entry and the Steam Workshop.',
    editCreditUrlPh: 'Profile URL https://... (optional)',
    editPlatWorkshop: 'Steam Workshop',
    editPlatBilibili: 'Bilibili',
    editPlatReddit: 'Reddit',
    editPlatGithub: 'GitHub',
    editPlatWiki: 'Lore Wiki',
    editPlatOther: 'Other',
    editSubmit: 'Submit edit',
    editSubmitting: 'Submitting…',
    editCancel: 'Cancel',
    editFooterHint: 'Reviewed by the site owner before release',
    editViewGhPrs: 'Review queue',
    editDraftRestored: 'Restored your unsaved draft',
    editResetDraft: 'Reset to original',
    editConfirmDiscard: 'You have unsaved changes. Discard and close?',
    editSuccessPrTitle: 'Thanks! Your edit is in',
    editSuccessQueueTitle: 'Thanks! Your edit is in',
    editSuccessPrDesc: 'Thanks for helping improve this wiki! The site owner will review your suggestion and sync accepted edits to the mod and wiki.',
    editSuccessQueueDesc: 'Thanks for helping improve this wiki! The site owner will review your suggestion and sync accepted edits to the mod and wiki.',
    editViewPrBtn: 'Track review status',
    editClose: 'Back to entry',
    editAgentLead: 'Prefer working with an AI Agent? Copy the ready-to-use prompt below and send it to Claude, ChatGPT, Codex, Cursor, or your favorite agent. It can read the Markdown source, verify historical facts, and open a PR or draft the revision for you — the site owner reviews everything before release.',
    editAgentCopyBtn: 'Copy prompt for AI Agent',
    editAgentCopied: 'Prompt copied',
    editAgentCopyMd: 'Copy .md source URL',
    editAgentDocs: 'Agent guide',
    editAgentBack: 'Paste AI-revised text back here →',
    editErrNoChange: 'Please make a change to the text before submitting',
    editErrShort: 'Entry text must be at least 5 characters',
    editErrTurnstile: 'Please complete the quick human check below',
    editErrTurnstileBlocked: 'Human check failed to load (possibly blocked by an ad blocker or network filter). Allow challenges.cloudflare.com and retry, or use the AI Agent tab / Steam Workshop.',
    homeDesc: (loc, eu5, all) => `Interactive Europa Universalis V map: click any of ${loc.toLocaleString()} locations to read its history. ${eu5.toLocaleString()} EU5 entries in 11 languages (characters, countries, cultures, dynasties and more), plus EU4, CK3 and Victoria 3, ${all.toLocaleString()} entries in total.`,
  },
  fr: {
    site: 'Wiki Mods Paradox de H2O', list: 'Index', random: 'Aléatoire', changelog: 'Journal', search: 'Rechercher (4 jeux)…',
    allGames: 'Tous', sources: 'Sources', from: 'Issu du mod', onMap: 'Voir sur la carte', community: 'Communauté',
    notfound: 'Article introuvable', workshop: 'Steam Workshop', subscribeSteam: 'S’abonner sur Steam', collection: 'Collection EU5', home: 'Accueil',
    map: 'Carte', entriesN: 'articles', readMore: "Lire l'article", more: 'Tout afficher',
    fallbackNotice: (avail) => `Ce mod n'est pas encore traduit dans cette langue (disponible : ${avail}). Texte affiché en anglais.`,
    noresult: 'Aucun résultat', loading: 'Chargement', filterAll: 'Filtrer…', browseAll: 'Tout voir',
    hubTitle: 'Wiki Mods Paradox de H2O — Carte EU5, CK3, EU4 et Victoria 3',
    homeTitle: "Carte interactive et wiki d'Europa Universalis V",
    portalTitle: (g) => `Wiki de descriptions historiques pour ${g}`,
    articleTitle: (name, short) => `${name} — Histoire & Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Parcourez les ${cnt} entrées « ${k} » de ${g} avec descriptions historiques, sources et liens croisés.`,
    editNotice: "Envie d'améliorer cet article ? Modifiez-le directement ici ou demandez à votre agent IA de vérifier les faits et proposer une révision. L'auteur relit chaque proposition avant publication avec votre crédit.",
    editEntryBtn: 'Améliorer cet article',
    editAgentBtn: 'Via un agent IA',
    editNoticeBtn: 'Steam Workshop',
    editCopyLink: 'Copier le lien',
    editLinkCopied: 'Copié',
    hubContribText: "Participez à ce wiki ! Modifiez n'importe quel article directement sur la page ou avec votre agent IA — chaque proposition est relue par l'auteur.",
    hubContribLink: 'Contributions',
    hubAgentLink: 'Guide Agent IA',
    editModalTitle: 'Améliorer cet article',
    editWriteTab: 'Modifier ici',
    editDiffTab: 'Voir les changements',
    editAgentTab: 'Avec un agent IA',
    editSubmit: 'Envoyer la proposition',
    editFooterHint: "Relu par l'auteur avant publication",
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
    notfound: 'Eintrag nicht gefunden', workshop: 'Steam Workshop', subscribeSteam: 'Auf Steam abonnieren', collection: 'EU5-Kollektion', home: 'Start',
    map: 'Karte', entriesN: 'Einträge', readMore: 'Weiterlesen', more: 'Alle anzeigen',
    fallbackNotice: (avail) => `Dieser Mod ist in dieser Sprache noch nicht verfügbar (${avail}). Englischer Text wird angezeigt.`,
    noresult: 'Keine Treffer', loading: 'Laden', filterAll: 'Filtern…', browseAll: 'Alle anzeigen',
    hubTitle: 'H2Os Paradox-Mod-Wiki — EU5-Karte, CK3, EU4 & Victoria 3 Lore',
    homeTitle: 'Europa Universalis V – interaktive Karte & Wiki',
    portalTitle: (g) => `${g} – Historisches Beschreibungs-Wiki`,
    articleTitle: (name, short) => `${name} — Geschichte & Lore (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `Alle ${cnt} Einträge zu ${k} in ${g} mit historischen Beschreibungen, Quellen und Querverweisen.`,
    editNotice: 'Hilf gern mit, diesen Eintrag zu verbessern! Bearbeite ihn direkt hier oder lass deinen KI-Agenten Fakten prüfen und Änderungen vorschlagen. Der Autor prüft alles vor der Veröffentlichung mit Namensnennung.',
    editEntryBtn: 'Eintrag verbessern',
    editAgentBtn: 'Mit KI-Agent bearbeiten',
    editNoticeBtn: 'Steam Workshop',
    editCopyLink: 'Link kopieren',
    editLinkCopied: 'Kopiert',
    hubContribText: 'Hilf mit, dieses Wiki zu verbessern! Jeder Eintrag lässt sich direkt auf der Seite oder mit deinem KI-Agenten bearbeiten — geprüft vom Autor.',
    hubContribLink: 'Community-Vorschläge',
    hubAgentLink: 'KI-Agent-Leitfaden',
    editModalTitle: 'Eintrag verbessern',
    editWriteTab: 'Hier bearbeiten',
    editDiffTab: 'Änderungen prüfen',
    editAgentTab: 'Mit KI-Agent',
    editSubmit: 'Änderung senden',
    editFooterHint: 'Wird vor dem Release vom Autor geprüft',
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
    notfound: 'Entrada no encontrada', workshop: 'Steam Workshop', subscribeSteam: 'Suscribirse en Steam', collection: 'Colección EU5', home: 'Inicio',
    map: 'Mapa', entriesN: 'entradas', readMore: 'Leer completo', more: 'Mostrar todo',
    fallbackNotice: (avail) => `Este mod aún no está traducido a este idioma (disponible: ${avail}). Mostrando texto en inglés.`,
    noresult: 'Sin resultados', loading: 'Cargando', filterAll: 'Filtrar…', browseAll: 'Ver todo',
    hubTitle: 'Wiki de Mods Paradox de H2O — Mapa EU5, CK3, EU4 y Victoria 3',
    homeTitle: 'Mapa interactivo y wiki de Europa Universalis V',
    portalTitle: (g) => `Wiki de descripciones históricas de ${g}`,
    articleTitle: (name, short) => `${name} — Historia y Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Explora las ${cnt} entradas de ${k} en ${g} con descripciones históricas, referencias y enlaces cruzados.`,
    editNotice: '¡Anímate a mejorar esta entrada! Puedes editarla aquí mismo o pedirle a tu agente de IA que contraste datos y proponga cambios. El autor revisa cada aporte antes de publicarlo con tu crédito.',
    editEntryBtn: 'Mejorar esta entrada',
    editAgentBtn: 'Editar con agente IA',
    editNoticeBtn: 'Steam Workshop',
    editCopyLink: 'Copiar enlace',
    editLinkCopied: 'Copiado',
    hubContribText: '¡Ayuda a mejorar esta wiki! Edita cualquier entrada en la página o con tu agente de IA; el autor revisa cada cambio antes de publicarlo.',
    hubContribLink: 'Aportes',
    hubAgentLink: 'Guía para Agentes IA',
    editModalTitle: 'Mejorar esta entrada',
    editWriteTab: 'Editar aquí',
    editDiffTab: 'Ver cambios',
    editAgentTab: 'Con agente IA',
    editSubmit: 'Enviar sugerencia',
    editFooterHint: 'Revisado por el autor antes de publicar',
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
    notfound: 'Artigo não encontrado', workshop: 'Steam Workshop', subscribeSteam: 'Inscrever-se no Steam', collection: 'Coleção EU5', home: 'Início',
    map: 'Mapa', entriesN: 'artigos', readMore: 'Ler completo', more: 'Mostrar tudo',
    fallbackNotice: (avail) => `Este mod ainda não está disponível neste idioma (disponível: ${avail}). Exibindo texto em inglês.`,
    noresult: 'Nenhum resultado', loading: 'Carregando', filterAll: 'Filtrar…', browseAll: 'Ver tudo',
    hubTitle: 'Wiki de Mods Paradox de H2O — Mapa EU5, CK3, EU4 e Victoria 3',
    homeTitle: 'Mapa interativo e wiki de Europa Universalis V',
    portalTitle: (g) => `Wiki de descrições históricas de ${g}`,
    articleTitle: (name, short) => `${name} — História e Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Explore os ${cnt} artigos de ${k} em ${g} com descrições históricas, referências e links cruzados.`,
    editNotice: 'Ajude a melhorar este artigo! Edite diretamente na página ou peça ao seu agente de IA para revisar e sugerir melhorias. O autor revisa tudo antes de publicar no mod com o seu crédito.',
    editEntryBtn: 'Melhorar este artigo',
    editAgentBtn: 'Editar com agente IA',
    editNoticeBtn: 'Oficina Steam',
    editCopyLink: 'Copiar link',
    editLinkCopied: 'Copiado',
    hubContribText: 'Ajude a construir esta wiki! Edite qualquer artigo na página ou com seu agente de IA — tudo é revisado pelo autor antes de ir ao mod.',
    hubContribLink: 'Contribuições',
    hubAgentLink: 'Guia Agente IA',
    editModalTitle: 'Melhorar este artigo',
    editWriteTab: 'Editar aqui',
    editDiffTab: 'Ver alterações',
    editAgentTab: 'Com agente IA',
    editSubmit: 'Enviar sugestão',
    editFooterHint: 'Revisado pelo autor antes da publicação',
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
    notfound: 'Nie znaleziono wpisu', workshop: 'Steam Workshop', subscribeSteam: 'Subskrybuj na Steam', collection: 'Kolekcja EU5', home: 'Start',
    map: 'Mapa', entriesN: 'wpisów', readMore: 'Czytaj całość', more: 'Pokaż wszystko',
    fallbackNotice: (avail) => `Ten mod nie jest jeszcze przetłumaczony na ten język (dostępne: ${avail}). Wyświetlono tekst angielski.`,
    noresult: 'Brak wyników', loading: 'Ładowanie', filterAll: 'Filtruj…', browseAll: 'Zobacz wszystkie',
    hubTitle: 'Wiki Modów Paradox H2O — Mapa EU5, CK3, EU4 i Victoria 3',
    homeTitle: 'Interaktywna mapa i wiki Europa Universalis V',
    portalTitle: (g) => `${g} – wiki opisów historycznych`,
    articleTitle: (name, short) => `${name} — Historia i Lore (${short}) | Wiki H2O`,
    listDesc: (g, k, cnt) => `Przeglądaj wszystkie ${cnt} wpisów w kategorii ${k} (${g}) z opisami historycznymi i źródłami.`,
    editNotice: 'Pomóż ulepszyć ten wpis! Edytuj bezpośrednio na stronie lub poproś swojego agenta AI o sprawdzenie faktów i propozycję zmian. Autor weryfikuje każdą poprawkę przed publikacją z podaniem autora.',
    editEntryBtn: 'Ulepsz ten wpis',
    editAgentBtn: 'Edytuj z agentem AI',
    editNoticeBtn: 'Warsztat Steam',
    editCopyLink: 'Kopiuj link',
    editLinkCopied: 'Skopiowano',
    hubContribText: 'Współtwórz tę wiki! Edytuj dowolny wpis na stronie lub z pomocą agenta AI — każdą zmianę sprawdza autor przed aktualizacją moda.',
    hubContribLink: 'Zgłoszenia',
    hubAgentLink: 'Przewodnik AI Agent',
    editModalTitle: 'Ulepsz ten wpis',
    editWriteTab: 'Edytuj tutaj',
    editDiffTab: 'Podgląd zmian',
    editAgentTab: 'Z agentem AI',
    editSubmit: 'Wyślij propozycję',
    editFooterHint: 'Sprawdzane przez autora przed wydaniem',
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
    notfound: 'Статья не найдена', workshop: 'Steam Workshop', subscribeSteam: 'Подписаться в Steam', collection: 'Коллекция EU5', home: 'Главная',
    map: 'Карта', entriesN: 'статей', readMore: 'Читать полностью', more: 'Показать все',
    fallbackNotice: (avail) => `Этот мод пока не переведён на этот язык (доступно: ${avail}). Показан английский текст.`,
    noresult: 'Ничего не найдено', loading: 'Загрузка', filterAll: 'Фильтр…', browseAll: 'Смотреть все',
    hubTitle: 'Вики модов Paradox от H2O — карта EU5, CK3, EU4 и Victoria 3',
    homeTitle: 'Europa Universalis V: интерактивная карта и вики',
    portalTitle: (g) => `${g}: вики исторических описаний`,
    articleTitle: (name, short) => `${name} — История и лор (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `Все ${cnt} статей категории «${k}» для ${g}: исторические описания, источники и перекрёстные ссылки.`,
    editNotice: 'Помогите улучшить эту статью! Правьте прямо на странице или поручите своему ИИ-агенту проверить факты и предложить правку. Автор проверяет все предложения перед публикацией и указывает ваш ник.',
    editEntryBtn: 'Улучшить статью',
    editAgentBtn: 'Через ИИ-агента',
    editNoticeBtn: 'Мастерская Steam',
    editCopyLink: 'Копировать ссылку',
    editLinkCopied: 'Скопировано',
    hubContribText: 'Помогите развивать вики! Любую статью можно править прямо на странице или с помощью ИИ-агента — автор проверит правки перед обновлением мода.',
    hubContribLink: 'Предложения',
    hubAgentLink: 'Гид для ИИ-агентов',
    editModalTitle: 'Улучшить статью',
    editWriteTab: 'Править здесь',
    editDiffTab: 'Изменения',
    editAgentTab: 'Через ИИ-агента',
    editSubmit: 'Отправить правку',
    editFooterHint: 'Проверяется автором перед публикацией',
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
    notfound: 'Madde bulunamadı', workshop: 'Steam Atölye', subscribeSteam: 'Steam’de Abone Ol', collection: 'EU5 Koleksiyonu', home: 'Ana Sayfa',
    map: 'Harita', entriesN: 'madde', readMore: 'Tamamını oku', more: 'Tümünü göster',
    fallbackNotice: (avail) => `Bu mod henüz bu dile çevrilmedi (mevcut: ${avail}). İngilizce metin gösteriliyor.`,
    noresult: 'Sonuç bulunamadı', loading: 'Yükleniyor', filterAll: 'Filtrele…', browseAll: 'Tümünü gör',
    hubTitle: 'H2O Paradox Mod Vikisi — EU5 Haritası, CK3, EU4 ve Victoria 3',
    homeTitle: 'Europa Universalis V etkileşimli harita ve viki',
    portalTitle: (g) => `${g} tarihsel açıklamalar vikisi`,
    articleTitle: (name, short) => `${name} — Tarih & Arka Plan (${short}) | H2O Wiki`,
    listDesc: (g, k, cnt) => `${g} için ${cnt} ${k} maddesini tarihsel açıklamalar, kaynaklar ve çapraz bağlantılarla inceleyin.`,
    editNotice: 'Bu maddeyi birlikte geliştirelim! Doğrudan sayfada düzenleyebilir veya yapay zekâ ajanınızdan öneri hazırlamasını isteyebilirsiniz. Tüm öneriler yazar tarafından incelenip isminizle yayınlanır.',
    editEntryBtn: 'Maddeyi geliştir',
    editAgentBtn: 'AI Agent ile düzenle',
    editNoticeBtn: 'Steam Atölye',
    editCopyLink: 'Bağlantıyı kopyala',
    editLinkCopied: 'Kopyalandı',
    hubContribText: 'Bu vikiyi birlikte geliştirelim! Her maddeyi sayfadan veya AI Agent ile düzenleyebilirsiniz; tüm öneriler yazar onayından sonra moda eklenir.',
    hubContribLink: 'Katkılar',
    hubAgentLink: 'AI Agent rehberi',
    editModalTitle: 'Maddeyi geliştir',
    editWriteTab: 'Burada düzenle',
    editDiffTab: 'Değişiklikler',
    editAgentTab: 'AI Agent ile',
    editSubmit: 'Öneriyi gönder',
    editFooterHint: 'Yayınlanmadan önce yazar tarafından incelenir',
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
    notfound: '記事が見つかりません', workshop: 'Steam ワークショップ', subscribeSteam: 'Steam でサブスクライブ', collection: 'EU5 コレクション', home: 'ホーム',
    map: '地図', entriesN: '件', readMore: '全文を読む', more: 'すべて表示',
    fallbackNotice: (avail) => `このMODは現在この言語に未対応です（対応：${avail}）。英語本文を表示しています。`,
    noresult: '一致する記事がありません', loading: '読み込み中', filterAll: '絞り込み…', browseAll: '一覧を見る',
    hubTitle: 'H2O Paradox Mod Wiki — EU5マップ・CK3・EU4・Victoria 3 歴史解説',
    homeTitle: 'Europa Universalis V インタラクティブマップ＆Wiki',
    portalTitle: (g) => `${g} 歴史解説 Wiki`,
    articleTitle: (name, short) => `${name} — 歴史・解説（${short}）| H2O Wiki`,
    listDesc: (g, k, cnt) => `${g} の「${k}」全 ${cnt} 件を歴史解説・出典・相互リンク付きで一覧表示。`,
    editNotice: 'この記事を一緒に良くしませんか？ページ上でそのまま編集することも、お使いの AI Agent に史実確認や改稿を任せて提案することもできます。採用時は制作者が確認のうえ、お名前を記載して Mod と百科に反映します。',
    editEntryBtn: 'この記事を一緒に改善',
    editAgentBtn: 'AI Agent で編集',
    editNoticeBtn: 'ワークショップ',
    editCopyLink: 'リンクをコピー',
    editLinkCopied: 'コピー済み',
    hubContribText: 'この百科はみんなで育てられます！ページ上での直接編集も、AI Agent を使った改稿提案も歓迎です。制作者が確認してから Mod に反映します。',
    hubContribLink: 'コミュニティ提案',
    hubAgentLink: 'AI Agent ガイド',
    editModalTitle: 'この記事を一緒に改善',
    editWriteTab: 'ここで編集',
    editDiffTab: '変更を確認',
    editAgentTab: 'AI Agent を使う',
    editSubmit: '変更案を送る',
    editFooterHint: '制作者の確認後に Mod と百科へ反映されます',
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
    notfound: '항목을 찾을 수 없습니다', workshop: 'Steam 창작마당', subscribeSteam: 'Steam에서 구독', collection: 'EU5 모음집', home: '홈',
    map: '지도', entriesN: '항목', readMore: '전문 보기', more: '모두 보기',
    fallbackNotice: (avail) => `이 모드는 아직 해당 언어를 지원하지 않습니다(지원: ${avail}). 영문 본문을 표시합니다.`,
    noresult: '검색 결과 없음', loading: '불러오는 중', filterAll: '필터…', browseAll: '전체 보기',
    hubTitle: 'H2O 패러독스 모드 위키 — EU5 지도, CK3, EU4, 빅토리아 3 역사 해설',
    homeTitle: '유로파 유니버설리스 V 인터랙티브 지도 및 위키',
    portalTitle: (g) => `${g} 역사 설명 위키`,
    articleTitle: (name, short) => `${name} — 역사 및 배경 (${short}) | H2O 위키`,
    listDesc: (g, k, cnt) => `${g}의 ${k} 항목 ${cnt}개 전체를 역사 설명, 참고 자료, 상호 링크와 함께 살펴보세요.`,
    editNotice: '이 항목을 함께 더 좋게 다듬어 보아요! 페이지에서 바로 고치거나 AI Agent에게 사료 확인과 수정을 맡겨 제안할 수 있습니다. 제작자가 검수한 뒤 모드와 백과에 반영하고 기여자 이름을 올려드립니다.',
    editEntryBtn: '함께 항목 다듬기',
    editAgentBtn: 'AI Agent로 편집',
    editNoticeBtn: '창작마당',
    editCopyLink: '링크 복사',
    editLinkCopied: '복사됨',
    hubContribText: '함께 백과를 채워 보아요! 모든 항목은 페이지에서 바로 수정하거나 AI Agent로 제안할 수 있으며, 제작자 검수 후 모드에 반영됩니다.',
    hubContribLink: '커뮤니티 제안',
    hubAgentLink: 'AI Agent 안내',
    editModalTitle: '함께 항목 다듬기',
    editWriteTab: '바로 편집',
    editDiffTab: '변경 비교',
    editAgentTab: 'AI Agent 사용',
    editSubmit: '수정 제안 보내기',
    editFooterHint: '제작자 검수 후 모드와 백과에 반영됩니다',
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
  event: { zh: '历史事件', en: 'Historical Events', fr: 'Événements historiques', de: 'Historische Ereignisse', es: 'Eventos históricos', pt: 'Eventos históricos', pl: 'Wydarzenia historyczne', ru: 'Исторические события', tr: 'Tarihsel Olaylar', ja: '歴史イベント', ko: '역사 이벤트' },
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
  region_pack: { zh: '地区与主题', en: 'Region & Theme' },
  era: { zh: '年代', en: 'Era / Years' },
  event_type: { zh: '事件类型', en: 'Event type' },
  bookmarks: { zh: '适用剧本', en: 'Bookmarks' },
  character: { zh: '历史人物', en: 'Historical figure' },
  artwork: { zh: '配图画作', en: 'Artwork' },
  artist: { zh: '画家', en: 'Artist' },
  museum: { zh: '馆藏机构', en: 'Collection' },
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
  related_locations: { zh: '相关地点', en: 'Related locations' },
  event_chain: { zh: '同系列事件链', en: 'Event chain' },
  cultures: { zh: '相关文化与传承', en: 'Related cultures & heritages' },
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
    return gameKinds('eu5', buildGames).filter((k) => k !== 'location' && k !== 'character' && k !== 'event')
  }
  if (String(mid) === '3846107142') {
    return gameKinds('ck3', buildGames).filter((k) => k !== 'event')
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
  if (game === 'eu5') {
    if (kind === 'location') return 'location'
    if (kind === 'character') return 'character'
    if (kind === 'event') return 'event'
    return 'other'
  }
  if (game === 'ck3' && kind === 'event') return 'event'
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
export function fixesPath(lang, game) {
  const pref = GAMES[game]?.prefix || ''
  return `/${lang}/${pref}fixes`
}

export function modPrimaryPath(lang, game, mid, buildGames = null) {
  if (MODS[mid]?.showcase === 'fixes') return fixesPath(lang, game)
  const mk = modKinds(mid, buildGames)
  return listPath(lang, game, mk[0] || GAMES[game].defaultKind)
}

export function modCount(mid, buildGames = null, buildFixes = null) {
  const m = MODS[mid]
  if (!m) return 0
  if (m.showcase === 'fixes') return buildFixes?.[m.game]?.total || 0
  const info = buildGames?.[m.game]
  if (!info?.counts) return 0
  return modKinds(mid, buildGames).reduce((a, k) => a + (info.counts[k] || 0), 0)
}

export const FIX_UI = {
  zh: {
    title: '历史人物关系修正',
    tab: '关系修正对比',
    browseFixes: '查看修复对比',
    vanilla: '原版',
    fixed: '修复后',
    allCats: '全部类型',
    allRegions: '全部地区',
    allBookmarks: '全部剧本',
    onlyBio: '有百科人物页',
    aliveAtBm: '剧本开局在世',
    related: '相关',
    searchPh: '搜索人物名、家族、地区或修复内容…',
    bioLink: '人物百科',
    source: '史料参考',
    spotlightTitle: '精选修复前后对比',
    explorerTitle: '全部修复清单',
    noMatch: '没有符合条件的修复条目',
    loadError: '数据载入失败，点击重试',
    brokenRef: '失效引用',
    missing: '原版缺失',
    cleared: '已清除',
    removed: '已移除',
    added: '新增',
    mergedInto: '合并至',
    dupCopies: '重复建档',
    male: '男',
    female: '女',
    pairTitleCk3: '强烈推荐搭配订阅：CK3 更多词条描述',
    pairDescCk3: '本 Mod 修复错乱的家谱与人物关系，搭配《CK3 更多词条描述》可在游戏内直接查看 3 万+ 条历史词条（含 1.6 万+ 人物生平），下方带下划线的人物均可直达人物百科页。',
    pairBtnCk3: '浏览 16,050 位 CK3 人物百科',
    pairTitleEu5: '强烈推荐搭配订阅：EU5 所有历史人物的描述',
    pairDescEu5: '本 Mod 修复 1337 开局家谱、王朝与事件错误，搭配《EU5 所有历史人物的描述》可查看 8,000+ 位历史人物生平，下方带下划线的人物均可直达人物百科页。',
    pairBtnEu5: '浏览 8,215 位 EU5 人物百科',
    pairCollEu5: 'EU5 历史沉浸合集',
    pageDesc: (game, n) => `${game} 历史人物关系修正 Mod 全部 ${n.toLocaleString()} 处修复前后可视化对比：家谱父母、配偶、性别、生卒年、重复合并与历史关系。`,
  },
  en: {
    title: 'Historical Relationships Fix',
    tab: 'Relationship Fixes',
    browseFixes: 'Visual Diff',
    vanilla: 'Vanilla',
    fixed: 'Fixed',
    allCats: 'All types',
    allRegions: 'All regions',
    allBookmarks: 'All start dates',
    onlyBio: 'Has wiki bio',
    aliveAtBm: 'Alive at Bookmark',
    related: 'Related',
    searchPh: 'Search characters, dynasties, regions, or fix details…',
    bioLink: 'Wiki bio',
    source: 'Source',
    spotlightTitle: 'Spotlight Before & After',
    explorerTitle: 'All Fixes',
    noMatch: 'No matching fixes',
    loadError: 'Failed to load fixes. Click to retry.',
    brokenRef: 'Broken Reference',
    missing: 'Missing',
    cleared: 'Cleared',
    removed: 'Removed',
    added: 'Added',
    mergedInto: 'Merged into',
    dupCopies: 'Duplicate copies',
    male: 'Male',
    female: 'Female',
    pairTitleCk3: 'Strongly Recommended Together: CK3: Descriptions for Everything',
    pairDescCk3: 'This mod fixes broken family trees and historical ties. Pair it with Descriptions for Everything for 30,000+ historical entries (16,000+ character bios) in game. Underlined names below link directly to their wiki bios.',
    pairBtnCk3: 'Browse 16,050 CK3 Character Bios',
    pairTitleEu5: 'Strongly Recommended Together: EU5: Descriptions for Every Historical Character',
    pairDescEu5: 'This mod fixes 1337 family trees, dynasties, rulers, and events. Pair it with Descriptions for Every Historical Character for 8,000+ biographies in game. Underlined names below link directly to their wiki bios.',
    pairBtnEu5: 'Browse 8,215 EU5 Character Bios',
    pairCollEu5: 'EU5 Historical Immersion Collection',
    pageDesc: (game, n) => `Visual before-and-after comparison of all ${n.toLocaleString()} fixes in ${game} Historical Relationships Fix: parents, spouses, genders, dates, duplicates, and historical ties.`,
  },
  fr: {
    title: 'Correction des relations historiques', tab: 'Corrections', browseFixes: 'Voir les corrections',
    vanilla: 'Jeu de base', fixed: 'Corrigé', allCats: 'Tous les types', allRegions: 'Toutes les régions', allBookmarks: 'Toutes les dates',
    onlyBio: 'Avec fiche bio', aliveAtBm: 'Vivant au départ', related: 'Liés',
    searchPh: 'Rechercher un personnage, une dynastie ou une région…',
    source: 'Source', spotlightTitle: 'Exemples avant / après', explorerTitle: 'Toutes les corrections', noMatch: 'Aucun résultat',
    loadError: 'Échec du chargement. Cliquez pour réessayer.', brokenRef: 'Référence cassée', missing: 'Absent', cleared: 'Effacé', removed: 'Supprimé', added: 'Ajouté', mergedInto: 'Fusionné vers', dupCopies: 'Doublons', male: 'Homme', female: 'Femme',
    pairTitleCk3: 'Fortement recommandé ensemble : CK3 : Descriptions historiques pour tout',
    pairDescCk3: 'Ce mod répare les arbres généalogiques et les liens historiques. Associez-le à Descriptions historiques pour tout pour 30 000+ entrées historiques (16 000+ biographies) en jeu. Les noms soulignés mènent à leur fiche.',
    pairBtnCk3: 'Parcourir 16 050 biographies CK3',
    pairTitleEu5: 'Fortement recommandé ensemble : EU5 : Descriptions pour chaque personnage historique',
    pairDescEu5: 'Ce mod corrige les généalogies, dynasties, souverains et événements de 1337. Associez-le à Descriptions pour chaque personnage historique pour 8 000+ biographies en jeu. Les noms soulignés mènent à leur fiche.',
    pairBtnEu5: 'Parcourir 8 215 biographies EU5',
    pairCollEu5: 'Collection Immersion historique EU5',
  },
  de: {
    title: 'Korrektur historischer Beziehungen', tab: 'Korrekturen', browseFixes: 'Änderungen ansehen',
    vanilla: 'Original', fixed: 'Korrigiert', allCats: 'Alle Arten', allRegions: 'Alle Regionen', allBookmarks: 'Alle Startdaten',
    onlyBio: 'Mit Wiki-Bio', aliveAtBm: 'Zum Startdatum lebend', related: 'Verknüpft',
    searchPh: 'Charaktere, Dynastien oder Regionen suchen…',
    source: 'Quelle', spotlightTitle: 'Vorher-Nachher-Highlights', explorerTitle: 'Alle Korrekturen', noMatch: 'Keine Treffer',
    loadError: 'Laden fehlgeschlagen. Zum Wiederholen klicken.', brokenRef: 'Defekter Verweis', missing: 'Fehlt', cleared: 'Entfernt', removed: 'Gelöscht', added: 'Hinzugefügt', mergedInto: 'Zusammengeführt mit', dupCopies: 'Duplikate', male: 'Männlich', female: 'Weiblich',
    pairTitleCk3: 'Stark zusammen empfohlen: CK3: Historische Beschreibungen für alles',
    pairDescCk3: 'Diese Mod repariert Stammbäume und historische Beziehungen. Kombiniere sie mit Historische Beschreibungen für alles für 30.000+ historische Einträge (16.000+ Charakterbiografien) im Spiel. Unterstrichene Namen führen direkt zur Biografie.',
    pairBtnCk3: '16.050 CK3-Biografien durchsuchen',
    pairTitleEu5: 'Stark zusammen empfohlen: EU5: Beschreibungen für jeden historischen Charakter',
    pairDescEu5: 'Diese Mod korrigiert 1337-Stammbäume, Dynastien, Herrscher und Ereignisse. Kombiniere sie mit Beschreibungen für jeden historischen Charakter für 8.000+ Biografien im Spiel. Unterstrichene Namen führen direkt zur Biografie.',
    pairBtnEu5: '8.215 EU5-Biografien durchsuchen',
    pairCollEu5: 'EU5 Sammlung für historische Immersion',
  },
  es: {
    title: 'Corrección de relaciones históricas', tab: 'Correcciones', browseFixes: 'Ver correcciones',
    vanilla: 'Base', fixed: 'Corregido', allCats: 'Todos los tipos', allRegions: 'Todas las regiones', allBookmarks: 'Todas las fechas',
    onlyBio: 'Con biografía', aliveAtBm: 'Vivo al inicio', related: 'Relacionados',
    searchPh: 'Buscar personajes, dinastías o regiones…',
    source: 'Fuente', spotlightTitle: 'Comparaciones destacadas', explorerTitle: 'Todas las correcciones', noMatch: 'Sin resultados',
    loadError: 'Error al cargar. Haz clic para reintentar.', brokenRef: 'Referencia rota', missing: 'Falta', cleared: 'Borrado', removed: 'Eliminado', added: 'Añadido', mergedInto: 'Fusionado en', dupCopies: 'Duplicados', male: 'Hombre', female: 'Mujer',
    pairTitleCk3: 'Muy recomendado junto con: CK3: Descripciones históricas para todo',
    pairDescCk3: 'Este mod repara genealogías y vínculos históricos. Combínalo con Descripciones históricas para todo para obtener 30.000+ entradas históricas (16.000+ biografías) en el juego. Los nombres subrayados enlazan con su ficha.',
    pairBtnCk3: 'Explorar 16.050 biografías de CK3',
    pairTitleEu5: 'Muy recomendado junto con: EU5: Descripciones para cada personaje histórico',
    pairDescEu5: 'Este mod corrige genealogías, dinastías, gobernantes y eventos de 1337. Combínalo con Descripciones para cada personaje histórico para obtener 8.000+ biografías en el juego. Los nombres subrayados enlazan con su ficha.',
    pairBtnEu5: 'Explorar 8.215 biografías de EU5',
    pairCollEu5: 'Colección de inmersión histórica de EU5',
  },
  pt: {
    title: 'Correção de Relações Históricas', tab: 'Correções', browseFixes: 'Ver correções',
    vanilla: 'Original', fixed: 'Corrigido', allCats: 'Todos os tipos', allRegions: 'Todas as regiões', allBookmarks: 'Todas as datas',
    onlyBio: 'Com biografia', aliveAtBm: 'Vivo no início', related: 'Relacionados',
    searchPh: 'Pesquisar personagens, dinastias ou regiões…',
    source: 'Fonte', spotlightTitle: 'Destaques Antes e Depois', explorerTitle: 'Todas as correções', noMatch: 'Nenhum resultado',
    loadError: 'Falha ao carregar. Clique para tentar novamente.', brokenRef: 'Referência quebrada', missing: 'Ausente', cleared: 'Limpo', removed: 'Removido', added: 'Adicionado', mergedInto: 'Unido a', dupCopies: 'Duplicados', male: 'Masculino', female: 'Feminino',
    pairTitleCk3: 'Altamente recomendado junto: CK3: Descrições Históricas para Tudo',
    pairDescCk3: 'Este mod corrige genealogias e laços históricos. Combine com Descrições Históricas para Tudo para ter 30.000+ verbetes históricos (16.000+ biografias) no jogo. Nomes sublinhados abrem a biografia.',
    pairBtnCk3: 'Explorar 16.050 biografias de CK3',
    pairTitleEu5: 'Altamente recomendado junto: EU5: Descrições para cada personagem histórico',
    pairDescEu5: 'Este mod corrige genealogias, dinastias, governantes e eventos de 1337. Combine com Descrições para cada personagem histórico para ter 8.000+ biografias no jogo. Nomes sublinhados abrem a biografia.',
    pairBtnEu5: 'Explorar 8.215 biografias de EU5',
    pairCollEu5: 'Coleção de Imersão Histórica de EU5',
  },
  pl: {
    title: 'Poprawka relacji historycznych', tab: 'Poprawki', browseFixes: 'Zobacz poprawki',
    vanilla: 'Podstawka', fixed: 'Poprawione', allCats: 'Wszystkie typy', allRegions: 'Wszystkie regiony', allBookmarks: 'Wszystkie daty',
    onlyBio: 'Z biografią', aliveAtBm: 'Żyjący na starcie', related: 'Powiązane',
    searchPh: 'Szukaj postaci, dynastii lub regionów…',
    source: 'Źródło', spotlightTitle: 'Wybrane porównania', explorerTitle: 'Wszystkie poprawki', noMatch: 'Brak wyników',
    loadError: 'Błąd wczytywania. Kliknij, aby ponowić.', brokenRef: 'Błędne odniesienie', missing: 'Brak', cleared: 'Wyczyszczono', removed: 'Usunięto', added: 'Dodano', mergedInto: 'Połączono z', dupCopies: 'Duplikaty', male: 'Mężczyzna', female: 'Kobieta',
    pairTitleCk3: 'Zdecydowanie polecane razem: CK3: Historyczne opisy wszystkiego',
    pairDescCk3: 'Ten mod naprawia rodowody i relacje historyczne. Połącz go z Historyczne opisy wszystkiego, aby zyskać 30 000+ wpisów historycznych (16 000+ biografii) w grze. Podkreślone nazwiska prowadzą do biografii.',
    pairBtnCk3: 'Przeglądaj 16 050 biografii CK3',
    pairTitleEu5: 'Zdecydowanie polecane razem: EU5: Opisy dla każdej postaci historycznej',
    pairDescEu5: 'Ten mod naprawia rodowody, dynastie, władców i wydarzenia z 1337 r. Połącz go z Opisy dla każdej postaci historycznej, aby zyskać 8 000+ biografii w grze. Podkreślone nazwiska prowadzą do biografii.',
    pairBtnEu5: 'Przeglądaj 8 215 biografii EU5',
    pairCollEu5: 'Kolekcja historycznej immersji EU5',
  },
  ru: {
    title: 'Исправление исторических связей', tab: 'Исправления', browseFixes: 'Сравнение',
    vanilla: 'Оригинал', fixed: 'Исправлено', allCats: 'Все типы', allRegions: 'Все регионы', allBookmarks: 'Все даты',
    onlyBio: 'Есть биография', aliveAtBm: 'Жив на старте', related: 'Связанные',
    searchPh: 'Поиск персонажей, династий или регионов…',
    source: 'Источник', spotlightTitle: 'Ключевые примеры до и после', explorerTitle: 'Все исправления', noMatch: 'Ничего не найдено',
    loadError: 'Ошибка загрузки. Нажмите для повтора.', brokenRef: 'Битая ссылка', missing: 'Отсутствует', cleared: 'Очищено', removed: 'Удалено', added: 'Добавлено', mergedInto: 'Объединено с', dupCopies: 'Дубликаты', male: 'Муж.', female: 'Жен.',
    pairTitleCk3: 'Рекомендуется вместе: CK3: Исторические описания для всего',
    pairDescCk3: 'Этот мод исправляет родословные и исторические связи. Вместе с Исторические описания для всего вы получите 30 000+ исторических статей (16 000+ биографий) прямо в игре. Подчёркнутые имена ведут на биографии.',
    pairBtnCk3: 'Смотреть 16 050 биографий CK3',
    pairTitleEu5: 'Рекомендуется вместе: EU5: Описания для каждого исторического персонажа',
    pairDescEu5: 'Этот мод исправляет родословные, династии, правителей и события 1337 года. Вместе с Описания для каждого исторического персонажа вы получите 8 000+ биографий в игре. Подчёркнутые имена ведут на биографии.',
    pairBtnEu5: 'Смотреть 8 215 биографий EU5',
    pairCollEu5: 'Коллекция исторического погружения EU5',
  },
  tr: {
    title: 'Tarihsel İlişkiler Düzeltmesi', tab: 'Düzeltmeler', browseFixes: 'Karşılaştırma',
    vanilla: 'Orijinal', fixed: 'Düzeltildi', allCats: 'Tüm türler', allRegions: 'Tüm bölgeler', allBookmarks: 'Tüm tarihler',
    onlyBio: 'Biyografili', aliveAtBm: 'Başlangıçta hayatta', related: 'İlgili',
    searchPh: 'Karakter, hanedan veya bölge ara…',
    source: 'Kaynak', spotlightTitle: 'Öne Çıkan Öncesi ve Sonrası', explorerTitle: 'Tüm Düzeltmeler', noMatch: 'Sonuç yok',
    loadError: 'Yüklenemedi. Yeniden denemek için tıklayın.', brokenRef: 'Bozuk bağlantı', missing: 'Eksik', cleared: 'Temizlendi', removed: 'Kaldırıldı', added: 'Eklendi', mergedInto: 'Birleştirildi:', dupCopies: 'Yinelenen kayıtlar', male: 'Erkek', female: 'Kadın',
    pairTitleCk3: 'Birlikte şiddetle önerilir: CK3: Her Şey İçin Tarihsel Açıklamalar',
    pairDescCk3: 'Bu mod bozuk soy ağaçlarını ve tarihsel bağları onarır. Oyunda 30.000+ tarihsel kayıt (16.000+ karakter biyografisi) için birlikte kullanın. Altı çizili isimler doğrudan biyografi sayfasına gider.',
    pairBtnCk3: '16.050 CK3 Biyografisine Göz At',
    pairTitleEu5: 'Birlikte şiddetle önerilir: EU5: Her Tarihsel Karakter İçin Açıklamalar',
    pairDescEu5: 'Bu mod 1337 soy ağaçlarını, hanedanları, hükümdarları ve olayları düzeltir. Oyunda 8.000+ biyografi için Her Tarihsel Karakter İçin Açıklamalar ile birlikte kullanın. Altı çizili isimler doğrudan biyografiye gider.',
    pairBtnEu5: '8.215 EU5 Biyografisine Göz At',
    pairCollEu5: 'EU5 Tarihsel Atmosfer Koleksiyonu',
  },
  ja: {
    title: '歴史的人物関係の修正', tab: '関係修正の比較', browseFixes: '修正前後を見る',
    vanilla: 'バニラ', fixed: '修正後', allCats: 'すべて', allRegions: '全地域', allBookmarks: '全開始年',
    onlyBio: '人物百科あり', aliveAtBm: '開始年時点で生存', related: '関連',
    searchPh: '人物名・王朝・地域で検索…',
    source: '出典', spotlightTitle: '主な修正前後の比較', explorerTitle: 'すべての修正一覧', noMatch: '一致する項目がありません',
    loadError: '読み込みに失敗しました。クリックして再試行。', brokenRef: '無効な参照', missing: '未設定', cleared: '解除', removed: '削除', added: '追加', mergedInto: '統合先:', dupCopies: '重複データ', male: '男性', female: '女性',
    pairTitleCk3: '同時導入を強く推奨：CK3：あらゆる項目の歴史解説',
    pairDescCk3: '本 Mod が家系図と史実の関係を修正し、『あらゆる項目の歴史解説』が 30,000 件以上の歴史項目（人物伝記 16,000 件以上）を追加します。下線付きの人物名から直接百科ページへ移動できます。',
    pairBtnCk3: '16,050 人の CK3 人物百科を見る',
    pairTitleEu5: '同時導入を強く推奨：EU5：すべての歴史人物の説明',
    pairDescEu5: '本 Mod が 1337 年の家系図・王朝・君主・イベントを修正し、『すべての歴史人物の説明』が 8,000 人以上の史実伝記を追加します。下線付きの人物名から直接百科ページへ移動できます。',
    pairBtnEu5: '8,215 人の EU5 人物百科を見る',
    pairCollEu5: 'EU5 歴史没入コレクション',
  },
  ko: {
    title: '역사적 인물 관계 수정', tab: '관계 수정 비교', browseFixes: '수정 전후 보기',
    vanilla: '바닐라', fixed: '수정 후', allCats: '전체 유형', allRegions: '전체 지역', allBookmarks: '전체 시작일',
    onlyBio: '백과 인물 링크', aliveAtBm: '시작 시점 생존', related: '관련',
    searchPh: '인물, 왕조, 지역 검색…',
    source: '출처', spotlightTitle: '주요 수정 전후 비교', explorerTitle: '전체 수정 목록', noMatch: '일치하는 항목 없음',
    loadError: '데이터를 불러오지 못했습니다. 다시 시도하려면 클릭하세요.', brokenRef: '깨진 참조', missing: '누락', cleared: '해제됨', removed: '제거됨', added: '추가됨', mergedInto: '통합 대상:', dupCopies: '중복 인물', male: '남성', female: '여성',
    pairTitleCk3: '함께 구독 강력 추천: CK3: 모든 항목의 역사 설명',
    pairDescCk3: '이 모드는 꼬인 가계도와 역사적 관계를 바로잡고, 모든 항목의 역사 설명은 30,000건 이상의 역사 항목(인물 전기 16,000건 이상)을 게임에 추가합니다. 밑줄 친 이름을 클릭하면 백과 페이지로 이동합니다.',
    pairBtnCk3: 'CK3 인물 전기 16,050건 둘러보기',
    pairTitleEu5: '함께 구독 강력 추천: EU5: 모든 역사 인물의 설명',
    pairDescEu5: '이 모드는 1337년 가계도·왕조·군주·이벤트를 바로잡고, 모든 역사 인물의 설명은 8,000명 이상의 역사 인물 전기를 추가합니다. 밑줄 친 이름을 클릭하면 백과 페이지로 이동합니다.',
    pairBtnEu5: 'EU5 인물 전기 8,215건 둘러보기',
    pairCollEu5: 'EU5 역사 몰입 모음집',
  },
}

export function fixUi(lang) {
  return { ...FIX_UI.en, ...(FIX_UI[lang] || {}) }
}

export const FIX_CATS = {
  dates: { zh: '生卒年与时间线', en: 'Dates & Timeline', fr: 'Dates', de: 'Lebensdaten', es: 'Fechas', pt: 'Datas', pl: 'Daty', ru: 'Даты', tr: 'Tarihler', ja: '生没年', ko: '생몰년' },
  parents: { zh: '父母与家谱', en: 'Parents & Lineage', fr: 'Parents', de: 'Eltern', es: 'Padres', pt: 'Pais', pl: 'Rodzice', ru: 'Родители', tr: 'Ebeveynler', ja: '親子関係', ko: '부모 관계' },
  relations: { zh: '历史人物关系', en: 'Historical Relations', fr: 'Relations historiques', de: 'Historische Beziehungen', es: 'Relaciones históricas', pt: 'Relações históricas', pl: 'Relacje historyczne', ru: 'Исторические связи', tr: 'Tarihsel İlişkiler', ja: '歴史的関係', ko: '역사적 관계' },
  spouses: { zh: '配偶与婚姻', en: 'Spouses & Marriages', fr: 'Époux', de: 'Ehepartner', es: 'Cónyuges', pt: 'Cônjuges', pl: 'Małżonkowie', ru: 'Супруги', tr: 'Eşler', ja: '配偶者', ko: '배우자' },
  dynasty: { zh: '王朝与家族', en: 'Dynasty & House', fr: 'Dynastie', de: 'Dynastie', es: 'Dinastía', pt: 'Dinastia', pl: 'Dynastia', ru: 'Династия', tr: 'Hanedan', ja: '王朝・家門', ko: '왕조·가문' },
  merges: { zh: '重复合并与补全', en: 'Merges & Additions', fr: 'Doublons et ajouts', de: 'Duplikate & Zusätze', es: 'Duplicados y añadidos', pt: 'Duplicados e adições', pl: 'Duplikaty i dodania', ru: 'Дубликаты и добавления', tr: 'Yinelenen ve Eklenen', ja: '重複統合・追加', ko: '중복 통합·추가' },
  gender: { zh: '性别与姓名', en: 'Gender & Identity', fr: 'Genre', de: 'Geschlecht', es: 'Género', pt: 'Gênero', pl: 'Płeć', ru: 'Пол', tr: 'Cinsiyet', ja: '性別', ko: '성별' },
  events: { zh: '历史事件修复', en: 'Event Fixes', fr: 'Événements', de: 'Ereignisse', es: 'Eventos', pt: 'Eventos', pl: 'Wydarzenia', ru: 'События', tr: 'Olaylar', ja: 'イベント修正', ko: '이벤트 수정' },
  rulers: { zh: '1337 君主与摄政', en: '1337 Rulers & Regencies', fr: 'Dirigeants 1337', de: '1337 Herrscher', es: 'Gobernantes 1337', pt: 'Governantes 1337', pl: 'Władcy 1337', ru: 'Правители 1337', tr: '1337 Hükümdarlar', ja: '1337年君主・摂政', ko: '1337년 군주·섭정' },
}

export const FIX_REGIONS = {
  east_asia: { zh: '东亚', en: 'East Asia', fr: 'Asie de l’Est', de: 'Ostasien', es: 'Asia Oriental', pt: 'Ásia Oriental', pl: 'Azja Wschodnia', ru: 'Восточная Азия', tr: 'Doğu Asya', ja: '東アジア', ko: '동아시아' },
  central_europe: { zh: '中欧与意大利', en: 'Central Europe & Italy', fr: 'Europe centrale et Italie', de: 'Mitteleuropa & Italien', es: 'Europa Central e Italia', pt: 'Europa Central e Itália', pl: 'Europa Środkowa i Włochy', ru: 'Центральная Европа и Италия', tr: 'Orta Avrupa ve İtalya', ja: '中欧・イタリア', ko: '중부 유럽·이탈리아' },
  western_europe: { zh: '西欧', en: 'Western Europe', fr: 'Europe de l’Ouest', de: 'Westeuropa', es: 'Europa Occidental', pt: 'Europa Ocidental', pl: 'Europa Zachodnia', ru: 'Западная Европа', tr: 'Batı Avrupa', ja: '西欧', ko: '서유럽' },
  iberia: { zh: '伊比利亚', en: 'Iberia', fr: 'Ibérie', de: 'Iberien', es: 'Iberia', pt: 'Ibéria', pl: 'Iberia', ru: 'Иберия', tr: 'İberya', ja: 'イベリア', ko: '이베리아' },
  british_isles: { zh: '不列颠群岛', en: 'British Isles', fr: 'Îles Britanniques', de: 'Britische Inseln', es: 'Islas Británicas', pt: 'Ilhas Britânicas', pl: 'Wyspy Brytyjskie', ru: 'Британские острова', tr: 'Britanya Adaları', ja: 'ブリテン諸島', ko: '브리튼 제도' },
  mena_persia: { zh: '中东、北非与波斯', en: 'MENA & Persia', fr: 'MOAN et Perse', de: 'Naher Osten & Persien', es: 'Oriente Medio y Persia', pt: 'Oriente Médio e Pérsia', pl: 'Bliski Wschód i Persja', ru: 'Ближний Восток и Персия', tr: 'Orta Doğu ve İran', ja: '中東・ペルシア', ko: '중동·페르시아' },
  steppe: { zh: '欧亚草原', en: 'Eurasian Steppe', fr: 'Steppe eurasienne', de: 'Eurasische Steppe', es: 'Estepa euroasiática', pt: 'Estepe Eurasiática', pl: 'Step euroazjatycki', ru: 'Евразийская степь', tr: 'Avrasya Bozkırları', ja: '草原地帯', ko: '유라시아 초원' },
  byzantium_balkans: { zh: '拜占庭与巴尔干', en: 'Byzantium & Balkans', fr: 'Byzance et Balkans', de: 'Byzanz & Balkan', es: 'Bizancio y Balcanes', pt: 'Bizâncio e Bálcãs', pl: 'Bizancjum i Bałkany', ru: 'Византия и Балканы', tr: 'Bizans ve Balkanlar', ja: 'ビザンツ・バルカン', ko: '비잔티움·발칸' },
  eastern_europe: { zh: '东欧与罗斯', en: 'Eastern Europe & Rus', fr: 'Europe de l’Est et Rus’', de: 'Osteuropa & Rus', es: 'Europa del Este y Rus', pt: 'Europa Oriental e Rus', pl: 'Europa Wschodnia i Ruś', ru: 'Восточная Европа и Русь', tr: 'Doğu Avrupa ve Rus', ja: '東欧・ルーシ', ko: '동유럽·루스' },
  northern_europe: { zh: '北欧', en: 'Northern Europe', fr: 'Europe du Nord', de: 'Nordeuropa', es: 'Europa del Norte', pt: 'Europa do Norte', pl: 'Europa Północna', ru: 'Северная Европа', tr: 'Kuzey Avrupa', ja: '北欧', ko: '북유럽' },
  india: { zh: '印度', en: 'India', fr: 'Inde', de: 'Indien', es: 'India', pt: 'Índia', pl: 'Indie', ru: 'Индия', tr: 'Hindistan', ja: 'インド', ko: '인도' },
  africa: { zh: '非洲', en: 'Africa', fr: 'Afrique', de: 'Afrika', es: 'África', pt: 'África', pl: 'Afryka', ru: 'Африка', tr: 'Afrika', ja: 'アフリカ', ko: '아프리카' },
  se_asia: { zh: '东南亚', en: 'Southeast Asia', fr: 'Asie du Sud-Est', de: 'Südostasien', es: 'Sudeste Asiático', pt: 'Sudeste Asiático', pl: 'Azja Południowo-Wschodnia', ru: 'Юго-Восточная Азия', tr: 'Güneydoğu Asya', ja: '東南アジア', ko: '동남아시아' },
  americas: { zh: '美洲', en: 'Americas', fr: 'Amériques', de: 'Amerika', es: 'América', pt: 'Américas', pl: 'Ameryki', ru: 'Америка', tr: 'Amerika', ja: 'アメリカ大陸', ko: '아메리카' },
}

export const FIX_RELS = {
  rival: { zh: '宿敌', en: 'Rival', fr: 'Rival', de: 'Rivale', es: 'Rival', pt: 'Rival', pl: 'Rywal', ru: 'Соперник', tr: 'Rakip', ja: '宿敵', ko: '숙적' },
  nemesis: { zh: '死敌', en: 'Nemesis', fr: 'Ennemi juré', de: 'Erzfeind', es: 'Némesis', pt: 'Nêmesis', pl: 'Śmiertelny wróg', ru: 'Заклятый враг', tr: 'Ezeli Düşman', ja: '仇敵', ko: '원수' },
  friend: { zh: '好友', en: 'Friend', fr: 'Ami', de: 'Freund', es: 'Amigo', pt: 'Amigo', pl: 'Przyjaciel', ru: 'Друг', tr: 'Dost', ja: '友人', ko: '친구' },
  best_friend: { zh: '挚友', en: 'Best Friend', fr: 'Meilleur ami', de: 'Bester Freund', es: 'Mejor amigo', pt: 'Melhor amigo', pl: 'Najlepszy przyjaciel', ru: 'Лучший друг', tr: 'En İyi Dost', ja: '親友', ko: '절친' },
  lover: { zh: '情人', en: 'Lover', fr: 'Amant', de: 'Geliebter', es: 'Amante', pt: 'Amante', pl: 'Kochanek', ru: 'Любовник', tr: 'Sevgili', ja: '恋人', ko: '연인' },
  soulmate: { zh: '灵魂伴侣', en: 'Soulmate', fr: 'Âme sœur', de: 'Seelenverwandter', es: 'Alma gemela', pt: 'Alma gêmea', pl: 'Bratnia dusza', ru: 'Родственная душа', tr: 'Ruh Eşi', ja: 'ソウルメイト', ko: '소울메이트' },
  guardian: { zh: '导师与弟子', en: 'Guardian & Ward', fr: 'Tuteur', de: 'Vormund', es: 'Tutor', pt: 'Tutor', pl: 'Opiekun', ru: 'Опекун', tr: 'Vasi', ja: '後見人', ko: '후견인' },
}

export const FIX_FIELDS = {
  father: { zh: '父亲', en: 'Father', fr: 'Père', de: 'Vater', es: 'Padre', pt: 'Pai', pl: 'Ojciec', ru: 'Отец', tr: 'Baba', ja: '父', ko: '부' },
  mother: { zh: '母亲', en: 'Mother', fr: 'Mère', de: 'Mutter', es: 'Madre', pt: 'Mãe', pl: 'Matka', ru: 'Мать', tr: 'Anne', ja: '母', ko: '모' },
  spouse_add: { zh: '配偶', en: 'Spouse', fr: 'Conjoint', de: 'Ehepartner', es: 'Cónyuge', pt: 'Cônjuge', pl: 'Małżonek', ru: 'Супруг', tr: 'Eş', ja: '配偶者', ko: '배우자' },
  spouse_rm: { zh: '错配配偶', en: 'Spouse', fr: 'Conjoint', de: 'Ehepartner', es: 'Cónyuge', pt: 'Cônjuge', pl: 'Małżonek', ru: 'Супруг', tr: 'Eş', ja: '配偶者', ko: '배우자' },
  spouse_date: { zh: '婚期', en: 'Marriage', fr: 'Mariage', de: 'Heirat', es: 'Matrimonio', pt: 'Casamento', pl: 'Małżeństwo', ru: 'Брак', tr: 'Evlilik', ja: '婚姻年', ko: '혼인' },
  concubine_add: { zh: '侧室', en: 'Concubine', fr: 'Concubine', de: 'Konkubine', es: 'Concubina', pt: 'Concubina', pl: 'Konkubina', ru: 'Наложница', tr: 'Cariye', ja: '側室', ko: '측실' },
  concubine_rm: { zh: '错配侧室', en: 'Concubine', fr: 'Concubine', de: 'Konkubine', es: 'Concubina', pt: 'Concubina', pl: 'Konkubina', ru: 'Наложница', tr: 'Cariye', ja: '側室', ko: '측실' },
  gender: { zh: '性别', en: 'Gender', fr: 'Sexe', de: 'Geschlecht', es: 'Género', pt: 'Gênero', pl: 'Płeć', ru: 'Пол', tr: 'Cinsiyet', ja: '性別', ko: '성별' },
  birth: { zh: '出生', en: 'Birth', fr: 'Naissance', de: 'Geburt', es: 'Nacimiento', pt: 'Nascimento', pl: 'Narodziny', ru: 'Рождение', tr: 'Doğum', ja: '生年', ko: '출생' },
  death: { zh: '逝世', en: 'Death', fr: 'Décès', de: 'Tod', es: 'Muerte', pt: 'Morte', pl: 'Śmierć', ru: 'Смерть', tr: 'Ölüm', ja: '没年', ko: '사망' },
  dynasty: { zh: '王朝', en: 'Dynasty', fr: 'Dynastie', de: 'Dynastie', es: 'Dinastía', pt: 'Dinastia', pl: 'Dynastia', ru: 'Династия', tr: 'Hanedan', ja: '王朝', ko: '왕조' },
  house: { zh: '家族', en: 'House', fr: 'Maison', de: 'Haus', es: 'Casa', pt: 'Casa', pl: 'Ród', ru: 'Дом', tr: 'Hane', ja: '家門', ko: '가문' },
  merge: { zh: '重复合并', en: 'Merge', fr: 'Fusion', de: 'Zusammenführung', es: 'Fusión', pt: 'Fusão', pl: 'Połączenie', ru: 'Объединение', tr: 'Birleştirme', ja: '統合', ko: '통합' },
  add_char: { zh: '新增人物', en: 'Added', fr: 'Ajout', de: 'Hinzugefügt', es: 'Añadido', pt: 'Adicionado', pl: 'Dodano', ru: 'Добавлено', tr: 'Eklendi', ja: '追加', ko: '추가' },
  remove_phantom: { zh: '清理未出生/无效人物', en: 'Removed', fr: 'Supprimé', de: 'Entfernt', es: 'Eliminado', pt: 'Removido', pl: 'Usunięto', ru: 'Удалено', tr: 'Kaldırıldı', ja: '削除', ko: '제거' },
  trait_add: { zh: '新增特质', en: 'Trait', fr: 'Trait', de: 'Eigenschaft', es: 'Rasgo', pt: 'Traço', pl: 'Cecha', ru: 'Черта', tr: 'Özellik', ja: '特性追加', ko: '특성 추가' },
  trait_rm: { zh: '移除特质', en: 'Trait', fr: 'Trait', de: 'Eigenschaft', es: 'Rasgo', pt: 'Traço', pl: 'Cecha', ru: 'Черта', tr: 'Özellik', ja: '特性削除', ko: '특성 제거' },
  nickname: { zh: '绰号', en: 'Nickname', fr: 'Surnom', de: 'Beiname', es: 'Apodo', pt: 'Apelido', pl: 'Przydomek', ru: 'Прозвище', tr: 'Lakap', ja: '渾名', ko: '별명' },
  death_reason: { zh: '死因', en: 'Death Reason', fr: 'Cause du décès', de: 'Todesursache', es: 'Causa de muerte', pt: 'Causa da morte', pl: 'Przyczyna śmierci', ru: 'Причина смерти', tr: 'Ölüm nedeni', ja: '死因', ko: '사인' },
  birthplace: { zh: '出生地', en: 'Birthplace', fr: 'Lieu de naissance', de: 'Geburtsort', es: 'Lugar de nacimiento', pt: 'Local de nascimento', pl: 'Miejsce urodzenia', ru: 'Место рождения', tr: 'Doğum yeri', ja: '出生地', ko: '출생지' },
  add_dyn: { zh: '新增王朝', en: 'Added Dynasty', fr: 'Dynastie ajoutée', de: 'Neue Dynastie', es: 'Dinastía añadida', pt: 'Dinastia adicionada', pl: 'Dodana dynastia', ru: 'Новая династия', tr: 'Eklenen Hanedan', ja: '王朝追加', ko: '왕조 추가' },
  country: { zh: '开局设定', en: '1337 Setup', fr: 'Départ 1337', de: '1337-Start', es: 'Inicio 1337', pt: 'Início 1337', pl: 'Start 1337', ru: 'Старт 1337', tr: '1337 Başlangıcı', ja: '1337年設定', ko: '1337년 설정' },
  event: { zh: '历史事件', en: 'Event', fr: 'Événement', de: 'Ereignis', es: 'Evento', pt: 'Evento', pl: 'Wydarzenie', ru: 'Событие', tr: 'Olay', ja: 'イベント', ko: '이벤트' },
  reform: { zh: '改革兼容', en: 'Reform', fr: 'Réforme', de: 'Reform', es: 'Reforma', pt: 'Reforma', pl: 'Reforma', ru: 'Реформа', tr: 'Reform', ja: '改革', ko: '개혁' },
  name: { zh: '姓名', en: 'Name', fr: 'Nom', de: 'Name', es: 'Nombre', pt: 'Nome', pl: 'Imię', ru: 'Имя', tr: 'Ad', ja: '名前', ko: '이름' },
  trait: { zh: '特质', en: 'Trait', fr: 'Trait', de: 'Eigenschaft', es: 'Rasgo', pt: 'Traço', pl: 'Cecha', ru: 'Черта', tr: 'Özellik', ja: '特性', ko: '특성' },
  rel: { zh: '历史关系', en: 'Relation', fr: 'Relation', de: 'Beziehung', es: 'Relación', pt: 'Relação', pl: 'Relacja', ru: 'Связь', tr: 'İlişki', ja: '関係', ko: '관계' },
  syntax: { zh: '脚本修正', en: 'Script', ja: '修正', ko: '수정' },
}

export const fixCatLabel = (k, lang) => FIX_CATS[k]?.[lang] || FIX_CATS[k]?.en || humanizeKind(k)
export const fixRegLabel = (k, lang) => FIX_REGIONS[k]?.[lang] || FIX_REGIONS[k]?.en || humanizeKind(k)
export const fixRelLabel = (k, lang) => FIX_RELS[k]?.[lang] || FIX_RELS[k]?.en || humanizeKind(k)
export const fixFieldLabel = (k, lang) => FIX_FIELDS[k]?.[lang] || FIX_FIELDS[k]?.en || humanizeKind(k)

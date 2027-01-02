// Pure, DOM-free search normalization, alias matching, ranking, and ?q= helpers.
// Shared by web/src/main.js and automated unit tests (tests/test_search_frontend.mjs).

const SPECIAL_LATIN_RE = /[łŁøØđĐðÐþÞßæÆœŒıİħĦŧŦŋŊĸſ‑–—−’‘ʻʼ]/g
const SPECIAL_LATIN_MAP = {
  ł: 'l', Ł: 'l',
  ø: 'o', Ø: 'o',
  đ: 'd', Đ: 'd',
  ð: 'd', Ð: 'd',
  þ: 'th', Þ: 'th',
  ß: 'ss',
  æ: 'ae', Æ: 'ae',
  œ: 'oe', Œ: 'oe',
  ı: 'i', İ: 'i',
  ħ: 'h', Ħ: 'h',
  ŧ: 't', Ŧ: 't',
  ŋ: 'n', Ŋ: 'n',
  ĸ: 'k', ſ: 's',
  '‑': '-', '–': '-', '—': '-', '−': '-',
  '’': "'", '‘': "'", 'ʻ': "'", 'ʼ': "'",
}

const COMBINING_RE = /[\u0300-\u036f]/g
const CJK_DOT_RE = /([\u3040-\u9fff])[·・](?=[\u3040-\u9fff])/g
const SPACE_RE = /\s+/g

/**
 * Fold diacritics, special Latin letters (ł, ø, đ, ß, æ, œ, ı, ğ, ş, ç, ō, ū, ...),
 * Unicode hyphens, and CJK middle dots so queries like "Toyo Kogyo", "Cordoba",
 * "Ming", "Haesteinn", or "西乡隆盛" match their accented/punctuated canonical forms.
 */
export function foldSearchText(str) {
  if (!str) return ''
  return String(str)
    .replace(SPECIAL_LATIN_RE, (ch) => SPECIAL_LATIN_MAP[ch] || ch)
    .normalize('NFKD')
    .replace(COMBINING_RE, '')
    .replace(CJK_DOT_RE, '$1')
    .replace(SPACE_RE, ' ')
    .trim()
    .toLowerCase()
}

/**
 * Build pre-folded search vectors for one per-game search shard.
 * Row schema: [kindIdx, id, primaryName, altName?, pipeAliases?]
 */
export function prepareSearchShard(game, raw) {
  const rows = raw?.rows || []
  const n = rows.length
  const fPri = new Array(n)
  const fAlt = new Array(n)
  const fId = new Array(n)
  const rawAliases = new Array(n)
  const fAliases = new Array(n)
  for (let i = 0; i < n; i++) {
    const r = rows[i]
    fId[i] = foldSearchText(r[1] || '')
    fPri[i] = foldSearchText(r[2] || '')
    fAlt[i] = foldSearchText(r[3] || '')
    if (r[4]) {
      const list = String(r[4]).split('|').filter(Boolean)
      rawAliases[i] = list
      fAliases[i] = list.map(foldSearchText)
    } else {
      rawAliases[i] = null
      fAliases[i] = null
    }
  }
  return { game, kinds: raw?.kinds || [], rows, fPri, fAlt, fId, rawAliases, fAliases }
}

/**
 * Match and rank rows across loaded game shards.
 * Returns up to `limit` tuples: [game, kind, id, pri, alt, matchedAlias]
 */
export function querySearchShards(shards, rawQuery, { limit = 40 } = {}) {
  const q = foldSearchText(rawQuery)
  if (!q) return []
  const terms = q.split(' ').filter(Boolean)
  const multi = terms.length > 1

  const exactMain = []
  const exactId = []
  const prefix = []
  const sub = []

  for (const sh of shards) {
    const { game, kinds, rows, fPri, fAlt, fId, rawAliases, fAliases } = sh
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      const pri = fPri[i]
      const alt = fAlt[i]
      const idl = fId[i]
      const rAls = rawAliases[i]
      const fAls = fAliases[i]

      // 1. Full-string exact match (works for both single-word and multi-word queries like "William the Conqueror"!)
      if (pri === q || alt === q) {
        exactMain.push([game, kinds[r[0]], r[1], r[2], r[3] || '', ''])
        continue
      }
      if (fAls) {
        let hitIdx = -1
        for (let a = 0; a < fAls.length; a++) {
          if (fAls[a] === q) { hitIdx = a; break }
        }
        if (hitIdx >= 0) {
          exactMain.push([game, kinds[r[0]], r[1], r[2], r[3] || '', rAls[hitIdx]])
          continue
        }
      }
      if (idl === q) {
        exactId.push([game, kinds[r[0]], r[1], r[2], r[3] || '', ''])
        continue
      }

      // 2. Full-string prefix match (e.g. "Toyo Kogyo" -> "Tōyō Kōgyō K.K.", "Genghis" -> alias "Genghis Khan")
      if (pri.startsWith(q) || alt.startsWith(q)) {
        if (prefix.length < 60) prefix.push([game, kinds[r[0]], r[1], r[2], r[3] || '', ''])
        continue
      }
      if (fAls) {
        let hitIdx = -1
        for (let a = 0; a < fAls.length; a++) {
          if (fAls[a].startsWith(q)) { hitIdx = a; break }
        }
        if (hitIdx >= 0) {
          if (prefix.length < 60) prefix.push([game, kinds[r[0]], r[1], r[2], r[3] || '', rAls[hitIdx]])
          continue
        }
      }

      // 3. Substring / multi-term match
      if (!multi) {
        if (pri.includes(q) || alt.includes(q) || idl.includes(q)) {
          if (sub.length < 60) sub.push([game, kinds[r[0]], r[1], r[2], r[3] || '', ''])
        } else if (fAls) {
          for (let a = 0; a < fAls.length; a++) {
            if (fAls[a].includes(q)) {
              if (sub.length < 60) sub.push([game, kinds[r[0]], r[1], r[2], r[3] || '', rAls[a]])
              break
            }
          }
        }
      } else {
        // Multi-term: check if a single alias contains all terms first (cleanest alias attribution)
        let matchedAlias = ''
        let ok = true
        for (let t = 0; t < terms.length; t++) {
          const term = terms[t]
          if (!pri.includes(term) && !alt.includes(term) && !idl.includes(term)) {
            ok = false
            break
          }
        }
        if (!ok && fAls) {
          for (let a = 0; a < fAls.length; a++) {
            const fa = fAls[a]
            let allInAlias = true
            for (let t = 0; t < terms.length; t++) {
              if (!fa.includes(terms[t])) { allInAlias = false; break }
            }
            if (allInAlias) {
              ok = true
              matchedAlias = rAls[a]
              break
            }
          }
          if (!ok) {
            const joined = `${pri} ${alt} ${idl} ${fAls.join(' ')}`
            let allInJoined = true
            for (let t = 0; t < terms.length; t++) {
              if (!joined.includes(terms[t])) { allInJoined = false; break }
            }
            if (allInJoined) {
              ok = true
              for (let a = 0; a < fAls.length; a++) {
                if (terms.some((term) => fAls[a].includes(term) && !pri.includes(term))) {
                  matchedAlias = rAls[a]
                  break
                }
              }
            }
          }
        }
        if (ok) {
          const isPref = pri.startsWith(terms[0]) || alt.startsWith(terms[0]) || (matchedAlias && foldSearchText(matchedAlias).startsWith(terms[0]))
          if (isPref) {
            if (prefix.length < 60) prefix.push([game, kinds[r[0]], r[1], r[2], r[3] || '', matchedAlias])
          } else if (sub.length < 60) {
            sub.push([game, kinds[r[0]], r[1], r[2], r[3] || '', matchedAlias])
          }
        }
      }
    }
  }

  return exactMain.concat(exactId, prefix, sub).slice(0, limit)
}

/**
 * Pick the concise secondary badge shown next to a search hit's primary name.
 * When a hit matched via a historical alias (e.g. "Charlemagne" -> "Karl"),
 * display the matched alias so the user immediately sees why it matched.
 */
export function formatSearchSecondary(pri, alt, matchedAlias) {
  if (matchedAlias && !foldSearchText(pri).includes(foldSearchText(matchedAlias))) {
    return matchedAlias
  }
  return alt || ''
}

/**
 * Extract initial search query from URL search string (?q=...).
 */
export function extractInitialSearchQuery(searchStr) {
  if (!searchStr) return ''
  try {
    const sp = new URLSearchParams(searchStr)
    return (sp.get('q') || '').trim()
  } catch {
    return ''
  }
}

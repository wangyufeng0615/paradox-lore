import test from 'node:test'
import assert from 'node:assert/strict'
import { renderDiffHtml } from '../web/src/editor.js'
import { ui, LANGS } from '../web/src/shared.js'

test('renderDiffHtml highlights only changed words/chars instead of whole paragraph', () => {
  const oldZh = '进入14世纪时，巴黎是欧洲最大的城市，1328年约有20万居民。'
  const newZh = '进入14世纪时，巴黎是欧洲最大的城市，1328年约有21万居民。'
  const html = renderDiffHtml(oldZh, newZh, '无改动')
  assert.ok(html.includes('<del class="ed-del">20</del><ins class="ed-add">21</ins>'), html)
  assert.ok(html.includes('巴黎是欧洲最大的城市'), html)

  const oldEn = 'In 1328 Paris had about 200,000 inhabitants in western Europe.'
  const newEn = 'In 1328 Paris had nearly 210,000 inhabitants in western Europe.'
  const htmlEn = renderDiffHtml(oldEn, newEn, 'No changes')
  assert.ok(htmlEn.includes('<del class="ed-del">about</del>') && htmlEn.includes('<ins class="ed-add">nearly</ins>'), htmlEn)
  assert.ok(htmlEn.includes('inhabitants in western Europe.'), htmlEn)

  const noDiff = renderDiffHtml(oldZh, oldZh + '  \n', '无改动')
  assert.ok(noDiff.includes('ed-nodiff'), noDiff)
})

test('all 11 UI languages expose lively edit CTA, AI Agent tab, and hub contrib strings', () => {
  for (const l of LANGS) {
    const t = ui(l.code)
    assert.ok(t.editEntryBtn && t.editEntryBtn.length > 0, l.code)
    assert.ok(t.editAgentBtn && t.editAgentBtn.length > 0, l.code)
    assert.ok(t.hubContribText && t.hubContribText.length > 10, l.code)
    assert.ok(t.editSubmit && !/PR/.test(t.editSubmit), `${l.code}: editSubmit should not expose PR jargon`)
  }
})

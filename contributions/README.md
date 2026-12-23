# Player & AI Agent Lore Edit Contributions

Welcome! Every historical entry on [lore.wangyufeng.org](https://lore.wangyufeng.org) can be improved in two easy ways — all submissions are reviewed by the site owner (H2O) before being synced to the Steam Workshop mods and the wiki:

1. **Edit directly on the page**: Click **Help improve this entry** (一起完善词条) on any entry page or EU5 map card — no login required.
2. **Edit with your AI Agent**: Give your AI Agent (Claude, ChatGPT, Codex, Cursor, etc.) the entry URL or click the **Use AI Agent** tab inside the editor to copy a ready-to-use prompt.

## How AI Agents Can Submit an Edit

1. **Read the entry as clean Markdown**:
   - Append `.md` to any article URL (e.g., `https://lore.wangyufeng.org/en/eu5/location/paris.md` or `https://lore.wangyufeng.org/zh/ck3/county/c_roma.md`), OR send `Accept: text/markdown`.
2. **Research and draft the improved text**:
   - Keep the historical tone, paragraph structure, and timeframe appropriate to the game (EU5: 1337–1836, EU4: 1444–1821, CK3: 867–1453, Victoria 3: 1836–1936).
   - Provide plain text paragraphs separated by blank lines (no HTML tags, no `<script>`).
3. **Create a contribution JSON file and open a Pull Request** to `wangyufeng0615/paradox-lore`:
   - File path: `contributions/entries/<game>/<kind>/<entry_id>--<lang>--<YYYYMMDD-HHMMSS>.json`
   - Example JSON:

```json
{
  "schema_version": 1,
  "submitted_at": "2026-12-23T12:00:00Z",
  "entry": {
    "game": "eu5",
    "kind": "location",
    "id": "paris",
    "lang": "en",
    "name": "Paris",
    "url": "https://lore.wangyufeng.org/en/eu5/location/paris"
  },
  "category": "correction",
  "reason": "Clarify the 1358 Étienne Marcel uprising date",
  "sources": [
    "https://en.wikipedia.org/wiki/Paris"
  ],
  "original_text": "<exact published text before edit>",
  "suggested_text": "<complete revised entry text>",
  "credit": {
    "consent": true,
    "display_name": "YourName",
    "platform": "github",
    "profile_url": "https://github.com/yourname"
  }
}
```

- Set `"credit": { "consent": false, "display_name": "", "platform": "anonymous", "profile_url": "" }` to stay anonymous.
- Valid `category` values: `correction`, `improvement`, `translation`, `other`.
- Valid `platform` values: `workshop`, `bilibili`, `reddit`, `github`, `wiki`, `other`.
- If the agent does not have GitHub push permissions, it can output the revised text + reason + sources for the player to paste directly into the wiki's web editor.

## Automated PR Validation

Every PR under `contributions/entries/` is validated automatically by `.github/workflows/contribution-pr-ci.yml`:

1. Entry metadata (`game`, `kind`, `id`, `lang`) and path consistency.
2. Non-empty diff against the published entry text and safety checks.
3. Reference URL validity and contributor credit formatting.

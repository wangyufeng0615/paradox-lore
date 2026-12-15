# Player Lore Edit Contributions

This folder stores structured entry edit proposals submitted from [lore.wangyufeng.org](https://lore.wangyufeng.org) (or manually via Pull Requests).

Each proposal under `entries/<game>/<kind>/` is validated automatically by `.github/workflows/contribution-pr-ci.yml`, which checks:

1. Entry metadata (`game`, `kind`, `entry_id`, `lang`) and path consistency.
2. Text diff against the current published entry text.
3. Reference URL validity and safety checks.
4. Contributor credit preferences (`credit.consent`, `credit.display_name`, `credit.platform`, `credit.profile_url`), generating ready-to-use credit snippets for `build/community.py` and the Steam Workshop descriptions.

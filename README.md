# @kvanton/opencode-minimax-quota

OpenCode TUI plugin showing MiniMax (coding plan) quota in sidebar and
compact status line, plus `/quota-m` slash command for detail view.

## Install

Add to `~/.config/opencode/tui.json`:

```json
{
  "$schema": "https://opencode.ai/tui.json",
  "plugin": [
    "file:///absolute/path/to/opencode-minimax-quota/dist/tui.js"
  ]
}
```

Requires `MINIMAX_CODING_PLAN_API_KEY` in the environment where OpenCode
is launched.

## Build

```bash
npm install
npm run build
```

## What it shows

- **Sidebar** (`sidebar_content`, order 600): per-model quota for the
  `general` model — 5h and 7d weekly windows with progress bars,
  remaining percent, and time until reset.
- **Compact line** (`session_prompt.right`): short `quota N%` badge
  colored green / yellow / red by remaining percent.
- **`/quota-m`** slash command: detailed quota snapshot in a toast /
  dialog.

## API

Endpoint: `https://www.minimax.io/v1/token_plan/remains`
Auth: `Authorization: Bearer $MINIMAX_CODING_PLAN_API_KEY`

Response shape (per model):

```json
{
  "model_name": "general",
  "current_interval_remaining_percent": 78,
  "current_interval_usage_count": 0,
  "current_interval_total_count": 0,
  "start_time": 1783609200000,
  "end_time":   1783627200000,
  "current_weekly_remaining_percent": 97,
  "current_weekly_usage_count": 0,
  "current_weekly_total_count": 0,
  "weekly_start_time": 1783296000000,
  "weekly_end_time":   1783900800000,
  "base_resp": { "status_code": 0, "status_msg": "success" }
}
```
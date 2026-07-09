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

- **Sidebar** (`sidebar_content`, order 600): quota for the `general`
  model — 5h and 7d weekly windows with progress bars, remaining
  percent, time until reset, plus current session token counts
  (input ↑ / output ↓).
- **Compact line** (`session_prompt.right`): `↑N ↓M  quota N%` badge
  colored green / yellow / red by remaining percent.
- **`/quota-m`** slash command: detailed quota snapshot + session
  tokens in a toast / dialog.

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

## References

Docs that helped build this plugin:

- **[TUI plugins spec](https://github.com/anomalyco/opencode/blob/dev/packages/opencode/specs/tui-plugins.md)**
  The authoritative technical reference for the current TUI plugin
  system. Key takeaways used here:
  - TUI plugin config lives in `tui.json` (not `opencode.json`).
  - File/path plugins must export a non-empty `id` and must not export
    `server`.
  - `session_prompt` is a `replace` slot — render `<api.ui.Prompt />`
    inside it with the original props plus `right={...}` to add the
    quota badge without losing the input.
  - `sidebar_content` is a default (multi) slot — pick `order: 600`
    to render after built-in sidebar plugins
    (context 100, mcp 200, lsp 300, todo 400, files 500).
  - `api.state.session.messages(sessionID)` is a reactive getter used
    here for live session token counts.
  - `engines.opencode` semver range skips the plugin with a warning
    when incompatible.

- **[Plugins docs](https://opencode.ai/docs/plugins/)**
  Covers server-side plugins (events, tools, permissions). Useful for
  the mental model of plugin loading order and `package.json` deps,
  but does **not** document TUI slots / `api.ui` / `api.slots` —
  those come from the spec above.

- **`@opencode-ai/plugin/tui` type declarations**
  The TypeScript types in
  `node_modules/@opencode-ai/plugin/dist/tui.d.ts` are the source of
  truth for the runtime API (`TuiPluginApi`, `TuiPluginModule`,
  `TuiHostSlotMap`, etc.). Read them directly when the docs and the
  spec are silent.
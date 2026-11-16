# @kvanton/opencode-minimax-quota

OpenCode TUI plugin showing MiniMax (coding plan) quota in sidebar and
compact status line, plus `/quota-m` slash command for detail view.

## Install

OpenCode V2 discovers plugins under the global config directory. Create a
one-line shim that re-exports the build:

```bash
# <global-config>/plugins/<id>/  — same directory your other plugins live in
mkdir -p ~/.opencode/plugins/minimax-quota
echo 'export { default } from "/absolute/path/to/opencode-minimax-quota/dist/tui.js"' \
  > ~/.opencode/plugins/minimax-quota/tui.js
```

Requires `MINIMAX_CODING_PLAN_API_KEY` in the environment where OpenCode
is launched.

shortcut: `cli.json` -> `plugins` accepts a package name, a directory or a
`file://` path, but the target must look like a plugin: `tui.ts`/`index.ts` or a
package manifest. A bare `dist/tui.js` or a directory without an entrypoint is
skipped without a warning in V2.0.28, which is why the shim above is used.

## Build

```bash
npm install
npm run build
```

## What it shows

- **Sidebar** (`sidebar.content`, appended): quota for the `general`
  model — 5h and 7d weekly windows with progress bars, remaining
  percent, time until reset, plus current session token counts
  (input ↑ / output ↓).
- **Compact line** (`prompt.footer.status`): `↑N ↓M  quota N%` badge
  colored by remaining percent through the theme's
  `success` / `warning` / `error` feedback tokens.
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

- **[CLI plugins guide](https://opencode.ai/v2/docs/build/plugins/cli)** —
  the V2 CLI plugin API: `Plugin.define({ id, setup })`, `context.ui.slot`,
  `context.keymap.layer`, `context.data.on/listen`, dialogs, toasts, storage.
- **[CLI plugins config](https://opencode.ai/v2/docs/cli/plugins)** — where
  `cli.json` entries and the `<global-config>/plugins/<id>/tui.ts` discovery
  path live.
- **[V1 → V2 migration](https://opencode.ai/v2/docs/migrate-v1)** — why the
  V1 plugin entrypoint (`export default { id, tui }`) no longer loads.
- **`@opencode/plugin/tui` type declarations** — `node_modules/@opencode/plugin/dist/tui/*.d.ts`
  is the source of truth for `Context`, `SlotMap`, `Data`, `UI` and `Keymap`.
  Read them when the guides are silent.
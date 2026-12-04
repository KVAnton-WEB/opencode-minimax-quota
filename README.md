# @antonkw/opencode-minimax-quota

OpenCode TUI plugin showing MiniMax (coding plan) quota in sidebar and
compact status line, plus `/quota-m` slash command for detail view.

**OpenCode V2 only** — the V1 plugin API is not supported.

## Install

```bash
opencode plugin add @antonkw/opencode-minimax-quota
```

The plugin is TUI-only, so it is configured in `cli.json`
(`~/.config/opencode/cli.json`), not in `opencode.json`. To add it manually:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": ["@antonkw/opencode-minimax-quota"]
}
```

Requires `MINIMAX_CODING_PLAN_API_KEY` in the environment where OpenCode
is launched.

### From source

OpenCode V2 discovers plugins under the global config directory. Create a
one-line shim that re-exports the build:

```bash
# <global-config>/plugins/<id>/  — same directory your other plugins live in
mkdir -p ~/.config/opencode/plugins/minimax-quota
echo 'export { default } from "/absolute/path/to/opencode-minimax-quota/dist/tui.js"' \
  > ~/.config/opencode/plugins/minimax-quota/tui.js
```

The whole `dist/` directory has to stay where it is — `dist/tui.js` imports
`./quota.js` next to it.

shortcut: `cli.json` -> `plugins` accepts a package name, a directory or a
`file://` path, but the target must look like a plugin: `tui.ts`/`index.ts` or a
package manifest. A bare `dist/tui.js` or a directory without an entrypoint is
skipped without a warning in V2.0.28, which is why the shim above is used.

## Build

```bash
npm install
npm run build      # babel → dist/*.js, tsc → dist/*.d.ts (падает при ошибках типов)
npm test
npm run check:dist # сборка + проверка, что dist в git совпадает с src
```

`dist/` лежит в репозитории (его нужно рядом с плагином), поэтому после правки
`src/` обязательно пересобери и закоммить `dist/` — иначе пользователь получит
старую сборку. `npm run check:dist` это проверяет.

## What it shows

- **Sidebar** (`sidebar.content`, appended): quota for the `general`
  model — 5h and 7d weekly windows with progress bars, remaining
  percent, time until reset, plus current session token counts
  (input ↑ / output ↓).
- **Compact line** (`prompt.footer.status`): `↑N ↓M  quota N%` badge
  colored by remaining percent through the theme's
  `success` / `warning` / `error` feedback tokens. The footer slot
  has no session outside a session, so the counters show `0` there.
- **`/quota-m`** slash command: detailed quota snapshot + session
  tokens in a toast / dialog. The dialog opens immediately with the
  cached snapshot and updates itself when the refresh finishes, so a
  slow network never leaves the UI hanging.

### Token counters

`SessionInfo.tokens` counts every token once: `input` already excludes the
cache, so the plugin adds `cache.read` + `cache.write` to it, and adds
`reasoning` to `output` (MiniMax bills reasoning tokens as output).

### Errors

The last successful snapshot is kept: a network failure shows the error next
to the still-valid quota instead of wiping the panel. Retries back off from
1 min to 10 min. Polling stops entirely (until `/quota-m` is run again) only
where a retry cannot help: no API key, HTTP 401/403, or MiniMax API error
1004 (invalid key). Transient API errors (1002 rate limit, 1013 internal
error, 1039 TPM limit) are retried with the same backoff.


shortcut: a slot `render` runs **once and untracked** — the host calls it
through Solid's `createComponent`, which drops the tracking context. A
signal read into a local variable (`const s = snapshot()`) therefore stays
frozen at its mount value. Read reactive values inside the JSX instead
(`{quota().ok}`, `<For each={quota().models}>`), where Solid compiles the
read into a tracked effect.

## API

Endpoint: `https://www.minimax.io/v1/token_plan/remains`
Auth: `Authorization: Bearer $MINIMAX_CODING_PLAN_API_KEY`

Response shape:

```json
{
  "base_resp": { "status_code": 0, "status_msg": "success" },
  "model_remains": [
    {
      "model_name": "general",
      "current_interval_status": 1,
      "current_interval_remaining_percent": 34,
      "current_interval_total_count": 0,
      "current_interval_usage_count": 0,
      "start_time": 1794814612292,
      "end_time": 1794832612292,
      "current_weekly_status": 1,
      "current_weekly_remaining_percent": 65,
      "current_weekly_total_count": 0,
      "current_weekly_usage_count": 0,
      "weekly_start_time": 1794564095976,
      "weekly_end_time": 1795168895976
    }
  ]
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

## License

MIT — see [LICENSE](./LICENSE).
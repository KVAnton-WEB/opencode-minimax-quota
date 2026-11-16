import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui";
import { Show, For, createSignal } from "solid-js";
const ENDPOINT = "https://www.minimax.io/v1/token_plan/remains";
const CACHE_MS = 60_000;
const PREFERRED_MODEL = "general";
const EMPTY = {
  ok: false,
  fetchedAt: 0,
  models: [],
  error: "loading…"
};
const ZERO_TOKENS = {
  input: 0,
  output: 0
};
function fmtDuration(ms) {
  if (ms <= 0) return "now";
  const sec = Math.floor(ms / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor(sec % 86400 / 3600);
  const mins = Math.floor(sec % 3600 / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
function fmtAge(ts) {
  if (!ts) return "—";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  return `${Math.floor(sec / 3600)}h ago`;
}
function quotaColor(theme, p) {
  if (p >= 50) return theme.text.feedback.success.base;
  if (p >= 20) return theme.text.feedback.warning.base;
  return theme.text.feedback.error.base;
}
function progressBar(p, width = 16) {
  const filled = Math.max(0, Math.min(width, Math.round(p / 100 * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}
function buildWindow(prefix, entry) {
  const pct = num(entry[`${prefix}_remaining_percent`]);
  if (pct === undefined) return null;
  return {
    label: prefix === "current_interval" ? "5h" : "7d",
    remainingPercent: pct,
    endTimeMs: num(entry[prefix === "current_interval" ? "end_time" : "weekly_end_time"]) ?? 0
  };
}
function parseQuota(json) {
  const baseResp = json?.base_resp;
  if (baseResp && baseResp.status_code !== undefined && baseResp.status_code !== 0) {
    return {
      ...EMPTY,
      error: baseResp.status_msg || `code ${baseResp.status_code}`
    };
  }
  const list = json?.model_remains ?? json?.data ?? json?.result;
  if (!Array.isArray(list)) {
    return {
      ...EMPTY,
      error: "unexpected response shape"
    };
  }
  const all = list.map(entry => ({
    modelName: String(entry?.model_name ?? "unknown"),
    fiveHour: buildWindow("current_interval", entry),
    weekly: buildWindow("current_weekly", entry)
  })).filter(m => m.fiveHour || m.weekly);
  const preferred = all.find(m => m.modelName === PREFERRED_MODEL);
  const models = preferred ? [preferred] : all.slice(0, 1);
  if (!models.length) {
    return {
      ...EMPTY,
      error: "no quota windows in response"
    };
  }
  return {
    ok: true,
    fetchedAt: Date.now(),
    models
  };
}
function num(x) {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = Number(x);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}
async function fetchQuota() {
  const key = process.env.MINIMAX_CODING_PLAN_API_KEY;
  if (!key) return {
    ...EMPTY,
    error: "MINIMAX_CODING_PLAN_API_KEY not set"
  };
  try {
    const res = await fetch(ENDPOINT, {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(10_000)
    });
    if (!res.ok) return {
      ...EMPTY,
      error: `HTTP ${res.status}`
    };
    return parseQuota(await res.json());
  } catch (e) {
    return {
      ...EMPTY,
      error: String(e?.message ?? e)
    };
  }
}
function compactLine(theme, s) {
  if (!s.ok) return {
    text: `quota: ${s.error ?? "n/a"}`,
    color: theme.text.feedback.error.base
  };
  const model = s.models[0];
  const w = model?.fiveHour ?? model?.weekly;
  if (!w) return {
    text: "quota: ?",
    color: theme.text.feedback.warning.base
  };
  return {
    text: `quota ${w.remainingPercent}%`,
    color: quotaColor(theme, w.remainingPercent)
  };
}
function fmtTokens(n) {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}
function renderWindowBlock(theme, label, w) {
  return (() => {
    var _el$ = _$createElement("box"),
      _el$2 = _$createElement("text"),
      _el$3 = _$createElement("b"),
      _el$4 = _$createTextNode(` (reset in `),
      _el$5 = _$createElement("span"),
      _el$6 = _$createTextNode(`)`),
      _el$7 = _$createElement("text"),
      _el$8 = _$createTextNode(` `),
      _el$9 = _$createTextNode(`%`);
    _$insertNode(_el$, _el$2);
    _$insertNode(_el$, _el$7);
    _$setProp(_el$, "flexDirection", "column");
    _$setProp(_el$, "gap", 0);
    _$insertNode(_el$2, _el$3);
    _$insertNode(_el$2, _el$4);
    _$insertNode(_el$2, _el$5);
    _$insertNode(_el$2, _el$6);
    _$insert(_el$3, label);
    _$insert(_el$5, () => fmtDuration(w.endTimeMs - Date.now()));
    _$insertNode(_el$7, _el$8);
    _$insertNode(_el$7, _el$9);
    _$insert(_el$7, () => progressBar(w.remainingPercent), _el$8);
    _$insert(_el$7, () => w.remainingPercent, _el$9);
    _$effect(_p$ => {
      var _v$ = theme.text.muted,
        _v$2 = {
          fg: theme.text.base
        },
        _v$3 = quotaColor(theme, w.remainingPercent);
      _v$ !== _p$.e && (_p$.e = _$setProp(_el$2, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp(_el$5, "style", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp(_el$7, "fg", _v$3, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}
function detailBody(s, t) {
  const out = ["MiniMax Coding Plan", "─".repeat(32)];
  if (!s.ok) {
    out.push(`error: ${s.error}`);
  } else {
    for (const m of s.models) {
      out.push(m.modelName);
      for (const w of [m.fiveHour, m.weekly]) {
        if (!w) continue;
        out.push(`  ${w.label}`);
        out.push(`    ${progressBar(w.remainingPercent, 24)} ${w.remainingPercent}%`);
        out.push(`    reset in ${fmtDuration(w.endTimeMs - Date.now())}  (${new Date(w.endTimeMs).toISOString()})`);
      }
    }
  }
  out.push("─".repeat(32));
  out.push(`Session tokens: ↑ ${t.input}  ↓ ${t.output}`);
  if (s.ok) out.push(`fetched: ${fmtAge(s.fetchedAt)}`);
  return out.join("\n");
}
export default Plugin.define({
  id: "@kvanton/opencode-minimax-quota",
  setup(context) {
    const theme = context.theme;
    const [snapshot, setSnapshot] = createSignal(EMPTY);
    const [loading, setLoading] = createSignal(false);
    const refresh = async () => {
      if (loading()) return;
      setLoading(true);
      try {
        setSnapshot(await fetchQuota());
      } finally {
        setLoading(false);
      }
    };

    // SessionInfo.tokens already aggregates the whole session — no message walk needed.
    const tokensFor = sessionID => {
      const t = sessionID ? context.data.session.get(sessionID)?.tokens : undefined;
      if (!t) return ZERO_TOKENS;
      return {
        input: t.input + t.cache.read + t.cache.write,
        output: t.output
      };
    };
    void refresh();
    const timer = setInterval(() => void refresh(), CACHE_MS);

    // shortcut: the host applies `session.usage.updated` to its session cache
    // itself, so no explicit sync() — add `context.data.session.sync(id)` on
    // that event if the token counts ever look stale.

    const unregisterSidebar = context.ui.slot({
      append: "sidebar.content",
      render: ({
        sessionID
      }) => {
        const tokens = tokensFor(sessionID);
        const s = snapshot();
        return (() => {
          var _el$0 = _$createElement("box"),
            _el$1 = _$createElement("text"),
            _el$10 = _$createElement("b");
          _$insertNode(_el$0, _el$1);
          _$setProp(_el$0, "flexDirection", "column");
          _$setProp(_el$0, "paddingLeft", 1);
          _$setProp(_el$0, "paddingRight", 1);
          _$setProp(_el$0, "gap", 0);
          _$insertNode(_el$1, _el$10);
          _$insertNode(_el$10, _$createTextNode(`MiniMax Quota`));
          _$insert(_el$0, _$createComponent(Show, {
            get when() {
              return s.ok;
            },
            get fallback() {
              return (() => {
                var _el$22 = _$createElement("box"),
                  _el$23 = _$createElement("text");
                _$insertNode(_el$22, _el$23);
                _$setProp(_el$22, "flexDirection", "column");
                _$insert(_el$23, () => s.error ?? "failed");
                _$insert(_el$22, _$createComponent(Show, {
                  get when() {
                    return s.fetchedAt > 0;
                  },
                  get children() {
                    var _el$24 = _$createElement("text"),
                      _el$25 = _$createTextNode(`tried `);
                    _$insertNode(_el$24, _el$25);
                    _$insert(_el$24, () => fmtAge(s.fetchedAt), null);
                    _$effect(_$p => _$setProp(_el$24, "fg", theme.text.muted, _$p));
                    return _el$24;
                  }
                }), null);
                _$effect(_$p => _$setProp(_el$23, "fg", theme.text.feedback.error.base, _$p));
                return _el$22;
              })();
            },
            get children() {
              return [_$createComponent(For, {
                get each() {
                  return s.models;
                },
                children: model => (() => {
                  var _el$26 = _$createElement("box");
                  _$setProp(_el$26, "flexDirection", "column");
                  _$setProp(_el$26, "gap", 0);
                  _$insert(_el$26, _$createComponent(Show, {
                    get when() {
                      return model.fiveHour;
                    },
                    children: w => renderWindowBlock(theme, "5h", w())
                  }), null);
                  _$insert(_el$26, _$createComponent(Show, {
                    get when() {
                      return _$memo(() => !!model.fiveHour)() && model.weekly;
                    },
                    get children() {
                      var _el$27 = _$createElement("box");
                      _$setProp(_el$27, "height", 1);
                      return _el$27;
                    }
                  }), null);
                  _$insert(_el$26, _$createComponent(Show, {
                    get when() {
                      return model.weekly;
                    },
                    children: w => renderWindowBlock(theme, "7d", w())
                  }), null);
                  return _el$26;
                })()
              }), (() => {
                var _el$12 = _$createElement("box");
                _$setProp(_el$12, "height", 1);
                return _el$12;
              })(), (() => {
                var _el$13 = _$createElement("box"),
                  _el$14 = _$createElement("text"),
                  _el$15 = _$createElement("b"),
                  _el$17 = _$createElement("text"),
                  _el$18 = _$createTextNode(`↑ `),
                  _el$19 = _$createTextNode(` ↓ `);
                _$insertNode(_el$13, _el$14);
                _$insertNode(_el$13, _el$17);
                _$setProp(_el$13, "flexDirection", "column");
                _$setProp(_el$13, "gap", 0);
                _$insertNode(_el$14, _el$15);
                _$insertNode(_el$15, _$createTextNode(`Session tokens`));
                _$insertNode(_el$17, _el$18);
                _$insertNode(_el$17, _el$19);
                _$insert(_el$17, () => fmtTokens(tokens.input), _el$19);
                _$insert(_el$17, () => fmtTokens(tokens.output), null);
                _$effect(_p$ => {
                  var _v$4 = theme.text.muted,
                    _v$5 = theme.text.base;
                  _v$4 !== _p$.e && (_p$.e = _$setProp(_el$14, "fg", _v$4, _p$.e));
                  _v$5 !== _p$.t && (_p$.t = _$setProp(_el$17, "fg", _v$5, _p$.t));
                  return _p$;
                }, {
                  e: undefined,
                  t: undefined
                });
                return _el$13;
              })(), (() => {
                var _el$20 = _$createElement("text"),
                  _el$21 = _$createTextNode(`updated `);
                _$insertNode(_el$20, _el$21);
                _$insert(_el$20, () => fmtAge(s.fetchedAt), null);
                _$effect(_$p => _$setProp(_el$20, "fg", theme.text.muted, _$p));
                return _el$20;
              })()];
            }
          }), null);
          _$effect(_$p => _$setProp(_el$1, "fg", theme.text.base, _$p));
          return _el$0;
        })();
      }
    });
    const unregisterFooter = context.ui.slot({
      append: "prompt.footer.status",
      render: input => {
        const tokens = tokensFor(input.sessionID);
        const line = compactLine(theme, snapshot());
        return (() => {
          var _el$28 = _$createElement("box"),
            _el$29 = _$createElement("text"),
            _el$30 = _$createTextNode(`↑`),
            _el$31 = _$createTextNode(` ↓`),
            _el$32 = _$createElement("text");
          _$insertNode(_el$28, _el$29);
          _$insertNode(_el$28, _el$32);
          _$setProp(_el$28, "flexDirection", "row");
          _$setProp(_el$28, "gap", 2);
          _$insertNode(_el$29, _el$30);
          _$insertNode(_el$29, _el$31);
          _$insert(_el$29, () => fmtTokens(tokens.input), _el$31);
          _$insert(_el$29, () => fmtTokens(tokens.output), null);
          _$insert(_el$32, () => line.text);
          _$effect(_p$ => {
            var _v$6 = theme.text.muted,
              _v$7 = line.color;
            _v$6 !== _p$.e && (_p$.e = _$setProp(_el$29, "fg", _v$6, _p$.e));
            _v$7 !== _p$.t && (_p$.t = _$setProp(_el$32, "fg", _v$7, _p$.t));
            return _p$;
          }, {
            e: undefined,
            t: undefined
          });
          return _el$28;
        })();
      }
    });
    context.keymap.layer(() => ({
      mode: "global",
      commands: [{
        id: "minimax-quota.show",
        title: "MiniMax quota",
        description: "Show MiniMax coding plan quota (refresh + detail)",
        group: "MiniMax",
        palette: true,
        slash: {
          name: "quota-m"
        },
        async run() {
          await refresh();
          const route = context.ui.router.current();
          const s = snapshot();
          const body = detailBody(s, tokensFor(route.type === "session" ? route.sessionID : undefined));
          context.ui.toast.show({
            variant: s.ok ? "info" : "error",
            message: body
          });
          context.ui.dialog.set({
            size: "large",
            centered: true
          });
          context.ui.dialog.show(() => (() => {
            var _el$33 = _$createElement("box");
            _$setProp(_el$33, "flexDirection", "column");
            _$setProp(_el$33, "paddingLeft", 1);
            _$setProp(_el$33, "paddingRight", 1);
            _$insert(_el$33, _$createComponent(For, {
              get each() {
                return body.split("\n");
              },
              children: line => (() => {
                var _el$34 = _$createElement("text");
                _$insert(_el$34, line);
                _$effect(_$p => _$setProp(_el$34, "fg", theme.text.base, _$p));
                return _el$34;
              })()
            }));
            return _el$33;
          })(), () => context.ui.dialog.clear());
        }
      }]
    }));
    return () => {
      clearInterval(timer);
      unregisterSidebar();
      unregisterFooter();
    };
  }
});
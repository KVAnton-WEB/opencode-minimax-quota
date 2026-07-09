import { memo as _$memo } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
/** @jsxImportSource @opentui/solid */

import { Show, For, createSignal } from "solid-js";
const ENDPOINT = "https://www.minimax.io/v1/token_plan/remains";
const CACHE_MS = 60_000;
const EMPTY = {
  ok: false,
  fetchedAt: 0,
  models: []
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
function pickColor(p) {
  if (p >= 50) return "green";
  if (p >= 20) return "yellow";
  return "red";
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
    totalCount: num(entry[`${prefix}_total_count`]) ?? 0,
    usageCount: num(entry[`${prefix}_usage_count`]) ?? 0,
    endTimeMs: num(entry[prefix === "current_interval" ? "end_time" : "weekly_end_time"]) ?? 0,
    startTimeMs: num(entry[prefix === "current_interval" ? "start_time" : "weekly_start_time"]) ?? 0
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
  const models = list.map(entry => ({
    modelName: String(entry?.model_name ?? "unknown"),
    fiveHour: buildWindow("current_interval", entry),
    weekly: buildWindow("current_weekly", entry)
  })).filter(m => m.fiveHour || m.weekly);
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
      }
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
function compactLine(s) {
  if (!s.ok) return {
    text: `quota: ${s.error ?? "n/a"}`,
    color: "red"
  };
  const model = s.models[0];
  const w = model?.fiveHour ?? model?.weekly;
  if (!w) return {
    text: "quota: ?",
    color: "yellow"
  };
  return {
    text: `quota ${w.remainingPercent}%`,
    color: pickColor(w.remainingPercent)
  };
}
const tui = async api => {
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
  await refresh();
  const timer = setInterval(refresh, CACHE_MS);
  api.lifecycle.onDispose(() => clearInterval(timer));
  api.slots.register({
    order: 600,
    slots: {
      sidebar_content: props => (() => {
        var _el$ = _$createElement("box"),
          _el$2 = _$createElement("text"),
          _el$3 = _$createElement("b");
        _$insertNode(_el$, _el$2);
        _$setProp(_el$, "flexDirection", "column");
        _$setProp(_el$, "paddingLeft", 1);
        _$setProp(_el$, "paddingRight", 1);
        _$setProp(_el$, "gap", 0);
        _$insertNode(_el$2, _el$3);
        _$insertNode(_el$3, _$createTextNode(`MiniMax Quota`));
        _$insert(_el$, _$createComponent(Show, {
          get when() {
            return snapshot().ok;
          },
          get fallback() {
            return (() => {
              var _el$7 = _$createElement("box"),
                _el$8 = _$createElement("text");
              _$insertNode(_el$7, _el$8);
              _$setProp(_el$7, "flexDirection", "column");
              _$setProp(_el$8, "fg", "red");
              _$insert(_el$8, () => snapshot().error ?? "failed");
              _$insert(_el$7, _$createComponent(Show, {
                get when() {
                  return snapshot().fetchedAt > 0;
                },
                get children() {
                  var _el$9 = _$createElement("text"),
                    _el$0 = _$createTextNode(`tried `);
                  _$insertNode(_el$9, _el$0);
                  _$insert(_el$9, () => fmtAge(snapshot().fetchedAt), null);
                  _$effect(_$p => _$setProp(_el$9, "fg", api.theme.current.textMuted, _$p));
                  return _el$9;
                }
              }), null);
              return _el$7;
            })();
          },
          get children() {
            return [_$createComponent(For, {
              get each() {
                return snapshot().models;
              },
              children: model => (() => {
                var _el$1 = _$createElement("box"),
                  _el$10 = _$createElement("text"),
                  _el$11 = _$createElement("b");
                _$insertNode(_el$1, _el$10);
                _$setProp(_el$1, "flexDirection", "column");
                _$setProp(_el$1, "gap", 0);
                _$insertNode(_el$10, _el$11);
                _$insert(_el$11, () => model.modelName);
                _$insert(_el$1, _$createComponent(Show, {
                  get when() {
                    return model.fiveHour;
                  },
                  children: w => (() => {
                    var _el$12 = _$createElement("box"),
                      _el$13 = _$createElement("text"),
                      _el$15 = _$createElement("text"),
                      _el$16 = _$createTextNode(` `),
                      _el$17 = _$createTextNode(`%`),
                      _el$18 = _$createElement("text"),
                      _el$19 = _$createTextNode(`reset in `);
                    _$insertNode(_el$12, _el$13);
                    _$insertNode(_el$12, _el$15);
                    _$insertNode(_el$12, _el$18);
                    _$setProp(_el$12, "flexDirection", "column");
                    _$setProp(_el$12, "gap", 0);
                    _$insertNode(_el$13, _$createTextNode(`5h`));
                    _$insertNode(_el$15, _el$16);
                    _$insertNode(_el$15, _el$17);
                    _$insert(_el$15, () => progressBar(w().remainingPercent), _el$16);
                    _$insert(_el$15, () => w().remainingPercent, _el$17);
                    _$insertNode(_el$18, _el$19);
                    _$insert(_el$18, () => fmtDuration(w().endTimeMs - Date.now()), null);
                    _$effect(_p$ => {
                      var _v$ = api.theme.current.textMuted,
                        _v$2 = pickColor(w().remainingPercent),
                        _v$3 = api.theme.current.textMuted;
                      _v$ !== _p$.e && (_p$.e = _$setProp(_el$13, "fg", _v$, _p$.e));
                      _v$2 !== _p$.t && (_p$.t = _$setProp(_el$15, "fg", _v$2, _p$.t));
                      _v$3 !== _p$.a && (_p$.a = _$setProp(_el$18, "fg", _v$3, _p$.a));
                      return _p$;
                    }, {
                      e: undefined,
                      t: undefined,
                      a: undefined
                    });
                    return _el$12;
                  })()
                }), null);
                _$insert(_el$1, _$createComponent(Show, {
                  get when() {
                    return model.weekly;
                  },
                  children: w => (() => {
                    var _el$20 = _$createElement("box"),
                      _el$21 = _$createElement("text"),
                      _el$23 = _$createElement("text"),
                      _el$24 = _$createTextNode(` `),
                      _el$25 = _$createTextNode(`%`),
                      _el$26 = _$createElement("text"),
                      _el$27 = _$createTextNode(`reset in `);
                    _$insertNode(_el$20, _el$21);
                    _$insertNode(_el$20, _el$23);
                    _$insertNode(_el$20, _el$26);
                    _$setProp(_el$20, "flexDirection", "column");
                    _$setProp(_el$20, "gap", 0);
                    _$insertNode(_el$21, _$createTextNode(`7d weekly`));
                    _$insertNode(_el$23, _el$24);
                    _$insertNode(_el$23, _el$25);
                    _$insert(_el$23, () => progressBar(w().remainingPercent), _el$24);
                    _$insert(_el$23, () => w().remainingPercent, _el$25);
                    _$insertNode(_el$26, _el$27);
                    _$insert(_el$26, () => fmtDuration(w().endTimeMs - Date.now()), null);
                    _$effect(_p$ => {
                      var _v$4 = api.theme.current.textMuted,
                        _v$5 = pickColor(w().remainingPercent),
                        _v$6 = api.theme.current.textMuted;
                      _v$4 !== _p$.e && (_p$.e = _$setProp(_el$21, "fg", _v$4, _p$.e));
                      _v$5 !== _p$.t && (_p$.t = _$setProp(_el$23, "fg", _v$5, _p$.t));
                      _v$6 !== _p$.a && (_p$.a = _$setProp(_el$26, "fg", _v$6, _p$.a));
                      return _p$;
                    }, {
                      e: undefined,
                      t: undefined,
                      a: undefined
                    });
                    return _el$20;
                  })()
                }), null);
                _$effect(_$p => _$setProp(_el$10, "fg", api.theme.current.textMuted, _$p));
                return _el$1;
              })()
            }), (() => {
              var _el$5 = _$createElement("text"),
                _el$6 = _$createTextNode(`updated `);
              _$insertNode(_el$5, _el$6);
              _$insert(_el$5, () => fmtAge(snapshot().fetchedAt), null);
              _$effect(_$p => _$setProp(_el$5, "fg", api.theme.current.textMuted, _$p));
              return _el$5;
            })()];
          }
        }), null);
        _$effect(_$p => _$setProp(_el$2, "fg", api.theme.current.text, _$p));
        return _el$;
      })(),
      session_prompt: props => {
        const line = compactLine(snapshot());
        return _$createComponent(api.ui.Prompt, {
          get sessionID() {
            return props.session_id;
          },
          get visible() {
            return props.visible;
          },
          get disabled() {
            return props.disabled;
          },
          get onSubmit() {
            return props.on_submit;
          },
          ref(r$) {
            var _ref$ = props.ref;
            typeof _ref$ === "function" ? _ref$(r$) : props.ref = r$;
          },
          get right() {
            return (() => {
              var _el$28 = _$createElement("box"),
                _el$29 = _$createElement("text");
              _$insertNode(_el$28, _el$29);
              _$setProp(_el$28, "flexDirection", "row");
              _$setProp(_el$28, "gap", 1);
              _$insert(_el$29, () => line.text);
              _$effect(_$p => _$setProp(_el$29, "fg", line.color, _$p));
              return _el$28;
            })();
          }
        });
      }
    }
  });
  api.keymap.registerLayer({
    commands: [{
      namespace: "palette",
      name: "minimax-quota.show",
      title: "MiniMax quota",
      desc: "Show MiniMax coding plan quota (refresh + detail)",
      category: "MiniMax",
      slashName: "quota-m",
      async run() {
        await refresh();
        const s = snapshot();
        const out = [];
        out.push("MiniMax Coding Plan");
        out.push("─".repeat(32));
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
          out.push("─".repeat(32));
          out.push(`fetched: ${fmtAge(s.fetchedAt)}`);
        }
        const text = out.join("\n");
        api.ui.toast({
          variant: s.ok ? "info" : "error",
          message: text
        });
        if (api.ui.dialog.open) {
          api.ui.dialog.replace({
            size: "large",
            onClose: () => api.ui.dialog.clear(),
            get children() {
              return (() => {
                var _el$30 = _$createElement("box");
                _$setProp(_el$30, "flexDirection", "column");
                _$setProp(_el$30, "paddingLeft", 1);
                _$setProp(_el$30, "paddingRight", 1);
                _$insert(_el$30, _$createComponent(For, {
                  get each() {
                    return text.split("\n");
                  },
                  children: line => (() => {
                    var _el$31 = _$createElement("text");
                    _$insert(_el$31, line);
                    _$effect(_$p => _$setProp(_el$31, "fg", api.theme.current.text, _$p));
                    return _el$31;
                  })()
                }));
                return _el$30;
              })();
            }
          });
        }
      }
    }]
  });
};
const pluginModule = {
  id: "@kvanton/opencode-minimax-quota",
  tui
};
export default pluginModule;
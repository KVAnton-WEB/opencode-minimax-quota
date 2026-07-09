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
const PREFERRED_MODEL = "general";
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
function fmtTokens(n) {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}
function computeTokenStats(messages) {
  if (!messages) return {
    input: 0,
    output: 0
  };
  let input = 0;
  let output = 0;
  for (const m of messages) {
    // SDK returns flat { id, sessionID, role, tokens, ... }; older API
    // may wrap as { info: { ... }, parts: [...] } — accept both.
    const t = m?.tokens ?? m?.info?.tokens;
    if (!t) continue;
    if (typeof t.input === "number") input += t.input;
    if (typeof t.output === "number") output += t.output;
  }
  return {
    input,
    output
  };
}
const tui = async api => {
  const [snapshot, setSnapshot] = createSignal(EMPTY);
  const [loading, setLoading] = createSignal(false);
  const [tokens, setTokens] = createSignal({
    input: 0,
    output: 0
  });
  const [debug, setDebug] = createSignal("");
  const refresh = async () => {
    if (loading()) return;
    setLoading(true);
    try {
      setSnapshot(await fetchQuota());
    } finally {
      setLoading(false);
    }
  };
  let pending = false;
  let db = null;
  let stmt = null;
  const runtimeInfo = {
    versions: {
      ...process.versions
    },
    hasBunGlobal: typeof globalThis.Bun !== "undefined",
    bunSqliteType: typeof globalThis.Bun?.sqlite,
    nodeSqlite: typeof globalThis.require === "function"
  };
  const getDb = () => {
    if (db) return db;
    const Bun = globalThis.Bun;
    if (Bun?.sqlite) {
      const {
        Database
      } = Bun.sqlite;
      const path = `${process.env.HOME}/.local/share/opencode/opencode.db`;
      db = new Database(path, {
        readonly: true
      });
      stmt = db.query("SELECT data FROM message WHERE session_id = ? ORDER BY time_created ASC");
      return db;
    }
    throw new Error(`bun:sqlite unavailable. runtime=${JSON.stringify(runtimeInfo)}`);
  };
  const recomputeTokens = async () => {
    if (pending) return;
    pending = true;
    try {
      const route = api.route.current;
      const sid = route.name === "session" ? route.params?.sessionID : undefined;
      if (!sid) {
        setTokens({
          input: 0,
          output: 0
        });
        setDebug(`route=${route.name} sid=<none>`);
        return;
      }
      const conn = await getDb();
      const rows = stmt.all(sid);
      let input = 0;
      let output = 0;
      let count = 0;
      let lastTokens = null;
      for (const r of rows) {
        try {
          const parsed = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
          const t = parsed?.tokens;
          if (t) {
            count++;
            input += t.input || 0;
            output += t.output || 0;
            lastTokens = t;
          }
        } catch {}
      }
      setTokens({
        input,
        output
      });
      setDebug(`route=${route.name} sid=${sid.slice(-6)} db-rows=${rows.length} with-tokens=${count} last=${JSON.stringify(lastTokens)?.slice(0, 60)}`);
    } catch (e) {
      setDebug(`error: ${String(e?.message ?? e)}`);
    } finally {
      pending = false;
    }
  };
  await refresh();
  recomputeTokens();
  const timer = setInterval(() => {
    refresh();
    recomputeTokens();
  }, CACHE_MS);
  api.lifecycle.onDispose(() => clearInterval(timer));
  api.event.on("message.updated", recomputeTokens);
  api.event.on("message.removed", recomputeTokens);
  api.event.on("message.part.updated", recomputeTokens);
  api.event.on("session.idle", recomputeTokens);
  api.event.on("session.status", recomputeTokens);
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
              var _el$13 = _$createElement("box"),
                _el$14 = _$createElement("text");
              _$insertNode(_el$13, _el$14);
              _$setProp(_el$13, "flexDirection", "column");
              _$setProp(_el$14, "fg", "red");
              _$insert(_el$14, () => snapshot().error ?? "failed");
              _$insert(_el$13, _$createComponent(Show, {
                get when() {
                  return snapshot().fetchedAt > 0;
                },
                get children() {
                  var _el$15 = _$createElement("text"),
                    _el$16 = _$createTextNode(`tried `);
                  _$insertNode(_el$15, _el$16);
                  _$insert(_el$15, () => fmtAge(snapshot().fetchedAt), null);
                  _$effect(_$p => _$setProp(_el$15, "fg", api.theme.current.textMuted, _$p));
                  return _el$15;
                }
              }), null);
              return _el$13;
            })();
          },
          get children() {
            return [_$createComponent(For, {
              get each() {
                return snapshot().models;
              },
              children: model => (() => {
                var _el$17 = _$createElement("box"),
                  _el$18 = _$createElement("text"),
                  _el$19 = _$createElement("b");
                _$insertNode(_el$17, _el$18);
                _$setProp(_el$17, "flexDirection", "column");
                _$setProp(_el$17, "gap", 0);
                _$insertNode(_el$18, _el$19);
                _$insert(_el$19, () => model.modelName);
                _$insert(_el$17, _$createComponent(Show, {
                  get when() {
                    return model.fiveHour;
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
                    _$insertNode(_el$21, _$createTextNode(`5h`));
                    _$insertNode(_el$23, _el$24);
                    _$insertNode(_el$23, _el$25);
                    _$insert(_el$23, () => progressBar(w().remainingPercent), _el$24);
                    _$insert(_el$23, () => w().remainingPercent, _el$25);
                    _$insertNode(_el$26, _el$27);
                    _$insert(_el$26, () => fmtDuration(w().endTimeMs - Date.now()), null);
                    _$effect(_p$ => {
                      var _v$3 = api.theme.current.textMuted,
                        _v$4 = pickColor(w().remainingPercent),
                        _v$5 = api.theme.current.textMuted;
                      _v$3 !== _p$.e && (_p$.e = _$setProp(_el$21, "fg", _v$3, _p$.e));
                      _v$4 !== _p$.t && (_p$.t = _$setProp(_el$23, "fg", _v$4, _p$.t));
                      _v$5 !== _p$.a && (_p$.a = _$setProp(_el$26, "fg", _v$5, _p$.a));
                      return _p$;
                    }, {
                      e: undefined,
                      t: undefined,
                      a: undefined
                    });
                    return _el$20;
                  })()
                }), null);
                _$insert(_el$17, _$createComponent(Show, {
                  get when() {
                    return model.weekly;
                  },
                  children: w => (() => {
                    var _el$28 = _$createElement("box"),
                      _el$29 = _$createElement("text"),
                      _el$31 = _$createElement("text"),
                      _el$32 = _$createTextNode(` `),
                      _el$33 = _$createTextNode(`%`),
                      _el$34 = _$createElement("text"),
                      _el$35 = _$createTextNode(`reset in `);
                    _$insertNode(_el$28, _el$29);
                    _$insertNode(_el$28, _el$31);
                    _$insertNode(_el$28, _el$34);
                    _$setProp(_el$28, "flexDirection", "column");
                    _$setProp(_el$28, "gap", 0);
                    _$insertNode(_el$29, _$createTextNode(`7d weekly`));
                    _$insertNode(_el$31, _el$32);
                    _$insertNode(_el$31, _el$33);
                    _$insert(_el$31, () => progressBar(w().remainingPercent), _el$32);
                    _$insert(_el$31, () => w().remainingPercent, _el$33);
                    _$insertNode(_el$34, _el$35);
                    _$insert(_el$34, () => fmtDuration(w().endTimeMs - Date.now()), null);
                    _$effect(_p$ => {
                      var _v$6 = api.theme.current.textMuted,
                        _v$7 = pickColor(w().remainingPercent),
                        _v$8 = api.theme.current.textMuted;
                      _v$6 !== _p$.e && (_p$.e = _$setProp(_el$29, "fg", _v$6, _p$.e));
                      _v$7 !== _p$.t && (_p$.t = _$setProp(_el$31, "fg", _v$7, _p$.t));
                      _v$8 !== _p$.a && (_p$.a = _$setProp(_el$34, "fg", _v$8, _p$.a));
                      return _p$;
                    }, {
                      e: undefined,
                      t: undefined,
                      a: undefined
                    });
                    return _el$28;
                  })()
                }), null);
                _$effect(_$p => _$setProp(_el$18, "fg", api.theme.current.textMuted, _$p));
                return _el$17;
              })()
            }), (() => {
              var _el$5 = _$createElement("box"),
                _el$6 = _$createElement("text"),
                _el$7 = _$createElement("b"),
                _el$9 = _$createElement("text"),
                _el$0 = _$createTextNode(`↑ `),
                _el$1 = _$createTextNode(` ↓ `);
              _$insertNode(_el$5, _el$6);
              _$insertNode(_el$5, _el$9);
              _$setProp(_el$5, "flexDirection", "column");
              _$setProp(_el$5, "gap", 0);
              _$insertNode(_el$6, _el$7);
              _$insertNode(_el$7, _$createTextNode(`Session tokens`));
              _$insertNode(_el$9, _el$0);
              _$insertNode(_el$9, _el$1);
              _$insert(_el$9, () => fmtTokens(tokens().input), _el$1);
              _$insert(_el$9, () => fmtTokens(tokens().output), null);
              _$effect(_p$ => {
                var _v$ = api.theme.current.textMuted,
                  _v$2 = api.theme.current.text;
                _v$ !== _p$.e && (_p$.e = _$setProp(_el$6, "fg", _v$, _p$.e));
                _v$2 !== _p$.t && (_p$.t = _$setProp(_el$9, "fg", _v$2, _p$.t));
                return _p$;
              }, {
                e: undefined,
                t: undefined
              });
              return _el$5;
            })(), _$createComponent(Show, {
              get when() {
                return debug();
              },
              get children() {
                var _el$10 = _$createElement("text");
                _$insert(_el$10, debug);
                _$effect(_$p => _$setProp(_el$10, "fg", api.theme.current.textMuted, _$p));
                return _el$10;
              }
            }), (() => {
              var _el$11 = _$createElement("text"),
                _el$12 = _$createTextNode(`updated `);
              _$insertNode(_el$11, _el$12);
              _$insert(_el$11, () => fmtAge(snapshot().fetchedAt), null);
              _$effect(_$p => _$setProp(_el$11, "fg", api.theme.current.textMuted, _$p));
              return _el$11;
            })()];
          }
        }), null);
        _$effect(_$p => _$setProp(_el$2, "fg", api.theme.current.text, _$p));
        return _el$;
      })(),
      session_prompt: props => {
        const line = compactLine(snapshot());
        const t = tokens();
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
              var _el$36 = _$createElement("box"),
                _el$37 = _$createElement("text"),
                _el$38 = _$createTextNode(`↑`),
                _el$39 = _$createTextNode(` ↓`),
                _el$40 = _$createElement("text");
              _$insertNode(_el$36, _el$37);
              _$insertNode(_el$36, _el$40);
              _$setProp(_el$36, "flexDirection", "row");
              _$setProp(_el$36, "gap", 2);
              _$insertNode(_el$37, _el$38);
              _$insertNode(_el$37, _el$39);
              _$insert(_el$37, () => fmtTokens(t.input), _el$39);
              _$insert(_el$37, () => fmtTokens(t.output), null);
              _$insert(_el$40, () => line.text);
              _$effect(_p$ => {
                var _v$9 = api.theme.current.textMuted,
                  _v$0 = line.color;
                _v$9 !== _p$.e && (_p$.e = _$setProp(_el$37, "fg", _v$9, _p$.e));
                _v$0 !== _p$.t && (_p$.t = _$setProp(_el$40, "fg", _v$0, _p$.t));
                return _p$;
              }, {
                e: undefined,
                t: undefined
              });
              return _el$36;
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
        recomputeTokens();
        const s = snapshot();
        const t = tokens();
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
        }
        out.push("─".repeat(32));
        out.push(`Session tokens: ↑ ${t.input}  ↓ ${t.output}`);
        if (s.ok) out.push(`fetched: ${fmtAge(s.fetchedAt)}`);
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
                var _el$41 = _$createElement("box");
                _$setProp(_el$41, "flexDirection", "column");
                _$setProp(_el$41, "paddingLeft", 1);
                _$setProp(_el$41, "paddingRight", 1);
                _$insert(_el$41, _$createComponent(For, {
                  get each() {
                    return text.split("\n");
                  },
                  children: line => (() => {
                    var _el$42 = _$createElement("text");
                    _$insert(_el$42, line);
                    _$effect(_$p => _$setProp(_el$42, "fg", api.theme.current.text, _$p));
                    return _el$42;
                  })()
                }));
                return _el$41;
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
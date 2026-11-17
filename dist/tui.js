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
import { fetchQuota } from "./quota.js";
import { fmtAge, fmtDuration, fmtTokens, progressBar } from "./format.js";
import { CACHE_MS, backoffDelay } from "./poll.js";
const TICK_MS = 30_000;
const ZERO_TOKENS = {
  input: 0,
  output: 0
};
function quotaColor(theme, p) {
  if (p >= 50) return theme.text.feedback.success.base;
  if (p >= 20) return theme.text.feedback.warning.base;
  return theme.text.feedback.error.base;
}
function compactLine(theme, q, err) {
  if (!q) return {
    text: `quota: ${err ?? "loading…"}`,
    color: theme.text.feedback.error.base
  };
  const model = q.models[0];
  const w = model?.fiveHour ?? model?.weekly;
  if (!w) return {
    text: "quota: ?",
    color: theme.text.feedback.warning.base
  };
  // Данные могут быть устаревшими после ошибки сети — подсвечиваем предупреждением.
  const text = `quota ${w.remainingPercent}%`;
  if (err) return {
    text,
    color: theme.text.feedback.warning.base
  };
  return {
    text,
    color: quotaColor(theme, w.remainingPercent)
  };
}
function renderWindowBlock(theme, label, w, now) {
  const reset = w.endTimeMs ? `reset in ${fmtDuration(w.endTimeMs - now)}` : "reset time unknown";
  return (() => {
    var _el$ = _$createElement("box"),
      _el$2 = _$createElement("text"),
      _el$3 = _$createElement("b"),
      _el$4 = _$createTextNode(` (`),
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
    _$insert(_el$5, reset);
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
function detailBody(q, err, t, now) {
  const out = ["MiniMax Coding Plan", "─".repeat(32)];
  if (!q) {
    out.push(`error: ${err ?? "loading…"}`);
  } else {
    for (const m of q.models) {
      out.push(m.modelName);
      for (const w of [m.fiveHour, m.weekly]) {
        if (!w) continue;
        out.push(`  ${w.label}`);
        out.push(`    ${progressBar(w.remainingPercent, 24)} ${w.remainingPercent}%`);
        out.push(w.endTimeMs ? `    reset in ${fmtDuration(w.endTimeMs - now)}  (${new Date(w.endTimeMs).toISOString()})` : "    reset time unknown");
      }
    }
  }
  if (q && err) out.push(`last error: ${err}`);
  out.push("─".repeat(32));
  out.push(`Session tokens: ↑ ${t.input}  ↓ ${t.output}`);
  if (q) out.push(`fetched: ${fmtAge(q.fetchedAt, now)}`);
  return out;
}
export default Plugin.define({
  id: "@kvanton/opencode-minimax-quota",
  setup(context) {
    const theme = context.theme;
    // Последний успешный снапшот живёт отдельно от ошибки: сетевой сбой не должен стирать квоту.
    const [quota, setQuota] = createSignal(null);
    const [error, setError] = createSignal(undefined);
    const [now, setNow] = createSignal(Date.now());
    const [detail, setDetail] = createSignal([]);
    let stopped = false;
    let disposed = false;
    let failures = 0;
    let delay = CACHE_MS;
    let lastFetch = Date.now();
    let pending;
    const refresh = async () => {
      // Параллельный вызов ждёт уже идущий запрос, а не возвращает старые данные.
      if (pending) return pending;
      lastFetch = Date.now();
      const p = fetchQuota().then(s => {
        if (s.ok) {
          setQuota(s);
          setError(undefined);
          stopped = false;
          failures = 0;
          delay = CACHE_MS;
        } else {
          setError(s.error);
          if (s.fatal) stopped = true;else {
            failures++;
            delay = backoffDelay(failures);
          }
        }
        return s;
      });
      pending = p;
      try {
        return await p;
      } finally {
        if (pending === p) pending = undefined;
      }
    };

    // SessionInfo.tokens агрегирует всю сессию; input не включает cache, reasoning отдельно.
    const tokensFor = sessionID => {
      const t = sessionID ? context.data.session.get(sessionID)?.tokens : undefined;
      if (!t) return ZERO_TOKENS;
      return {
        input: t.input + t.cache.read + t.cache.write,
        output: t.output + t.reasoning
      };
    };
    let timer;
    const tick = async () => {
      const t = Date.now();
      setNow(t);
      if (!stopped && t - lastFetch >= delay) {
        await refresh().catch(() => undefined);
      }
      // Teardown мог прийти во время запроса — тогда таймер больше не перевзводим.
      if (disposed) return;
      timer = setTimeout(tick, TICK_MS);
    };
    void refresh();
    timer = setTimeout(tick, TICK_MS);

    // shortcut: the host applies `session.usage.updated` to its session cache
    // itself, so no explicit sync() — add `context.data.session.sync(id)` on
    // that event if the token counts ever look stale.

    // The host calls a slot render once and untracked, so every reactive read
    // has to live inside a JSX expression — a value hoisted into a local
    // variable stays frozen at the value it had while mounting.
    const unregisterSidebar = context.ui.slot({
      append: "sidebar.content",
      render: props => {
        const tokens = () => tokensFor(props.sessionID);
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
              return quota();
            },
            get fallback() {
              return (() => {
                var _el$12 = _$createElement("text");
                _$insert(_el$12, () => error() ?? "loading…");
                _$effect(_$p => _$setProp(_el$12, "fg", theme.text.feedback.error.base, _$p));
                return _el$12;
              })();
            },
            children: q => (() => {
              var _el$13 = _$createElement("box"),
                _el$14 = _$createElement("box"),
                _el$15 = _$createElement("box"),
                _el$16 = _$createElement("text"),
                _el$17 = _$createElement("b"),
                _el$19 = _$createElement("text"),
                _el$20 = _$createTextNode(`↑ `),
                _el$21 = _$createTextNode(` ↓ `),
                _el$22 = _$createElement("text"),
                _el$23 = _$createTextNode(`updated `);
              _$insertNode(_el$13, _el$14);
              _$insertNode(_el$13, _el$15);
              _$insertNode(_el$13, _el$22);
              _$setProp(_el$13, "flexDirection", "column");
              _$setProp(_el$13, "gap", 0);
              _$insert(_el$13, _$createComponent(For, {
                get each() {
                  return q().models;
                },
                children: model => (() => {
                  var _el$24 = _$createElement("box");
                  _$setProp(_el$24, "flexDirection", "column");
                  _$setProp(_el$24, "gap", 0);
                  _$insert(_el$24, _$createComponent(Show, {
                    get when() {
                      return model.fiveHour;
                    },
                    children: w => renderWindowBlock(theme, "5h", w(), now())
                  }), null);
                  _$insert(_el$24, _$createComponent(Show, {
                    get when() {
                      return _$memo(() => !!model.fiveHour)() && model.weekly;
                    },
                    get children() {
                      var _el$25 = _$createElement("box");
                      _$setProp(_el$25, "height", 1);
                      return _el$25;
                    }
                  }), null);
                  _$insert(_el$24, _$createComponent(Show, {
                    get when() {
                      return model.weekly;
                    },
                    children: w => renderWindowBlock(theme, "7d", w(), now())
                  }), null);
                  return _el$24;
                })()
              }), _el$14);
              _$setProp(_el$14, "height", 1);
              _$insertNode(_el$15, _el$16);
              _$insertNode(_el$15, _el$19);
              _$setProp(_el$15, "flexDirection", "column");
              _$setProp(_el$15, "gap", 0);
              _$insertNode(_el$16, _el$17);
              _$insertNode(_el$17, _$createTextNode(`Session tokens`));
              _$insertNode(_el$19, _el$20);
              _$insertNode(_el$19, _el$21);
              _$insert(_el$19, () => fmtTokens(tokens().input), _el$21);
              _$insert(_el$19, () => fmtTokens(tokens().output), null);
              _$insertNode(_el$22, _el$23);
              _$insert(_el$22, () => fmtAge(q().fetchedAt, now()), null);
              _$insert(_el$13, _$createComponent(Show, {
                get when() {
                  return error();
                },
                children: e => (() => {
                  var _el$26 = _$createElement("text");
                  _$insert(_el$26, e);
                  _$effect(_$p => _$setProp(_el$26, "fg", theme.text.feedback.warning.base, _$p));
                  return _el$26;
                })()
              }), null);
              _$effect(_p$ => {
                var _v$4 = theme.text.muted,
                  _v$5 = theme.text.base,
                  _v$6 = theme.text.muted;
                _v$4 !== _p$.e && (_p$.e = _$setProp(_el$16, "fg", _v$4, _p$.e));
                _v$5 !== _p$.t && (_p$.t = _$setProp(_el$19, "fg", _v$5, _p$.t));
                _v$6 !== _p$.a && (_p$.a = _$setProp(_el$22, "fg", _v$6, _p$.a));
                return _p$;
              }, {
                e: undefined,
                t: undefined,
                a: undefined
              });
              return _el$13;
            })()
          }), null);
          _$effect(_$p => _$setProp(_el$1, "fg", theme.text.base, _$p));
          return _el$0;
        })();
      }
    });
    const unregisterFooter = context.ui.slot({
      append: "prompt.footer.status",
      render: props => {
        const tokens = () => tokensFor(props.sessionID);
        const line = () => compactLine(theme, quota(), error());
        return (() => {
          var _el$27 = _$createElement("box"),
            _el$28 = _$createElement("text"),
            _el$29 = _$createTextNode(`↑`),
            _el$30 = _$createTextNode(` ↓`),
            _el$31 = _$createElement("text");
          _$insertNode(_el$27, _el$28);
          _$insertNode(_el$27, _el$31);
          _$setProp(_el$27, "flexDirection", "row");
          _$setProp(_el$27, "gap", 2);
          _$insertNode(_el$28, _el$29);
          _$insertNode(_el$28, _el$30);
          _$insert(_el$28, () => fmtTokens(tokens().input), _el$30);
          _$insert(_el$28, () => fmtTokens(tokens().output), null);
          _$insert(_el$31, () => line().text);
          _$effect(_p$ => {
            var _v$7 = theme.text.muted,
              _v$8 = line().color;
            _v$7 !== _p$.e && (_p$.e = _$setProp(_el$28, "fg", _v$7, _p$.e));
            _v$8 !== _p$.t && (_p$.t = _$setProp(_el$31, "fg", _v$8, _p$.t));
            return _p$;
          }, {
            e: undefined,
            t: undefined
          });
          return _el$27;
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
          const route = context.ui.router.current();
          const sessionID = route.type === "session" ? route.sessionID : undefined;
          // Диалог открывается сразу по кэшу, свежие данные подставляются ниже.
          setDetail(detailBody(quota(), error(), tokensFor(sessionID), Date.now()));
          context.ui.dialog.show(() => (() => {
            var _el$32 = _$createElement("box");
            _$setProp(_el$32, "flexDirection", "column");
            _$setProp(_el$32, "paddingLeft", 1);
            _$setProp(_el$32, "paddingRight", 1);
            _$insert(_el$32, _$createComponent(For, {
              get each() {
                return detail();
              },
              children: line => (() => {
                var _el$33 = _$createElement("text");
                _$insert(_el$33, line);
                _$effect(_$p => _$setProp(_el$33, "fg", theme.text.base, _$p));
                return _el$33;
              })()
            }));
            return _el$32;
          })());
          // `show()` resets the dialog to medium size, so the size has to be
          // applied after it.
          context.ui.dialog.set({
            size: "large",
            centered: true
          });
          const s = await refresh();
          setDetail(detailBody(s.ok ? s : quota(), error(), tokensFor(sessionID), Date.now()));
          context.ui.toast.show({
            variant: s.ok ? "info" : "error",
            message: s.ok ? "MiniMax quota refreshed" : `MiniMax quota: ${s.error}`
          });
        }
      }]
    }));
    return () => {
      disposed = true;
      clearTimeout(timer);
      unregisterSidebar();
      unregisterFooter();
    };
  }
});
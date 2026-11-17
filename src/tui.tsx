/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui";
import { Show, For, createSignal } from "solid-js";
import { fetchQuota, type Snapshot, type QuotaWindow } from "./quota.js";
import { fmtAge, fmtDuration, fmtTokens, progressBar } from "./format.js";
import { CACHE_MS, backoffDelay } from "./poll.js";

const TICK_MS = 30_000;

type Theme = Plugin.Context["theme"];

type TokenStats = {
  input: number;
  output: number;
};

const ZERO_TOKENS: TokenStats = { input: 0, output: 0 };

function quotaColor(theme: Theme, p: number) {
  if (p >= 50) return theme.text.feedback.success.base;
  if (p >= 20) return theme.text.feedback.warning.base;
  return theme.text.feedback.error.base;
}

function compactLine(theme: Theme, q: Snapshot | null, err: string | undefined) {
  if (!q) return { text: `quota: ${err ?? "loading…"}`, color: theme.text.feedback.error.base };
  const model = q.models[0];
  const w = model?.fiveHour ?? model?.weekly;
  if (!w) return { text: "quota: ?", color: theme.text.feedback.warning.base };
  // Данные могут быть устаревшими после ошибки сети — подсвечиваем предупреждением.
  const text = `quota ${w.remainingPercent}%`;
  if (err) return { text, color: theme.text.feedback.warning.base };
  return { text, color: quotaColor(theme, w.remainingPercent) };
}

function renderWindowBlock(theme: Theme, label: string, w: QuotaWindow, now: number) {
  const reset = w.endTimeMs ? `reset in ${fmtDuration(w.endTimeMs - now)}` : "reset time unknown";
  return (
    <box flexDirection="column" gap={0}>
      <text fg={theme.text.muted}>
        <b>{label}</b> (<span style={{ fg: theme.text.base }}>{reset}</span>)
      </text>
      <text fg={quotaColor(theme, w.remainingPercent)}>
        {progressBar(w.remainingPercent)} {w.remainingPercent}%
      </text>
    </box>
  );
}

function detailBody(q: Snapshot | null, err: string | undefined, t: TokenStats, now: number): string[] {
  const out: string[] = ["MiniMax Coding Plan", "─".repeat(32)];
  if (!q) {
    out.push(`error: ${err ?? "loading…"}`);
  } else {
    for (const m of q.models) {
      out.push(m.modelName);
      for (const w of [m.fiveHour, m.weekly]) {
        if (!w) continue;
        out.push(`  ${w.label}`);
        out.push(`    ${progressBar(w.remainingPercent, 24)} ${w.remainingPercent}%`);
        out.push(
          w.endTimeMs
            ? `    reset in ${fmtDuration(w.endTimeMs - now)}  (${new Date(w.endTimeMs).toISOString()})`
            : "    reset time unknown",
        );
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
    const [quota, setQuota] = createSignal<Snapshot | null>(null);
    const [error, setError] = createSignal<string | undefined>(undefined);
    const [now, setNow] = createSignal(Date.now());
    const [detail, setDetail] = createSignal<string[]>([]);

    let stopped = false;
    let disposed = false;
    let failures = 0;
    let delay = CACHE_MS;
    let lastFetch = Date.now();
    let pending: Promise<Snapshot> | undefined;

    const refresh = async (): Promise<Snapshot> => {
      // Параллельный вызов ждёт уже идущий запрос, а не возвращает старые данные.
      if (pending) return pending;
      lastFetch = Date.now();
      const p = fetchQuota().then((s) => {
        if (s.ok) {
          setQuota(s);
          setError(undefined);
          stopped = false;
          failures = 0;
          delay = CACHE_MS;
        } else {
          setError(s.error);
          if (s.fatal) stopped = true;
          else {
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
    const tokensFor = (sessionID: string | undefined): TokenStats => {
      const t = sessionID ? context.data.session.get(sessionID)?.tokens : undefined;
      if (!t) return ZERO_TOKENS;
      return {
        input: t.input + t.cache.read + t.cache.write,
        output: t.output + t.reasoning,
      };
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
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
      render: (props) => {
        const tokens = () => tokensFor(props.sessionID);
        return (
          <box flexDirection="column" paddingLeft={1} paddingRight={1} gap={0}>
            <text fg={theme.text.base}>
              <b>MiniMax Quota</b>
            </text>
            <Show
              when={quota()}
              fallback={<text fg={theme.text.feedback.error.base}>{error() ?? "loading…"}</text>}
            >
              {(q) => (
                <box flexDirection="column" gap={0}>
                  <For each={q().models}>
                    {(model) => (
                      <box flexDirection="column" gap={0}>
                        <Show when={model.fiveHour}>{(w) => renderWindowBlock(theme, "5h", w(), now())}</Show>
                        <Show when={model.fiveHour && model.weekly}>
                          <box height={1} />
                        </Show>
                        <Show when={model.weekly}>{(w) => renderWindowBlock(theme, "7d", w(), now())}</Show>
                      </box>
                    )}
                  </For>
                  <box height={1} />
                  <box flexDirection="column" gap={0}>
                    <text fg={theme.text.muted}>
                      <b>Session tokens</b>
                    </text>
                    <text fg={theme.text.base}>
                      ↑ {fmtTokens(tokens().input)}  ↓ {fmtTokens(tokens().output)}
                    </text>
                  </box>
                  <text fg={theme.text.muted}>updated {fmtAge(q().fetchedAt, now())}</text>
                  <Show when={error()}>{(e) => <text fg={theme.text.feedback.warning.base}>{e()}</text>}</Show>
                </box>
              )}
            </Show>
          </box>
        );
      },
    });

    const unregisterFooter = context.ui.slot({
      append: "prompt.footer.status",
      render: (props) => {
        const tokens = () => tokensFor(props.sessionID);
        const line = () => compactLine(theme, quota(), error());
        return (
          <box flexDirection="row" gap={2}>
            <text fg={theme.text.muted}>
              ↑{fmtTokens(tokens().input)} ↓{fmtTokens(tokens().output)}
            </text>
            <text fg={line().color}>{line().text}</text>
          </box>
        );
      },
    });

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "minimax-quota.show",
          title: "MiniMax quota",
          description: "Show MiniMax coding plan quota (refresh + detail)",
          group: "MiniMax",
          palette: true,
          slash: { name: "quota-m" },
          async run() {
            const route = context.ui.router.current();
            const sessionID = route.type === "session" ? route.sessionID : undefined;
            // Диалог открывается сразу по кэшу, свежие данные подставляются ниже.
            setDetail(detailBody(quota(), error(), tokensFor(sessionID), Date.now()));
            context.ui.dialog.show(() => (
              <box flexDirection="column" paddingLeft={1} paddingRight={1}>
                <For each={detail()}>{(line) => <text fg={theme.text.base}>{line}</text>}</For>
              </box>
            ));
            // `show()` resets the dialog to medium size, so the size has to be
            // applied after it.
            context.ui.dialog.set({ size: "large", centered: true });
            const s = await refresh();
            setDetail(detailBody(s.ok ? s : quota(), error(), tokensFor(sessionID), Date.now()));
            context.ui.toast.show({
              variant: s.ok ? "info" : "error",
              message: s.ok ? "MiniMax quota refreshed" : `MiniMax quota: ${s.error}`,
            });
          },
        },
      ],
    }));

    return () => {
      disposed = true;
      clearTimeout(timer);
      unregisterSidebar();
      unregisterFooter();
    };
  },
});

/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui";
import { Show, For, createSignal } from "solid-js";
import { EMPTY, fetchQuota, type Snapshot, type Window } from "./quota.js";

const CACHE_MS = 60_000;

type Theme = Plugin.Context["theme"];

type TokenStats = {
  input: number;
  output: number;
};

const ZERO_TOKENS: TokenStats = { input: 0, output: 0 };

function fmtDuration(ms: number): string {
  if (ms <= 0) return "now";
  const sec = Math.floor(ms / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function fmtAge(ts: number): string {
  if (!ts) return "—";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  return `${Math.floor(sec / 3600)}h ago`;
}

function quotaColor(theme: Theme, p: number) {
  if (p >= 50) return theme.text.feedback.success.base;
  if (p >= 20) return theme.text.feedback.warning.base;
  return theme.text.feedback.error.base;
}

function progressBar(p: number, width = 16): string {
  const filled = Math.max(0, Math.min(width, Math.round((p / 100) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function compactLine(theme: Theme, s: Snapshot): { text: string; color: ReturnType<typeof quotaColor> } {
  if (!s.ok) return { text: `quota: ${s.error ?? "n/a"}`, color: theme.text.feedback.error.base };
  const model = s.models[0];
  const w = model?.fiveHour ?? model?.weekly;
  if (!w) return { text: "quota: ?", color: theme.text.feedback.warning.base };
  return { text: `quota ${w.remainingPercent}%`, color: quotaColor(theme, w.remainingPercent) };
}

function fmtTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

function renderWindowBlock(theme: Theme, label: string, w: Window) {
  return (
    <box flexDirection="column" gap={0}>
      <text fg={theme.text.muted}>
        <b>{label}</b> (reset in <span style={{ fg: theme.text.base }}>{fmtDuration(w.endTimeMs - Date.now())}</span>)
      </text>
      <text fg={quotaColor(theme, w.remainingPercent)}>
        {progressBar(w.remainingPercent)} {w.remainingPercent}%
      </text>
    </box>
  );
}

function detailBody(s: Snapshot, t: TokenStats): string {
  const out: string[] = ["MiniMax Coding Plan", "─".repeat(32)];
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
    const [snapshot, setSnapshot] = createSignal<Snapshot>(EMPTY);

    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        setSnapshot(await fetchQuota());
      } finally {
        loading = false;
      }
    };

    // SessionInfo.tokens already aggregates the whole session — no message walk needed.
    const tokensFor = (sessionID: string | undefined): TokenStats => {
      const t = sessionID ? context.data.session.get(sessionID)?.tokens : undefined;
      if (!t) return ZERO_TOKENS;
      return { input: t.input + t.cache.read + t.cache.write, output: t.output };
    };

    void refresh();
    const timer = setInterval(() => void refresh(), CACHE_MS);

    // shortcut: the host applies `session.usage.updated` to its session cache
    // itself, so no explicit sync() — add `context.data.session.sync(id)` on
    // that event if the token counts ever look stale.

    // The host calls a slot render once and untracked, so every reactive read
    // has to live inside a JSX expression — a value hoisted into a local
    // variable stays frozen at the value it had while mounting.
    const unregisterSidebar = context.ui.slot({
      append: "sidebar.content",
      render: (props) => {
        const quota = () => snapshot();
        const tokens = () => tokensFor(props.sessionID);
        return (
          <box flexDirection="column" paddingLeft={1} paddingRight={1} gap={0}>
            <text fg={theme.text.base}>
              <b>MiniMax Quota</b>
            </text>
            <Show
              when={quota().ok}
              fallback={
                <box flexDirection="column">
                  <text fg={theme.text.feedback.error.base}>{quota().error ?? "failed"}</text>
                  <Show when={quota().fetchedAt > 0}>
                    <text fg={theme.text.muted}>tried {fmtAge(quota().fetchedAt)}</text>
                  </Show>
                </box>
              }
            >
              <For each={quota().models}>
                {(model) => (
                  <box flexDirection="column" gap={0}>
                    <Show when={model.fiveHour}>{(w) => renderWindowBlock(theme, "5h", w())}</Show>
                    <Show when={model.fiveHour && model.weekly}>
                      <box height={1} />
                    </Show>
                    <Show when={model.weekly}>{(w) => renderWindowBlock(theme, "7d", w())}</Show>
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
              <text fg={theme.text.muted}>updated {fmtAge(quota().fetchedAt)}</text>
            </Show>
          </box>
        );
      },
    });

    const unregisterFooter = context.ui.slot({
      append: "prompt.footer.status",
      render: (props) => {
        const tokens = () => tokensFor(props.sessionID);
        const line = () => compactLine(theme, snapshot());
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
            await refresh();
            const route = context.ui.router.current();
            const s = snapshot();
            const body = detailBody(s, tokensFor(route.type === "session" ? route.sessionID : undefined));
            context.ui.toast.show({
              variant: s.ok ? "info" : "error",
              message: s.ok ? "MiniMax quota refreshed" : `MiniMax quota: ${s.error}`,
            });
            context.ui.dialog.show(
              () => (
                <box flexDirection="column" paddingLeft={1} paddingRight={1}>
                  <For each={body.split("\n")}>
                    {(line) => <text fg={theme.text.base}>{line}</text>}
                  </For>
                </box>
              ),
              () => context.ui.dialog.clear(),
            );
            // `show()` resets the dialog to medium size, so the size has to be
            // applied after it.
            context.ui.dialog.set({ size: "large", centered: true });
          },
        },
      ],
    }));

    return () => {
      clearInterval(timer);
      unregisterSidebar();
      unregisterFooter();
    };
  },
});

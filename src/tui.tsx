/** @jsxImportSource @opentui/solid */
import type { TuiPlugin, TuiPluginApi, TuiPluginModule } from "@opencode-ai/plugin/tui";
import { Show, For, createSignal, onCleanup } from "solid-js";

const ENDPOINT = "https://www.minimax.io/v1/token_plan/remains";
const CACHE_MS = 60_000;
const PREFERRED_MODEL = "general";

type Window = {
  label: string;
  remainingPercent: number;
  totalCount: number;
  usageCount: number;
  endTimeMs: number;
  startTimeMs: number;
};

type ModelQuota = {
  modelName: string;
  fiveHour: Window | null;
  weekly: Window | null;
};

type TokenStats = {
  input: number;
  output: number;
};

type Snapshot = {
  ok: boolean;
  fetchedAt: number;
  models: ModelQuota[];
  error?: string;
};

const EMPTY: Snapshot = { ok: false, fetchedAt: 0, models: [] };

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

function pickColor(p: number): string {
  if (p >= 50) return "green";
  if (p >= 20) return "yellow";
  return "red";
}

function progressBar(p: number, width = 16): string {
  const filled = Math.max(0, Math.min(width, Math.round((p / 100) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function buildWindow(prefix: "current_interval" | "current_weekly", entry: any): Window | null {
  const pct = num(entry[`${prefix}_remaining_percent`]);
  if (pct === undefined) return null;
  return {
    label: prefix === "current_interval" ? "5h" : "7d",
    remainingPercent: pct,
    totalCount: num(entry[`${prefix}_total_count`]) ?? 0,
    usageCount: num(entry[`${prefix}_usage_count`]) ?? 0,
    endTimeMs: num(entry[prefix === "current_interval" ? "end_time" : "weekly_end_time"]) ?? 0,
    startTimeMs: num(entry[prefix === "current_interval" ? "start_time" : "weekly_start_time"]) ?? 0,
  };
}

function parseQuota(json: any): Snapshot {
  const baseResp = json?.base_resp;
  if (baseResp && baseResp.status_code !== undefined && baseResp.status_code !== 0) {
    return { ...EMPTY, error: baseResp.status_msg || `code ${baseResp.status_code}` };
  }
  const list = json?.model_remains ?? json?.data ?? json?.result;
  if (!Array.isArray(list)) {
    return { ...EMPTY, error: "unexpected response shape" };
  }
  const all: ModelQuota[] = list.map((entry: any) => ({
    modelName: String(entry?.model_name ?? "unknown"),
    fiveHour: buildWindow("current_interval", entry),
    weekly: buildWindow("current_weekly", entry),
  })).filter((m: ModelQuota) => m.fiveHour || m.weekly);
  const preferred = all.find((m) => m.modelName === PREFERRED_MODEL);
  const models = preferred ? [preferred] : all.slice(0, 1);
  if (!models.length) {
    return { ...EMPTY, error: "no quota windows in response" };
  }
  return { ok: true, fetchedAt: Date.now(), models };
}

function num(x: unknown): number | undefined {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = Number(x);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

async function fetchQuota(): Promise<Snapshot> {
  const key = process.env.MINIMAX_CODING_PLAN_API_KEY;
  if (!key) return { ...EMPTY, error: "MINIMAX_CODING_PLAN_API_KEY not set" };
  try {
    const res = await fetch(ENDPOINT, {
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    });
    if (!res.ok) return { ...EMPTY, error: `HTTP ${res.status}` };
    return parseQuota(await res.json());
  } catch (e) {
    return { ...EMPTY, error: String((e as Error)?.message ?? e) };
  }
}

function compactLine(s: Snapshot): { text: string; color: string } {
  if (!s.ok) return { text: `quota: ${s.error ?? "n/a"}`, color: "red" };
  const model = s.models[0];
  const w = model?.fiveHour ?? model?.weekly;
  if (!w) return { text: "quota: ?", color: "yellow" };
  return { text: `quota ${w.remainingPercent}%`, color: pickColor(w.remainingPercent) };
}

function fmtTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

function computeTokenStats(messages: any[] | undefined): TokenStats {
  if (!messages) return { input: 0, output: 0 };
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
  return { input, output };
}

const tui: TuiPlugin = async (api: TuiPluginApi) => {
  const [snapshot, setSnapshot] = createSignal<Snapshot>(EMPTY);
  const [loading, setLoading] = createSignal(false);
  const [tokens, setTokens] = createSignal<TokenStats>({ input: 0, output: 0 });
  const [debug, setDebug] = createSignal<string>("");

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
  let db: any = null;
  let stmt: any = null;
  const runtimeInfo = {
    versions: { ...(process.versions as any) },
    hasBunGlobal: typeof (globalThis as any).Bun !== "undefined",
    bunSqliteType: typeof (globalThis as any).Bun?.sqlite,
    nodeSqlite: typeof (globalThis as any).require === "function",
  };

  const getDb = () => {
    if (db) return db;
    const Bun = (globalThis as any).Bun;
    if (Bun?.sqlite) {
      const { Database } = Bun.sqlite;
      const path = `${process.env.HOME}/.local/share/opencode/opencode.db`;
      db = new Database(path, { readonly: true });
      stmt = db.query("SELECT data FROM message WHERE session_id = ? ORDER BY time_created ASC");
      return db;
    }
    throw new Error(
      `bun:sqlite unavailable. runtime=${JSON.stringify(runtimeInfo)}`
    );
  };

  const recomputeTokens = async () => {
    if (pending) return;
    pending = true;
    try {
      const route = api.route.current;
      const sid = route.name === "session" ? (route.params as any)?.sessionID : undefined;
      if (!sid) {
        setTokens({ input: 0, output: 0 });
        setDebug(`route=${route.name} sid=<none>`);
        return;
      }
      const conn = await getDb();
      const rows = stmt.all(sid) as Array<{ data: string }>;
      let input = 0;
      let output = 0;
      let count = 0;
      let lastTokens: any = null;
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
      setTokens({ input, output });
      setDebug(
        `route=${route.name} sid=${sid.slice(-6)} db-rows=${rows.length} with-tokens=${count} last=${JSON.stringify(lastTokens)?.slice(0, 60)}`
      );
    } catch (e) {
      setDebug(`error: ${String((e as Error)?.message ?? e)}`);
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
      sidebar_content: (props): any => (
        <box flexDirection="column" paddingLeft={1} paddingRight={1} gap={0}>
          <text fg={api.theme.current.text}>
            <b>MiniMax Quota</b>
          </text>
          <Show
            when={snapshot().ok}
            fallback={
              <box flexDirection="column">
                <text fg="red">{snapshot().error ?? "failed"}</text>
                <Show when={snapshot().fetchedAt > 0}>
                  <text fg={api.theme.current.textMuted}>
                    tried {fmtAge(snapshot().fetchedAt)}
                  </text>
                </Show>
              </box>
            }
          >
            <For each={snapshot().models}>
              {(model) => (
                <box flexDirection="column" gap={0}>
                  <text fg={api.theme.current.textMuted}>
                    <b>{model.modelName}</b>
                  </text>
                  <Show when={model.fiveHour}>
                    {(w) => (
                      <box flexDirection="column" gap={0}>
                        <text fg={api.theme.current.textMuted}>5h</text>
                        <text fg={pickColor(w().remainingPercent)}>
                          {progressBar(w().remainingPercent)} {w().remainingPercent}%
                        </text>
                        <text fg={api.theme.current.textMuted}>
                          reset in {fmtDuration(w().endTimeMs - Date.now())}
                        </text>
                      </box>
                    )}
                  </Show>
                  <Show when={model.weekly}>
                    {(w) => (
                      <box flexDirection="column" gap={0}>
                        <text fg={api.theme.current.textMuted}>7d weekly</text>
                        <text fg={pickColor(w().remainingPercent)}>
                          {progressBar(w().remainingPercent)} {w().remainingPercent}%
                        </text>
                        <text fg={api.theme.current.textMuted}>
                          reset in {fmtDuration(w().endTimeMs - Date.now())}
                        </text>
                      </box>
                    )}
                  </Show>
                </box>
              )}
            </For>
            <box flexDirection="column" gap={0}>
              <text fg={api.theme.current.textMuted}>
                <b>Session tokens</b>
              </text>
              <text fg={api.theme.current.text}>
                ↑ {fmtTokens(tokens().input)}  ↓ {fmtTokens(tokens().output)}
              </text>
            </box>
            <Show when={debug()}>
              <text fg={api.theme.current.textMuted}>{debug()}</text>
            </Show>
            <text fg={api.theme.current.textMuted}>updated {fmtAge(snapshot().fetchedAt)}</text>
          </Show>
        </box>
      ),

      session_prompt: (props): any => {
        const line = compactLine(snapshot());
        const t = tokens();
        return (
          <api.ui.Prompt
            sessionID={props.session_id}
            visible={props.visible}
            disabled={props.disabled}
            onSubmit={props.on_submit}
            ref={props.ref}
            right={
              <box flexDirection="row" gap={2}>
                <text fg={api.theme.current.textMuted}>
                  ↑{fmtTokens(t.input)} ↓{fmtTokens(t.output)}
                </text>
                <text fg={line.color}>{line.text}</text>
              </box>
            }
          />
        );
      },
    },
  });

  api.keymap.registerLayer({
    commands: [
      {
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
          const out: string[] = [];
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
          api.ui.toast({ variant: s.ok ? "info" : "error", message: text });
          if (api.ui.dialog.open) {
            api.ui.dialog.replace({
              size: "large",
              onClose: () => api.ui.dialog.clear(),
              get children() {
                return (
                  <box flexDirection="column" paddingLeft={1} paddingRight={1}>
                    <For each={text.split("\n")}>
                      {(line) => <text fg={api.theme.current.text}>{line}</text>}
                    </For>
                  </box>
                );
              },
            } as any);
          }
        },
      },
    ],
  });
};

const pluginModule: TuiPluginModule = {
  id: "@kvanton/opencode-minimax-quota",
  tui,
};

export default pluginModule;
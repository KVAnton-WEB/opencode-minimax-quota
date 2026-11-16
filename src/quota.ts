export const ENDPOINT = "https://www.minimax.io/v1/token_plan/remains"
export const PREFERRED_MODEL = "general"

export type Window = {
  label: string
  remainingPercent: number
  endTimeMs: number
}

export type ModelQuota = {
  modelName: string
  fiveHour: Window | null
  weekly: Window | null
}

export type Snapshot = {
  ok: boolean
  fetchedAt: number
  models: ModelQuota[]
  error?: string
}

export const EMPTY: Snapshot = { ok: false, fetchedAt: 0, models: [], error: "loading…" }

function num(x: unknown): number | undefined {
  if (typeof x === "number" && Number.isFinite(x)) return x
  if (typeof x === "string") {
    const n = Number(x)
    return Number.isFinite(n) ? n : undefined
  }
  return undefined
}

function buildWindow(prefix: "current_interval" | "current_weekly", entry: any): Window | null {
  const pct = num(entry[`${prefix}_remaining_percent`])
  if (pct === undefined) return null
  return {
    label: prefix === "current_interval" ? "5h" : "7d",
    remainingPercent: pct,
    endTimeMs: num(entry[prefix === "current_interval" ? "end_time" : "weekly_end_time"]) ?? 0,
  }
}

export function parseQuota(json: any): Snapshot {
  const baseResp = json?.base_resp
  if (baseResp && baseResp.status_code !== undefined && baseResp.status_code !== 0) {
    return { ...EMPTY, error: baseResp.status_msg || `code ${baseResp.status_code}` }
  }
  const list = json?.model_remains ?? json?.data ?? json?.result
  if (!Array.isArray(list)) {
    return { ...EMPTY, error: "unexpected response shape" }
  }
  const all: ModelQuota[] = list
    .map((entry: any) => ({
      modelName: String(entry?.model_name ?? "unknown"),
      fiveHour: buildWindow("current_interval", entry),
      weekly: buildWindow("current_weekly", entry),
    }))
    .filter((m: ModelQuota) => m.fiveHour || m.weekly)
  const preferred = all.find((m) => m.modelName === PREFERRED_MODEL)
  const models = preferred ? [preferred] : all.slice(0, 1)
  if (!models.length) {
    return { ...EMPTY, error: "no quota windows in response" }
  }
  return { ok: true, fetchedAt: Date.now(), models }
}

export async function fetchQuota(): Promise<Snapshot> {
  const key = process.env.MINIMAX_CODING_PLAN_API_KEY
  if (!key) return { ...EMPTY, error: "MINIMAX_CODING_PLAN_API_KEY not set" }
  try {
    const res = await fetch(ENDPOINT, {
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) return { ...EMPTY, error: `HTTP ${res.status}` }
    return parseQuota(await res.json())
  } catch (e) {
    return { ...EMPTY, error: String((e as Error)?.message ?? e) }
  }
}

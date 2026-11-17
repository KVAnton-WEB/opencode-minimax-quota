export function fmtDuration(ms: number): string {
  if (ms <= 0) return "now"
  const sec = Math.floor(ms / 1000)
  const days = Math.floor(sec / 86400)
  const hours = Math.floor((sec % 86400) / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

export function fmtAge(ts: number, now: number): string {
  if (!ts) return "—"
  const sec = Math.max(0, Math.floor((now - ts) / 1000))
  if (sec < 60) return `${sec}s ago`
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`
  return `${Math.floor(sec / 3600)}h ago`
}

export function fmtTokens(n: number): string {
  if (n < 1000) return String(n)
  if (n < 1_000_000) {
    const k = Math.round(n / 100) / 10
    return (k < 10 ? k.toFixed(1) : String(Math.round(k))) + "k"
  }
  const m = n / 1_000_000
  return (m < 10 ? m.toFixed(1) : String(Math.round(m))) + "M"
}

export function progressBar(p: number, width = 16): string {
  const filled = Math.max(0, Math.min(width, Math.round((p / 100) * width)))
  return "█".repeat(filled) + "░".repeat(width - filled)
}

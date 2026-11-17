/** Интервал успешного опроса. */
export const CACHE_MS = 60_000

/** Потолок отсрочки между неудачными попытками. */
export const MAX_BACKOFF_MS = 10 * 60_000

/**
 * Задержка до следующей попытки после `failures` подряд неудачных запросов:
 * 1 мин, 2, 4, 8 и дальше до 10 мин.
 */
export function backoffDelay(failures: number): number {
  return Math.min(CACHE_MS * 2 ** Math.max(0, failures - 1), MAX_BACKOFF_MS)
}

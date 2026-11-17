/** Интервал успешного опроса. */
export declare const CACHE_MS = 60000;
/** Потолок отсрочки между неудачными попытками. */
export declare const MAX_BACKOFF_MS: number;
/**
 * Задержка до следующей попытки после `failures` подряд неудачных запросов:
 * 1 мин, 2, 4, 8 и дальше до 10 мин.
 */
export declare function backoffDelay(failures: number): number;

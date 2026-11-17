/**
 * `base_resp.status_code` MiniMax: 1004 — неверный ключ (постоянная ошибка,
 * повтор не поможет). Остальные коды транзиентные — 1002 rate limit, 1013
 * internal error, 1039 TPM limit — их надо повторять с backoff.
 */
export declare function isFatalApiCode(code: unknown): boolean;
export type QuotaWindow = {
    label: string;
    remainingPercent: number;
    endTimeMs: number;
};
export type ModelQuota = {
    modelName: string;
    fiveHour: QuotaWindow | null;
    weekly: QuotaWindow | null;
};
export type Snapshot = {
    ok: boolean;
    fetchedAt: number;
    models: ModelQuota[];
    error?: string;
    /** Повтор не поможет (нет ключа, ключ невалиден, доступ запрещён) — опрос надо прекратить. */
    fatal?: boolean;
};
export declare function parseQuota(json: any): Snapshot;
export declare function fetchQuota(): Promise<Snapshot>;

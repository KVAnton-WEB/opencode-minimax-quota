export declare const ENDPOINT = "https://www.minimax.io/v1/token_plan/remains";
export declare const PREFERRED_MODEL = "general";
export type Window = {
    label: string;
    remainingPercent: number;
    endTimeMs: number;
};
export type ModelQuota = {
    modelName: string;
    fiveHour: Window | null;
    weekly: Window | null;
};
export type Snapshot = {
    ok: boolean;
    fetchedAt: number;
    models: ModelQuota[];
    error?: string;
};
export declare const EMPTY: Snapshot;
export declare function parseQuota(json: any): Snapshot;
export declare function fetchQuota(): Promise<Snapshot>;

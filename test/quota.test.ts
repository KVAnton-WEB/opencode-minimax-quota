import { test } from "node:test"
import assert from "node:assert/strict"
import { fetchQuota, isFatalApiCode, parseQuota } from "../src/quota.ts"

// Live shape of https://www.minimax.io/v1/token_plan/remains (captured 2026-11-16).
const response = {
  base_resp: { status_code: 0, status_msg: "success" },
  model_remains: [
    {
      model_name: "general",
      current_interval_status: 1,
      current_interval_remaining_percent: 34,
      current_interval_total_count: 0,
      current_interval_usage_count: 0,
      start_time: 1794814612292,
      end_time: 1794832612292,
      current_weekly_status: 1,
      current_weekly_remaining_percent: 65,
      current_weekly_total_count: 0,
      current_weekly_usage_count: 0,
      weekly_start_time: 1794564095976,
      weekly_end_time: 1795168895976,
    },
  ],
}

test("parseQuota reads both windows of the general model", () => {
  const snapshot = parseQuota(response)
  assert.equal(snapshot.ok, true)
  assert.equal(snapshot.models.length, 1)
  const model = snapshot.models[0]
  assert.equal(model.modelName, "general")
  assert.equal(model.fiveHour?.label, "5h")
  assert.equal(model.fiveHour?.remainingPercent, 34)
  assert.equal(model.fiveHour?.endTimeMs, 1794832612292)
  assert.equal(model.weekly?.label, "7d")
  assert.equal(model.weekly?.remainingPercent, 65)
  assert.equal(model.weekly?.endTimeMs, 1795168895976)
})

test("parseQuota reports an API error", () => {
  const snapshot = parseQuota({ base_resp: { status_code: 1004, status_msg: "invalid api key" } })
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "invalid api key")
  assert.equal(snapshot.fatal, true)
})

test("parseQuota treats a transient API error as retryable", () => {
  const snapshot = parseQuota({ base_resp: { status_code: 1002, status_msg: "rate limit" } })
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "rate limit")
  assert.equal(snapshot.fatal, false)
})

test("isFatalApiCode marks only an invalid key as fatal", () => {
  assert.equal(isFatalApiCode(1004), true)
  assert.equal(isFatalApiCode("1004"), true)
  assert.equal(isFatalApiCode(1002), false)
  assert.equal(isFatalApiCode(1013), false)
  assert.equal(isFatalApiCode(1039), false)
  assert.equal(isFatalApiCode(undefined), false)
})

test("parseQuota reports an unexpected response shape", () => {
  const snapshot = parseQuota({ model_remains: {} })
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "unexpected response shape")
  assert.equal(snapshot.fatal, undefined)
})

test("parseQuota reports a response without quota windows", () => {
  const snapshot = parseQuota({ base_resp: { status_code: 0 }, model_remains: [{ model_name: "general" }] })
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "no quota windows in response")
})

async function withFetch<T>(impl: typeof fetch, run: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch
  globalThis.fetch = impl
  try {
    return await run()
  } finally {
    globalThis.fetch = real
  }
}

function withKey<T>(value: string | undefined, run: () => Promise<T>): Promise<T> {
  const real = process.env.MINIMAX_CODING_PLAN_API_KEY
  if (value === undefined) delete process.env.MINIMAX_CODING_PLAN_API_KEY
  else process.env.MINIMAX_CODING_PLAN_API_KEY = value
  return run().finally(() => {
    if (real === undefined) delete process.env.MINIMAX_CODING_PLAN_API_KEY
    else process.env.MINIMAX_CODING_PLAN_API_KEY = real
  })
}

test("fetchQuota reports a missing API key as fatal", async () => {
  const snapshot = await withKey(undefined, () => fetchQuota())
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "MINIMAX_CODING_PLAN_API_KEY not set")
  assert.equal(snapshot.fatal, true)
})

test("fetchQuota reads a successful response", async () => {
  const snapshot = await withKey("test-key", () =>
    withFetch(
      async () => new Response(JSON.stringify(response), { status: 200 }),
      () => fetchQuota(),
    ),
  )
  assert.equal(snapshot.ok, true)
  assert.equal(snapshot.models[0].fiveHour?.remainingPercent, 34)
  assert.equal(snapshot.fatal, undefined)
})

test("fetchQuota marks 401 as fatal and 500 as retryable", async () => {
  const unauthorized = await withKey("test-key", () =>
    withFetch(async () => new Response("{}", { status: 401 }), () => fetchQuota()),
  )
  assert.equal(unauthorized.ok, false)
  assert.equal(unauthorized.error, "HTTP 401")
  assert.equal(unauthorized.fatal, true)

  const serverError = await withKey("test-key", () =>
    withFetch(async () => new Response("{}", { status: 500 }), () => fetchQuota()),
  )
  assert.equal(serverError.ok, false)
  assert.equal(serverError.error, "HTTP 500")
  assert.equal(serverError.fatal, false)
})

test("fetchQuota reports a network error as retryable", async () => {
  const snapshot = await withKey("test-key", () =>
    withFetch(
      async () => {
        throw new Error("boom")
      },
      () => fetchQuota(),
    ),
  )
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "boom")
  assert.equal(snapshot.fatal, undefined)
})

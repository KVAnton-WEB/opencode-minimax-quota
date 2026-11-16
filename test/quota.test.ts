import { test } from "node:test"
import assert from "node:assert/strict"
import { parseQuota } from "../src/quota.ts"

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
})

test("parseQuota reports an unexpected response shape", () => {
  const snapshot = parseQuota({ model_remains: {} })
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "unexpected response shape")
})

test("parseQuota reports a response without quota windows", () => {
  const snapshot = parseQuota({ base_resp: { status_code: 0 }, model_remains: [{ model_name: "general" }] })
  assert.equal(snapshot.ok, false)
  assert.equal(snapshot.error, "no quota windows in response")
})

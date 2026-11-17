import { test } from "node:test"
import assert from "node:assert/strict"
import { fmtAge, fmtDuration, fmtTokens, progressBar } from "../src/format.ts"

test("fmtDuration formats windows", () => {
  assert.equal(fmtDuration(0), "now")
  assert.equal(fmtDuration(-1), "now")
  assert.equal(fmtDuration(60_000), "1m")
  assert.equal(fmtDuration(90_000), "1m")
  assert.equal(fmtDuration(3_600_000), "1h 0m")
  assert.equal(fmtDuration(86_400_000), "1d 0h")
  assert.equal(fmtDuration(90_061_000), "1d 1h")
})

test("fmtAge formats the age of a timestamp", () => {
  const now = 1_000_000
  assert.equal(fmtAge(0, now), "—")
  assert.equal(fmtAge(now, now), "0s ago")
  assert.equal(fmtAge(now - 59_000, now), "59s ago")
  assert.equal(fmtAge(now - 60_000, now), "1m ago")
  assert.equal(fmtAge(now - 3_600_000, now), "1h ago")
  assert.equal(fmtAge(now + 60_000, now), "0s ago")
})

test("fmtTokens formats token counts", () => {
  assert.equal(fmtTokens(0), "0")
  assert.equal(fmtTokens(999), "999")
  assert.equal(fmtTokens(1000), "1.0k")
  assert.equal(fmtTokens(1500), "1.5k")
  assert.equal(fmtTokens(9999), "10k")
  assert.equal(fmtTokens(10_000), "10k")
  assert.equal(fmtTokens(12_345), "12k")
  assert.equal(fmtTokens(1_000_000), "1.0M")
  assert.equal(fmtTokens(1_500_000), "1.5M")
  assert.equal(fmtTokens(12_000_000), "12M")
})

test("progressBar clamps the percentage", () => {
  assert.equal(progressBar(0), "░".repeat(16))
  assert.equal(progressBar(100), "█".repeat(16))
  assert.equal(progressBar(150), "█".repeat(16))
  assert.equal(progressBar(-10), "░".repeat(16))
  assert.equal(progressBar(50, 4), "██░░")
})

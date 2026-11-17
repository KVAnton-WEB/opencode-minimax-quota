import { test } from "node:test"
import assert from "node:assert/strict"
import { CACHE_MS, MAX_BACKOFF_MS, backoffDelay } from "../src/poll.ts"

test("backoffDelay backs off from 1 minute to 10 minutes", () => {
  assert.equal(backoffDelay(0), CACHE_MS)
  assert.equal(backoffDelay(1), CACHE_MS)
  assert.equal(backoffDelay(2), 2 * CACHE_MS)
  assert.equal(backoffDelay(3), 4 * CACHE_MS)
  assert.equal(backoffDelay(4), 8 * CACHE_MS)
  assert.equal(backoffDelay(5), MAX_BACKOFF_MS)
  assert.equal(backoffDelay(20), MAX_BACKOFF_MS)
})

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../convex/meta.ts", import.meta.url), "utf8");

test("Meta webhook separates temporary 503 failures from permanent 422 failures", () => {
  assert.match(source, /let hasTemporaryFailure = false/);
  assert.match(source, /let hasPermanentFailure = false/);
  assert.match(source, /status: 503/);
  assert.match(source, /status: 422/);
  assert.match(source, /isRetryableMetaWebhookError\(error\)/);
});

test("Meta lead persistence retains indexed idempotency checks before inserting leads", () => {
  const recordWebhook = source.slice(source.indexOf("export const recordWebhook ="));
  assert.match(recordWebhook, /withIndex\("by_idempotency"/);
  assert.match(recordWebhook, /eq\("idempotency_key", "meta:" \+ args\.leadgen_id\)/);
  assert.match(recordWebhook, /const pageScopedIdempotencyKey = "meta:" \+ args\.page_id \+ ":" \+ args\.leadgen_id/);
  assert.ok(recordWebhook.indexOf('withIndex("by_idempotency"') < recordWebhook.indexOf('ctx.db.insert("leads"'));
});

test("Failed Graph API retrieval is surfaced as a processing failure", () => {
  assert.match(source, /results\.push\(\{ ok: false, leadgen_id: leadgenId, reason/);
});

test("webhook durably records each signed lead event before calling Meta Graph", () => {
  const receipt = source.indexOf("ctx.runMutation(internal.meta.recordWebhookReceipt");
  const retrieval = source.indexOf("await retrieveLead(leadgenId, pageAccessToken, graphApiVersion)");
  assert.ok(receipt >= 0, "must persist a durable receipt before retrieving lead details");
  assert.ok(retrieval >= 0, "must retrieve lead details after receipt");
  assert.ok(receipt < retrieval, "receipt must be committed before external retrieval");
});

test("durable webhook event ledger is indexed by stable page and lead ID and tracks retry state", async () => {
  const schema = await readFile(new URL("../convex/schema.ts", import.meta.url), "utf8");
  assert.match(schema, /meta_webhook_events: defineTable/);
  assert.match(schema, /by_event_key/);
  assert.match(schema, /status: v\.union\(v\.literal\("received"\), v\.literal\("processing"\), v\.literal\("processed"\), v\.literal\("retryable_failed"\), v\.literal\("permanent_failed"\)\)/);
  assert.match(source, /args\.page_id \+ ":" \+ args\.leadgen_id/);
  assert.match(source, /recordWebhookReceipt/);
});

test("Meta Graph error response bodies are not surfaced to webhook callers", () => {
  assert.doesNotMatch(source, /const errorText = await response\.text\(\)/);
  assert.match(source, /META_LEAD_RETRIEVAL_FAILED/);
});

test("new lead idempotency keys are scoped to both page and lead while legacy keys remain checked", () => {
  assert.match(source, /const pageScopedIdempotencyKey = "meta:" \+ args\.page_id \+ ":" \+ args\.leadgen_id/);
  assert.match(source, /idempotency_key: pageScopedIdempotencyKey/);
  assert.match(source, /eq\("idempotency_key", "meta:" \+ args\.leadgen_id\)/);
});

test("in-flight duplicate deliveries remain retryable until the first processing attempt completes", () => {
  assert.match(source, /if \(existingIsFreshlyProcessing\) return \{ ok: false, duplicate: true, status: "processing", reason: "EVENT_PROCESSING", event_key \}/);
});


test("unexpected internal processing errors are sanitized before webhook response", () => {
  const webhook = source.slice(source.indexOf("export const webhook"));
  assert.doesNotMatch(webhook, /const reason = error instanceof Error \? error\.message/);
  assert.match(webhook, /TEMPORARY_WEBHOOK_PROCESSING_FAILURE/);
});

test("Meta page access token is sent in the Authorization header, never in the request URL", () => {
  assert.match(source, /headers:\s*\{\s*Authorization:\s*"Bearer " \+ pageAccessToken\s*\}/);
  assert.doesNotMatch(source, /searchParams\.set\("access_token", pageAccessToken\)/);
});


test("Meta webhook deduplication uses the indexed durable event ledger without scanning workspace audit history", () => {
  const recordWebhook = source.slice(source.indexOf("export const recordWebhook ="));
  const webhook = recordWebhook.slice(0, recordWebhook.indexOf("export const webhook"));
  assert.doesNotMatch(webhook, /ctx\.db\.query\("audit_logs"\)[\s\S]*?\.collect\(\)/);
  assert.match(source, /existing\?\.status === "processed"/);
  assert.match(source, /existingIsFreshlyProcessing/);
});

test("Meta webhook rejects oversized request bodies before parsing or persisting events", () => {
  assert.match(source, /MAX_META_WEBHOOK_BODY_BYTES/);
  assert.match(source, /readBoundedMetaBody\(request\)/);
  assert.match(source, /META_WEBHOOK_BODY_TOO_LARGE/);
  assert.doesNotMatch(source, /const rawBody = await request\.text\(\)/);
});


test("legacy Meta idempotency records fail closed across workspaces", () => {
  assert.match(source, /if \(legacyLead\) \{/);
  assert.match(source, /legacyLead\.workspace_id === connection\.workspace_id/);
  assert.match(source, /IDEMPOTENCY_WORKSPACE_MISMATCH/);
});

test("page-scoped Meta idempotency records fail closed across workspaces", () => {
  assert.match(source, /if \(existingLead\) \{/);
  assert.match(source, /existingLead\.workspace_id === connection\.workspace_id/);
  assert.match(source, /IDEMPOTENCY_WORKSPACE_MISMATCH/);
});

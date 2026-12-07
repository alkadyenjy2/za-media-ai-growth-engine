import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";

const requireForConvex = createRequire(import.meta.url);
const convexRoot = resolve(dirname(requireForConvex.resolve("convex")), "../..");
const { buildSync } = createRequire(resolve(convexRoot, "package.json"))("esbuild");
const root = resolve(import.meta.dirname, "..");
const bundlePath = resolve(root, "node_modules/.cache/meta-webhook-receipt-status-under-test.cjs");
mkdirSync(dirname(bundlePath), { recursive: true });
buildSync({ entryPoints: [resolve(root, "convex/meta.ts")], bundle: true, platform: "node", format: "cjs", packages: "external", outfile: bundlePath });
const { recordWebhookReceipt } = createRequire(import.meta.url)(bundlePath);

function makeContext({ connection = null, existingEvent = null } = {}) {
  const inserts = [];
  const patches = [];
  const ctx = {
    db: {
      query(table) {
        return {
          withIndex(_index, callback) {
            callback({ eq() { return this; } });
            return { async unique() {
              if (table === "meta_webhook_events") return existingEvent;
              if (table === "meta_connections") return connection;
              return null;
            } };
          },
        };
      },
      async insert(table, value) {
        inserts.push({ table, value });
        return { _id: { toString: () => "new-event-id" } };
      },
      async patch(id, value) { patches.push({ id, value }); },
    },
  };
  return { ctx, inserts, patches };
}

const args = {
  page_id: "test-page",
  leadgen_id: "test-lead",
  form_id: "test-form",
  created_time: "2026-12-07T00:00:00Z",
  raw_payload: {},
};

test("unverified Meta connection is retryable and does not lose the signed receipt", async () => {
  const { ctx, inserts } = makeContext();
  const result = await recordWebhookReceipt._handler(ctx, args);
  assert.equal(result.ok, false);
  assert.equal(result.permanent, false);
  assert.equal(result.retryable, true);
  assert.equal(result.status, "retryable_failed");
  assert.equal(inserts[0].value.status, "retryable_failed");
  assert.equal(inserts[0].value.last_error, "NO_VERIFIED_META_CONNECTION");
});

test("a retryable receipt is reprocessed after the Meta connection becomes verified", async () => {
  const existingEvent = {
    _id: { toString: () => "existing-event-id" },
    status: "retryable_failed",
    attempts: 1,
    last_error: "NO_VERIFIED_META_CONNECTION",
    updated_at: "2026-12-06T00:00:00.000Z",
  };
  const { ctx, patches } = makeContext({
    connection: { workspace_id: "workspace-current", status: "verified" },
    existingEvent,
  });
  const result = await recordWebhookReceipt._handler(ctx, args);
  assert.deepEqual(result, { ok: true, duplicate: false, status: "processing", event_key: "test-page:test-lead" });
  assert.equal(patches.length, 1);
  assert.equal(patches[0].value.status, "processing");
  assert.equal(patches[0].value.workspace_id, "workspace-current");
});

test("blocked Meta Page IDs are terminal permanent failures", async () => {
  const { ctx, inserts } = makeContext();
  const result = await recordWebhookReceipt._handler(ctx, { ...args, page_id: "179969831856298" });
  assert.equal(result.ok, false);
  assert.equal(result.permanent, true);
  assert.equal(result.retryable, false);
  assert.equal(result.status, "permanent_failed");
  assert.equal(inserts[0].value.status, "permanent_failed");
  assert.equal(inserts[0].value.last_error, "BLOCKED_PAGE_ID");
});

test("a previously permanent-failed blocked event is not automatically retried", async () => {
  const existingEvent = {
    _id: { toString: () => "existing-event-id" },
    status: "permanent_failed",
    attempts: 1,
    last_error: "BLOCKED_PAGE_ID",
    updated_at: "2026-12-06T00:00:00.000Z",
  };
  const { ctx, patches } = makeContext({
    connection: { workspace_id: "workspace-current", status: "verified" },
    existingEvent,
  });
  const result = await recordWebhookReceipt._handler(ctx, { ...args, page_id: "179969831856298" });
  assert.deepEqual(result, {
    ok: false,
    duplicate: true,
    permanent: true,
    status: "permanent_failed",
    reason: "BLOCKED_PAGE_ID",
    event_key: "179969831856298:test-lead",
  });
  assert.equal(patches.length, 0);
});

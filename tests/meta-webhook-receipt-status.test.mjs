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

test("unverified Meta connection is persisted as a terminal permanent failure", async () => {
  const { ctx, inserts } = makeContext();
  const result = await recordWebhookReceipt._handler(ctx, args);
  assert.equal(result.ok, false);
  assert.equal(result.permanent, true);
  assert.equal(result.status, "permanent_failed");
  assert.equal(inserts[0].value.status, "permanent_failed");
  assert.equal(inserts[0].value.last_error, "NO_VERIFIED_META_CONNECTION");
});

test("a previously permanent-failed event is not automatically retried on provider redelivery", async () => {
  const existingEvent = {
    _id: { toString: () => "existing-event-id" },
    status: "permanent_failed",
    attempts: 1,
    last_error: "NO_VERIFIED_META_CONNECTION",
    updated_at: "2026-12-06T00:00:00.000Z",
  };
  const { ctx, patches } = makeContext({
    connection: { workspace_id: "workspace-current", status: "verified" },
    existingEvent,
  });
  const result = await recordWebhookReceipt._handler(ctx, args);
  assert.deepEqual(result, {
    ok: false,
    duplicate: true,
    permanent: true,
    status: "permanent_failed",
    reason: "NO_VERIFIED_META_CONNECTION",
    event_key: "test-page:test-lead",
  });
  assert.equal(patches.length, 0);
});

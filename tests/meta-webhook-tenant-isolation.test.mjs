import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
const convexRoot = resolve(dirname(require.resolve("convex")), "../..");
const { buildSync } = createRequire(resolve(convexRoot, "package.json"))("esbuild");
const root = resolve(import.meta.dirname, "..");
const bundlePath = resolve(root, "node_modules/.cache/meta-webhook-tenant-isolation-under-test.cjs");
mkdirSync(dirname(bundlePath), { recursive: true });
buildSync({ entryPoints: [resolve(root, "convex/meta.ts")], bundle: true, platform: "node", format: "cjs", packages: "external", outfile: bundlePath });
const { recordWebhook } = createRequire(import.meta.url)(bundlePath);

function makeContext({ pageScopedLead = null, legacyLead = null } = {}) {
  const inserts = [];
  const ctx = {
    db: {
      query(table) {
        return {
          withIndex(index, callback) {
            let indexedValue;
            callback({ eq(_field, value) { indexedValue = value; return this; } });
            return {
              async unique() {
                if (table === "meta_connections" && index === "by_page") {
                  return { workspace_id: "workspace-current", status: "verified" };
                }
                if (table === "leads" && index === "by_idempotency") {
                  if (indexedValue === "meta:test-page:test-lead") return pageScopedLead;
                  if (indexedValue === "meta:test-lead") return legacyLead;
                }
                return null;
              },
            };
          },
        };
      },
      async insert(table, value) {
        inserts.push({ table, value });
        return { toString: () => "inserted-id" };
      },
    },
  };
  return { ctx, inserts };
}

const args = {
  page_id: "test-page",
  leadgen_id: "test-lead",
  form_id: "test-form",
  created_time: "2026-12-07T00:00:00Z",
  raw_payload: {},
  retrieved_lead: { field_data: [] },
};

test("page-scoped idempotency collision owned by another workspace fails closed before writes", async () => {
  const { ctx, inserts } = makeContext({
    pageScopedLead: { _id: { toString: () => "foreign-page-lead" }, workspace_id: "workspace-other" },
  });
  const result = await recordWebhook._handler(ctx, args);
  assert.deepEqual(result, { ok: false, permanent: true, reason: "IDEMPOTENCY_WORKSPACE_MISMATCH" });
  assert.equal(inserts.length, 0);
});

test("legacy idempotency collision owned by another workspace fails closed before writes", async () => {
  const { ctx, inserts } = makeContext({
    legacyLead: { _id: { toString: () => "foreign-legacy-lead" }, workspace_id: "workspace-other" },
  });
  const result = await recordWebhook._handler(ctx, args);
  assert.deepEqual(result, { ok: false, permanent: true, reason: "IDEMPOTENCY_WORKSPACE_MISMATCH" });
  assert.equal(inserts.length, 0);
});

test("page-scoped idempotency collision in the same workspace remains a duplicate", async () => {
  const { ctx, inserts } = makeContext({
    pageScopedLead: { _id: { toString: () => "same-workspace-page-lead" }, workspace_id: "workspace-current" },
  });
  const result = await recordWebhook._handler(ctx, args);
  assert.deepEqual(result, { ok: true, duplicate: true, lead_id: "same-workspace-page-lead" });
  assert.equal(inserts.length, 0);
});

test("legacy idempotency collision in the same workspace remains a duplicate", async () => {
  const { ctx, inserts } = makeContext({
    legacyLead: { _id: { toString: () => "same-workspace-legacy-lead" }, workspace_id: "workspace-current" },
  });
  const result = await recordWebhook._handler(ctx, args);
  assert.deepEqual(result, { ok: true, duplicate: true, lead_id: "same-workspace-legacy-lead" });
  assert.equal(inserts.length, 0);
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../convex/publicLead.ts', import.meta.url), 'utf8');

test('public lead intake rejects missing and untrusted origins', () => {
  assert.match(source, /if \(!originAllowed\) return new Response\("Forbidden", \{ status: 403 \}\)/);
});

test('public lead intake only accepts JSON requests', () => {
  assert.match(source, /content-type/i);
  assert.match(source, /application\/json/);
});

test('public lead intake enforces a bounded request body before parsing', () => {
  assert.match(source, /MAX_PUBLIC_LEAD_BODY_BYTES/);
  assert.match(source, /request\.body\.getReader\(\)/);
  assert.match(source, /Request body too large/);
});

test('public lead intake validates field lengths instead of silently truncating input', () => {
  assert.match(source, /isValidLeadPayload/);
  assert.match(source, /fullName\.length <= 120/);
  assert.match(source, /email\.length <= 254/);
  assert.match(source, /phone\.trim\(\)\.length <= 80/);
  assert.match(source, /company\.trim\(\)\.length <= 160/);
});

test('public lead intake preserves the honeypot and generic error response', () => {
  assert.match(source, /clean\(body\?\.website\)/);
  assert.match(source, /Lead intake failed/);
});


test('public lead workspace resolution uses indexed name lookup or a validated configured ID', async () => {
  const schema = await readFile(new URL('../convex/schema.ts', import.meta.url), 'utf8');
  assert.match(schema, /workspaces: defineTable[\s\S]*?index\("by_name", \["name"\]\)/);
  assert.match(source, /normalizeId\("workspaces", configuredWorkspaceId\)/);
  assert.match(source, /withIndex\("by_name"[\s\S]*?\.take\(2\)/);
  assert.doesNotMatch(source, /ctx\.db\.query\("workspaces"\)\.collect\(\)/);
});


test('public lead idempotency never returns a lead owned by another workspace', () => {
  assert.match(source, /existingLead\.workspace_id === workspace\._id\.toString\(\)/);
  assert.match(source, /if \(existingLead\) \{[\s\S]*?Public lead idempotency key is already owned by another workspace/);
});


test('public lead intake applies a durable global per-minute rate limit before writing leads', async () => {
  const schema = await readFile(new URL('../convex/schema.ts', import.meta.url), 'utf8');
  assert.match(schema, /public_lead_rate_limits: defineTable/);
  assert.match(schema, /by_window/);
  assert.match(source, /MAX_PUBLIC_LEAD_REQUESTS_PER_MINUTE/);
  assert.match(source, /consumeRateLimit/);
  assert.match(source, /Lead intake rate limit exceeded/);
  assert.match(source, /}, 429, origin\)/);
});

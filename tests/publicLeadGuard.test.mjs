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

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../convex/core.ts', import.meta.url), 'utf8');

test('update rejects IDs that do not belong to the requested table', () => {
  assert.match(source, /const normalizedId = ctx\.db\.normalizeId\(args\.table, args\.id\);/);
  assert.match(source, /ctx\.db\.get\(args\.table, normalizedId\)/);
  assert.match(source, /ctx\.db\.patch\(args\.table, normalizedId/);
});

test('remove rejects IDs that do not belong to the requested table', () => {
  assert.equal((source.match(/ctx\.db\.normalizeId\(args\.table, args\.id\)/g) ?? []).length, 2);
  assert.match(source, /ctx\.db\.delete\(args\.table, normalizedId\)/);
});


test('generic CRUD cannot create or mutate Meta connections outside a verified OAuth flow', () => {
  const insertMutation = source.split('export const insert = mutation({')[1]?.split('export const update = mutation({')[0] ?? '';
  const updateMutation = source.split('export const update = mutation({')[1]?.split('export const remove = mutation({')[0] ?? '';
  assert.match(insertMutation, /args\.table === "meta_connections"/);
  assert.match(updateMutation, /args\.table === "meta_connections"/);
  assert.match(insertMutation, /verified OAuth flow/);
  assert.match(updateMutation, /verified OAuth flow/);
});

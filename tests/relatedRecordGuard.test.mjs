[Reading 33 lines from start (total: 33 lines, 0 remaining)]

import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRecordInWorkspace } from '../convex/relatedRecordGuard.js';

function fakeDb(table, owner) {
  return {
    normalizeId(requestedTable, id) {
      const prefix = requestedTable === 'companies' ? 'company-' : 'lead-';
      return requestedTable === table && id.startsWith(prefix) ? id : null;
    },
    async get(requestedTable, id) { return requestedTable === table && id ? { _id: id, workspace_id: owner } : null; },
  };
}

test('accepts a related record of the expected table owned by the current workspace', async () => {
  const db = fakeDb('companies', 'workspace-a');
  assert.equal((await assertRecordInWorkspace(db, 'companies', 'company-a', 'workspace-a'))._id, 'company-a');
});

test('rejects a related record owned by another workspace', async () => {
  const db = fakeDb('companies', 'workspace-b');
  await assert.rejects(() => assertRecordInWorkspace(db, 'companies', 'company-b', 'workspace-a'), /Related record not found/);
});

test('rejects an ID that belongs to a different table', async () => {
  const db = fakeDb('leads', 'workspace-a');
  await assert.rejects(() => assertRecordInWorkspace(db, 'companies', 'lead-a', 'workspace-a'), /Related record not found/);
});

test('rejects a missing related record', async () => {
  const db = { normalizeId() { return null; }, async get() { return null; } };
  await assert.rejects(() => assertRecordInWorkspace(db, 'leads', 'missing', 'workspace-a'), /Related record not found/);
});

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
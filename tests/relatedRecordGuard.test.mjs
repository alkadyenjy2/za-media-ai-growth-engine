import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRecordInWorkspace, assertWorkspaceReferences } from '../convex/relatedRecordGuard.js';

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


test('rejects cross-workspace foreign keys on generic lead creation and updates', async () => {
  const db = fakeDb('companies', 'workspace-b');
  await assert.rejects(
    () => assertWorkspaceReferences(db, 'leads', { company_id: 'company-b' }, 'workspace-a'),
    /Related record not found/,
  );
});

test('accepts same-workspace references and ignores omitted optional references', async () => {
  const db = fakeDb('companies', 'workspace-a');
  await assert.doesNotReject(() => assertWorkspaceReferences(db, 'campaigns', { company_id: 'company-a' }, 'workspace-a'));
  await assert.doesNotReject(() => assertWorkspaceReferences(db, 'campaigns', {}, 'workspace-a'));
});

test('rejects malformed foreign-key values before database writes', async () => {
  const db = fakeDb('companies', 'workspace-a');
  await assert.rejects(
    () => assertWorkspaceReferences(db, 'contacts', { company_id: 42 }, 'workspace-a'),
    /Related record not found/,
  );
});

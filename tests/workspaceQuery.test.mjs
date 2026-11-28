[Reading 14 lines from start (total: 14 lines, 0 remaining)]

import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkspaceRows } from '../convex/workspaceQuery.js';

test('uses the workspace index and applies the database limit', async () => {
  const calls = [];
  const rows = [{ workspace_id: 'w1', id: 1 }];
  const db = { query(table) { calls.push(['query', table]); return {
    withIndex(index, build) { calls.push(['index', index]); const q = { eq(field, value) { calls.push(['eq', field, value]); return q; } }; build(q); return this; },
    async take(limit) { calls.push(['take', limit]); return rows; },
  }; } };
  assert.deepEqual(await getWorkspaceRows(db, 'leads', 'w1', 25), rows);
  assert.deepEqual(calls, [['query', 'leads'], ['index', 'by_workspace'], ['eq', 'workspace_id', 'w1'], ['take', 25]]);
});

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
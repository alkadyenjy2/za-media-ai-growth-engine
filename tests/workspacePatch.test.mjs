[Reading 13 lines from start (total: 13 lines, 0 remaining)]

import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutWorkspaceId } from '../convex/workspacePatch.js';

test('prevents changing record ownership during an update', () => {
  const input = { status: 'qualified', workspace_id: 'attacker-workspace' };
  assert.deepEqual(withoutWorkspaceId(input), { status: 'qualified' });
});

test('preserves legitimate update fields when no ownership field is supplied', () => {
  const input = { status: 'contacted', notes: 'reviewed' };
  assert.deepEqual(withoutWorkspaceId(input), input);
});

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
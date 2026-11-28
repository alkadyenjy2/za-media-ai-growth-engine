[Reading 13 lines from start (total: 13 lines, 0 remaining)]

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../convex/core.ts', import.meta.url), 'utf8');
const guard = await readFile(new URL('../convex/workspacePatch.js', import.meta.url), 'utf8');
const updateMutation = source.split('export const update = mutation({')[1]?.split('export const remove = mutation({')[0] ?? '';

test('workspace-scoped updates cannot move a record into another tenant workspace', () => {
  assert.ok(updateMutation.includes('(existing as any).workspace_id !== ws!._id.toString()'));
  assert.ok(updateMutation.includes('withoutWorkspaceId(args.data'));
  assert.ok(guard.includes('workspace_id: _workspaceId, ...safePatch'));
});

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
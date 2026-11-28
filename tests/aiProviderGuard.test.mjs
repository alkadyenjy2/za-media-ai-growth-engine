[Reading 17 lines from start (total: 17 lines, 0 remaining)]

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../convex/ai.ts', import.meta.url), 'utf8');

test('AI endpoints use Gemini when configured and fall back deterministically when unavailable', () => {
  assert.match(source, /process\.env\.GEMINI_API_KEY/);
  assert.match(source, /method:\"rule_based_fallback\"/);
  assert.match(source, /generated\?normalizeAuditResult\(generated\):audit\(args\.input\)/);
  assert.match(source, /generated\?normalizeQualification\(generated\):qualify\(args\.lead\)/);
});

test('AI audit references are checked against both table type and workspace ownership', () => {
  assert.match(source, /assertRecordInWorkspace\(ctx\.db,\"companies\",args\.company_id,workspaceId\)/);
  assert.match(source, /assertRecordInWorkspace\(ctx\.db,\"leads\",args\.lead_id,workspaceId\)/);
});

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
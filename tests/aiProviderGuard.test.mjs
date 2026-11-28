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

test('growthAudit requires an authenticated user before invoking the model', () => {
  const handler = source.match(/export const growthAudit = action\([\s\S]*?\nexport const qualifyLead/ )?.[0] ?? '';
  assert.match(handler, /ctx\.auth\.getUserIdentity\(\)/);
  assert.match(handler, /if \(!identity\) throw new Error\(\"Not authenticated\"\)/);
});

test('qualifyLead requires an authenticated user before invoking the model', () => {
  const handler = source.match(/export const qualifyLead = action\([\s\S]*$/)?.[0] ?? '';
  assert.match(handler, /ctx\.auth\.getUserIdentity\(\)/);
  assert.match(handler, /if \(!identity\) throw new Error\(\"Not authenticated\"\)/);
});

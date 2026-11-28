[Reading 8 lines from start (total: 8 lines, 0 remaining)]

/** Ensure a referenced document belongs to both the expected table and caller workspace. */
export async function assertRecordInWorkspace(db, table, id, workspaceId) {
  const normalizedId = db.normalizeId(table, id);
  if (!normalizedId) throw new Error('Related record not found');
  const record = await db.get(table, normalizedId);
  if (!record || record.workspace_id !== workspaceId) throw new Error('Related record not found');
  return record;
}

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
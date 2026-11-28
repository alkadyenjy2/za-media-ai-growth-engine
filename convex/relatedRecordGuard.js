/** Ensure a referenced document belongs to both the expected table and caller workspace. */
export async function assertRecordInWorkspace(db, table, id, workspaceId) {
  const normalizedId = db.normalizeId(table, id);
  if (!normalizedId) throw new Error('Related record not found');
  const record = await db.get(table, normalizedId);
  if (!record || record.workspace_id !== workspaceId) throw new Error('Related record not found');
  return record;
}


const WORKSPACE_REFERENCE_FIELDS = {
  contacts: { company_id: "companies" },
  leads: { company_id: "companies", contact_id: "contacts" },
  campaigns: { company_id: "companies" },
  conversations: { lead_id: "leads" },
  messages: { conversation_id: "conversations" },
  ai_audits: { company_id: "companies", lead_id: "leads" },
};

/** Validate every supplied foreign-key reference against the owning workspace. */
export async function assertWorkspaceReferences(db, table, data, workspaceId) {
  const fields = WORKSPACE_REFERENCE_FIELDS[table] ?? {};
  for (const [field, targetTable] of Object.entries(fields)) {
    const id = data?.[field];
    if (id === undefined || id === null || id === "") continue;
    if (typeof id !== "string") throw new Error("Related record not found");
    await assertRecordInWorkspace(db, targetTable, id, workspaceId);
  }
}

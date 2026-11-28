[Reading 6 lines from start (total: 6 lines, 0 remaining)]

/** Read only a bounded slice through the table's tenant index. */
export async function getWorkspaceRows(db, table, workspaceId, limit) {
  return db.query(table)
    .withIndex('by_workspace', (q) => q.eq('workspace_id', workspaceId))
    .take(limit);
}

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
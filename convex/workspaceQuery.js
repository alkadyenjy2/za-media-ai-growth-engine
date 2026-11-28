/** Read only a bounded slice through the table's tenant index. */
export async function getWorkspaceRows(db, table, workspaceId, limit) {
  return db.query(table)
    .withIndex('by_workspace', (q) => q.eq('workspace_id', workspaceId))
    .take(limit);
}

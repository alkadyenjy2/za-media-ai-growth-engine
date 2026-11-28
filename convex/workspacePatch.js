[Reading 5 lines from start (total: 5 lines, 0 remaining)]

/** Remove tenant ownership fields from user-controlled record updates. */
export function withoutWorkspaceId(patch) {
  const { workspace_id: _workspaceId, ...safePatch } = patch;
  return safePatch;
}

[executed on device: Fattouh (56a30849-64f5-492f-b25c-460b6344fdfa)]
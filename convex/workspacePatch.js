/** Remove tenant ownership fields from user-controlled record updates. */
export function withoutWorkspaceId(patch) {
  const { workspace_id: _workspaceId, ...safePatch } = patch;
  return safePatch;
}

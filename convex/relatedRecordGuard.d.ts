export declare function assertRecordInWorkspace(db: any, table: string, id: string, workspaceId: string): Promise<any>;

export declare function assertWorkspaceReferences(db: any, table: string, data: Record<string, unknown>, workspaceId: string): Promise<void>;

export type CoreEntity =
  "field" | "season" | "observation" | "concern" | "task";
export type LocalEntity = CoreEntity | "mediaAsset" | "timelineEntry";
export type SyncState = "pending" | "synced" | "conflict" | "blocked";
export interface LocalRecord {
  entity: LocalEntity;
  id: string;
  ownerId: string;
  data: Record<string, unknown>;
  serverData?: Record<string, unknown>;
  syncState: SyncState;
  serverVersion: number;
  localRevision: number;
  deleted?: boolean;
  updatedAt: number;
}
export interface SyncOperation {
  operationId: string;
  entity: CoreEntity;
  recordId: string;
  action: "create" | "update" | "delete";
  baseVersion: number | null;
  changes: Record<string, unknown>;
}
export interface OutboxEntry extends SyncOperation {
  ownerId: string;
  revision: number;
  createdAt: number;
  status: "pending" | "inflight" | "conflict" | "blocked";
  attempted?: boolean;
  reason?: string;
}
export interface LocalMedia {
  id: string;
  ownerId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  createdAt: number;
  observationId?: string;
  serverId?: string;
  status?: "pending" | "synced" | "blocked";
  reason?: string;
}
export interface ConflictSnapshot {
  ownerId: string;
  entity: LocalEntity;
  recordId: string;
  base: Record<string, unknown>;
  local: Record<string, unknown>;
  remote: Record<string, unknown>;
  fields: string[];
  reason?: string;
  changes?: Record<string, unknown>;
  resolvedAt?: number;
}
export interface PullRecord {
  entity: LocalEntity;
  id: string;
  data: Record<string, unknown>;
  version: number;
  deleted?: boolean;
}
export interface SyncResult {
  operationId: string;
  status: "applied" | "conflict" | "blocked";
  record?: Record<string, unknown>;
  serverRecord?: Record<string, unknown>;
  reason?: string;
  conflictingFields?: string[];
}

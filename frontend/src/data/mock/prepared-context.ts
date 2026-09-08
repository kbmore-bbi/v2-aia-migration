import type {
  PreparedContextStatus,
  PreparedWorkspaceContext,
  PrepareWorkspaceContextRequest,
} from "@/services/preparedContextService";

export function buildMockPreparedWorkspaceContext(
  payload?: PrepareWorkspaceContextRequest,
): PreparedWorkspaceContext {
  const now = new Date().toISOString();
  const id = payload?.workspace_context_id || `mock-ctx-${Date.now()}`;
  return {
    workspace_context_id: id,
    workspace_context_hash: payload?.workspace_context_hash || `mock-hash-${Date.now()}`,
    workspace_version: "1",
    semantic_bundle_id: payload?.semantic_bundle_id ?? "mock-semantic-bundle",
    semantic_bundle_hash: payload?.semantic_bundle_hash ?? "mock-semantic-hash",
    semantic_registry_version: payload?.semantic_registry_version ?? "1",
    semantic_projection_ids: [],
    learning_context_id: payload?.learning_context_id ?? "mock-learning-context",
    learning_context_hash: payload?.learning_context_hash ?? "mock-learning-hash",
    fir_epoch: payload?.fir_epoch ?? "mock-fir-epoch",
    precedent_version: payload?.precedent_version ?? "1",
    correction_version: payload?.correction_version ?? "1",
    artifact_refs: [],
    status: "ready" as PreparedContextStatus,
    cache_status: "hit",
    readiness: {
      semantic: true,
      learning: true,
      fir: true,
    },
    stage_timings_ms: {
      prepare: 120,
    },
    warnings: [],
    created_at: now,
    updated_at: now,
  };
}

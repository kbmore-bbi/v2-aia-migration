import type {
  FIRRecommendation,
  FIRRecommendationEvaluationResponse,
  WorkbenchContextSnapshotV2,
} from "@/types/api-contract";

export const MOCK_APPLICABLE_RECOMMENDATIONS = [
  {
    recommendation_id: "rec-mock-001",
    recommendation_version: 1,
    workflow_stage: "mapping",
    target_entity: { target_column: "CUSTOMER_KEY" },
    title: "Map CUSTOMER_KEY from CUSTOMERS.CUSTOMER_ID",
    business_rationale: "Customer keys commonly resolve from the conformed customer dimension.",
    confidence: 0.91,
    compatibility_tier: 1,
    candidate_sources: [
      {
        database: "SALES_DB",
        schema: "SALES_CORE",
        table: "CUSTOMERS",
        column: "CUSTOMER_ID",
      },
    ],
    missing_dependencies: [] as string[],
    evidence_summary: "Prior mappings in Sales Analytics used the same join path.",
    action_kind: "map_column",
    action_payload: {
      target_column: "CUSTOMER_KEY",
      source_column: "CUSTOMER_ID",
      source_table: "SALES_DB.SALES_CORE.CUSTOMERS",
    },
    preconditions: [] as Array<Record<string, unknown>>,
    requires_confirmation: true,
    can_apply: true,
    blocked_reasons: [] as string[],
    validation_plan: ["Confirm join on CUSTOMER_ID", "Re-run mapping coverage check"],
  },
];

export function buildMockRecommendationEvaluation(
  workspaceContext: WorkbenchContextSnapshotV2,
): FIRRecommendationEvaluationResponse {
  const item: FIRRecommendation = {
    recommendation_id: "rec-mock-001",
    title: "Map CUSTOMER_KEY from CUSTOMERS.CUSTOMER_ID",
    confidence: 0.91,
    display_message: "Map CUSTOMER_KEY from CUSTOMERS.CUSTOMER_ID",
    current_understanding: "Customer keys commonly resolve from the conformed customer dimension.",
    evidence_summary: "Mock FIR evaluation for local UI development.",
    checkpoint: workspaceContext.checkpoint ?? workspaceContext.milestone ?? null,
    actions: [
      {
        id: "apply-map-customer-key",
        label: "Apply mapping",
        action: "confirm",
        payload: {
          target_column: "CUSTOMER_KEY",
          source_column: "CUSTOMER_ID",
        },
      },
    ],
    agent_payload: {
      target_column: "CUSTOMER_KEY",
      source_column: "CUSTOMER_ID",
    },
  };

  return {
    checkpoint: workspaceContext.checkpoint ?? workspaceContext.milestone ?? null,
    context_key: workspaceContext.context_key || "mock-context",
    scope_key: workspaceContext.scope_key || "mock-scope",
    primary_question: item,
    items: [item],
    total: 1,
    retrieval_mode: "mock",
  };
}

export function buildMockRecommendationPreview(
  recommendationId: string,
  payload: {
    sttm_id: string;
    expected_workspace_hash: string;
  },
) {
  const recommendation =
    MOCK_APPLICABLE_RECOMMENDATIONS.find((item) => item.recommendation_id === recommendationId) ??
    MOCK_APPLICABLE_RECOMMENDATIONS[0];

  return {
    recommendation,
    before_workspace_hash: payload.expected_workspace_hash,
    after_workspace_hash: `${payload.expected_workspace_hash}:mock-applied`,
    workspace_diff: [
      {
        op: "replace" as const,
        path: "/mappings/CUSTOMER_KEY/sourceColumn",
        before: null,
        after: "CUSTOMER_ID",
      },
    ],
    validation_impact: ["Coverage increases by 1 mapped column"],
    can_apply: true,
    blocked_reasons: [] as string[],
  };
}

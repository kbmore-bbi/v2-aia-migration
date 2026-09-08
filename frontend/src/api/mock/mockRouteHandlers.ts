import { API_ROUTES } from "@/api/routes";
import {
  mockPermissions,
  mockSnowflakeContext,
  mockUserRoles,
  mockUserSession,
} from "@/data/mock/auth";
import {
  buildMockConversationInvokeResponse,
  evaluateMockAssistantSignals,
  getMockAssistantSettings,
  listMockAssistantSignals,
  respondToMockAssistantSignal,
  updateMockAssistantSettings,
} from "@/data/mock/conversation";
import {
  buildMockDbtConversion,
} from "@/data/mock/dbt-conversion";
import {
  buildMockValidateDerivedSource,
  buildMockSemanticContextRefresh,
  getMockAttributes,
  getMockRelationships,
  listMockDerivedSources,
  mockDatabases,
  mockSchemasByDatabase,
  mockTablesBySchema,
  saveMockDerivedSource,
} from "@/data/mock/db";
import {
  buildMockMappingSqlPreview,
  buildMockMappingSqlReview,
} from "@/data/mock/mapping-sql";
import { getMockSttmDetail } from "@/data/mock/mappings";
import { buildMockPreparedWorkspaceContext } from "@/data/mock/prepared-context";
import {
  getMockProjectRecords,
  getMockProjectsSummaryPayload,
  getMockSttmRecords,
  listMockProjectAttributes,
  mockAddSttmRecord,
  mockCreateProjectAttribute,
  mockCreateProjectRecord,
  mockDeleteProjectAttribute,
  mockImportProjectAttributes,
  mockUpdateProjectAttribute,
} from "@/data/mock/projects";
import {
  buildMockRecommendationEvaluation,
  buildMockRecommendationPreview,
  MOCK_APPLICABLE_RECOMMENDATIONS,
} from "@/data/mock/recommendations";
import { buildMockSqlUploadResult } from "@/data/mock/sql-upload";
import {
  buildMockWorkbenchInvokeResponse,
  mockWorkbenchInfo,
} from "@/data/mock/workbench";
import { buildMockWorkbookBlob } from "@/data/mock/workbook";
import type { WorkbenchContextSnapshotV2 } from "@/types/api-contract";

export type MockHttpRequest = {
  method: string;
  pathname: string;
  searchParams: URLSearchParams;
  data?: unknown;
  headers?: Record<string, unknown>;
};

export type MockHttpResult = {
  data?: unknown;
  status?: number;
  headers?: Record<string, string>;
  delayMs?: number;
  streamBody?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Axios adapters often receive JSON-stringified bodies — normalize first. */
function parseRequestBody(body: unknown): unknown {
  if (typeof body !== "string") return body;
  const trimmed = body.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return {};
  }
}

function envelopePayload(body: unknown): Record<string, unknown> {
  const root = asRecord(parseRequestBody(body));
  if ("data" in root) return asRecord(root.data);
  return root;
}

function envelopeOperation(body: unknown): string {
  const root = asRecord(parseRequestBody(body));
  return typeof root.operation === "string" ? root.operation : "";
}

function decodePathSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function matchPath(
  pathname: string,
  pattern: string,
): Record<string, string> | null {
  const pathParts = pathname.split("/").filter(Boolean);
  const patternParts = pattern.split("/").filter(Boolean);
  if (pathParts.length !== patternParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const expected = patternParts[i];
    const actual = pathParts[i];
    if (expected.startsWith(":")) {
      params[expected.slice(1)] = decodePathSegment(actual);
      continue;
    }
    if (expected !== actual) return null;
  }
  return params;
}

function toSseBody(
  events: Array<{ event: string; data: unknown }>,
): string {
  return events
    .map((item) => `event: ${item.event}\ndata: ${JSON.stringify(item.data)}\n\n`)
    .join("");
}

function tablesFromPayload(payload: Record<string, unknown>): string[] {
  const tables = payload.tables;
  if (!Array.isArray(tables)) return [];
  return tables
    .map((item) => {
      if (typeof item === "string") return item;
      const record = asRecord(item);
      if (record.database && record.schema && record.table) {
        return `${record.database}.${record.schema}.${record.table}`;
      }
      if (typeof record.qualified_name === "string") return record.qualified_name;
      if (typeof record.qualifiedName === "string") return record.qualifiedName;
      return "";
    })
    .filter(Boolean);
}

function tableRefsFromPayload(
  payload: Record<string, unknown>,
): Array<{ database: string; schema: string; table: string }> {
  const tables = payload.tables;
  if (!Array.isArray(tables)) return [];
  return tables
    .map((item) => asRecord(item))
    .filter((item) => item.database && item.schema && item.table)
    .map((item) => ({
      database: String(item.database),
      schema: String(item.schema),
      table: String(item.table),
    }));
}

function buildMockTestCaseResult(payload: Record<string, unknown>) {
  const target = asRecord(payload.target_table);
  const mappings = Array.isArray(payload.mappings) ? payload.mappings : [];
  return {
    status: "completed",
    target_table: target,
    documents: [
      {
        title: "Mock test cases",
        content: `Generated ${mappings.length} mock test scenarios for ${String(target.table ?? "target")}.`,
      },
    ],
    test_case_document: {
      title: "Mock test cases",
      content: "Mock test-case generation for local development.",
    },
    agent_name: "MOCK_TEST_CASE_GENERATION_AGENT",
  };
}

function completedJob(
  jobType: string,
  resultData: Record<string, unknown>,
): Record<string, unknown> {
  return {
    job_id: `mock-job-${jobType}-${Date.now()}`,
    job_type: jobType,
    status: "completed",
    stage: "completed",
    result: { data: resultData },
    error: null,
  };
}

async function filenameFromBody(data: unknown): Promise<string> {
  if (typeof FormData !== "undefined" && data instanceof FormData) {
    const file = data.get("file");
    if (file && typeof file === "object" && "name" in file) {
      return String((file as File).name || "mock_mapping.sql");
    }
  }
  return "mock_mapping.sql";
}

/**
 * Maps HTTP method + path → fixture response. Only consumed by mockHttpGateway.
 */
export async function resolveMockHttpResponse(
  request: MockHttpRequest,
): Promise<MockHttpResult> {
  const method = request.method.toUpperCase();
  const path = request.pathname.replace(/\/+$/, "") || "/";
  const payload = envelopePayload(request.data);
  const operation = envelopeOperation(request.data);

  // —— Auth ——
  if (method === "GET" && path === API_ROUTES.auth.session) {
    return { data: mockUserSession };
  }
  if (method === "GET" && path === API_ROUTES.auth.permissions) {
    return { data: mockPermissions };
  }
  if (method === "GET" && path === API_ROUTES.auth.snowflakeContext) {
    return { data: mockSnowflakeContext };
  }
  if (method === "GET" && path === API_ROUTES.user.roles) {
    return { data: mockUserRoles };
  }

  // —— Projects ——
  if (method === "GET" && path === API_ROUTES.projects.list) {
    return { data: getMockProjectRecords() };
  }
  if (method === "GET" && path === API_ROUTES.projects.summary) {
    return { data: getMockProjectsSummaryPayload() };
  }
  if (method === "POST" && path === API_ROUTES.projects.create) {
    return {
      data: mockCreateProjectRecord({
        project_name: String(payload.project_name ?? "Untitled Project"),
        description: (payload.description as string | null | undefined) ?? "",
        theme_color_id:
          typeof asRecord(payload.metadata).theme_color_id === "string"
            ? String(asRecord(payload.metadata).theme_color_id)
            : undefined,
        domain: (asRecord(payload.metadata).domain as string | null | undefined) ?? null,
        intended_outcome:
          (asRecord(payload.metadata).intended_outcome as string | null | undefined) ?? null,
        business_process:
          (asRecord(payload.metadata).business_process as string | null | undefined) ?? null,
        owner: (asRecord(payload.metadata).owner as string | null | undefined) ?? null,
        linked_project_ids: Array.isArray(payload.precedent_links)
          ? payload.precedent_links
              .map((link) => asRecord(link).precedent_project_id)
              .filter((id): id is string => typeof id === "string")
          : [],
      }),
    };
  }

  const projectSttms = matchPath(path, "/v1/projects/:projectId/sttms");
  if (projectSttms && method === "GET") {
    return {
      data: getMockSttmRecords().filter((item) => item.project_id === projectSttms.projectId),
    };
  }
  if (projectSttms && method === "POST") {
    return {
      data: mockAddSttmRecord({
        project_id: projectSttms.projectId,
        payload,
      }),
    };
  }

  const importAttrs = matchPath(path, "/v1/projects/:projectId/attributes/import");
  if (importAttrs && method === "POST") {
    return {
      data: mockImportProjectAttributes(importAttrs.projectId, {
        source_project_id: String(payload.source_project_id ?? ""),
        attribute_ids: Array.isArray(payload.attribute_ids)
          ? payload.attribute_ids.map(String)
          : [],
        overwrite_existing: Boolean(payload.overwrite_existing),
      }),
    };
  }

  const projectAttrs = matchPath(path, "/v1/projects/:projectId/attributes");
  if (projectAttrs && method === "GET") {
    return { data: listMockProjectAttributes(projectAttrs.projectId) };
  }
  if (projectAttrs && method === "POST") {
    return {
      data: mockCreateProjectAttribute(projectAttrs.projectId, {
        attribute_name: String(payload.attribute_name ?? "ATTR"),
        attribute_type: String(payload.attribute_type ?? "VARCHAR"),
        attribute_value: String(payload.attribute_value ?? ""),
      }),
    };
  }

  const projectAttr = matchPath(path, "/v1/projects/:projectId/attributes/:attributeId");
  if (projectAttr && method === "PUT") {
    return {
      data: mockUpdateProjectAttribute(projectAttr.projectId, projectAttr.attributeId, {
        attribute_name:
          typeof payload.attribute_name === "string" ? payload.attribute_name : undefined,
        attribute_type:
          typeof payload.attribute_type === "string" ? payload.attribute_type : undefined,
        attribute_value:
          typeof payload.attribute_value === "string" ? payload.attribute_value : undefined,
        status:
          payload.status === "ACTIVE" || payload.status === "INACTIVE"
            ? payload.status
            : undefined,
      }),
    };
  }
  if (projectAttr && method === "DELETE") {
    mockDeleteProjectAttribute(projectAttr.projectId, projectAttr.attributeId);
    return { data: { deleted: true } };
  }

  const sttmGet = matchPath(path, "/v1/sttms/:sttmId");
  if (sttmGet && method === "GET") {
    const detail = getMockSttmDetail(sttmGet.sttmId);
    if (!detail) {
      return { status: 404, data: { detail: `STTM not found: ${sttmGet.sttmId}` } };
    }
    return { data: detail };
  }

  const sttmAutosave = matchPath(path, "/v1/sttms/:sttmId/autosave");
  if (sttmAutosave && method === "POST") {
    return {
      data: {
        sttm_id: sttmAutosave.sttmId,
        saved: true,
        snapshot_id: `mock-snap-${Date.now()}`,
      },
    };
  }

  const sttmPublish = matchPath(path, "/v1/sttms/:sttmId/publish");
  if (sttmPublish && method === "POST") {
    return {
      data: {
        sttm_id: sttmPublish.sttmId,
        published: true,
        version: 1,
      },
    };
  }

  // —— Table selection / derived / semantic ——
  if (method === "POST" && path === API_ROUTES.tableSelection.databases) {
    return { data: mockDatabases };
  }
  if (method === "POST" && path === API_ROUTES.tableSelection.schemas) {
    const database = String(payload.database ?? "");
    return { data: mockSchemasByDatabase[database] ?? [] };
  }
  if (method === "POST" && path === API_ROUTES.tableSelection.tables) {
    const database = String(payload.database ?? "");
    const schema = String(payload.schema ?? "");
    const tables = mockTablesBySchema[`${database}.${schema}`] ?? [];
    return {
      data: tables.map((table) => {
        const qualifiedName = `${database}.${schema}.${table.table_name}`;
        const columns = getMockAttributes([qualifiedName])[0]?.columns ?? [];
        return {
          ...table,
          column_count: columns.length,
        };
      }),
    };
  }
  if (method === "POST" && path === API_ROUTES.tableSelection.attributes) {
    return { data: getMockAttributes(tablesFromPayload(payload)) };
  }
  if (method === "POST" && path === API_ROUTES.tableSelection.relationships) {
    return { data: getMockRelationships(tableRefsFromPayload(payload)) };
  }
  if (method === "POST" && path === API_ROUTES.tableSelection.relationshipRecommendations) {
    return { data: { active: [], recommendations: [] } };
  }
  if (method === "POST" && path === API_ROUTES.tableSelection.relationshipReview) {
    return { data: { recorded: true } };
  }
  if (method === "GET" && path === API_ROUTES.derivedSources.list) {
    return { data: listMockDerivedSources() };
  }
  if (method === "POST" && path === API_ROUTES.derivedSources.validate) {
    return { data: buildMockValidateDerivedSource(payload as never) };
  }
  if (method === "POST" && path === API_ROUTES.derivedSources.save) {
    return { data: saveMockDerivedSource(payload as never) };
  }
  if (method === "POST" && path === API_ROUTES.semanticContext.refresh) {
    return { data: buildMockSemanticContextRefresh(payload as never) };
  }

  // —— Mapping SQL / DBT / exports ——
  if (method === "POST" && path === "/v1/workbench/mapping-sql/compile") {
    return {
      data: {
        valid: true,
        generated_sql: "-- mock compiled sql\nSELECT 1",
        compile_summary: "Mock compile succeeded.",
      },
    };
  }
  if (method === "POST" && path === "/v1/workbench/mapping-sql/review") {
    return { data: buildMockMappingSqlReview(payload as never) };
  }
  if (method === "POST" && path === "/v1/workbench/mapping-sql/parse") {
    return {
      data: {
        valid: true,
        parsed: true,
        summary: "Mock SQL parse succeeded.",
      },
    };
  }
  if (method === "POST" && path === "/v1/workbench/mapping-sql/preview") {
    return { data: buildMockMappingSqlPreview(payload as never) };
  }
  if (method === "POST" && path === "/v1/workbench/dbt-conversion") {
    return { data: buildMockDbtConversion(payload as never) };
  }
  if (method === "POST" && path === API_ROUTES.testCases.jobs) {
    return { data: completedJob("test_cases", buildMockTestCaseResult(payload)) };
  }
  const testJob = matchPath(path, "/v1/workbench/test-cases/jobs/:jobId");
  if (testJob && method === "GET") {
    return {
      data: {
        job_id: testJob.jobId,
        job_type: "test_cases",
        status: "completed",
        stage: "completed",
        result: { data: buildMockTestCaseResult({}) },
        error: null,
      },
    };
  }
  if (method === "POST" && path === API_ROUTES.dbtConversion.jobs) {
    return { data: completedJob("dbt_conversion", buildMockDbtConversion(payload as never) as never) };
  }
  const dbtJob = matchPath(path, "/v1/workbench/dbt-conversion/jobs/:jobId");
  if (dbtJob && method === "GET") {
    return {
      data: {
        job_id: dbtJob.jobId,
        job_type: "dbt_conversion",
        status: "completed",
        stage: "completed",
        result: { data: buildMockDbtConversion({} as never) },
        error: null,
      },
    };
  }
  if (method === "POST" && path === "/v1/workbench/exports/sttm-excel") {
    return {
      data: buildMockWorkbookBlob(payload as never),
      headers: {
        "content-type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    };
  }

  // —— Uploads ——
  if (
    method === "POST" &&
    (path === API_ROUTES.upload.sql || path === API_ROUTES.upload.excel)
  ) {
    const filename = await filenameFromBody(request.data);
    return { data: buildMockSqlUploadResult(filename) };
  }
  if (method === "POST" && path === API_ROUTES.upload.triggerLearning) {
    return {
      data: {
        accepted: true,
        learning_job_id: `mock-learning-${Date.now()}`,
        learning_job: { status: "completed" },
      },
    };
  }
  const sqlExplain = matchPath(path, "/v1/upload/sql/:assetId/explanations");
  if (sqlExplain && (method === "GET" || method === "POST")) {
    return {
      data: {
        asset_id: sqlExplain.assetId,
        explanations: [
          {
            target_column: "CUSTOMER_KEY",
            rationale: "Mock explanation for local SQL review.",
          },
        ],
      },
    };
  }

  // —— Prepared context ——
  if (method === "POST" && path === API_ROUTES.workbench.contextPrepare) {
    return { data: buildMockPreparedWorkspaceContext(payload as never) };
  }
  const contextStatus = matchPath(path, "/v1/workbench/context/:contextId");
  if (contextStatus && method === "GET") {
    return {
      data: buildMockPreparedWorkspaceContext({
        workspace_context_id: contextStatus.contextId,
      } as never),
    };
  }

  // —— Recommendations ——
  if (method === "GET" && path === API_ROUTES.workbench.recommendations) {
    return { data: MOCK_APPLICABLE_RECOMMENDATIONS };
  }
  const recPreview = matchPath(path, "/v1/workbench/recommendations/:recommendationId/preview");
  if (recPreview && method === "POST") {
    return {
      data: buildMockRecommendationPreview(recPreview.recommendationId, {
        sttm_id: String(payload.sttm_id ?? "mapping-1"),
        expected_workspace_hash: String(payload.expected_workspace_hash ?? "mock-hash"),
      }),
    };
  }
  const recApply = matchPath(path, "/v1/workbench/recommendations/:recommendationId/apply");
  if (recApply && method === "POST") {
    return {
      data: {
        applied: true,
        recommendation_id: recApply.recommendationId,
        workspace_hash: `${String(payload.expected_workspace_hash ?? "mock")}:applied`,
      },
    };
  }
  const recUndo = matchPath(path, "/v1/workbench/recommendations/:recommendationId/undo");
  if (recUndo && method === "POST") {
    return { data: { undone: true, recommendation_id: recUndo.recommendationId } };
  }
  const recFeedback = matchPath(path, "/v1/workbench/recommendations/:recommendationId/feedback");
  if (recFeedback && method === "POST") {
    return { data: { recorded: true, recommendation_id: recFeedback.recommendationId } };
  }
  if (method === "POST" && path === "/v1/recommendations/evaluate") {
    const workspaceContext = (payload.workspace_context ??
      payload) as WorkbenchContextSnapshotV2;
    return { data: buildMockRecommendationEvaluation(workspaceContext) };
  }
  const recById = matchPath(path, "/v1/recommendations/:recommendationId");
  if (recById && method === "GET") {
    return {
      data:
        MOCK_APPLICABLE_RECOMMENDATIONS.find(
          (item) => item.recommendation_id === recById.recommendationId,
        ) ?? MOCK_APPLICABLE_RECOMMENDATIONS[0],
    };
  }
  if (method === "POST" && /\/v1\/recommendations\/.+\/outcomes$/.test(path)) {
    return { data: { recorded: true } };
  }
  if (method === "POST" && path === "/v1/recommendations/outcomes/batch") {
    return { data: { recorded: true, count: Array.isArray(payload.items) ? payload.items.length : 0 } };
  }

  // —— Workbench invoke / info / auto-map ——
  if (method === "GET" && path === API_ROUTES.workbench.info) {
    return { data: mockWorkbenchInfo };
  }
  if (method === "POST" && path === API_ROUTES.workbench.invoke) {
    const invokePayload = {
      ...payload,
      interface: (payload.interface as string | undefined) ?? "CHAT",
    };
    return { data: buildMockWorkbenchInvokeResponse(invokePayload as never) };
  }
  if (method === "POST" && path === API_ROUTES.workbench.invokeStream) {
    const invokePayload = {
      ...payload,
      interface: (payload.interface as string | undefined) ?? "CHAT",
    };
    const finalResponse = buildMockWorkbenchInvokeResponse(invokePayload as never);
    const text =
      finalResponse.message ??
      finalResponse.data?.message ??
      "Mock STTM agent completed.";
    return {
      streamBody: toSseBody([
        { event: "status", data: { message: "Preparing mock STTM agent response..." } },
        { event: "delta", data: { text } },
        { event: "final", data: finalResponse },
      ]),
      headers: { "content-type": "text/event-stream" },
      delayMs: 150,
    };
  }
  if (method === "POST" && path === API_ROUTES.workbench.autoMapJobs) {
    return {
      data: {
        job_id: `mock-automap-${Date.now()}`,
        status: "completed",
        stage: "completed",
        result: buildMockWorkbenchInvokeResponse({
          interface: "AUTO_MAP",
          ...payload,
        } as never),
      },
    };
  }
  const autoMapJob = matchPath(path, "/v1/workbench/auto-map-jobs/:jobId");
  if (autoMapJob && method === "GET") {
    return {
      data: {
        job_id: autoMapJob.jobId,
        status: "completed",
        stage: "completed",
        result: buildMockWorkbenchInvokeResponse({ interface: "AUTO_MAP" } as never),
      },
    };
  }
  if (method === "POST" && path === API_ROUTES.workbench.autoMapDirect) {
    return {
      data: buildMockWorkbenchInvokeResponse({
        interface: "AUTO_MAP",
        ...payload,
      } as never),
    };
  }
  if (method === "POST" && path === API_ROUTES.workbench.autoMapDirectStream) {
    const finalResponse = buildMockWorkbenchInvokeResponse({
      interface: "AUTO_MAP",
      ...payload,
    } as never);
    return {
      streamBody: toSseBody([
        { event: "status", data: { message: "Mock auto-map in progress..." } },
        { event: "final", data: finalResponse },
      ]),
      headers: { "content-type": "text/event-stream" },
      delayMs: 150,
    };
  }

  // —— Conversation ——
  if (method === "POST" && path === "/v1/workbench/conversation/invoke") {
    return {
      data: buildMockConversationInvokeResponse({
        ...payload,
        operation: operation || "conversation.ask",
        message: String(payload.message ?? ""),
      } as never),
    };
  }
  if (method === "POST" && path === "/v1/workbench/conversation/invoke/stream") {
    const finalResponse = buildMockConversationInvokeResponse({
      ...payload,
      operation: operation || "conversation.ask",
      message: String(payload.message ?? ""),
    } as never);
    const text =
      finalResponse.data?.message ?? "Mock conversation response.";
    return {
      streamBody: toSseBody([
        { event: "status", data: { message: "Preparing mock conversation response..." } },
        { event: "delta", data: { text } },
        { event: "final", data: finalResponse },
      ]),
      headers: { "content-type": "text/event-stream" },
      delayMs: 150,
    };
  }
  if (method === "POST" && path === "/v1/workbench/conversation/settings") {
    if (operation.includes("update")) {
      return {
        data: {
          data: updateMockAssistantSettings(payload as never),
        },
      };
    }
    return { data: { data: getMockAssistantSettings() } };
  }
  if (method === "POST" && path === "/v1/workbench/conversation/signals") {
    if (operation.includes("evaluate")) {
      return { data: { data: evaluateMockAssistantSignals(payload as never) } };
    }
    return { data: { data: listMockAssistantSignals() } };
  }
  if (method === "POST" && path === "/v1/workbench/conversation/signals/respond") {
    return { data: { data: respondToMockAssistantSignal(payload as never) } };
  }

  // —— FIR jobs ——
  const firResume = matchPath(path, "/v1/workbench/fir/jobs/:jobId/resume");
  if (firResume && method === "POST") {
    return {
      data: {
        learning_job_id: firResume.jobId,
        learning_job: { status: "completed" },
        status: "completed",
      },
    };
  }
  const firJob = matchPath(path, "/v1/workbench/fir/jobs/:jobId");
  if (firJob && method === "GET") {
    return {
      data: {
        job_id: firJob.jobId,
        status: "completed",
        stage: "completed",
      },
    };
  }

  // —— Notifications ——
  if (method === "GET" && path === API_ROUTES.notifications.pending) {
    return { data: [] };
  }

  if (process.env.NODE_ENV === "development") {
    console.warn(`[mock-http] Unhandled ${method} ${path}`);
  }
  return {
    status: 404,
    data: { detail: `Mock route not implemented: ${method} ${path}` },
  };
}

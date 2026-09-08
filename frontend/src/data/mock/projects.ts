import type { ProjectItem } from "@/features/projects/projects-data";
import {
  buildMockSttmRecords,
  mockCreateSttmRecord,
  summarizeMockMappingsForProject,
  type MockSTTMRecord,
} from "./mappings";

export type { ProjectItem, MockSTTMRecord };

const PROJECT_THEME_COLOR_IDS: Record<string, string> = {
  "sales-analytics": "purple",
  "finance-dwh": "blue",
  "customer-360": "green",
  "product-reporting": "orange",
};

function projectStats(projectId: string) {
  return summarizeMockMappingsForProject(projectId);
}

const SALES = projectStats("sales-analytics");
const FINANCE = projectStats("finance-dwh");
const CUSTOMER = projectStats("customer-360");
const PRODUCT = projectStats("product-reporting");

export const MOCK_PROJECT_ITEMS: ProjectItem[] = [
  {
    id: "sales-analytics",
    name: "Sales Analytics",
    description:
      "Unified sales reporting across CRM, orders, and revenue pipelines for the commercial analytics team.",
    themeColor: "#9333EA",
    themeBg: "#F3E8FF",
    themeBorder: "#9333EA",
    coveragePercent: SALES.coveragePercent,
    coverageBarColor: "#9333EA",
    totalMappings: SALES.totalMappings,
    completeCount: SALES.completeCount,
    partialCount: SALES.partialCount,
    draftCount: SALES.draftCount,
    createdBy: { initials: "PM", name: "Priya Mehta", timestamp: "01 Mar 2024 · 09:00" },
    lastModifiedBy: { initials: "SW", name: "Shane Watson", timestamp: "14 Apr 2026 · 09:22" },
  },
  {
    id: "finance-dwh",
    name: "Finance DWH",
    description:
      "Finance data warehouse mappings for payments, ledger, and reconciliation workflows.",
    themeColor: "#2563EB",
    themeBg: "#DBEAFE",
    themeBorder: "#2563EB",
    coveragePercent: FINANCE.coveragePercent,
    coverageBarColor: "#2563EB",
    totalMappings: FINANCE.totalMappings,
    completeCount: FINANCE.completeCount,
    partialCount: FINANCE.partialCount,
    draftCount: FINANCE.draftCount,
    createdBy: { initials: "JT", name: "James Turner", timestamp: "12 Feb 2024 · 11:15" },
    lastModifiedBy: { initials: "AK", name: "Arjun Kapoor", timestamp: "08 Apr 2026 · 14:05" },
  },
  {
    id: "customer-360",
    name: "Customer 360",
    description:
      "Customer master, profile, and consent mappings for the enterprise Customer 360 initiative.",
    themeColor: "#059669",
    themeBg: "#D1FAE5",
    themeBorder: "#059669",
    coveragePercent: CUSTOMER.coveragePercent,
    coverageBarColor: "#059669",
    totalMappings: CUSTOMER.totalMappings,
    completeCount: CUSTOMER.completeCount,
    partialCount: CUSTOMER.partialCount,
    draftCount: CUSTOMER.draftCount,
    createdBy: { initials: "SW", name: "Shane Watson", timestamp: "20 Jan 2024 · 16:40" },
    lastModifiedBy: { initials: "PM", name: "Priya Mehta", timestamp: "10 Mar 2026 · 13:30" },
  },
  {
    id: "product-reporting",
    name: "Product Reporting",
    description:
      "Product hierarchy and inventory snapshot mappings for supply chain reporting.",
    themeColor: "#EA580C",
    themeBg: "#FFEDD5",
    themeBorder: "#EA580C",
    coveragePercent: PRODUCT.coveragePercent,
    coverageBarColor: "#EA580C",
    totalMappings: PRODUCT.totalMappings,
    completeCount: PRODUCT.completeCount,
    partialCount: PRODUCT.partialCount,
    draftCount: PRODUCT.draftCount,
    createdBy: { initials: "LR", name: "Lena Rodriguez", timestamp: "05 Mar 2026 · 17:44" },
    lastModifiedBy: { initials: "LR", name: "Lena Rodriguez", timestamp: "05 Mar 2026 · 17:44" },
  },
];

export const MOCK_PROJECTS_SUMMARY = {
  projectCount: MOCK_PROJECT_ITEMS.length,
  totalMappings: MOCK_PROJECT_ITEMS.reduce((sum, project) => sum + project.totalMappings, 0),
  complete: MOCK_PROJECT_ITEMS.reduce((sum, project) => sum + project.completeCount, 0),
  inProgress: MOCK_PROJECT_ITEMS.reduce(
    (sum, project) => sum + project.partialCount + project.draftCount,
    0,
  ),
};

export type MockProjectRecord = {
  project_id: string;
  project_name: string;
  description?: string | null;
  status: string;
  created_by?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  sttm_count: number;
  complete_count: number;
  partial_count: number;
  draft_count: number;
  total_mappings: number;
  mapped_count: number;
  coverage_percent: number;
  metadata?: Record<string, unknown> | null;
  linked_project_ids?: string[];
};

export type MockProjectAttributeRecord = {
  attribute_id: string;
  project_id: string;
  project_name?: string | null;
  attribute_name: string;
  attribute_type: string;
  attribute_value: string;
  source_project_id?: string | null;
  source_project_name?: string | null;
  source_attribute_id?: string | null;
  status: string;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

function parseDisplayTimestamp(value: string): string {
  const match = value.match(
    /^(\d{2})\s+([A-Za-z]{3})\s+(\d{4})\s*·\s*(\d{2}):(\d{2})$/,
  );
  if (!match) return new Date().toISOString();
  const [, day, mon, year, hours, minutes] = match;
  const monthIndex = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ].indexOf(mon);
  if (monthIndex < 0) return new Date().toISOString();
  return new Date(
    Date.UTC(Number(year), monthIndex, Number(day), Number(hours), Number(minutes)),
  ).toISOString();
}

function buildSeedProjectRecords(): MockProjectRecord[] {
  return MOCK_PROJECT_ITEMS.map((project) => ({
    project_id: project.id,
    project_name: project.name,
    description: project.description,
    status: "ACTIVE",
    created_by: project.createdBy.name,
    created_at: parseDisplayTimestamp(project.createdBy.timestamp),
    updated_at: parseDisplayTimestamp(project.lastModifiedBy.timestamp),
    sttm_count: project.totalMappings,
    complete_count: project.completeCount,
    partial_count: project.partialCount,
    draft_count: project.draftCount,
    total_mappings: project.totalMappings,
    mapped_count: Math.round(
      (project.coveragePercent / 100) * Math.max(project.totalMappings, 1) * 10,
    ),
    coverage_percent: project.coveragePercent,
    metadata: { theme_color_id: PROJECT_THEME_COLOR_IDS[project.id] ?? "orange" },
    linked_project_ids: [],
  }));
}

function buildSeedAttributeRecords(): MockProjectAttributeRecord[] {
  const now = "2026-04-01T10:00:00.000Z";
  return [
    {
      attribute_id: "attr-sa-001",
      project_id: "sales-analytics",
      project_name: "Sales Analytics",
      attribute_name: "DEFAULT_CURRENCY",
      attribute_type: "VARCHAR",
      attribute_value: "USD",
      status: "ACTIVE",
      created_by: "Priya Mehta",
      updated_by: "Shane Watson",
      created_at: now,
      updated_at: now,
    },
    {
      attribute_id: "attr-sa-002",
      project_id: "sales-analytics",
      project_name: "Sales Analytics",
      attribute_name: "BATCH_SIZE",
      attribute_type: "INT",
      attribute_value: "1000",
      status: "ACTIVE",
      created_by: "Priya Mehta",
      updated_by: "Priya Mehta",
      created_at: now,
      updated_at: now,
    },
    {
      attribute_id: "attr-fd-001",
      project_id: "finance-dwh",
      project_name: "Finance DWH",
      attribute_name: "FX_RATE_SOURCE",
      attribute_type: "VARCHAR",
      attribute_value: "REF_FX_DAILY",
      status: "ACTIVE",
      created_by: "James Turner",
      updated_by: "Arjun Kapoor",
      created_at: now,
      updated_at: now,
    },
    {
      attribute_id: "attr-fd-002",
      project_id: "finance-dwh",
      project_name: "Finance DWH",
      attribute_name: "LEDGER_CUTOFF_DATE",
      attribute_type: "DATE",
      attribute_value: "2026-01-01",
      status: "ACTIVE",
      created_by: "James Turner",
      updated_by: "James Turner",
      created_at: now,
      updated_at: now,
    },
    {
      attribute_id: "attr-c360-001",
      project_id: "customer-360",
      project_name: "Customer 360",
      attribute_name: "CONSENT_DEFAULT",
      attribute_type: "BOOLEAN",
      attribute_value: "false",
      status: "ACTIVE",
      created_by: "Shane Watson",
      updated_by: "Priya Mehta",
      created_at: now,
      updated_at: now,
    },
    {
      attribute_id: "attr-c360-002",
      project_id: "customer-360",
      project_name: "Customer 360",
      attribute_name: "MDM_SOURCE_SYSTEM",
      attribute_type: "VARCHAR",
      attribute_value: "CUSTOMER_MDM",
      status: "ACTIVE",
      created_by: "Shane Watson",
      updated_by: "Shane Watson",
      created_at: now,
      updated_at: now,
    },
    {
      attribute_id: "attr-pr-001",
      project_id: "product-reporting",
      project_name: "Product Reporting",
      attribute_name: "SNAPSHOT_TZ",
      attribute_type: "VARCHAR",
      attribute_value: "UTC",
      status: "ACTIVE",
      created_by: "Lena Rodriguez",
      updated_by: "Lena Rodriguez",
      created_at: now,
      updated_at: now,
    },
  ];
}

let mockProjectRecords = buildSeedProjectRecords();
let mockSttmRecords = buildMockSttmRecords();
let mockAttributeRecords = buildSeedAttributeRecords();

export function getMockProjectRecords(): MockProjectRecord[] {
  return mockProjectRecords.map((record) => ({ ...record }));
}

export function getMockSttmRecords(): MockSTTMRecord[] {
  return mockSttmRecords.map((record) => ({ ...record }));
}

export function getMockProjectsSummaryPayload(): {
  projects: MockProjectRecord[];
  sttms: MockSTTMRecord[];
} {
  return {
    projects: getMockProjectRecords(),
    sttms: getMockSttmRecords(),
  };
}

export function resetMockProjectsStore(): void {
  mockProjectRecords = buildSeedProjectRecords();
  mockSttmRecords = buildMockSttmRecords();
  mockAttributeRecords = buildSeedAttributeRecords();
}

export function mockCreateProjectRecord(params: {
  project_name: string;
  description?: string | null;
  theme_color_id?: string;
  domain?: string | null;
  intended_outcome?: string | null;
  business_process?: string | null;
  owner?: string | null;
  linked_project_ids?: string[];
}): MockProjectRecord {
  const now = new Date().toISOString();
  const slug =
    params.project_name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project";
  const project: MockProjectRecord = {
    project_id: `${slug}-${Date.now()}`,
    project_name: params.project_name.trim(),
    description: params.description ?? "",
    status: "ACTIVE",
    created_by: params.owner?.trim() || "AI Workbench",
    created_at: now,
    updated_at: now,
    sttm_count: 0,
    complete_count: 0,
    partial_count: 0,
    draft_count: 0,
    total_mappings: 0,
    mapped_count: 0,
    coverage_percent: 0,
    metadata: {
      theme_color_id: params.theme_color_id ?? "orange",
      domain: params.domain ?? undefined,
      intended_outcome: params.intended_outcome ?? undefined,
      business_process: params.business_process ?? undefined,
      owner: params.owner ?? undefined,
    },
    linked_project_ids: params.linked_project_ids ?? [],
  };
  mockProjectRecords = [project, ...mockProjectRecords];
  return { ...project };
}

export function mockAddSttmRecord(params: {
  project_id: string;
  payload: Record<string, unknown>;
}): MockSTTMRecord {
  const sttm = mockCreateSttmRecord({
    project_id: params.project_id,
    sttm_name: typeof params.payload.sttm_name === "string" ? params.payload.sttm_name : null,
    description: typeof params.payload.description === "string" ? params.payload.description : null,
    target_table: typeof params.payload.target_table === "string" ? params.payload.target_table : null,
    metadata:
      params.payload.metadata && typeof params.payload.metadata === "object"
        ? (params.payload.metadata as Record<string, unknown>)
        : {},
  });
  mockSttmRecords = [sttm, ...mockSttmRecords];
  mockProjectRecords = mockProjectRecords.map((project) => {
    if (project.project_id !== params.project_id) return project;
    return {
      ...project,
      sttm_count: project.sttm_count + 1,
      total_mappings: project.total_mappings + 1,
      draft_count: project.draft_count + 1,
      updated_at: new Date().toISOString(),
    };
  });
  return { ...sttm };
}

export function listMockProjectAttributes(projectId: string): MockProjectAttributeRecord[] {
  return mockAttributeRecords
    .filter((item) => item.project_id === projectId && item.status !== "INACTIVE")
    .map((item) => ({ ...item }));
}

export function mockCreateProjectAttribute(
  projectId: string,
  payload: { attribute_name: string; attribute_type: string; attribute_value: string },
): MockProjectAttributeRecord {
  const project = mockProjectRecords.find((item) => item.project_id === projectId);
  const now = new Date().toISOString();
  const record: MockProjectAttributeRecord = {
    attribute_id: `attr-${Date.now()}`,
    project_id: projectId,
    project_name: project?.project_name ?? projectId,
    attribute_name: payload.attribute_name,
    attribute_type: payload.attribute_type,
    attribute_value: payload.attribute_value,
    status: "ACTIVE",
    created_by: "AI Workbench",
    updated_by: "AI Workbench",
    created_at: now,
    updated_at: now,
  };
  mockAttributeRecords = [record, ...mockAttributeRecords];
  return { ...record };
}

export function mockUpdateProjectAttribute(
  projectId: string,
  attributeId: string,
  payload: {
    attribute_name?: string;
    attribute_type?: string;
    attribute_value?: string;
    status?: "ACTIVE" | "INACTIVE";
  },
): MockProjectAttributeRecord {
  const index = mockAttributeRecords.findIndex(
    (item) => item.project_id === projectId && item.attribute_id === attributeId,
  );
  if (index < 0) {
    throw new Error(`Mock attribute not found: ${attributeId}`);
  }
  const updated: MockProjectAttributeRecord = {
    ...mockAttributeRecords[index],
    ...payload,
    updated_at: new Date().toISOString(),
    updated_by: "AI Workbench",
  };
  mockAttributeRecords = mockAttributeRecords.map((item, i) => (i === index ? updated : item));
  return { ...updated };
}

export function mockDeleteProjectAttribute(projectId: string, attributeId: string): void {
  mockAttributeRecords = mockAttributeRecords.filter(
    (item) => !(item.project_id === projectId && item.attribute_id === attributeId),
  );
}

export function mockImportProjectAttributes(
  projectId: string,
  payload: {
    source_project_id: string;
    attribute_ids: string[];
    overwrite_existing?: boolean;
  },
): MockProjectAttributeRecord[] {
  const target = mockProjectRecords.find((item) => item.project_id === projectId);
  const sourceAttrs = mockAttributeRecords.filter(
    (item) =>
      item.project_id === payload.source_project_id &&
      payload.attribute_ids.includes(item.attribute_id),
  );
  const now = new Date().toISOString();
  const imported = sourceAttrs.map((source) => {
    const existing = mockAttributeRecords.find(
      (item) =>
        item.project_id === projectId &&
        item.attribute_name.toUpperCase() === source.attribute_name.toUpperCase(),
    );
    if (existing && payload.overwrite_existing) {
      const updated = {
        ...existing,
        attribute_type: source.attribute_type,
        attribute_value: source.attribute_value,
        source_project_id: source.project_id,
        source_project_name: source.project_name,
        source_attribute_id: source.attribute_id,
        updated_at: now,
        updated_by: "AI Workbench",
      };
      mockAttributeRecords = mockAttributeRecords.map((item) =>
        item.attribute_id === existing.attribute_id ? updated : item,
      );
      return { ...updated };
    }
    const created: MockProjectAttributeRecord = {
      attribute_id: `attr-imp-${Date.now()}-${source.attribute_id}`,
      project_id: projectId,
      project_name: target?.project_name ?? projectId,
      attribute_name: source.attribute_name,
      attribute_type: source.attribute_type,
      attribute_value: source.attribute_value,
      source_project_id: source.project_id,
      source_project_name: source.project_name,
      source_attribute_id: source.attribute_id,
      status: "ACTIVE",
      created_by: "AI Workbench",
      updated_by: "AI Workbench",
      created_at: now,
      updated_at: now,
    };
    mockAttributeRecords = [created, ...mockAttributeRecords];
    return { ...created };
  });
  return imported;
}

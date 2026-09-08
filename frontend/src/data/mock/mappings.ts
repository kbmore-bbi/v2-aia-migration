export type MappingListStatus = "Complete" | "Partial" | "Draft";

export type AllMappingListItem = {
  id: string;
  index: number;
  name: string;
  qualifiedName: string;
  status: MappingListStatus;
  projectId: string;
  projectName: string;
  aiSummary: string;
  createdBy: {
    initials: string;
    name: string;
  };
  createdAt: string;
  relativeTime: string;
};

export type MockSTTMRecord = {
  sttm_id: string;
  project_id: string;
  sttm_name?: string | null;
  description?: string | null;
  target_table?: string | null;
  current_version: number;
  has_unpublished_draft: boolean;
  status: string;
  semantic_bundle_id?: string | null;
  semantic_bundle_hash?: string | null;
  last_snapshot_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  mapping_count: number;
  mapped_count: number;
  coverage_percent: number;
  metadata?: Record<string, unknown> | null;
  linked_mapping_ids?: string[];
};

export type MockSTTMDetail = {
  project: {
    project_id: string;
    project_name: string;
    description?: string | null;
    status: string;
    sttm_count: number;
    complete_count: number;
    partial_count: number;
    draft_count: number;
    total_mappings: number;
    mapped_count: number;
    coverage_percent: number;
  } | null;
  sttm: MockSTTMRecord;
  latest_snapshot: Record<string, unknown>;
  sources: Record<string, unknown>[];
  mapping_rows: Record<string, unknown>[];
  versions: Record<string, unknown>[];
  agent_artifacts: Record<string, unknown>[];
};

export const MOCK_ALL_MAPPINGS: AllMappingListItem[] = [
  {
    id: "mapping-1",
    index: 1,
    name: "FACT_SALES_UNIFIED",
    qualifiedName: "ENTERPRISE_DWH.PUBLISH.FACT_SALES_UNIFIED",
    status: "Partial",
    projectId: "sales-analytics",
    projectName: "Sales Analytics",
    aiSummary:
      "Maps transactional sales data from the SALES schema Orders and Customers tables into a unified fact with join on CUSTOMER_ID and DATE_FORMAT conversion on date keys.",
    createdBy: { initials: "SW", name: "Shane Watson" },
    createdAt: "14 Apr 2026 - 09:22",
    relativeTime: "49d ago",
  },
  {
    id: "mapping-2",
    index: 2,
    name: "DIM_CUSTOMER_CONFORMED",
    qualifiedName: "ENTERPRISE_DWH.DWH_CUSTOMER.DIM_CUSTOMER_MASTER",
    status: "Complete",
    projectId: "customer-360",
    projectName: "Customer 360",
    aiSummary:
      "Consolidates customer demographic attributes from MDM and profile sources with deduplication on email and phone keys.",
    createdBy: { initials: "PM", name: "Priya Mehta" },
    createdAt: "08 Apr 2026 - 14:05",
    relativeTime: "55d ago",
  },
  {
    id: "mapping-3",
    index: 3,
    name: "DWH.FACT_ORDERS_DAILY",
    qualifiedName: "ENTERPRISE_DWH.DWH_SALES.FACT_ORDERS_DAILY",
    status: "Complete",
    projectId: "sales-analytics",
    projectName: "Sales Analytics",
    aiSummary:
      "Aggregates order line items to daily grain with window functions for running totals and discount adjustments.",
    createdBy: { initials: "AK", name: "Arjun Kapoor" },
    createdAt: "02 Apr 2026 - 11:40",
    relativeTime: "61d ago",
  },
  {
    id: "mapping-4",
    index: 4,
    name: "STG_API_EVENTS_RAW",
    qualifiedName: "SALES_DB.SALES_STAGING.STG_API_EVENTS",
    status: "Draft",
    projectId: "finance-dwh",
    projectName: "Finance DWH",
    aiSummary:
      "Ingests raw JSON event payloads from the external API staging layer with minimal transformation for downstream parsing.",
    createdBy: { initials: "LR", name: "Lena Rodriguez" },
    createdAt: "28 Mar 2026 - 16:18",
    relativeTime: "66d ago",
  },
  {
    id: "mapping-5",
    index: 5,
    name: "FACT_PAYMENTS_RECON",
    qualifiedName: "ENTERPRISE_DWH.DWH_FINANCE.FACT_PAYMENTS",
    status: "Partial",
    projectId: "finance-dwh",
    projectName: "Finance DWH",
    aiSummary:
      "Reconciles payment transactions from FIN_CORE with currency conversion using daily exchange rates.",
    createdBy: { initials: "JT", name: "James Turner" },
    createdAt: "20 Mar 2026 - 10:02",
    relativeTime: "74d ago",
  },
  {
    id: "mapping-6",
    index: 6,
    name: "DIM_PRODUCT_HIERARCHY",
    qualifiedName: "ENTERPRISE_DWH.DWH_SALES.DIM_PRODUCT",
    status: "Complete",
    projectId: "finance-dwh",
    projectName: "Finance DWH",
    aiSummary:
      "Builds product hierarchy levels from reference tables with category rollups and active flag filtering.",
    createdBy: { initials: "PM", name: "Priya Mehta" },
    createdAt: "15 Mar 2026 - 08:55",
    relativeTime: "79d ago",
  },
  {
    id: "mapping-7",
    index: 7,
    name: "CUSTOMER_CONSENT_EVENTS",
    qualifiedName: "CUSTOMER_360.CONSENT.CONSENT_EVENTS",
    status: "Partial",
    projectId: "customer-360",
    projectName: "Customer 360",
    aiSummary:
      "Tracks consent capture and withdrawal events with timezone normalization and channel attribution.",
    createdBy: { initials: "SW", name: "Shane Watson" },
    createdAt: "10 Mar 2026 - 13:30",
    relativeTime: "84d ago",
  },
  {
    id: "mapping-8",
    index: 8,
    name: "INVENTORY_STOCK_SNAPSHOT",
    qualifiedName: "SUPPLY_CHAIN.INVENTORY.STOCK_LEVELS",
    status: "Draft",
    projectId: "product-reporting",
    projectName: "Product Reporting",
    aiSummary:
      "Daily inventory snapshot from warehouse stock levels with SKU enrichment from the product master.",
    createdBy: { initials: "AK", name: "Arjun Kapoor" },
    createdAt: "05 Mar 2026 - 17:44",
    relativeTime: "89d ago",
  },
  {
    id: "mapping-9",
    index: 9,
    name: "DIM_STORE_LOCATION",
    qualifiedName: "ENTERPRISE_DWH.DWH_SALES.DIM_STORE",
    status: "Complete",
    projectId: "sales-analytics",
    projectName: "Sales Analytics",
    aiSummary:
      "Conforms store and region attributes from retail master data with SCD Type 2 effective dating on address changes.",
    createdBy: { initials: "PM", name: "Priya Mehta" },
    createdAt: "01 Mar 2026 - 11:05",
    relativeTime: "93d ago",
  },
  {
    id: "mapping-10",
    index: 10,
    name: "FACT_LEDGER_BALANCES",
    qualifiedName: "ENTERPRISE_DWH.DWH_FINANCE.FACT_LEDGER",
    status: "Partial",
    projectId: "finance-dwh",
    projectName: "Finance DWH",
    aiSummary:
      "Posts daily ledger balances with chart-of-accounts enrichment and FX normalization for multi-currency books.",
    createdBy: { initials: "JT", name: "James Turner" },
    createdAt: "24 Feb 2026 - 15:40",
    relativeTime: "98d ago",
  },
];

function statusToApi(status: MappingListStatus): string {
  if (status === "Complete") return "COMPLETE";
  if (status === "Partial") return "PARTIAL";
  return "DRAFT";
}

function parseDisplayTimestamp(value: string): string {
  const normalized = value.replace(" - ", " · ");
  const match = normalized.match(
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

function coverageForStatus(status: MappingListStatus) {
  if (status === "Complete") {
    return { mappingCount: 12, mappedCount: 12, coveragePercent: 100 };
  }
  if (status === "Partial") {
    return { mappingCount: 10, mappedCount: 6, coveragePercent: 60 };
  }
  return { mappingCount: 8, mappedCount: 0, coveragePercent: 0 };
}

export function buildMockSttmRecords(
  items: AllMappingListItem[] = MOCK_ALL_MAPPINGS,
): MockSTTMRecord[] {
  return items.map((mapping) => {
    const { mappingCount, mappedCount, coveragePercent } = coverageForStatus(mapping.status);
    const createdAt = parseDisplayTimestamp(mapping.createdAt);
    return {
      sttm_id: mapping.id,
      project_id: mapping.projectId,
      sttm_name: mapping.name,
      description: mapping.aiSummary,
      target_table: mapping.qualifiedName,
      current_version: mapping.status === "Draft" ? 0 : 1,
      has_unpublished_draft: mapping.status !== "Complete",
      status: statusToApi(mapping.status),
      created_at: createdAt,
      updated_at: createdAt,
      mapping_count: mappingCount,
      mapped_count: mappedCount,
      coverage_percent: coveragePercent,
      metadata: {
        project_name: mapping.projectName,
        created_by: mapping.createdBy.name,
        source_summary: mapping.aiSummary,
      },
      linked_mapping_ids: [],
    };
  });
}

export function getMockMappingsByProject(projectId: string): AllMappingListItem[] {
  return MOCK_ALL_MAPPINGS.filter((item) => item.projectId === projectId);
}

export function summarizeMockMappingsForProject(projectId: string) {
  const items = getMockMappingsByProject(projectId);
  return {
    totalMappings: items.length,
    completeCount: items.filter((item) => item.status === "Complete").length,
    partialCount: items.filter((item) => item.status === "Partial").length,
    draftCount: items.filter((item) => item.status === "Draft").length,
    coveragePercent:
      items.length === 0
        ? 0
        : Math.round(
            items.reduce((sum, item) => {
              if (item.status === "Complete") return sum + 100;
              if (item.status === "Partial") return sum + 60;
              return sum;
            }, 0) / items.length,
          ),
  };
}

function splitQualifiedName(qualifiedName: string) {
  const parts = qualifiedName.split(".");
  if (parts.length >= 3) {
    return { database: parts[0], schema: parts[1], table: parts.slice(2).join(".") };
  }
  return { database: "ENTERPRISE_DWH", schema: "PUBLISH", table: qualifiedName || "TARGET_TABLE" };
}

export function getMockSttmDetail(sttmId: string): MockSTTMDetail | null {
  const sttm = buildMockSttmRecords().find((record) => record.sttm_id === sttmId);
  if (!sttm) return null;

  const mapping = MOCK_ALL_MAPPINGS.find((item) => item.id === sttmId);
  const projectStats = summarizeMockMappingsForProject(sttm.project_id);
  const target = splitQualifiedName(sttm.target_table || "");
  const snapshotId = `mock-snapshot:${sttmId}`;

  return {
    project: {
      project_id: sttm.project_id,
      project_name: mapping?.projectName || sttm.project_id,
      description: null,
      status: "ACTIVE",
      sttm_count: projectStats.totalMappings,
      complete_count: projectStats.completeCount,
      partial_count: projectStats.partialCount,
      draft_count: projectStats.draftCount,
      total_mappings: projectStats.totalMappings,
      mapped_count: sttm.mapped_count,
      coverage_percent: projectStats.coveragePercent,
    },
    sttm: { ...sttm, last_snapshot_id: snapshotId },
    latest_snapshot: {
      snapshot_id: snapshotId,
      source_tables: [
        { database: "SALES_DB", schema: "SALES_CORE", table: "ORDERS" },
        { database: "SALES_DB", schema: "SALES_CORE", table: "CUSTOMERS" },
      ],
      target_table: {
        database: target.database,
        schema: target.schema,
        table: target.table,
      },
      mapping_name: sttm.sttm_name,
      description: sttm.description,
    },
    sources: [
      { database_name: "SALES_DB", schema_name: "SALES_CORE", table_name: "ORDERS" },
      { database_name: "SALES_DB", schema_name: "SALES_CORE", table_name: "CUSTOMERS" },
    ],
    mapping_rows: [],
    versions: [],
    agent_artifacts: [],
  };
}

export function mockCreateSttmRecord(params: {
  project_id: string;
  sttm_name?: string | null;
  description?: string | null;
  target_table?: string | null;
  metadata?: Record<string, unknown> | null;
}): MockSTTMRecord {
  const now = new Date().toISOString();
  return {
    sttm_id: `mapping-${Date.now()}`,
    project_id: params.project_id,
    sttm_name: params.sttm_name ?? "Untitled Mapping",
    description: params.description ?? "",
    target_table: params.target_table ?? null,
    current_version: 0,
    has_unpublished_draft: true,
    status: "DRAFT",
    created_at: now,
    updated_at: now,
    mapping_count: 0,
    mapped_count: 0,
    coverage_percent: 0,
    metadata: params.metadata ?? {},
    linked_mapping_ids: [],
  };
}

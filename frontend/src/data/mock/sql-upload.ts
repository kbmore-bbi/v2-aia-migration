import type { SqlUploadResult } from "@/features/sttm/mapping/sql-bundle-review-panel";

/** Deterministic SQL/Excel upload review payload for mock mode. */
export function buildMockSqlUploadResult(filename = "mock_mapping.sql"): SqlUploadResult {
  return {
    asset_id: `mock-asset-${Date.now()}`,
    filename,
    learning_job_id: `mock-learning-${Date.now()}`,
    parsed_summary: {
      source_tables: ["SALES_DB.SALES_CORE.ORDERS", "SALES_DB.SALES_CORE.CUSTOMERS"],
      target_table: "ENTERPRISE_DWH.PUBLISH.FACT_SALES_UNIFIED",
      column_mappings: [
        {
          target_column: "SALES_KEY",
          source_column: "ORDER_ID",
          source_table: "ORDERS",
          transformation: null,
        },
        {
          target_column: "CUSTOMER_KEY",
          source_column: "CUSTOMER_ID",
          source_table: "CUSTOMERS",
          transformation: null,
        },
        {
          target_column: "SALE_DATE",
          source_column: "ORDER_DATE",
          source_table: "ORDERS",
          transformation: "DATE_FORMAT",
        },
        {
          target_column: "NET_AMOUNT",
          source_column: "ORDER_AMOUNT",
          source_table: "ORDERS",
          transformation: null,
        },
      ],
      join_patterns: [
        {
          left_table: "ORDERS",
          right_table: "CUSTOMERS",
          join_type: "INNER",
          condition: "ORDERS.CUSTOMER_ID = CUSTOMERS.CUSTOMER_ID",
        },
      ],
      ctes: [],
      variables: {
        DEFAULT_CURRENCY: "'USD'",
        BATCH_SIZE: "1000",
      },
      variable_bindings: [
        {
          name: "DEFAULT_CURRENCY",
          placeholder: "$DEFAULT_CURRENCY",
          resolved_value: "USD",
          inferred_type: "VARCHAR",
          usage_roles: ["projection"],
          reference_count: 2,
          classification: "mapping_value",
          project_value_candidate: true,
        },
        {
          name: "BATCH_SIZE",
          placeholder: "$BATCH_SIZE",
          resolved_value: "1000",
          inferred_type: "INT",
          usage_roles: ["filter"],
          reference_count: 1,
          classification: "mapping_value",
          project_value_candidate: true,
        },
        {
          name: "ENV_DB",
          placeholder: "$ENV_DB",
          resolved_value: "SALES_DB",
          inferred_type: "VARCHAR",
          usage_roles: ["environment"],
          reference_count: 3,
          classification: "environment",
          project_value_candidate: false,
        },
      ],
      parse_warnings: [],
      stats: {
        source_tables: 2,
        column_mappings: 4,
        joins: 1,
      },
    },
    import_preview: {
      target_binding: {
        database: "ENTERPRISE_DWH",
        schema: "PUBLISH",
        table: "FACT_SALES_UNIFIED",
      },
      table_references: [
        {
          database: "SALES_DB",
          schema: "SALES_CORE",
          table: "ORDERS",
          reference_role: "source",
        },
        {
          database: "SALES_DB",
          schema: "SALES_CORE",
          table: "CUSTOMERS",
          reference_role: "source",
        },
        {
          database: "ENTERPRISE_DWH",
          schema: "PUBLISH",
          table: "FACT_SALES_UNIFIED",
          reference_role: "target",
        },
      ],
      coverage: {
        target_columns: 4,
        physical_lineage_resolved: 4,
        ctes: 0,
        project_value_candidates: 2,
      },
      mapping_rows: [
        {
          target_column: "SALES_KEY",
          source_columns: ["SALES_DB.SALES_CORE.ORDERS.ORDER_ID"],
          mapping_mode: "source",
        },
        {
          target_column: "CUSTOMER_KEY",
          source_columns: ["SALES_DB.SALES_CORE.CUSTOMERS.CUSTOMER_ID"],
          mapping_mode: "source",
        },
        {
          target_column: "SALE_DATE",
          source_columns: ["SALES_DB.SALES_CORE.ORDERS.ORDER_DATE"],
          mapping_mode: "source",
        },
        {
          target_column: "NET_AMOUNT",
          source_columns: ["SALES_DB.SALES_CORE.ORDERS.ORDER_AMOUNT"],
          mapping_mode: "source",
        },
      ],
      cte_summary: [],
      knowledge_graph: {
        nodes: [
          { id: "ORDERS", label: "ORDERS", kind: "table" },
          { id: "CUSTOMERS", label: "CUSTOMERS", kind: "table" },
          { id: "FACT_SALES_UNIFIED", label: "FACT_SALES_UNIFIED", kind: "table" },
        ],
        edges: [
          { from: "ORDERS", to: "CUSTOMERS", label: "CUSTOMER_ID" },
          { from: "ORDERS", to: "FACT_SALES_UNIFIED", label: "maps_to" },
        ],
      },
      diagnostics: [],
      project_value_candidates: [
        {
          name: "DEFAULT_CURRENCY",
          placeholder: "$DEFAULT_CURRENCY",
          resolved_value: "USD",
          inferred_type: "VARCHAR",
          usage_roles: ["projection"],
          reference_count: 2,
          classification: "mapping_value",
          project_value_candidate: true,
        },
        {
          name: "BATCH_SIZE",
          placeholder: "$BATCH_SIZE",
          resolved_value: "1000",
          inferred_type: "INT",
          usage_roles: ["filter"],
          reference_count: 1,
          classification: "mapping_value",
          project_value_candidate: true,
        },
      ],
      sql: "SELECT o.ORDER_ID, c.CUSTOMER_ID, o.ORDER_DATE, o.ORDER_AMOUNT FROM ORDERS o JOIN CUSTOMERS c ON o.CUSTOMER_ID = c.CUSTOMER_ID",
    },
    bundle_context: {
      context_hash: "mock-context-hash",
      semantic_bundle_hash: "mock-semantic-hash",
    },
  };
}

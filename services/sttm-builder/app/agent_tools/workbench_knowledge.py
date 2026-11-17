"""Application-owned storage guide; describes routes, never grants data access."""
from __future__ import annotations
import re

# Descriptions reflect the services' storage contracts, not guessed live inventory.
ROUTES = {
 'projects': ('snowflake_projects_table', 'Project identity, lifecycle and metadata; use get_project_context for an ID, list_projects only for discovery.'),
 'mappings': ('snowflake_sttm_table', 'Mapping identity, project, status and saved SQL; get_project_context locates project mappings.'),
 'mapping_rows': ('snowflake_sttm_attributes_table', 'Current target-row definitions including CONDITION JSON; there is no separate active mapping-row table.'),
 'sources': ('snowflake_sttm_sources_table', 'Saved selected sources for a mapping; source business data stays in its own database.'),
 'versions': ('snowflake_sttm_versions_table', 'Saved mapping versions and snapshots; distinguish current drafts from published versions.'),
 'values': ('snowflake_project_attributes_table', 'Project business/Firm Values; use firm_values_inventory, never reuse another firm literal silently.'),
 'semantics': ('snowflake_semantic_native_views_table', 'Pipeline-published native semantic assets including CA_YAML_MODEL; use read_stored_semantic_context then sql_analyst when needed. Never generate or refresh semantics.'),
 'semantic_versions': ('snowflake_semantic_versions_table', 'Versioned curated semantic knowledge; available history is guidance, not proof of a current binding.'),
 'learnings': ('snowflake_semantic_learnings_table', 'Stored semantic learnings; retrieve authorized relevant records through workbench_rag and retrieve_fir_evidence.'),
 'fir': ('snowflake_fir_360_table', 'FIR lineage linking feedback, inference and recommendation; use retrieve_fir_evidence for target-specific evidence.'),
 'fir_events': ('snowflake_fir_events_table', 'Feedback/learning event records; event presence alone is not an accepted mapping recipe.'),
 'recommendations': ('snowflake_fir_agent_recommendations_table', 'Agent-specific recommendations and triggers; preserve provenance and applicability.'),
 'relationships': ('snowflake_relationship_facts_table', 'Stored relationship evidence; verify current bindings and cardinality before applying a new join.'),
 'derived_sources': ('snowflake_derived_sources_table', 'Saved derived-source definitions; preserve CTE output boundaries and population rules.'),
 'sql_assets': ('snowflake_client_sql_assets_table', 'Retained client SQL evidence; distinguish historical expressions from current executable definitions.'),
 'rag': ('snowflake_rag_documents_table', 'Searchable Workbench knowledge documents; use workbench_rag for cited relevant passages.'),
}

def metadata_guide(settings, topic: str = '') -> dict:
    wanted = topic.strip().casefold()
    records = []
    for key, (field, purpose) in ROUTES.items():
        name = str(getattr(settings, field, '') or '')
        if wanted and wanted not in key and wanted not in purpose.casefold() and wanted not in name.casefold():
            continue
        object_name = (settings.resolved_semantic_native_views_table if key == 'semantics'
                       else settings.qualify_metadata_object_name(name)) if name else None
        records.append({'topic': key, 'configured_object': object_name, 'purpose': purpose})
    return {'records': records, 'inventory_verified': False,
            'access': 'Documentation only; use existing caller-authorized services for records. No arbitrary metadata SQL or credentials.',
            'remaining_tables': 'This guide covers documented core stores; do not infer roles for unknown tables.'}

def project_setup_request(prompt: str) -> bool:
    """Conservative gate for an explicit small project action, not a full migration."""
    text = prompt.casefold()
    if not re.search(r'\b(create|add|start|make)\b.{0,35}\bproject\b', text):
        return False
    if re.search(r'\b(explain|how|what|why|could it|plan only|do not create|don.t create)\b', text):
        return False
    # Target-only template shells are setup; actual source/rule generation uses the workflow.
    if re.search(r'\b(delete|archive|publish|deploy|cte|join|transform\w*|automap|auto-map|map|source tables?|implement the plan)\b', text):
        return False
    return not re.search(r'\b(generate|populate|fill)\b.{0,25}\bmappings?\b', text)

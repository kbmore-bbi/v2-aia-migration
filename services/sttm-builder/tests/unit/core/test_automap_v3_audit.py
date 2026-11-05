"""Requirements uncovered by the v3 completion audit."""
from copy import deepcopy
import json
import pytest
from app.core.automap_context_packer import pack_context, ContextBudgetError
from app.core.automap_learning_pack import select_learning_pack
from app.core.automap_candidates import rank_candidates
from app.core.automap_policy import select_positive_evidence
from scripts.benchmark_automap_v3 import score


def pattern(identity, **extra):
    return {'pattern_id': identity, 'project_id': '1', 'support_count': 1,
            'target_contract': {'target_column': 'NAME'},
            'mapping_recipe': {'expression': f'a.{identity}', 'source_dependencies': ['a.ID']}, **extra}


def test_join_signal_changes_equal_semantic_candidates():
    catalog = [{'record_id': name, 'column': 'NAME', 'table_fqn': name, 'description': 'Household label', 'data_type': 'TEXT'}
               for name in ('a', 'b')]
    result = rank_candidates({'target_attribute': 'NAME', 'target_data_type': 'TEXT'}, catalog, connected_relations={'b'})
    assert result[0]['table_fqn'] == 'b'


def test_current_correction_never_competes_with_four_positive_shapes():
    correction = pattern('correction', provenance={'evidence_class': 'explicit_user_correction'})
    records = [pattern(str(index)) for index in range(6)] + [correction]
    pack = select_learning_pack(records, project_id='1', source_columns=['a.ID'])
    assert len(pack) == 5 and pack[0]['pattern_id'] == 'correction'
    wrappers = [{'pattern': item, 'mandatory': item['mandatory']} for item in pack]
    admitted = select_positive_evidence({'canonical_target_mapping_patterns': wrappers}, limit=4)
    assert len(admitted['canonical_target_mapping_patterns']) == 5


def test_quoted_mixed_case_is_not_an_applicable_unquoted_precedent():
    recipe = pattern('quoted')
    recipe['mapping_recipe']['source_dependencies'] = ['a."id"']
    assert not select_learning_pack([recipe], project_id='1', source_columns=['a.ID'])[0]['applicable']
    assert select_learning_pack([recipe], project_id='1', source_columns=['a."id"'])[0]['applicable']


def test_failed_soft_budget_keeps_completed_index_and_sample_trims():
    packet = {'context': {'archived_source_inventory': ['x' * 2000],
                          'description': 'Required meaning ' * 100, 'sample_values': ['x' * 2000]}}
    with pytest.raises(ContextBudgetError) as error:
        pack_context(packet, max_bytes=500)
    result = error.value.packet
    assert result['context_manifest']['trimmed_sections'] == ['archived_source_inventory', 'sample_values']
    assert result['context']['description'] == packet['context']['description']
    assert 'archived_source_inventory' not in result['context']


def test_historical_sql_bodies_are_last_and_current_cte_sql_is_atomic():
    recipe = pattern('prior', derived_dependencies=[{'name': 'old_cte', 'sql_text': 'SELECT ' + 'x' * 10_000}])
    packet = {'context': {'canonical_target_mapping_patterns': [{'pattern': recipe}],
                          'relation_graph': {'nodes': [{'sql_text': 'SELECT ID FROM CURRENT_TABLE'}]}}}
    saved = deepcopy(packet)
    with pytest.raises(ContextBudgetError):
        pack_context(packet, max_bytes=1500)
    packed = pack_context(packet, max_bytes=1500, trim_precedent_sql=True)
    assert packet == saved
    assert packed['context_manifest']['trimmed_sections'][-1] == 'precedent_sql_bodies'
    assert packed['context']['relation_graph'] == packet['context']['relation_graph']
    projected = packed['context']['canonical_target_mapping_patterns'][0]['pattern']
    assert projected['mapping_recipe']['expression'] == recipe['mapping_recipe']['expression']
    assert projected['derived_dependencies'][0]['sql_body_deferred_to_transformation']


def test_benchmark_uses_actual_nested_recipe_packets_and_batch_metrics():
    packet = {'data': {'attributes': [{'target_attribute': 'NAME'}]}, 'context': {
        'citation_ids': ['src:a.ID', 'fir:prior'],
        'table_records': [{'body': {'canonical_target_mapping_patterns': [{'tier': 'T1', 'pattern': pattern('prior')}]}}]}}
    key = {'mappings': {'NAME': {'source_attributes': ['a.ID']}}}
    run = {'mappings': {'NAME': {'source_attributes': ['a.ID'], 'used_learning_ids': ['prior'],
           'decision_basis': {'citations': ['src:a.ID', 'fir:prior']}}}, 'meta': {
        'auto_map_batch_metrics': [{'source_model_call_count': 1}, {'source_model_call_count': 2}],
        'transformation_stages': [{'target_count': 3, 'validated_rules': 2}]}}
    result = score(key, run, [packet])
    assert result['missing_precedent_decisions'] == 1
    assert result['precedent_use_by_tier'] == {'T1': 1}
    assert result['calls_per_batch'] == [1, 2]
    assert result['rule_compile_rate'] == 2 / 3
    assert result['invalid_citations'] == 0


def test_model_packet_has_rank_reasons_and_preserves_canonical_store():
    from tests.unit.core.test_automap_fast_context import fast_payload, plan_for, unpack
    value = fast_payload()
    store, plan = plan_for(value)
    before = deepcopy(vars(store))
    packet = unpack(plan.messages([]))
    candidates = packet['context']['target_candidates']['NAME0']
    assert candidates and all(item['rank_reason'] for item in candidates)
    assert vars(store) == before


def test_registry_sample_cache_only_fills_missing_samples():
    from types import SimpleNamespace
    from app.core.semantic_model import SemanticModelService
    from app.schema.common import TableRef
    service = SemanticModelService.__new__(SemanticModelService)
    service._native_views_table = 'FOCUS_DB_2.STTM_MCP.SEM_NATIVE_VIEWS'
    calls = []
    rows = [{'DB_NAME': 'D', 'SCHEMA_NAME': 'S', 'TABLE_NAME': 'T', 'COLUMN_NAME': name,
             'SAMPLE_VALUES': '["cached"]'} for name in ('ID', 'NAME')]
    def sql(query, params):
        calls.append((query, params))
        return SimpleNamespace(collect=lambda: rows)
    records = [{'database': 'D', 'schema_name': 'S', 'table_name': 'T', 'semantic_model': {'attributes': [
        {'name': 'ID', 'sample_values': ['yaml']}, {'name': 'NAME', 'description': 'Human meaning'}]}}]
    service._merge_column_profile_samples(SimpleNamespace(sql=sql), [TableRef(database='D', schema='S', table='T')], records)
    assert records[0]['semantic_model']['attributes'][0]['sample_values'] == ['yaml']
    assert records[0]['semantic_model']['attributes'][1]['sample_values'] == ['cached']
    assert records[0]['semantic_model']['attributes'][1]['description'] == 'Human meaning'
    assert 'FOCUS_DB_2.STTM_MCP.COLUMN_PROFILE_CACHE' in calls[0][0]
    assert calls[0][1] == ['D', 'S', 'T']


def test_legacy_validated_learning_remains_guidance_even_for_same_project():
    item = pattern('legacy', legacy_guidance=True)
    pack = select_learning_pack([item], project_id='1', source_columns=['a.ID'])
    assert len(pack) == 1 and pack[0]['tier'] == 'T4'
    assert pack[0]['guidance_only'] and not pack[0]['applicable']


def test_fast_job_has_ten_batches_for_37_targets_and_no_batch_over_four():
    from tests.test_automap_fast_job import authored, proxy
    client = proxy()
    req = authored(pending=37)
    req.meta['auto_map_fast_path'] = 'v1'
    pending = req.model_copy(update={'data': req.data.model_copy(update={'attributes': req.data.attributes[-37:]})})
    batches = client._balanced_retrieval_batches(pending)
    assert len(batches) == 10
    assert sum(map(len, batches)) == 37 and max(map(len, batches)) == 4


def test_local_request_spec_uses_manifest_and_does_not_load_tools():
    from types import SimpleNamespace
    from app.core.automap_local_session import local_run_spec
    settings = SimpleNamespace(app_env='local', local_dev_auth_enabled=True,
        resolved_metadata_database='WORKBENCH_DEV', normalized_snowflake_authenticator='programmatic_access_token')
    spec = local_run_spec(settings, 'source_mapping')
    assert spec['models']['orchestration'] == 'claude-haiku-4-5'
    assert spec['tools'] == [] and spec['tool_resources'] == {}
    assert 'selectable_sources' in spec['instructions']['orchestration']
    with pytest.raises(ValueError):
        local_run_spec(settings, 'foreign_stage')


def test_parallel_search_uses_separate_leased_sessions(monkeypatch):
    from contextlib import contextmanager
    from types import SimpleNamespace
    from app.core.automap_search_fallback import discover_fallback
    from app.core.mapping_search import MappingSearchService
    leased, released = [], []
    @contextmanager
    def factory():
        session = object()
        leased.append(session)
        try:
            yield session
        finally:
            released.append(session)
    def discover(self, *, target_columns, **kwargs):
        assert self.session in leased
        target = target_columns[0]
        return {'evidence': [{'knowledge_id': 'shared', 'target_columns': [target]}],
                'source_candidates': {}, 'diagnostics': {'query_count': 1, 'status': 'available'}}
    monkeypatch.setattr(MappingSearchService, 'discover', discover)
    service = SimpleNamespace(_settings=SimpleNamespace(automap_fast_max_in_flight=8),
                              _session=object(), _parallel_session_factory=factory)
    result = discover_fallback(service, target_columns=['A', 'B', 'C'])
    assert len(leased) == len(released) == 3 and len({id(s) for s in leased}) == 3
    assert result['diagnostics']['query_count'] == 3
    assert result['evidence'][0]['target_columns'] == ['A', 'B', 'C']

import copy
import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from app.core.exceptions import SnowflakeQueryError
from app.core.project_service import ProjectService
from app.schema.project import STTMPublishRequest


class Row(dict):
    def as_dict(self):
        return dict(self)


def service_fixture():
    service = ProjectService.__new__(ProjectService)
    statements = []

    def execute(sql, params=None):
        statements.append((sql, params))
        if "SELECT VERSION_ID" in sql:
            rows = [Row(VERSION_ID=7)]
        elif "SET CURRENT_VERSION = ?" in sql:
            rows = [Row(number_of_rows_updated=1)]
        else:
            rows = []
        return SimpleNamespace(collect=lambda: rows)

    service._session = SimpleNamespace(sql=execute)
    service._qualified_name = lambda name: f"DB.S.{name}"
    service._settings = SimpleNamespace(
        autosave_postsave_async_v1=True,
        snowflake_sttm_table="STTMS", snowflake_sttm_versions_table="VERSIONS",
    )
    service.ensure_storage_exists = Mock()
    service._table_columns = Mock(return_value={})
    service._actor_column_values = Mock(return_value={})
    service._list_artifacts = Mock(return_value=[])
    service.get_sttm_record = Mock(return_value=SimpleNamespace(
        sttm_id="42", project_id="p", current_version=1, last_snapshot_id="old",
        semantic_bundle_id=None, semantic_bundle_hash=None,
    ))
    service.autosave_sttm = Mock(return_value=SimpleNamespace(snapshot_id="snap"))
    service._async_jobs = Mock()
    service._async_jobs.enqueue.return_value = ("job", "queued")
    service._run_publish_projections = Mock()
    return service, statements


def request():
    return STTMPublishRequest(request_id="publish-1", workspace_snapshot={
        "raw_mapping_sql": "SELECT 'a  b' AS value", "mapping_rows": [],
    })


def test_version_header_and_learning_intent_share_transaction():
    service, statements = service_fixture()
    service._async_jobs.enqueue.side_effect = lambda **kwargs: (
        statements.append(("OUTBOX", copy.deepcopy(kwargs))) or ("job", "queued")
    )
    result = service.publish_sttm("42", request(), user_id="u")
    sql = [item[0] for item in statements]
    begin, commit = sql.index("BEGIN TRANSACTION"), sql.index("COMMIT")
    assert begin < next(index for index, text in enumerate(sql) if text.startswith("INSERT INTO")) < commit
    assert begin < sql.index("OUTBOX") < commit
    capture = statements[sql.index("OUTBOX")][1]
    assert capture["payload"]["snapshot"]["raw_mapping_sql"] == "SELECT 'a  b' AS value"
    assert capture["payload"]["version_id"] == "7"
    assert result.status == "COMPLETE"
    assert result.learning_status == "queued"
    assert result.learning_job_id == "job"
    service._run_publish_projections.assert_not_called()


def test_publication_captures_all_rows_and_exact_authored_and_compiled_sql():
    service, _ = service_fixture()
    service._insert_existing_columns_bound = Mock()
    authored = "SELECT 'a  b' AS NAME -- retain original spacing\nFROM D.S.A"
    compiled = "INSERT INTO D.S.T SELECT TRIM(a.NAME) FROM D.S.A a"
    snapshot = {
        "raw_mapping_sql": authored,
        "compiled_mapping_sql": compiled,
        "compiled_mapping_script_sql": "SET FirmID = 'historical';\n" + compiled,
        "mapping_rows": [{"id": str(index), "target_column": f"COL_{index}", "status": "MAPPED"}
                         for index in range(137)],
    }
    service.publish_sttm("42", STTMPublishRequest(request_id="all-rows", workspace_snapshot=snapshot), user_id="u")
    fields = service._insert_existing_columns_bound.call_args.args[1]
    capture = json.loads(fields["VERSION_PAYLOAD"][1][0])
    assert fields["RAW_MAPPING_SQL"][1] == [authored]
    assert capture["raw_mapping_sql"] == authored
    assert capture["compiled_mapping_sql"] == compiled
    assert capture["compiled_mapping_script_sql"] == snapshot["compiled_mapping_script_sql"]
    assert len(capture["mapping_rows"]) == 137
    assert service._async_jobs.enqueue.call_args.kwargs["payload"]["snapshot"] == capture


def test_captured_publication_recovers_and_hydrates_exact_mapping_scoped_learning(monkeypatch):
    from app.core.mapping_knowledge_projector import MappingKnowledgeProjector
    from app.core.mapping_search import MappingSearchService
    from app.core import mapping_search

    service, _ = service_fixture()
    snapshot = {"raw_mapping_sql": "SELECT 'a  b' AS NAME", "snapshot_id": "snap",
                "target_table": {"database": "D", "schema": "T", "table": "HOUSEHOLD"},
                "mapping_rows": [{"target_column": "NAME", "constant_value": "a  b", "status": "MAPPED"}]}
    before = copy.deepcopy(snapshot)
    receipt = service.publish_sttm("42", STTMPublishRequest(request_id="recover", workspace_snapshot=snapshot), user_id="u")
    captured = copy.deepcopy(service._async_jobs.enqueue.call_args.kwargs["payload"])
    assert receipt.learning_status == "queued"
    service._run_publish_projections.assert_not_called()

    # The callback is lost. A fresh service receives only the durable payload.
    recovered = ProjectService.__new__(ProjectService)
    recovered._async_jobs = Mock()
    recovered._async_jobs.claim_next.side_effect = [
        {"JOB_ID": receipt.learning_job_id, "LEASE_OWNER": "restart:1", "JOB_TYPE": "sttm_publish_projection",
         "PROJECT_ID": "p", "STTM_ID": "42", "PAYLOAD": captured}, None, None,
    ]
    recorder = Mock()
    canonical = {}
    def record(**kwargs):
        identity = "canonical-published-name"
        canonical[identity] = {"LEARNING_ID": identity, "PROJECT_ID": "p", "STTM_ID": "42", "TRUST_STAGE": "published",
                               "ENTITY_IDS": {"project_id": "p", "sttm_id": "42"},
                               "AGENT_PAYLOAD": kwargs["attributes"], "ATTRIBUTES": kwargs["attributes"]}
        return identity
    recorder.record_learning.side_effect = record
    recovered._knowledge_projector = MappingKnowledgeProjector(recorder)
    recovered._record_fir = Mock()
    recovered._record_agent_learnings = Mock(return_value=0)
    recovered._record_target_mapping_patterns = Mock()
    recovered._record_learned_relationships = Mock()
    recovered._memory = Mock()
    assert recovered.process_postsave_jobs(worker_id="restart", project_id="p", job_types=("sttm_publish_projection",)) == 1
    assert recovered.process_postsave_jobs(worker_id="restart", project_id="p", job_types=("sttm_publish_projection",)) == 0
    evidence = canonical["canonical-published-name"]["AGENT_PAYLOAD"]["learning_evidence"]
    assert evidence["version_id"] == receipt.version_id
    assert evidence["snapshot_id"] == receipt.snapshot_id
    recovered._async_jobs.mark_complete.assert_called_once_with(receipt.learning_job_id, worker_id="restart:1")

    # External Search is simulated, but canonical hydration and eligibility use
    # the actual reader. This does not assert real indexing/enrichment occurred.
    monkeypatch.setattr(mapping_search, "search_service", lambda session, service, **kwargs:
        [{"KNOWLEDGE_ID": "canonical-published-name", "KNOWLEDGE_TYPE": "agent_learning"}]
        if service.endswith("CSS_FIR_KNOWLEDGE") else [])
    session = Mock()
    persisted_receipt = Row(EVENT_ID=evidence["event_id"], EVENT_TYPE="sttm.published", EVENT_PAYLOAD={},
                            SNAPSHOT_ID=receipt.snapshot_id, PROJECT_ID="p", STTM_ID="42",
                            SNAPSHOT_PAYLOAD=captured["snapshot"], VERSION_ID=receipt.version_id)
    session.sql.side_effect = lambda sql, params=None: SimpleNamespace(collect=lambda:
        [persisted_receipt] if "SELECT e.EVENT_ID" in sql else [Row(canonical["canonical-published-name"])])
    settings = SimpleNamespace(automap_recipe_search_service="", automap_column_search_service="",
                               qualify_metadata_object_name=lambda name: f"DB.S.{name}")
    result = MappingSearchService(session, settings).discover(project_id="p", sttm_id="42",
        target_table="D.T.HOUSEHOLD", target_columns=["NAME"], source_tables=[])
    assert result["diagnostics"]["hydrated_ids"] == ["canonical-published-name"]
    assert result["evidence"]
    second = MappingSearchService(session, settings).discover(project_id="p", sttm_id="second",
        target_table="D.T.HOUSEHOLD", target_columns=["NAME"], source_tables=[])
    assert second["evidence"] == []  # Mapping-scoped learnings are not shared recipes.
    assert snapshot == before


def test_publish_callback_loss_recovers_shared_recipe_for_second_mapping(monkeypatch):
    from app.core.config import Settings
    from app.core.target_mapping_patterns import TargetMappingPatternService
    from app.core.mapping_search import MappingSearchService
    from app.core import mapping_search

    service, _ = service_fixture()
    snapshot = {"snapshot_id": "snap", "raw_mapping_sql": "SELECT TRIM(a.NAME) FROM D.S.A a",
        "target_table": {"database": "D", "schema": "S", "table": "T"},
        "source_tables": [{"database": "D", "schema": "S", "table": "A"}],
        "relation_graph": {"nodes": [{"alias": "a", "table": {"database": "D", "schema": "S", "table": "A"},
            "grain": "One customer", "output_columns": [{"name": "NAME", "data_type": "TEXT"}]}]},
        "mapping_rows": [{"target_column": "NAME", "status": "MAPPED", "source_columns": ["D.S.A.NAME"],
                          "target_type": "VARCHAR", "expression": "TRIM(a.NAME)"}]}
    before = copy.deepcopy(snapshot)
    receipt = service.publish_sttm("42", STTMPublishRequest(request_id="share-recipe", workspace_snapshot=snapshot), user_id="u")
    payload = copy.deepcopy(service._async_jobs.enqueue.call_args.kwargs["payload"])
    patterns = []
    monkeypatch.setattr(TargetMappingPatternService, "upsert_patterns", lambda _, items: patterns.extend(items) or len(items))
    jobs = []
    monkeypatch.setattr(TargetMappingPatternService, "create_learning_job", lambda _, **kwargs: jobs.append(kwargs))
    recovered = ProjectService.__new__(ProjectService)
    recovered._settings = Settings(FIR_TARGET_MAPPING_PATTERNS_V2=True, FIR_DURABLE_JOBS_V2=True)
    recovered._session = Mock()
    recovered._async_jobs = Mock()
    recovered._async_jobs.claim_next.side_effect = [{"JOB_ID": receipt.learning_job_id, "LEASE_OWNER": "restart:1",
        "JOB_TYPE": "sttm_publish_projection", "PROJECT_ID": "p", "STTM_ID": "42", "PAYLOAD": payload}, None]
    recovered._record_fir = Mock()
    recovered._record_agent_learnings = Mock(return_value=0)
    recovered._knowledge_projector = Mock()
    recovered._knowledge_projector.project.return_value = 0
    recovered._record_learned_relationships = Mock()
    recovered._memory = Mock()
    assert recovered.process_postsave_jobs(worker_id="restart") == 1
    assert len(patterns) == len(jobs) == 1
    pattern = patterns[0]
    assert pattern.provenance["publication_version_id"] == receipt.version_id
    assert jobs[0]["patterns"][0].pattern_id == pattern.pattern_id
    # Exercise real embedded enrichment stages; external SQL is a deterministic
    # fake that supplies inventory and DML results, never a live connection.
    from pathlib import Path
    queue_path = Path(__file__).resolve().parents[5] / "infra/snowflake/fir_system/procedures/sp-fir-process-learning-queue.sql"
    handler = {}
    exec(compile(queue_path.read_text(encoding="utf-8").split("$$", 2)[1], str(queue_path), "exec"), handler)
    stages = []
    class QueueSession:
        def sql(self, sql, params=None):
            stages.append(sql)
            if "SELECT WORK_ITEM_ID, ATTEMPT_COUNT" in sql:
                rows = [{"WORK_ITEM_ID": "agent", "ATTEMPT_COUNT": 0}]
            elif "AS ESCALATION_COUNT" in sql:
                rows = [{"PATTERN_COUNT": 1, "ESCALATION_COUNT": 0}]
            elif "SELECT DISCOVERED_PATTERN_COUNT" in sql:
                rows = [{"DISCOVERED_PATTERN_COUNT": 1}]
            elif "AS TOTAL_ITEMS" in sql:
                rows = [{"DISCOVERED": 1, "COMPLETED": 1, "FAILED": 0, "REMAINING": 0, "DEAD_LETTER": 0, "TOTAL_ITEMS": 6}]
            elif "SELECT COUNT(*) AS CNT" in sql:
                rows = [{"CNT": 1}]
            else:
                rows = [{"number_of_rows_updated": 1}]
            return SimpleNamespace(collect=lambda: rows)
    queue_session = QueueSession()
    handler["_complete_deterministic_enrichment"](queue_session, "job", 10)
    handler["_complete_conflict_stage"](queue_session, "job")
    assert handler["_run_agent"](queue_session, "job", jobs[0]["asset_id"]) == "routine_enrichment_complete"
    handler["_complete_post_agent_stages"](queue_session, "job")
    assert handler["_refresh_job"](queue_session, "job", 1)["status"] == "completed"
    assert any("search_visibility_verified" in sql for sql in stages)
    canonical = Row(PATTERN_ID=pattern.pattern_id, TARGET_COLUMN="NAME", TARGET_TABLE="D.S.T", SCOPE=pattern.scope,
        PROJECT_ID="p", STTM_ID="42", VALIDATION_STATUS="published", CONFIDENCE=.97,
        PATTERN_PAYLOAD=pattern.model_dump(mode="json"))
    session = Mock()
    session.sql.return_value.collect.return_value = [canonical]
    monkeypatch.setattr(mapping_search, "search_service", lambda session, service, **kwargs:
        [{"PATTERN_ID": pattern.pattern_id}] if service.endswith("RECIPES") else [])
    settings = Settings(AUTOMAP_RECIPE_SEARCH_SERVICE="RECIPES")
    discovery = MappingSearchService(session, settings).discover(project_id="other-project", sttm_id="second",
        target_table="D.S.T", target_columns=["NAME"], source_tables=["D.S.A"])
    assert discovery["diagnostics"]["hydrated_ids"] == [pattern.pattern_id]
    candidate = TargetMappingPatternService(session, settings).retrieve_candidates(
        target_table="D.S.T", target_columns=["NAME"], source_tables=["D.S.A"], source_columns=["D.S.A.NAME"],
        source_column_profiles=[{"physical_name": "D.S.A.NAME", "type": "TEXT", "grain": "One customer"}],
        project_id="other-project", workspace_context_id="second", discovered_only=True,
        additional_pattern_ids=[pattern.pattern_id])[0]
    assert candidate.decision == "accept_exact_precedent"
    assert candidate.pattern.provenance["publication_version_id"] == receipt.version_id
    assert snapshot == before


def test_outbox_failure_rolls_back_publication():
    service, statements = service_fixture()
    service._async_jobs.enqueue.side_effect = RuntimeError("queue unavailable")
    with pytest.raises(RuntimeError, match="queue unavailable"):
        service.publish_sttm("42", request(), user_id="u")
    assert statements[-1][0] == "ROLLBACK"
    assert "COMMIT" not in [sql for sql, _ in statements]


def test_concurrent_draft_or_version_change_does_not_insert_version():
    service, statements = service_fixture()
    original = service._session.sql

    def execute(sql, params=None):
        if "SET CURRENT_VERSION = ?" in sql:
            return SimpleNamespace(collect=lambda: [Row(number_of_rows_updated=0)])
        return original(sql, params)

    service._session.sql = execute
    with pytest.raises(SnowflakeQueryError, match="changed during publication"):
        service.publish_sttm("42", request(), user_id="u")
    assert not any(sql.startswith("INSERT INTO") for sql, _ in statements)
    service._async_jobs.enqueue.assert_not_called()
    assert statements[-1][0] == "ROLLBACK"


def test_retry_returns_durable_version_without_autosave_or_projection():
    service, _ = service_fixture()
    published = service.publish_sttm("42", request(), user_id="u")
    version = service._async_jobs.enqueue.call_args.kwargs["payload"]["snapshot"]
    service.autosave_sttm.reset_mock()
    service._session.sql = lambda *args, **kwargs: SimpleNamespace(collect=lambda: [Row(
        VERSION_ID=7, VERSION_NUMBER=2, SNAPSHOT_ID="snap", VERSION_PAYLOAD=json.dumps(version),
    )])
    service._async_jobs.for_snapshot.return_value = {"JOB_ID": "job", "STATUS": "completed"}
    retried = service.publish_sttm("42", request(), user_id="u")
    assert retried.version_id == published.version_id
    assert retried.learning_status == "completed"
    service.autosave_sttm.assert_not_called()


def test_publish_projection_uses_immutable_capture_not_later_draft():
    service = ProjectService.__new__(ProjectService)
    service._record_fir = Mock()
    service._record_agent_learnings = Mock(return_value=1)
    service._knowledge_projector = Mock()
    service._knowledge_projector.project.return_value = 2
    service._record_target_mapping_patterns = Mock()
    service._record_learned_relationships = Mock()
    service._memory = Mock()
    service._latest_snapshot = Mock(side_effect=AssertionError("must not read draft"))
    service._list_artifacts = Mock(side_effect=AssertionError("must not read mutable artifacts"))
    snapshot = {"snapshot_id": "immutable", "mapping_rows": [{"used_recommendation_ids": ["rec"]}]}
    assert service._run_publish_projections(project_id="p", sttm_id="42", projection_payload={
        "snapshot": snapshot, "version_id": "7", "version_number": 2, "user_id": "u",
    }) == (3, 1)
    assert service._record_agent_learnings.call_args.kwargs["snapshot"] == snapshot
    assert service._record_agent_learnings.call_args.kwargs["strict"] is True
    assert service._memory.record_fir_recommendation_outcome.call_args.kwargs["request_id"] == "publish:42:7"


def test_publication_provenance_pages_only_captured_artifacts_without_global_cap():
    service, _ = service_fixture()
    service._settings.snowflake_agent_artifacts_table = "ARTIFACTS"
    calls = []
    def execute(sql, params=None):
        calls.append((sql, params))
        return SimpleNamespace(collect=lambda: [Row(ARTIFACT_ID=value, PAYLOAD={},
            USED_RECOMMENDATION_IDS=json.dumps([f"rec-{value}"])) for value in params[:-2]])
    service._session.sql = execute
    snapshot = {"mapping_rows": [{"agent_artifact_id": f"a-{index}"} for index in range(205)]}
    artifacts, recommendations = service._publication_provenance("42", snapshot)
    assert len(artifacts) == len(recommendations) == 205
    assert [len(params) - 2 for _, params in calls] == [100, 100, 5]
    assert all(params[-2:] == ["42", "42"] for _, params in calls)
    service._list_artifacts.assert_not_called()


def test_publication_cannot_silently_lose_missing_referenced_evidence():
    service, _ = service_fixture()
    service._settings.snowflake_agent_artifacts_table = "ARTIFACTS"
    with pytest.raises(SnowflakeQueryError, match="evidence is not yet available"):
        service._publication_provenance("42", {"mapping_rows": [{"agent_artifact_id": "missing"}]})
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from app.core.learning_evidence import (
    correction_scope_hash, manual_mapping_decisions, mapping_decision, repeats_rejected_decision,
)
from app.core.learning_retrieval import LearningRetrievalService
from app.core.project_service import ProjectService
from app.schema.project import STTMAutosaveRequest


def snapshots():
    before = {"snapshot_id": "old", "target_table": "D.S.T", "source_tables": ["D.S.A"],
              "mapping_rows": [{"target_column": "NAME", "source_columns": ["a.NAME"],
                                "expression": "a.NAME", "status": "MAPPED", "manually_saved": False}]}
    after = deepcopy(before)
    after["snapshot_id"] = "new"
    after["mapping_rows"][0].update(expression="TRIM(a.NAME)", manually_saved=True)
    return before, after


def decisions(before, after):
    return manual_mapping_decisions(after, before, project_id="p", sttm_id="m", actor_id="actor")


def test_manual_save_receipt_is_row_bound_deterministic_and_not_sql_validation():
    before, after = snapshots()
    first = decisions(before, after)
    assert first == decisions(before, after)
    assert first[0]["receipt"]["stage"] == "corrected"
    assert first[0]["receipt"]["snapshot_id"] == "new"
    assert first[0]["before"]["expression"] == "a.NAME"
    assert first[0]["after"]["expression"] == "TRIM(a.NAME)"
    assert "validation_receipt_id" not in first[0]["receipt"]
    assert decisions(after, after) == []
    assert before["mapping_rows"][0]["expression"] == "a.NAME"


@pytest.mark.parametrize("mutation", ["unsaved", "no_actor", "no_snapshot", "confidence_only"])
def test_non_decisions_never_promote(mutation):
    before, after = snapshots()
    actor = "actor"
    if mutation == "unsaved":
        after["mapping_rows"][0]["manually_saved"] = False
    elif mutation == "no_actor":
        actor = None
    elif mutation == "no_snapshot":
        after.pop("snapshot_id")
    else:
        after = deepcopy(before)
        after["mapping_rows"][0]["confidence"] = 1
    assert not manual_mapping_decisions(after, before, project_id="p", sttm_id="m", actor_id=actor)


def test_new_source_population_does_not_reject_old_scope():
    before, after = snapshots()
    after["filters"] = {"filter_sql": "a.IS_CURRENT = TRUE"}
    assert decisions(before, after)[0]["receipt"]["stage"] == "accepted"
    assert decisions(before, after)[0]["before"] is None


def test_rule_only_correction_does_not_ban_unchanged_sources():
    before, after = snapshots()
    decision = decisions(before, after)[0]
    correction = {"incorrect_decision": decision["before"], "correct_decision": decision["after"],
                  "scope_hash": decision["scope_hash"]}
    assert repeats_rejected_decision(correction, {"source_attributes": ["a.NAME"], "preprocessing_rule": "a.NAME"}, after)
    assert not repeats_rejected_decision(correction, {"source_attributes": ["a.NAME"], "preprocessing_rule": "TRIM(a.NAME)"}, after)
    assert not repeats_rejected_decision(correction, before["mapping_rows"][0], {**after, "filters": {"where": "a.FLAG=1"}})
    assert not repeats_rejected_decision({"incorrect_source": ["a.NAME"], "correct_source": ["a.NAME"]},
                                         {"source_attributes": ["a.NAME"]}, after)
    assert repeats_rejected_decision({"incorrect_source": ["a.BAD"], "correct_source": ["a.NAME"]},
                                     {"source_attributes": ["a.BAD"]}, after)


def test_postsave_event_and_learning_share_authoritative_receipt_and_changed_target():
    before, after = snapshots()
    unrelated = {"target_column": "ID", "source_columns": ["a.ID"], "status": "MAPPED", "manually_saved": True}
    before["mapping_rows"].append(unrelated)
    after["mapping_rows"].append(deepcopy(unrelated))
    after["relationships"] = before["relationships"] = [{"left_table": "a", "right_table": "b"}]
    service = ProjectService.__new__(ProjectService)
    service._record_agent_artifacts = Mock(return_value=0)
    service._record_fir = Mock()
    service._knowledge_projector = Mock()
    service._agent_learning = Mock()
    service._record_target_mapping_patterns = Mock()
    service._memory = Mock()
    service._build_fir_features = Mock(return_value={})
    service._run_postsave_projections(project_id="p", sttm_id="m", projection_payload={
        "request": STTMAutosaveRequest(workspace_snapshot={}).model_dump(),
        "snapshot": after, "previous_snapshot": before, "user_id": "actor",
    })
    event = service._record_fir.call_args.kwargs
    learning = service._agent_learning.record_learning.call_args.kwargs
    assert event["event_type"] == "mapping.corrected"
    from app.core.learning_evidence import durable_event_id
    assert durable_event_id(event["event_type"], event["request_id"]) == learning["attributes"]["learning_evidence"]["event_id"]
    assert learning["attributes"]["incorrect_decision"]["expression"] == "a.NAME"
    for call in service._knowledge_projector.project.call_args_list:
        assert call.kwargs["rows_only"]
        assert [row["target_column"] for row in call.kwargs["snapshot"]["mapping_rows"]] == ["NAME"]


def test_fir_failure_prevents_trusted_projection():
    before, after = snapshots()
    service = ProjectService.__new__(ProjectService)
    service._record_agent_artifacts = Mock(return_value=0)
    service._record_fir = Mock(side_effect=RuntimeError("event not durable"))
    service._knowledge_projector = Mock()
    with pytest.raises(RuntimeError, match="event not durable"):
        service._run_postsave_projections(project_id="p", sttm_id="m", projection_payload={
            "request": STTMAutosaveRequest(workspace_snapshot={}).model_dump(),
            "snapshot": after, "previous_snapshot": before, "user_id": "actor",
        })
    service._knowledge_projector.project.assert_not_called()


def test_saved_negative_reader_is_scoped_receipt_checked_and_honors_reversal(monkeypatch):
    monkeypatch.setattr("app.core.learning_receipts.verify_receipts", lambda *args: {"foreign", "reverse", "original"})
    before, after = snapshots()
    first = decisions(before, after)[0]
    reversed_snapshot = deepcopy(before)
    reversed_snapshot["snapshot_id"] = "reversed"
    reversed_snapshot["mapping_rows"][0]["manually_saved"] = True
    reverse = decisions(after, reversed_snapshot)[0]
    def row(identifier, decision, owner=None):
        return SimpleNamespace(as_dict=lambda: {
            "LEARNING_ID": identifier, "ENTITY_IDS": owner or {"project_id": "p", "sttm_id": "m"},
            "ATTRIBUTES": {"target_column": "NAME", "scope_hash": decision["scope_hash"],
                           "learning_evidence": decision["receipt"], "incorrect_decision": decision["before"],
                           "correct_decision": decision["after"]},
        })
    service = LearningRetrievalService.__new__(LearningRetrievalService)
    service._settings = SimpleNamespace(qualify_table_name=lambda name: f"D.S.{name}")
    service._session = Mock()
    service._session.sql.return_value.collect.return_value = [
        row("foreign", reverse, {"project_id": "other", "sttm_id": "m"}),
        row("reverse", reverse), row("original", first),
    ]
    records = service._get_saved_corrections("p", "m", ["NAME"])
    assert [record.correction_id for record in records] == ["reverse"]
    assert service._session.sql.call_args.kwargs["params"] == ["p", "m", "NAME"]
    assert "LIMIT" not in service._session.sql.call_args.args[0]
    assert repeats_rejected_decision(records[0].model_dump(), after["mapping_rows"][0], after)
    assert not repeats_rejected_decision(records[0].model_dump(), before["mapping_rows"][0], after)


def test_correction_enforcement_runs_on_actual_automap_context():
    from app.core.automap_retrieval import AutoMapContext
    from tests.unit.core.test_automap_retrieval import payload
    value = payload(description_size=0)
    workspace = {"target_table": "D.S.T", "source_tables": ["D.S.A"]}
    value["context"]["workspace_context"] = workspace
    value["context"]["learning_context"]["correction_history"] = [{
        "correction_id": "rule-only", "target_column": "NAME0", "scope_hash": correction_scope_hash(workspace),
        "incorrect_decision": mapping_decision({"source_columns": ["a.X47"], "expression": "a.X47"}),
        "correct_decision": mapping_decision({"source_columns": ["a.X47"], "expression": "TRIM(a.X47)"}),
    }]
    store = AutoMapContext(value)
    bad = store.missing_reads("NAME0", {"source_attributes": ["a.X47"], "preprocessing_rule": "a.X47"})
    good = store.missing_reads("NAME0", {"source_attributes": ["a.X47"], "preprocessing_rule": "TRIM(a.X47)"})
    assert "rejected corrected source:rule-only" in bad
    assert "rejected corrected source:rule-only" not in good
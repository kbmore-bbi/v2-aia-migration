"""Opt-in native UAT diagnostic; default dry run imports no application clients.

Archive mode retains two diagnostic rows. Fast mode archives its request/response
and uses the four-slot pool and one agent run (plus its thread-create POST).
No target writes, sampling, Search, agent changes, retries, resets or cleanup SQL.
Expired running jobs need an operator; expiry is not proof of completion. Review
before --execute. Authentication and shutdown are outside the 180-second budget.
"""
from __future__ import annotations

import argparse
from collections import Counter
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import sys
from threading import Event
import time
from types import SimpleNamespace
from uuid import uuid4
import warnings

CONNECTION = "mhsuejt-ffp_hdp_snow_account_prod"
NAMESPACE = "MHSUEJT.FFP_HDP_SNOW_ACCOUNT_PROD"
DATABASE = "FFP_HDP_DLAB_MIG_WORKBENCH_DB_UAT"
ROLE = "FFP_HDP_DLAB_MIG_WORKBENCH_DB_DEPLOY_ROLE_UAT"
WAREHOUSE = "FFP_HDP_DLAB_MIG_WORKBENCH_DB_XS_WH_UAT"
METADATA = DATABASE + ".SCH_STTM_METADATA"
HOST = "mhsuejt-ffp-hdp-snow-account-prod.snowflakecomputing.com"
EPOCH = "9078a6fb-0c1e-45b3-9b34-ab0c8a97bf0a"
ARCHIVE = METADATA + ".TBL_AUTOMAP_CONTEXT_ARCHIVE_UAT"
PERMITS = METADATA + ".TBL_AUTOMAP_CALL_ADMISSION_UAT"
JOBS = METADATA + ".TBL_AUTO_MAP_JOBS"
AGENT = METADATA + ".AGT_SOURCE_MAPPING"
SOURCE = "FFP_HDP_CRM_MIG_DB_UAT.SCH_OPS.COUNTRY_CODES"
TARGET = DATABASE + ".TARGET_TABLES.HOUSEHOLD"


class ProbeSafetyError(RuntimeError):
    """Never print dependency exceptions, credentials, SQL binds or raw bodies."""


class ExpectedRollback(BaseException):
    """Distinct control signal, not a storage/transport exception counted as proof."""


def require(condition):
    if not condition:
        raise ProbeSafetyError()


def encoded(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def query(session, sql, params=None):
    return [row.as_dict() if hasattr(row, "as_dict") else dict(row) for row in
            session.sql(sql, params=params, _emit_ast=False).collect(_emit_ast=False,
                statement_params={"STATEMENT_TIMEOUT_IN_SECONDS": "5", "LOCK_TIMEOUT": "1"})]


class CheckedSession:
    """Guard every SQL entry, including runtime BEGIN/COMMIT/ROLLBACK; count only."""

    def __init__(self, session, fast, counts):
        self.session, self.fast, self.counts = session, fast, counts

    def sql(self, sql, params=None, **kwargs):
        normalized = " ".join(sql.upper().split())
        require(not any(token in sql for token in (';', '"', '`', '--', '/*', '*/')))
        tables = re.findall(r"\b(?:FROM|INTO|UPDATE) ([A-Z0-9_$.]+)", normalized)
        allowed = normalized in {"BEGIN TRANSACTION", "COMMIT", "ROLLBACK"}
        allowed |= normalized.startswith("SELECT CURRENT_") and not tables
        allowed |= normalized in {"DESCRIBE TABLE " + name for name in (SOURCE, TARGET)}
        allowed |= normalized == "DESCRIBE AGENT " + AGENT and self.fast
        allowed |= (normalized.startswith(("SELECT CONTENT_HASH,", "SELECT COUNT(*) AS ", "SELECT SLOT_ID,",
                                           "SELECT COALESCE(COUNT_IF("))
                    and len(tables) == 1 and tables[0] in {ARCHIVE, PERMITS, JOBS})
        allowed |= (normalized.startswith("INSERT INTO " + ARCHIVE + " ")
                    and tables in ([ARCHIVE], [ARCHIVE, "TABLE"]))
        allowed |= (self.fast and normalized.startswith("UPDATE " + PERMITS + " SET ")
                    and "WHERE ACCOUNT_NAMESPACE = ? AND POOL_EPOCH = ? AND SLOT_ID = ?" in normalized
                    and "FENCE = ?" in normalized and "OWNER_TOKEN" in normalized)
        require(allowed)
        self.counts[normalized.split()[0]] += 1
        return self.session.sql(sql, params=params, **kwargs)


def validate_identity(session, expected=None):
    from app.core.automap_runtime import _session_identity
    caller = _session_identity(session)
    require(caller.account_namespace == NAMESPACE and caller.role == ROLE)
    require(expected is None or caller == expected)
    row, = query(session, "SELECT CURRENT_WAREHOUSE() AS WH, CURRENT_DATABASE() AS DB")
    require(row == {"WH": WAREHOUSE, "DB": DATABASE})
    return caller


def _CheckedSessionFactory(pool, caller, request_session):
    from app.core.automap_runtime import _checked_sessions

    @contextmanager
    def provider():
        deliberate = None
        with pool.lease() as session:
            try:
                validate_identity(session, caller)
                yield session
            except ExpectedRollback as exc:
                # Only our deliberate rollback avoids poisoning SessionPool.
                # Storage errors still poison it and cannot be treated as proof.
                deliberate = exc
        if deliberate is not None:
            raise deliberate

    return _checked_sessions(provider, caller, (request_session,))


def settings_for_probe():
    from app.core.config import Settings

    class ProbeSettings(Settings):
        @classmethod
        def settings_customise_sources(cls, settings_cls, init_settings, **unused):
            return (init_settings,)

    return ProbeSettings(_env_file=None, AUTH_MODE="native", SNOWFLAKE_ACCOUNT=NAMESPACE.replace(".", "-"),
        SNOWFLAKE_HOST=HOST, SNOWFLAKE_REST_HOST=HOST, SNOWFLAKE_DATABASE=DATABASE,
        SNOWFLAKE_SCHEMA="SCH_STTM_METADATA", SNOWFLAKE_ROLE=ROLE, SNOWFLAKE_WAREHOUSE=WAREHOUSE,
        SNOWFLAKE_SOURCE_MAPPING_AGENT=AGENT, FIR_TARGET_MAPPING_PATTERNS_V2=False,
        AUTOMAP_FAST_PATH_V1=True, AUTOMAP_FAST_PROJECT_IDS="501", AUTOMAP_CONTEXT_RETRIEVAL_V1=True,
        AUTOMAP_PARALLEL_CONTEXT_V1=True, AUTOMAP_PARALLEL_TEST_AGENT=METADATA + ".AGT_AUTOMAP_SCAN_DEV_TEST",
        AUTOMAP_PARALLEL_PERMIT_TABLE_FQN=PERMITS, AUTOMAP_PARALLEL_ARCHIVE_TABLE_FQN=ARCHIVE,
        AUTOMAP_PARALLEL_ACCOUNT_NAMESPACE=NAMESPACE, AUTOMAP_PARALLEL_POOL_EPOCH=EPOCH,
        AUTOMAP_PARALLEL_POOL_CAPACITY=4, AUTOMAP_PARALLEL_MAX_WORKERS=1, AUTOMAP_PARALLEL_MAX_CALLS=1,
        AUTOMAP_PARALLEL_MAX_REDUCTION_ROUNDS=0, SNOWFLAKE_AGENT_RETRY_ATTEMPTS=1,
        AUTOMAP_CONTEXT_TARGET_SECONDS=180, AUTOMAP_CONTEXT_MAX_ROUNDS=1,
        AGENT_OUTBOUND_MESSAGE_MAX_CHARS=120_000, AGENT_OUTBOUND_MESSAGE_MAX_BYTES=120_000)


def archive_probe(factory, caller, deadline):
    from app.core.automap_runtime import SnowflakeReductionArchive
    from app.core.automap_shards import SnapshotScope
    scope = SnapshotScope(caller.native_user, str(uuid4()))

    def cold():
        return SnowflakeReductionArchive(session_factory=factory, table=ARCHIVE,
            caller=caller, scope=scope, deadline=deadline, max_blob_bytes=2048)

    def blobs(label):
        texts = [encoded({"scope": {"owner_id": scope.owner_id, "snapshot_id": scope.snapshot_id},
            "value": {"diagnostic": label, "index": index, "text": "quote'\" slash\\ Unicode \u00e9\u754c"}})
            for index in range(2)]
        require(sum(len(text.encode("utf-8")) for text in texts) <= 2048)
        return {digest(text): text for text in texts}

    def count(refs):
        with factory() as session:
            row, = query(session, f"SELECT COUNT(*) AS N FROM {ARCHIVE} WHERE OWNER_ID = ? "
                "AND ACCESS_SCOPE = ? AND SNAPSHOT_ID = ? AND CONTENT_HASH IN (?, ?)",
                [caller.native_user, caller.access_scope, scope.snapshot_id, *refs])
        return row["N"]

    archive, items = cold(), blobs("persist")
    archive.put_many(items)
    archive.put_many(items)
    require(cold().get_many(tuple(items)) == items and count(items) == 2)
    rolled_back = blobs("rollback")
    try:
        with archive.checkpoint() as checkpoint:
            checkpoint.put_many(rolled_back)
            require(checkpoint.get_many(tuple(rolled_back)) == rolled_back)
            raise ExpectedRollback()
    except ExpectedRollback:
        pass
    else:
        raise ProbeSafetyError()
    require(count(rolled_back) == 0 and count(items) == 2)
    return {"persisted_rows": 2, "rollback_rows": 0, "cold_roundtrip": True}


def permit_snapshot(session):
    rows = query(session, f"SELECT SLOT_ID, ACCOUNT_NAMESPACE, POOL_EPOCH, STATE, "
        f"OWNER_TOKEN IS NULL AS OWNER_NULL, FENCE FROM {PERMITS} ORDER BY SLOT_ID LIMIT 5")
    require(len(rows) == 4 and [row["SLOT_ID"] for row in rows] == [1, 2, 3, 4])
    require(all(row["ACCOUNT_NAMESPACE"] == NAMESPACE and row["POOL_EPOCH"] == EPOCH
        and row["STATE"] in {"FREE", "HELD", "QUARANTINED"} and type(row["FENCE"]) is int
        and row["FENCE"] >= 0 and row["OWNER_NULL"] is (row["STATE"] == "FREE") for row in rows))
    return dict(Counter(row["STATE"] for row in rows))


def job_snapshot(session):
    row, = query(session, "SELECT COALESCE(COUNT_IF(LEASE_EXPIRES_AT > CURRENT_TIMESTAMP() "
        "OR UPDATED_AT >= DATEADD('minute', -5, CURRENT_TIMESTAMP())), 0) AS BLOCKING, "
        "COALESCE(COUNT_IF(STATUS = 'running' AND LEASE_EXPIRES_AT <= CURRENT_TIMESTAMP() "
        "AND UPDATED_AT < DATEADD('minute', -5, CURRENT_TIMESTAMP())), 0) AS ORPHANS, "
        "COALESCE(COUNT_IF(JOB_ID LIKE '4ebf%' AND STATUS = 'running' "
        "AND LEASE_EXPIRES_AT <= CURRENT_TIMESTAMP()), 0) AS KNOWN_ORPHAN "
        f"FROM {JOBS}")
    return {"blocking": int(row["BLOCKING"]), "orphans_need_operator": int(row["ORPHANS"]),
            "known_orphan_prefix_4ebf": int(row["KNOWN_ORPHAN"]), "expiry_proves_completion": False}


def agent_fingerprint(session):
    import yaml
    from scripts.test_parallel_automap_dev import verify_tool_free
    row, = query(session, "DESCRIBE AGENT " + AGENT)
    spec = {key.lower(): value for key, value in row.items()}["agent_spec"]
    return digest(encoded(verify_tool_free(yaml.safe_load(spec) if isinstance(spec, str) else spec)))


def quoted(name):
    return '"' + name.replace('"', '""') + '"'


def request_from_metadata(session, request_id):
    from app.schema.sttm_builder import STTMBuilderEnvelopeRequest
    tables = [dict(zip(("database", "schema", "table"), name.split("."))) for name in (SOURCE, TARGET)]
    columns = []
    for name in (SOURCE, TARGET):
        rows = query(session, "DESCRIBE TABLE " + name)
        cols = [{"name": row["name"], "data_type": row["type"],
                 "business_meaning": row.get("comment") or "", "nullable": row.get("null?")} for row in rows]
        require(cols and len({col["name"] for col in cols}) == len(cols))
        columns.append(cols)
    require(sum(col["name"].upper() == "COUNTRY_CODE" for col in columns[0]) == 1)
    target_col, = [col for col in columns[1] if col["name"].upper() == "BILLINGCOUNTRY"]
    target_name = "BILLINGCOUNTRY" if target_col["name"] == "BILLINGCOUNTRY" else quoted(target_col["name"])
    goal = "Diagnostic identity only: map BILLINGCOUNTRY from COUNTRY_CODE. Not business acceptance. No historical discovery."
    return STTMBuilderEnvelopeRequest.model_validate({"operation": "sttm.auto_map", "request_id": request_id,
        "meta": {"auto_map_fast_path": "v1", "auto_map_deadline_at":
            (datetime.now(timezone.utc) + timedelta(seconds=180)).isoformat()},
        "context": {"project_id": "501", "sttm_id": None, "source_tables": tables[:1],
            "target_table": tables[1], "driving_table": tables[0], "learning_context": {},
            "mapping_intent": {"guidance": goal}, "workspace_context": {"driving_relation_id": "country_codes"},
            "semantic_context": [{"table": table, "semantic_model": {"attributes": cols,
                "semantic_notes": "Complete DESCRIBE metadata only; no row counts, values or inferred business semantics."}}
                for table, cols in zip(tables, columns)],
            "relation_graph": {"nodes": [{"relation_id": "country_codes", "alias": "cc", "kind": "PHYSICAL_TABLE",
                "table": tables[0], "output_columns": columns[0], "column_semantics": columns[0],
                "parent_relation_ids": []}], "edges": []}},
        "data": {"intent": "AUTO_MAP", "message": goal, "attributes": [{"target_table": tables[1],
            "target_attribute": target_name, "target_data_type": target_col["data_type"], "target_description": goal}]}})


def fast_probe(service, request, session, deadline, report):
    from app.core.automap_fast_context import FastContextPlan, _reference_key
    from app.core.automap_retrieval import AutoMapContext
    from app.core.automap_runtime import build_fast_model_runtime
    from app.guardrails.contracts.decisions import GovernanceDecision
    from app.schema.sttm_builder import SourceMappingResult, STTMStatus
    report["permit_before"] = permit_snapshot(session)
    report["jobs"] = job_snapshot(session)
    require(report["permit_before"] == {"FREE": 4} and report["jobs"]["blocking"] == 0)
    fingerprint = agent_fingerprint(session)
    store = AutoMapContext(request.model_dump(mode="json", exclude_none=True))
    store.manifest()
    # Explicit isolated diagnostic evidence scope, not a Search/no-match claim.
    store.discover_batch(lambda targets: {target: {"diagnostics": {"status": "diagnostic_not_searched"},
        "evidence": {}, "source_candidates": {}} for target in targets})
    plan = FastContextPlan(store, max_chars=120_000, max_bytes=120_000)
    results = []
    for operation in plan.read_operations:
        response = store.read({"tool": "AUTO_MAP_CONTEXT", "snapshot_hash": store.snapshot_hash, **operation}, max_bytes=120_000)
        require(response.get("complete") is True)
        results.append(store.exact_completed_result(operation))
    messages = plan.messages(results)
    decision = GovernanceDecision(trace_id=request.request_id, request_id=request.request_id, operation=request.operation.value)
    model = build_fast_model_runtime(service, request, decision, store, deadline - 20)
    require(model.bundle.limits.max_calls == 1 and model.bundle.backend._config.agent == AGENT)
    require(agent_fingerprint(session) == fingerprint)
    report["agent_spec_sha256"] = fingerprint
    started = time.monotonic()
    try:
        raw, _, metadata = model.run(messages, call_index=1)
    finally:
        report["model_seconds"] = round(time.monotonic() - started, 3)
        report["permit_after"] = permit_snapshot(session)
    report["response_sha256"] = digest(raw)
    report["request_sha256"] = metadata["fast_diagnostics"]["request_digest"]
    report["model_calls"] = metadata["fast_diagnostics"]["model_post_attempts"]
    parsed = service._parse_envelope(raw)
    require(parsed[4] is None and parsed[6] != STTMStatus.FAILED and isinstance(parsed[1], SourceMappingResult))
    require(set(parsed[1].mappings) == set(store.targets))
    candidate = parsed[1].mappings[next(iter(store.targets))]
    plan.validate_candidate(candidate)
    require(not service._validate_auto_map_candidate(request, store, request.data.attributes[0], candidate))
    source_name, = [col["name"] for col in request.context.relation_graph.nodes[0].output_columns
                   if col["name"].upper() == "COUNTRY_CODE"]
    expected = _reference_key("cc." + quoted(source_name))
    require([_reference_key(source) for source in candidate.source_attributes] == [expected]
        and candidate.mapping_mode == "source" and candidate.transformation_classification == "direct"
        and str(candidate.preprocessing_rule_type or "DIRECT").upper() in {"DIRECT", "IDENTITY"})
    require(time.monotonic() < deadline and report["permit_after"] == {"FREE": 4})
    report.update(candidate_source_sha256=digest(encoded([SOURCE, expected[-1]])),
        candidate_sha256=digest(encoded(candidate.model_dump(mode="json"))), expected_identity=True,
        coverage={"targets": 1, "validated": 1, "admitted_groups": len(plan.selected),
                  "unscanned_groups": len(plan.omitted), "exhaustive": False}, model_calls=1)


def execute(connection, fast, report):
    require(connection == CONNECTION)
    from snowflake.snowpark import Session
    from scripts.test_parallel_automap_dev import SessionPool, configure_tls
    from app.core.snowflake import SnowflakeClient
    from app.core.snowflake_agent import SnowflakeAgentClient
    from app.core.sttm_builder import STTMBuilderService
    configure_tls(None)
    settings = settings_for_probe()
    sessions, checked, counts = [], [], Counter()
    pool, caller, cancellation, started = None, None, Event(), None
    try:
        for _ in range(3):
            session = Session.builder.config("connection_name", connection).create()
            sessions.append(session)
            checked.append(CheckedSession(session, fast, counts))
            caller = validate_identity(checked[-1], caller)
        require(len({id(session) for session in sessions}) == 3)
        started = time.monotonic()
        deadline = started + 180
        pool = SessionPool(checked[1:], deadline, cancellation)
        factory = _CheckedSessionFactory(pool, caller, checked[0])
        if fast:
            rest = SnowflakeClient.get_rest_session_context(SimpleNamespace(_session=sessions[0]))
            require(rest.host.lower().replace("_", "-") == HOST)
            agent = SnowflakeAgentClient(rest.token, host=HOST, auth_mode="snowflake_token", role=ROLE,
                warehouse=WAREHOUSE, request_timeout=160)
            agent._retry_attempts = 1
            service = STTMBuilderService(agent, analyst_client=None, settings=settings, session=checked[0],
                semantic_model_service=None, semantic_context_service=None, access_scope=caller.access_scope,
                parallel_caller=caller, parallel_session_factory=pool.lease)
            fast_probe(service, request_from_metadata(checked[0], str(uuid4())), checked[0], deadline, report)
        else:
            report["archive"] = archive_probe(factory, caller, deadline)
    finally:
        cancellation.set()
        if pool is not None:
            pool.drain()
        failed = False
        for session in reversed(sessions):
            try:
                session.close()
            except (Exception, KeyboardInterrupt):
                failed = True
        report["sql_counts"] = dict(counts)
        if started is not None:
            report["elapsed_seconds"] = round(time.monotonic() - started, 3)
        require(not failed)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--connection", required=True)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--archive-only", action="store_true")
    mode.add_argument("--fast-one-call", action="store_true")
    parser.add_argument("--execute", action="store_true")
    args = parser.parse_args(argv)
    report = {"status": "dry_run", "business_acceptance": False, "target_writes": False,
              "mode": "fast_one_call" if args.fast_one_call else "archive_only", "namespace": NAMESPACE}
    if args.connection != CONNECTION:
        report["status"] = "blocked_connection"
    elif args.execute:
        logging.disable(logging.CRITICAL)
        warnings.filterwarnings("ignore")
        os.environ.pop("WORKBENCH_LOCAL_MODEL_AUDIT_DIR", None)
        root = Path(__file__).resolve().parents[1]
        sys.path[:0] = [str(root), str(root / "services" / "sttm-builder")]
        try:
            execute(args.connection, args.fast_one_call, report)
            report["status"] = "diagnostic_passed"
        except (Exception, KeyboardInterrupt, ExpectedRollback):
            report["status"] = "diagnostic_failed_operator_review_required"
    print(json.dumps(report, sort_keys=True))
    return 0 if report["status"] in {"dry_run", "diagnostic_passed"} else 1


if __name__ == "__main__":
    raise SystemExit(main())
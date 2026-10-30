"""Offline only: actual archive, planner, compiler and single-call runtime."""
import ast
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import socket
import subprocess
import sys
from threading import Event
import time
from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts" / "validate_automap_uat_native.py"
sys.path.insert(0, str(ROOT))
from scripts import validate_automap_uat_native as probe
from scripts.test_parallel_automap_dev import SessionPool
from app.core import automap_runtime as runtime
from app.core.snowflake_agent import SnowflakeAgentClient
from app.core.sttm_builder import STTMBuilderService
from tests.test_automap_runtime import Database, Session


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    monkeypatch.setattr(socket.socket, "connect", Mock(side_effect=AssertionError("network forbidden")))
    monkeypatch.setattr(socket, "create_connection", Mock(side_effect=AssertionError("network forbidden")))


def test_dry_run_and_import_have_no_client_imports_or_connection():
    code = """
import builtins, importlib.util, sys
original = builtins.__import__
def guarded(name, *args, **kwargs):
    if name.split('.')[0] in {'app', 'snowflake', 'httpx', 'scripts'}:
        raise AssertionError('client import forbidden')
    return original(name, *args, **kwargs)
builtins.__import__ = guarded
spec = importlib.util.spec_from_file_location('probe', sys.argv[1])
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)
assert probe.main(['--connection', probe.CONNECTION, '--archive-only']) == 0
assert probe.main(['--connection', 'other', '--fast-one-call', '--execute']) == 1
"""
    result = subprocess.run([sys.executable, "-B", "-c", code, str(SCRIPT)], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert [json.loads(line)["status"] for line in result.stdout.splitlines()] == ["dry_run", "blocked_connection"]


@pytest.mark.parametrize("args", [[], ["--archive-only"], ["--connection", probe.CONNECTION],
    ["--connection", probe.CONNECTION, "--archive-only", "--fast-one-call"]])
def test_explicit_connection_and_exclusive_mode_required(args):
    with pytest.raises(SystemExit) as caught:
        probe.main(args)
    assert caught.value.code == 2


def test_settings_are_init_only_uat_and_one_call(monkeypatch):
    monkeypatch.setenv("SNOWFLAKE_DATABASE", "OUTSIDE_UAT")
    monkeypatch.setenv("SNOWFLAKE_PASSWORD", "NEVER_INHERIT")
    monkeypatch.setenv("AUTOMAP_PARALLEL_POOL_CAPACITY", "8")
    settings = probe.settings_for_probe()
    assert settings.snowflake_database == probe.DATABASE
    assert settings.automap_parallel_pool_capacity == 4
    assert settings.automap_parallel_max_calls == settings.automap_parallel_max_workers == 1
    assert settings.automap_parallel_max_reduction_rounds == 0
    assert "NEVER_INHERIT" not in str(settings.model_dump())
    assert settings.auth_mode == "native"


CALLER = runtime.RuntimeCaller("NATIVE_USER", "NATIVE_USER", probe.ROLE, probe.NAMESPACE)
SPEC = {"tools": [], "tool_resources": {}, "instructions": {"orchestration": "Diagnostic mapping"}}


class UatSession(Session):
    def __init__(self, database):
        super().__init__(database, CALLER)
        self.wh, self.db = probe.WAREHOUSE, probe.DATABASE
        self.jobs = {"BLOCKING": 0, "ORPHANS": 1, "KNOWN_ORPHAN": 1}
        self.specs = [deepcopy(SPEC), deepcopy(SPEC)]
        self.describe_calls = []
        self.source_name = "COUNTRY_CODE"

    def sql(self, query, params=None, **kwargs):
        def collect(**unused):
            self.database.log.append((self, query, deepcopy(params), None))
            if "CURRENT_WAREHOUSE()" in query:
                return [{"WH": self.wh, "DB": self.db}]
            if query.startswith("SELECT COUNT(*) AS N"):
                return [{"N": sum(len(texts) for key, texts in self.database.blobs.items()
                    if key[:3] == tuple(params[:3]) and key[3] in params[3:])}]
            if query.startswith("SELECT COALESCE(COUNT_IF("):
                return [self.jobs]
            if query.startswith("SELECT SLOT_ID, ACCOUNT_NAMESPACE"):
                return [{**{key: slot[key] for key in ("SLOT_ID", "ACCOUNT_NAMESPACE", "POOL_EPOCH", "STATE", "FENCE")},
                         "OWNER_NULL": slot["OWNER_TOKEN"] is None} for slot in self.database.slots]
            if query.startswith("DESCRIBE AGENT"):
                self.describe_calls.append(query)
                return [{"agent_spec": self.specs.pop(0)}]
            if query.startswith("DESCRIBE TABLE"):
                self.describe_calls.append(query)
                names = [self.source_name, *[f"UNRANKED{index}" for index in range(9)]] if query.endswith(probe.SOURCE) else ["BILLINGCOUNTRY", "HOUSEHOLD_ID"]
                return [{"name": name, "type": "VARCHAR(100)", "comment": "metadata only", "null?": "Y"} for name in names]
            raise AssertionError("Unexpected mock query")
        if any(value in query for value in ("CURRENT_WAREHOUSE()", "SELECT COUNT(*) AS N", "SELECT COALESCE(COUNT_IF(",
                                            "SELECT SLOT_ID, ACCOUNT_NAMESPACE", "DESCRIBE AGENT", "DESCRIBE TABLE")):
            return SimpleNamespace(collect=collect)
        return super().sql(query, params=params, **kwargs)


@pytest.fixture
def harness(monkeypatch):
    database = Database(capacity=4)
    for slot in database.slots:
        slot.update(ACCOUNT_NAMESPACE=probe.NAMESPACE, POOL_EPOCH=probe.EPOCH)
    sessions = [UatSession(database) for _ in range(3)]
    counts = Counter()
    checked = [probe.CheckedSession(session, True, counts) for session in sessions]
    deadline = time.monotonic() + 180
    pool = SessionPool(checked[1:], deadline, Event())
    factory = probe._CheckedSessionFactory(pool, CALLER, checked[0])
    wire = []
    state = SimpleNamespace(fail=False, tools=False, source='cc."COUNTRY_CODE"')

    def respond(outgoing):
        wire.append(outgoing)
        assert outgoing.url.host == probe.HOST
        if outgoing.url.path == "/api/v2/cortex/threads":
            return httpx.Response(200, stream=httpx.ByteStream(b'{"thread_id":1}'))
        assert outgoing.url.path.endswith("/agents/AGT_SOURCE_MAPPING:run")
        if state.fail:
            raise httpx.ReadError("SECRET_TOKEN PRIVATE_RAW_RESPONSE")
        answer = {"agent": "AGT_SOURCE_MAPPING", "status": "SUCCESS", "data": {"result": {"mappings": {
            "BILLINGCOUNTRY": {"source_attributes": [state.source], "confidence_score": 0.9,
                              "mapping_mode": "source", "transformation_classification": "direct"}}}}}
        content = [{"type": "text", "text": json.dumps(answer)}]
        if state.tools:
            content.insert(0, {"type": "tool_use", "name": "FORBIDDEN"})
        return httpx.Response(200, stream=httpx.ByteStream(json.dumps({"role": "assistant", "status": "completed", "content": content}).encode()))

    http = httpx.Client(transport=httpx.MockTransport(respond))
    monkeypatch.setattr(runtime, "_shared_http_client", lambda origin: http)
    agent = SnowflakeAgentClient("SECRET_TOKEN", host=probe.HOST, role=probe.ROLE)
    service = STTMBuilderService(agent, analyst_client=None, settings=probe.settings_for_probe(), session=checked[0],
        semantic_model_service=None, semantic_context_service=None, access_scope=CALLER.access_scope,
        parallel_caller=CALLER, parallel_session_factory=pool.lease)
    yield SimpleNamespace(database=database, sessions=sessions, checked=checked, factory=factory, pool=pool,
        deadline=deadline, wire=wire, state=state, service=service, counts=counts)
    http.close()


def test_actual_archive_idempotency_cold_read_and_deliberate_rollback(harness):
    result = probe.archive_probe(harness.factory, CALLER, harness.deadline)
    assert result == {"persisted_rows": 2, "rollback_rows": 0, "cold_roundtrip": True}
    assert sum(map(len, harness.database.blobs.values())) == 2
    assert harness.counts["ROLLBACK"] == 1 and harness.counts["COMMIT"] == 2
    assert not harness.pool.failed
    assert all(not session.transaction for session in harness.sessions)
    assert all(len(text.encode()) < 2048 and "Unicode" in text for texts in harness.database.blobs.values() for text in texts)


@pytest.mark.parametrize("failure", ["INSERT INTO", "ROLLBACK", "COMMIT"])
def test_archive_checkpoint_fail_closed(harness, failure):
    harness.database.fail_sql = failure
    with pytest.raises(Exception):
        probe.archive_probe(harness.factory, CALLER, harness.deadline)


def test_suppressed_deliberate_rollback_is_not_success(harness, monkeypatch):
    original = runtime.SnowflakeReductionArchive.checkpoint

    from contextlib import contextmanager
    @contextmanager
    def suppress(archive):
        try:
            with original(archive) as checkpoint:
                yield checkpoint
        except probe.ExpectedRollback:
            pass

    monkeypatch.setattr(runtime.SnowflakeReductionArchive, "checkpoint", suppress)
    with pytest.raises(probe.ProbeSafetyError):
        probe.archive_probe(harness.factory, CALLER, harness.deadline)


def test_duplicate_persisted_rows_are_not_roundtrip_success(harness, monkeypatch):
    original = runtime.SnowflakeReductionArchive.get_many

    def duplicate(archive, references):
        result = original(archive, references)
        texts = next(iter(harness.database.blobs.values()))
        texts.append(texts[0])
        return result

    monkeypatch.setattr(runtime.SnowflakeReductionArchive, "get_many", duplicate)
    with pytest.raises(probe.ProbeSafetyError):
        probe.archive_probe(harness.factory, CALLER, harness.deadline)


@pytest.mark.parametrize("mutation", ["role", "account_namespace", "wh", "db", "transaction"])
def test_identity_outside_uat_or_ambient_transaction_blocked(harness, mutation):
    from dataclasses import replace
    session = harness.sessions[0]
    if mutation in {"role", "account_namespace"}:
        session.caller = replace(CALLER, **{mutation: "BAD.BAD"})
    else:
        setattr(session, mutation, True if mutation == "transaction" else "BAD")
    with pytest.raises((probe.ProbeSafetyError, runtime.RuntimeConfigurationError)):
        probe.validate_identity(harness.checked[0])
    assert not harness.database.blobs and not harness.wire


def run_fast(harness):
    request = probe.request_from_metadata(harness.checked[0], "fresh-diagnostic")
    report = {"business_acceptance": False}
    probe.fast_probe(harness.service, request, harness.checked[0], harness.deadline, report)
    return request, report


def test_actual_metadata_whole_table_plan_single_call_validation_and_archive(harness):
    request, report = run_fast(harness)
    assert len(request.context.relation_graph.nodes[0].output_columns) == 10
    assert request.context.project_id == "501" and request.context.sttm_id is None
    assert report["expected_identity"] and report["coverage"]["validated"] == 1
    assert report["permit_before"] == report["permit_after"] == {"FREE": 4}
    assert report["jobs"]["orphans_need_operator"] == 1 and report["jobs"]["expiry_proves_completion"] is False
    assert len(harness.wire) == 2  # thread create plus exactly one model POST
    assert harness.sessions[0].describe_calls.count("DESCRIBE AGENT " + probe.AGENT) == 2
    assert "UNRANKED8" in harness.wire[-1].content.decode()
    archived = [json.loads(text)["value"] for texts in harness.database.blobs.values() for text in texts]
    assert any(value.get("protocol") == "automap_fast_model_response_v1" for value in archived)
    assert not any(secret in json.dumps(report) for secret in ("SECRET_TOKEN", "source_attributes", "OWNER_TOKEN"))


def test_quote_aware_lowercase_actual_source(harness):
    harness.sessions[0].source_name = "country_code"
    harness.state.source = 'cc."country_code"'
    assert run_fast(harness)[1]["expected_identity"]


@pytest.mark.parametrize("cause", ["busy", "extra", "epoch", "owner", "recent", "tools", "changed"])
def test_fast_preconditions_block_before_model_or_archive(harness, cause):
    slot = harness.database.slots[0]
    if cause == "busy":
        slot.update(STATE="HELD", OWNER_TOKEN="PRIVATE")
    elif cause == "extra":
        harness.database.slots.append(deepcopy(slot))
    elif cause == "epoch":
        slot["POOL_EPOCH"] = "bad"
    elif cause == "owner":
        slot["OWNER_TOKEN"] = "PRIVATE"
    elif cause == "recent":
        harness.sessions[0].jobs["BLOCKING"] = 1
    elif cause == "tools":
        harness.sessions[0].specs[0]["tools"] = [{"name": "FORBIDDEN"}]
    else:
        harness.sessions[0].specs[1]["instructions"]["orchestration"] = "changed"
    with pytest.raises(Exception):
        run_fast(harness)
    assert not harness.wire and not harness.database.blobs


def test_transport_failure_no_retry_or_reset(harness):
    harness.state.fail = True
    with pytest.raises(Exception):
        run_fast(harness)
    assert len(harness.wire) == 2
    assert [slot["STATE"] for slot in harness.database.slots].count("QUARANTINED") == 1
    assert not any("SET STATE = 'FREE'" in query for _, query, _, _ in harness.database.log)


def test_terminal_tool_response_rejected_without_retry(harness):
    harness.state.tools = True
    with pytest.raises(Exception):
        run_fast(harness)
    assert len(harness.wire) == 2
    # Provider terminal evidence, not lease expiry, authorizes runtime release.
    assert all(slot["STATE"] == "FREE" for slot in harness.database.slots)


@pytest.mark.parametrize("source", ["cc.MISSING", 'cc."country_code"', "other.COUNTRY_CODE"])
def test_candidate_must_pass_complete_plan_and_compiler(harness, source):
    harness.state.source = source
    with pytest.raises((ValueError, probe.ProbeSafetyError)):
        run_fast(harness)
    assert len(harness.wire) == 2  # Never attempt a repair.


@pytest.mark.parametrize("fast", [False, True])
def test_execute_three_named_sessions_sequential_auth_and_cleanup(harness, monkeypatch, fast):
    from snowflake import snowpark
    from scripts import test_parallel_automap_dev as helper
    from app.core.snowflake import SnowflakeClient
    opened = []

    class Builder:
        def config(self, key, value):
            assert (key, value) == ("connection_name", probe.CONNECTION)
            return self

        def create(self):
            if opened:
                assert any(owner is opened[-1] and query.startswith("SELECT CURRENT_USER()")
                           for owner, query, _, _ in harness.database.log)
            session = harness.sessions[len(opened)]
            opened.append(session)
            return session

    monkeypatch.setattr(snowpark, "Session", SimpleNamespace(builder=Builder()))
    tls = Mock()
    monkeypatch.setattr(helper, "configure_tls", tls)
    monkeypatch.setattr(SnowflakeClient, "get_rest_session_context",
                        lambda obj: SimpleNamespace(host=probe.HOST, token="SECRET_TOKEN"))
    report = {}
    probe.execute(probe.CONNECTION, fast, report)
    assert len(opened) == 3 and all(session.closed for session in opened)
    tls.assert_called_once_with(None)
    assert report["sql_counts"]["SELECT"] > 0 and report["elapsed_seconds"] >= 0
    assert len(harness.wire) == (2 if fast else 0)


def test_execute_rejects_wrong_connection_before_import_or_auth(monkeypatch):
    with pytest.raises(probe.ProbeSafetyError):
        probe.execute("outside-uat", True, {})


def test_auth_identity_failure_closes_first_session_without_starting_others(harness, monkeypatch):
    from snowflake import snowpark
    from scripts import test_parallel_automap_dev as helper
    harness.sessions[0].db = "OUTSIDE_UAT"
    create = Mock(return_value=harness.sessions[0])
    builder = SimpleNamespace(create=create)
    builder.config = lambda *args: builder
    monkeypatch.setattr(snowpark, "Session", SimpleNamespace(builder=builder))
    monkeypatch.setattr(helper, "configure_tls", lambda bundle: None)
    with pytest.raises(probe.ProbeSafetyError):
        probe.execute(probe.CONNECTION, False, {})
    create.assert_called_once()
    assert harness.sessions[0].closed
    assert not harness.database.blobs and not harness.wire


def test_sql_guard_blocks_business_reads_writes_and_ddl(harness):
    for sql in [f"SELECT * FROM {probe.SOURCE}", f"UPDATE {probe.TARGET} SET X=1",
                f"DELETE FROM {probe.ARCHIVE}", "CREATE TABLE X (N INT)", "CALL SP_WRITE()",
                f"INSERT INTO {probe.ARCHIVE} SELECT * FROM {probe.SOURCE}",
                f'SELECT COUNT(*) AS N FROM {probe.ARCHIVE} JOIN "OTHER" ON 1=1',
                f"SELECT COUNT(*) AS N FROM {probe.ARCHIVE}; DELETE FROM {probe.ARCHIVE}",
                f"SELECT COUNT(*) AS N FROM {probe.ARCHIVE} UNION SELECT * FROM {probe.SOURCE}"]:
        with pytest.raises(probe.ProbeSafetyError):
            harness.checked[0].sql(sql)
    assert not harness.database.log


def test_archive_mode_cannot_mutate_permits(harness):
    checked = probe.CheckedSession(harness.sessions[0], False, Counter())
    with pytest.raises(probe.ProbeSafetyError):
        checked.sql(f"UPDATE {probe.PERMITS} SET OWNER_TOKEN = NULL WHERE ACCOUNT_NAMESPACE = ? "
                    "AND POOL_EPOCH = ? AND SLOT_ID = ? AND FENCE = ?")


def test_failure_output_never_contains_exception_or_secrets(monkeypatch, capsys):
    monkeypatch.setattr(probe, "execute", Mock(side_effect=RuntimeError("SECRET_TOKEN PRIVATE_RAW_RESPONSE")))
    monkeypatch.setattr(probe.logging, "disable", lambda level: None)
    assert probe.main(["--connection", probe.CONNECTION, "--fast-one-call", "--execute"]) == 1
    output = capsys.readouterr()
    assert "SECRET" not in output.out + output.err and "PRIVATE" not in output.out + output.err
    assert json.loads(output.out)["status"] == "diagnostic_failed_operator_review_required"


def test_no_high_level_invoke_reset_dev_execution_or_business_query():
    tree = ast.parse(SCRIPT.read_text(encoding="utf-8"))
    calls = [node.func.attr for node in ast.walk(tree) if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute)]
    assert not set(calls) & {"invoke_batch", "run_detailed", "reconcile_terminal", "reconcile_parallel_runtime", "save_as_table", "table"}
    model_runs = [node for node in ast.walk(tree) if isinstance(node, ast.Call)
                  and isinstance(node.func, ast.Attribute) and node.func.attr == "run"]
    assert len(model_runs) == 1
    assert any(item.arg == "call_index" and item.value.value == 1 for item in model_runs[0].keywords)
    imports = [node for node in ast.walk(tree) if isinstance(node, ast.ImportFrom)
               and node.module == "scripts.test_parallel_automap_dev"]
    assert {item.name for node in imports for item in node.names} == {"SessionPool", "configure_tls", "verify_tool_free"}
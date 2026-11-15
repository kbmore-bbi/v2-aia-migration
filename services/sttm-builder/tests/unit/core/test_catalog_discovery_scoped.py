from types import SimpleNamespace
from threading import RLock
from unittest.mock import Mock
import pytest
from app.agent_tools.catalog_discovery import discover
from app.core.exceptions import DelegatedCredentialsRotated


def workbench(rows=None,error=None):
    session=SimpleNamespace(sql=Mock())
    session.sql.return_value.collect.side_effect=error
    if error is None:session.sql.return_value.collect.return_value=rows or []
    return SimpleNamespace(_settings=SimpleNamespace(snowflake_database='APP_DB'),_domain_lock=RLock(),_session=session)


def test_explicit_names_scope_query_before_collection():
    w=workbench([{'TABLE_CATALOG':'DB','TABLE_SCHEMA':'SC','TABLE_NAME':'ACCOUNTS'}])
    result=discover(w,['DB.SC.ACCOUNTS'],8)
    query=w._session.sql.call_args.args[0];params=w._session.sql.call_args.kwargs['params']
    assert '"DB".INFORMATION_SCHEMA.TABLES' in query and 'TABLE_SCHEMA = ?' in query and 'TABLE_NAME = ?' in query
    assert params==['SC','ACCOUNTS',8] and 'ACCOUNT' not in query
    assert result.status=='succeeded' and result.data['candidates']==['"DB"."SC"."ACCOUNTS"']


def test_current_authorized_schema_is_used_for_natural_language():
    w=workbench();discover(w,['loan income'],8,context={'authorized_schemas':['DATA.LOANS']})
    call=w._session.sql.call_args
    assert '"DATA".INFORMATION_SCHEMA.TABLES' in call.args[0]
    assert call.kwargs['params']==['LOANS','%loan%','%income%',8]


def test_quoted_case_and_schema_relative_name_are_preserved():
    w=workbench();discover(w,['"Mixed.Schema"."CaseTable"'],5,database='"CaseDb"')
    assert '"CaseDb".INFORMATION_SCHEMA' in w._session.sql.call_args.args[0]
    assert w._session.sql.call_args.kwargs['params']==['Mixed.Schema','CaseTable',5]


def test_timeout_is_not_repeated_for_reworded_same_scope_but_exact_lookup_can_proceed():
    error=RuntimeError('private SQL must never escape');error.sql_error_code=630;error.sfqid='query-123'
    w=workbench(error=error)
    first=discover(w,['account'],8,database='DB',schema='SC')
    second=discover(w,['contact'],8,database='DB',schema='SC')
    assert first.error_code==second.error_code=='catalog_timeout'
    assert second.data['diagnostics']=={'native_code':'630','query_id':'query-123'}
    assert w._session.sql.call_count==1 and 'private SQL' not in str(first)
    w._session.sql.return_value.collect.side_effect=None;w._session.sql.return_value.collect.return_value=[]
    assert discover(w,['DB.SC.ACCOUNTS'],8).status=='succeeded'
    assert w._session.sql.call_count==2


def test_same_query_is_cached_and_rotation_is_not_cached():
    w=workbench();discover(w,['SC.ACCOUNTS'],8);discover(w,['SC.ACCOUNTS'],8)
    assert w._session.sql.call_count==1
    w=workbench(error=DelegatedCredentialsRotated('rotate'))
    with pytest.raises(DelegatedCredentialsRotated):discover(w,['SC.ACCOUNTS'],8)
    assert not w._scoped_catalog_cache


def test_scope_missing_does_not_scan_account():
    w=workbench();w._settings.snowflake_database=None
    assert discover(w,['accounts'],8).error_code=='catalog_scope_required'
    w._session.sql.assert_not_called()


def test_failed_scope_does_not_cross_caller_instances():
    error=RuntimeError('timeout');error.sql_error_code=630
    one=workbench(error=error);two=workbench()
    assert discover(one,['account'],8,database='DB',schema='SC').status=='failed'
    assert discover(two,['account'],8,database='DB',schema='SC').status=='succeeded'


def test_native_diagnostics_survive_wrapper_code_and_keep_query_id():
    from app.agent_tools.catalog_discovery import sql_diagnostics
    cause=RuntimeError('secret statement');cause.errno=630;cause.sfqid='native-id'
    wrapper=RuntimeError('secret bindings');wrapper.errno=1304;wrapper.__cause__=cause
    assert sql_diagnostics(wrapper)=={'native_code':'630','query_id':'native-id'}


def test_declared_schema_boundary_is_enforced_before_sql():
    w=workbench()
    assert discover(w,['OTHER.SCHEMA.TABLE'],8,context={'authorized_schemas':['DB.SC']}).status=='denied'
    w._session.sql.assert_not_called()


def test_quoted_catalog_results_keep_exact_run_authorization():
    from app.agent_tools.capability_registry import CapabilityRegistry
    check=CapabilityRegistry._within_authorized_table_scope
    assert check('"DB"."SC"."ACCOUNTS"',{'authorized_schemas':['DB.SC']})
    assert not check('"DB"."sc"."ACCOUNTS"',{'authorized_schemas':['DB.SC']})
    assert not check('DB.OTHER.ACCOUNTS',{'authorized_schemas':['DB.SC'],'authorized_source_scope':['DB.SC.ACCOUNTS']})


def test_registry_keeps_native_sql_diagnostics_without_statement_text():
    from app.agent_tools.capability_registry import CapabilityRegistry
    from app.agent_runtime.execution import ExecutionBudget
    cause=RuntimeError('secret SQL');cause.errno=630;cause.sfqid='native-query'
    wrapper=RuntimeError('private bindings');wrapper.errno=1304;wrapper.__cause__=cause
    registry=CapabilityRegistry(context_provider=lambda:{},workflow_executor=lambda *a:{},workbench=None,budget=ExecutionBudget(model_limit=5,tool_limit=5))
    def fail():raise wrapper
    result=registry._execute('search_catalog',fail)
    assert result['error_code']=='630'
    assert result['data']['diagnostics']=={'native_code':'630','query_id':'native-query'}
    assert 'secret SQL' not in str(result) and 'private bindings' not in str(result)

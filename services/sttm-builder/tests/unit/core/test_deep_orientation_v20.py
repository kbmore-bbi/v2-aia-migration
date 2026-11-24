from types import SimpleNamespace
from threading import RLock, Event, Thread
from unittest.mock import Mock
import time
import pytest
from app.agent_runs.models import ToolResult
from app.agent_runtime.execution import ExecutionBudget
from app.agent_runtime.run_knowledge import RunKnowledge
from app.agent_tools.catalog_discovery import discover
from app.agent_tools.capability_registry import CapabilityRegistry
from app.agent_tools.source_orientation import resolve, mapping_graph


def bench(rows=()):
    session=SimpleNamespace(sql=Mock())
    session.sql.return_value.collect.return_value=list(rows)
    return SimpleNamespace(_session=session,_domain_lock=RLock(),_settings=SimpleNamespace(snowflake_database='META',resolved_metadata_database='META',snowflake_schema='CONTROL'))


def registry(w, context, knowledge=None):
    r=CapabilityRegistry(context_provider=lambda:context,workflow_executor=lambda *a:None,workbench=w,budget=ExecutionBudget(model_limit=20,tool_limit=50),knowledge=knowledge)
    r.begin_run(context)
    return r


def test_unknown_source_scope_never_defaults_to_workbench_database():
    w=bench()
    result=discover(w,['household'],8)
    assert result.error_code=='catalog_scope_required'
    w._session.sql.assert_not_called()


def test_compatible_terms_are_one_sql_with_per_term_limits():
    w=bench([{'SEARCH_TERM':'accounts','TABLE_CATALOG':'CRM','TABLE_SCHEMA':'FIRM_A','TABLE_NAME':'ACCOUNT'}])
    result=discover(w,['accounts','contacts'],8,database='CRM',schema='FIRM_A')
    assert result.data['matches']['accounts']==['"CRM"."FIRM_A"."ACCOUNT"']
    assert w._session.sql.call_count==1
    call=w._session.sql.call_args
    assert 'UNION ALL' in call.args[0] and call.args[0].count('LIMIT ?')==2
    assert call.kwargs['params'].count(8)==2


def test_catalog_cache_includes_limit_and_authority():
    w=bench();discover(w,['accounts'],2,database='CRM',schema='S',context={'app_user_id':'a'})
    discover(w,['accounts'],8,database='CRM',schema='S',context={'app_user_id':'a'})
    discover(w,['accounts'],8,database='CRM',schema='S',context={'app_user_id':'b'})
    assert w._session.sql.call_count==3


def test_source_resolution_returns_real_ambiguous_estates_without_table_scan():
    w=bench([{'database_name':'CRM','name':'SCH_FIRM_A_RAW'},{'database_name':'CRM','name':'SCH_FIRM_A_CURATED'},{'database_name':'META','name':'CONTROL'}])
    result=resolve(w,{},hint='firm a')
    assert result.data['resolution']=='ambiguous'
    assert len(result.data['candidates'])==2
    assert all('TABLES IN ACCOUNT' not in call.args[0] for call in w._session.sql.call_args_list)
    assert result.data['recommended_scope'] is None


def test_exact_selected_source_estate_needs_no_inventory():
    w=bench();result=resolve(w,{'authorized_source_scope':['CRM.FIRM_A.ACCOUNT']})
    assert result.data['resolution']=='resolved'
    assert result.data['recommended_scope']['database']=='CRM'
    w._session.sql.assert_not_called()


def test_target_does_not_select_source_estate():
    w=bench();result=resolve(w,{'authorized_target_scope':['META.TARGETS.HOUSEHOLD']},hint='firm a')
    assert result.data['resolution']=='unresolved'
    assert result.data['candidates']==[]


def test_precedent_defaults_ignore_catalog_bag_and_preserve_explicit_empty():
    w=bench();context={'run_id':'r','authorized_source_scope':['CRM.S.ACCOUNT'],'authorized_target_scope':['DW.T.HOUSEHOLD']}
    r=registry(w,context);r._catalog_candidates.update(['META.CONTROL.TBL_JOBS','DW.T.HOUSEHOLD'])
    assert r._precedent_search_defaults('',None,None)[1:]==(['CRM.S.ACCOUNT'],['DW.T.HOUSEHOLD'])
    assert r._precedent_search_defaults('',[],[])[1:]==([],[])


def test_scope_denial_precedes_single_contract_read():
    w=bench();w.inspect_table_contract=Mock()
    r=registry(w,{'run_id':'r','authorized_schemas':['CRM.S']})
    result={t.name:t for t in r.tools()}['inspect_table_contract'].invoke({'table_fqn':'OTHER.S.ACCOUNT'})
    assert result['status']=='denied';w.inspect_table_contract.assert_not_called()


def test_timeout_and_broad_budget_survive_runtime_reconstruction():
    ctx={'run_id':'r','app_user_id':'u','effective_role':'ROLE','authorized_schemas':['CRM.S']}
    knowledge=RunKnowledge(scope='run:r',access_scope='u:ROLE',run_id='r',ttl_seconds=600)
    w=bench();error=RuntimeError('secret SQL');error.sql_error_code=630
    w._session.sql.return_value.collect.side_effect=error
    first=registry(w,ctx,knowledge)
    discover(w,['account'],8,database='CRM',schema='S',context=ctx)
    first._broad_batches=2;first._recovery_state={'nudges':1,'stalled_turns':2};first._save_discovery_state()
    restored=registry(bench(),ctx,knowledge)
    result=discover(restored._workbench,['contact'],8,database='CRM',schema='S',context=ctx)
    assert result.error_code=='catalog_timeout'
    restored._workbench._session.sql.assert_not_called()
    assert restored._broad_batches==2 and restored._recovery_state['nudges']==1


def test_durable_discovery_is_not_reused_for_changed_role():
    knowledge=RunKnowledge(scope='run:r',access_scope='u:ROLE',run_id='r',ttl_seconds=600)
    first=registry(bench(),{'run_id':'r','effective_role':'ROLE'},knowledge)
    first._broad_batches=2;first._save_discovery_state()
    second=registry(bench(),{'run_id':'r','effective_role':'OTHER'},knowledge)
    assert second._broad_batches==0


def test_empty_repeated_and_cached_activity_is_not_budget_progress():
    r=registry(bench(),{'run_id':'r'})
    empty=ToolResult(status='succeeded',summary='empty',data={'candidates':[]})
    assert not r._meaningful_progress('search_catalog',empty,{})
    found=ToolResult(status='succeeded',summary='found',data={'candidates':['CRM.S.ACCOUNT']})
    assert r._meaningful_progress('search_catalog',found,{})
    assert not r._meaningful_progress('search_catalog',found,{})
    assert r._budget.structured_snapshot()['category_meaningful_progress']==1


def test_alternating_plan_errors_share_one_repair_allowance():
    r=registry(bench(),{'run_id':'r'})
    result={'status':'needs_input','error_code':'one'}
    def validate_migration_plan():return result
    call=r._trace_early_refusals(validate_migration_plan)
    call();result['error_code']='two';call();result['error_code']='three';call()
    assert r.plan_validation_failure['attempts']==3


def test_saved_graph_available_before_preparation_with_complete_cte_and_filters():
    w=bench();w.get_project_context=Mock(return_value=ToolResult(status='succeeded',summary='project',data={'mappings':[{'sttm_id':'m'}]}))
    sql='WITH X AS (SELECT ID FROM CRM.S.ACCOUNT WHERE ID IS NOT NULL) SELECT ID FROM X'
    w._precedent_detail=Mock(return_value=SimpleNamespace(latest_snapshot={'mapping_sql':sql,'source_tables':['CRM.S.ACCOUNT']},sources=[],mapping_rows=[],sttm=SimpleNamespace(status='PUBLISHED',target_table='DW.T.HOUSEHOLD')))
    summary=mapping_graph(w,'p','m');assert summary.data['sources']==['CRM.S.ACCOUNT']
    assert summary.data['mapping_sql']==sql
    assert summary.data['ctes'] and summary.data['filters']
    assert {'sources','joins','ctes','filters','sql','rows'}<=set(summary.data['complete_sections'])
    ctes=mapping_graph(w,'p','m','ctes');assert 'SELECT' in ctes.data['records'][0]['sql_text']
    assert mapping_graph(w,'p','m','filters').data['records'][0]['kind']=='Where'
    assert mapping_graph(w,'p','wrong').status=='denied'
    w._session.sql.assert_not_called()


def test_oversized_saved_sql_is_deferred_not_cut():
    w=bench();w.get_project_context=Mock(return_value=ToolResult(status='succeeded',summary='p',data={'mappings':[{'sttm_id':'m'}]}))
    sql="SELECT '"+'界'*20000+"' FROM CRM.S.A"
    w._precedent_detail=Mock(return_value=SimpleNamespace(latest_snapshot={'mapping_sql':sql},sources=[],mapping_rows=[],sttm=SimpleNamespace(status='PUBLISHED',target_table='DW.T.T')))
    result=mapping_graph(w,'p','m','sql')
    assert result.data['records']==[] and result.data['deferred']['index']==0


def test_trace_barrier_checks_failure_after_final_queue_drain():
    from app.agent_runs.trace_writer import DurableTraceWriter
    writer=object.__new__(DurableTraceWriter);writer._failure=None
    class Queue:
        @property
        def unfinished_tasks(self):
            writer._failure=RuntimeError('failed final commit')
            return 0
    writer._queue=Queue()
    with pytest.raises(RuntimeError,match='trace writer failed'):writer.flush()


def test_control_connection_cleanup_is_bounded_and_never_closes_active_io():
    from app.agent_runs.service_connections import ServiceConnection
    entered=Event();release=Event();closed=Event()
    client=SimpleNamespace(session=SimpleNamespace(),close=lambda:closed.set())
    connection=ServiceConnection(lambda:client,'test',timeout_seconds=1)
    thread=Thread(target=lambda:connection.execute(lambda _: (entered.set(),release.wait(2)),operation='read',read_only=True))
    thread.start();assert entered.wait(1)
    started=time.monotonic();assert not connection.close(timeout=.01)
    assert time.monotonic()-started<.2 and not closed.is_set()
    release.set();thread.join(1);assert connection.close(timeout=1) and closed.is_set()


def test_multischema_current_selection_is_one_estate_not_a_false_ambiguity():
    w=bench();result=resolve(w,{'authorized_source_scope':['CRM.RAW.ACCOUNT','CRM.REF.USER']})
    assert result.data['resolution']=='resolved'
    assert len(result.data['recommended_scopes'])==2
    w._session.sql.assert_not_called()


def test_saved_reference_resolution_preserves_case_and_component_dots():
    from app.agent_tools.source_readiness import resolve_visible_references
    sources=['"Db"."Mixed.Schema"."Account"','"Db"."Mixed.Schema"."ACCOUNT"']
    found,missing=resolve_visible_references(['"Mixed.Schema"."Account"'],sources)
    assert found==[sources[0]] and missing==[]


def test_actual_runtime_returns_evidence_backed_scope_question_without_plan_validation():
    from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
    from langchain_core.messages import AIMessage
    from app.agent_runtime.deepagents_runtime import DeepAgentsRuntime
    from app.agent_runtime.interface import RuntimeInvocation
    from app.agent_runs.models import EffortLevel
    from app.migration_workflow.graph import build_migration_graph
    class Model(FakeMessagesListChatModel):
        def bind_tools(self,tools,**kwargs):return self
    model=Model(responses=[AIMessage(content='',tool_calls=[{'id':'estate','name':'resolve_source_scope','args':{'hint':'firm a'}}]),AIMessage(content='[FINAL] Two estates match the request.')])
    w=bench()
    runtime=DeepAgentsRuntime(model=model,migration_graph=build_migration_graph(),workbench=w,budget=ExecutionBudget(model_limit=8,tool_limit=20))
    result=runtime.invoke(RuntimeInvocation(run_id='scope-question',thread_id='scope-question',prompt='Plan a household mapping using firm a sources.',effort=EffortLevel.MEDIUM,
        workflow_input={'run_mode':'plan','intent':'NEW_MIGRATION_TASK','authorized_schemas':['CRM.FIRM_A_RAW','CRM.FIRM_A_CURATED']}))
    assert result.status=='AWAITING_INPUT'
    choices=result.workflow_state['__interrupt__'][0]['choices']
    assert len(choices)==2 and all('FIRM_A_' in option['label'] for option in choices)
    assert runtime._registry.plan_validation_failure is None
    w._session.sql.assert_not_called()


def test_saved_graph_summary_carries_complete_sql_and_reuses_immutable_research():
    w=bench();calls=[]
    w.get_project_context=lambda _: ToolResult(status='succeeded',summary='project',data={'mappings':[{'sttm_id':'1'}]})
    sql='WITH C AS (SELECT ID FROM CRM.S.T) SELECT ID FROM C'
    def detail(*args):
        calls.append(args)
        return SimpleNamespace(latest_snapshot={'mapping_sql':sql},sources=[],mapping_rows=[],sttm=SimpleNamespace(status='PUBLISHED',target_table='DW.S.T'))
    w._precedent_detail=detail
    assert mapping_graph(w,'p','1').data['mapping_sql']==sql
    mapping_graph(w,'p','1',section='ctes')
    assert len(calls)==1


def test_read_only_profile_excludes_migration_schemas_and_keeps_authorized_reads(monkeypatch):
    import app.agent_runtime.deepagents_runtime as module
    captured={}
    monkeypatch.setattr(module,'create_deep_agent',lambda **kwargs:captured.update(kwargs) or SimpleNamespace())
    module.DeepAgentsRuntime(model=SimpleNamespace(),migration_graph=SimpleNamespace(),budget=ExecutionBudget(model_limit=4,tool_limit=10),tool_profile='read_only_qa')
    names={tool.name for tool in captured['tools']}
    assert {'read_mapping_definition','read_stored_semantic_context','resolve_source_scope'}<=names
    assert 'validate_migration_plan' not in names and not captured['subagents']
    assert len(captured['system_prompt'])<15000


def test_technical_runtime_failure_is_not_converted_into_review_success():
    from app.agent_runs.models import AgentActor, RunCreateRequest, RunStatus
    from app.agent_runs.repository import InMemoryAgentRunRepository
    from app.agent_runs.service import AgentRunService
    from app.agent_runs.worker import AgentWorker
    from app.agent_runtime.interface import RuntimeResult
    repo=InMemoryAgentRunRepository();service=AgentRunService(repo)
    run=service.create_run(RunCreateRequest(prompt='Plan a mapping'),AgentActor(app_user_id='u',effective_role='R'))
    runtime=SimpleNamespace(invoke=lambda invocation:RuntimeResult(status='FAILED',safe_summary='Verified findings retained.',workflow_state={'status':'FAILED','error_code':'DEEP_PLAN_STALLED','assistant_message':'Verified findings retained.'},model_calls_used=2,tool_calls_used=3,budget_usage={}))
    assert AgentWorker(repo,None,worker_id='test',runtime_factory=lambda current:(runtime,lambda:None)).run_once()
    saved=repo.get_run(run.run_id)
    assert saved.status is RunStatus.FAILED and saved.error_code=='DEEP_PLAN_STALLED'


def test_historical_source_roles_require_all_current_contracts_before_preparation():
    w=bench();calls=[]
    w.inspect_table_contract=lambda table:ToolResult(status='succeeded',summary='contract',data={'table':table,'columns':['ID']})
    w.prepare_migration_evidence=lambda context,**kwargs:calls.append(kwargs) or ToolResult(status='succeeded',summary='prepared')
    ctx={'run_id':'r','intent':'NEW_MIGRATION_TASK','authorized_schemas':['CRM.S','DW.S'],'authorized_target_scope':['DW.S.T']}
    reg=registry(w,ctx)
    graph=ToolResult(status='succeeded',summary='graph',data={'target_table':'DW.S.T','sources':['CRM.S.A','CRM.S.B'],'sttm_id':'1'})
    reg._meaningful_progress('read_mapping_graph',graph,{})
    tools={t.name:t for t in reg.tools()}
    tools['inspect_table_contract'].invoke({'table_fqn':'DW.S.T'})
    tools['inspect_table_contract'].invoke({'table_fqn':'CRM.S.A'})
    assert not calls
    tools['inspect_table_contract'].invoke({'table_fqn':'CRM.S.B'})
    assert calls[0]['source_tables']==['CRM.S.A','CRM.S.B']
    assert not ctx.get('authorized_source_scope')  # proposal never becomes a selection


def test_batch_contract_timeout_retains_native_diagnostics_and_auth_is_not_swallowed():
    from app.core.exceptions import DelegatedCredentialsRotated
    w=bench();error=RuntimeError('private query');error.sql_error_code=630;error.sfqid='query-1'
    w.inspect_table_contract=Mock(side_effect=error)
    reg=registry(w,{'run_id':'r','authorized_schemas':['CRM.S']})
    tool=next(t for t in reg.tools() if t.name=='inspect_table_contracts_batch')
    result=tool.invoke({'table_fqns':['CRM.S.A']})
    failed=result['data']['failures'][0]
    assert failed['category']=='timeout' and failed['diagnostics']['query_id']=='query-1'
    w.inspect_table_contract.side_effect=DelegatedCredentialsRotated('Same identity rotated')
    with pytest.raises(DelegatedCredentialsRotated):tool.invoke({'table_fqns':['CRM.S.B']})


def test_schema_inventory_uses_the_shared_two_broad_batch_allowance():
    from app.agent_tools.catalog_discovery import _caller_schema_scopes
    w=bench();reg=registry(w,{'run_id':'r'})
    reg._broad_batches=2
    assert _caller_schema_scopes(w,{},set())==([],True)
    w._session.sql.assert_not_called()


def test_source_scope_business_hint_ignores_generic_source_words():
    w=bench([{'database_name':'CRM','name':'SCH_NORTH_RAW'},{'database_name':'CRM','name':'SCH_OTHER_RAW'}])
    result=resolve(w,{},hint='sources for north firm')
    assert result.data['resolution']=='resolved'
    assert result.data['recommended_scope']['schema']=='SCH_NORTH_RAW'


def test_answering_estate_choice_does_not_resume_a_nonexistent_migration_checkpoint():
    from app.agent_runtime.deepagents_runtime import DeepAgentsRuntime
    from app.agent_runtime.interface import RuntimeInvocation
    from app.agent_runs.models import EffortLevel
    reg=registry(bench(),{'run_id':'r','authorized_schemas':['CRM.RAW','CRM.CURATED']})
    reg._source_resolution={'resolution':'ambiguous','candidates':[{'database':'CRM','schema':'RAW'},{'database':'CRM','schema':'CURATED'}]}
    runtime=SimpleNamespace(_registry=reg,_workflow_checkpoint_started=lambda invocation:False,
        _trusted_context=lambda:{'authorized_schemas':['CRM.RAW','CRM.CURATED']})
    invocation=RuntimeInvocation(run_id='r',thread_id='r',prompt='Plan it',effort=EffortLevel.LIGHT,
        resume_value={'source_scope':{'database':'CRM','schema':'RAW'}},workflow_input={})
    assert DeepAgentsRuntime._resume_source_scope(runtime,invocation)
    assert reg._source_resolution['recommended_scope']['schema']=='RAW'
    assert invocation.workflow_input['source_estate_answered']
    reg._source_resolution={'resolution':'ambiguous','candidates':[{'database':'CRM','schema':'RAW'}]}
    invocation.resume_value={'source_scope':{'database':'OTHER','schema':'RAW'}}
    with pytest.raises(ValueError):DeepAgentsRuntime._resume_source_scope(runtime,invocation)


def test_no_progress_is_counted_per_model_decision_after_tool_receipts():
    from langchain_core.messages import AIMessage, ToolMessage
    from app.agent_runtime.deepagents_runtime import DeepAgentsRuntime
    reg=registry(bench(),{'run_id':'r'});runtime=SimpleNamespace(_registry=reg,_budget=reg._budget)
    for index in range(2):
        decision=AIMessage(id=str(index),content='',tool_calls=[{'id':str(index),'name':'inspect_workbench_context','args':{}}])
        assert not DeepAgentsRuntime._model_decision_stalled(runtime,[decision])  # still pending
        assert DeepAgentsRuntime._model_decision_stalled(runtime,[decision,ToolMessage(content='unchanged',tool_call_id=str(index))]) is (index==1)
    reg._budget.record_progress()
    assert not DeepAgentsRuntime._model_decision_stalled(runtime,[AIMessage(id='new',content='New evidence')])
    assert reg._recovery_state['model_stalls']==0


def test_reused_handler_does_not_carry_saved_graphs_into_a_different_authority():
    w=bench();registry(w,{'run_id':'r','effective_role':'R1'})
    w._orientation_graph_reads={('project','p'):'old'}
    w._catalog_discovery_queries=24
    registry(w,{'run_id':'r','effective_role':'R2'})
    assert not getattr(w,'_orientation_graph_reads',{})
    assert getattr(w,'_catalog_discovery_queries',0)==0


def test_large_saved_graph_summary_defers_whole_sources_and_cannot_select_partial_graph():
    w=bench();w.get_project_context=lambda _:ToolResult(status='succeeded',summary='p',data={'mappings':[{'sttm_id':'m'}]})
    sources=['CRM.S.T_'+str(index)+'_'+'x'*200 for index in range(200)]
    w._precedent_detail=lambda *args:SimpleNamespace(latest_snapshot={},sources=sources,mapping_rows=[],sttm=SimpleNamespace(status='PUBLISHED',target_table='DW.S.T'))
    result=mapping_graph(w,'p','m')
    assert not result.data['sources_complete'] and result.data['source_count']==200
    assert result.data['sources']==sources[:result.data['deferred_sources_offset']]
    reg=registry(w,{'run_id':'r'})
    reg._meaningful_progress('read_mapping_graph',result,{})
    assert not getattr(reg,'_proposed_graphs',{})


def test_estate_answer_restores_stored_options_even_when_optional_knowledge_is_unavailable():
    from app.agent_runtime.deepagents_runtime import DeepAgentsRuntime
    from app.agent_runtime.interface import RuntimeInvocation
    from app.agent_runs.models import EffortLevel
    reg=registry(bench(),{'run_id':'r','authorized_schemas':['CRM.RAW','CRM.CURATED']})
    runtime=SimpleNamespace(_registry=reg,_workflow_checkpoint_started=lambda _:False,
        _trusted_context=lambda:{'authorized_schemas':['CRM.RAW','CRM.CURATED']})
    question={'category':'confidence_gate','subject_keys':['source_estate'],'choices':[
        {'selection_payload':{'source_scope':{'database':'CRM','schema':'RAW'}}},
        {'selection_payload':{'source_scope':{'database':'CRM','schema':'CURATED'}}}]}
    invocation=RuntimeInvocation(run_id='r',thread_id='r',prompt='Plan it',effort=EffortLevel.LIGHT,
        resume_value={'source_scope':{'database':'CRM','schema':'RAW'}},workflow_input={'answered_question':question})
    assert DeepAgentsRuntime._resume_source_scope(runtime,invocation)
    assert reg._source_resolution['resolution']=='resolved'
    reg._source_resolution=None;invocation.resume_value={'decision':'other','feedback':'Use another current source design'}
    assert DeepAgentsRuntime._resume_source_scope(runtime,invocation)
    assert reg._source_resolution['resolution']=='researching_alternative'


def test_saved_driver_evidence_preserves_cte_role_without_inventing_a_join():
    from app.agent_tools.source_orientation import preserve_saved_driver
    cte={'id':'cte1','name':'PARSED_AMOUNT','sql':'SELECT ID, TRY_TO_NUMBER(CENTS) AS N FROM CRM.S.A'}
    result=preserve_saved_driver([dict(cte)],saved_driver='cte1',parsed_driver='PARSED_AMOUNT',physical_driver_matches=True)
    assert result[0]['is_driving_source'] and result[0]['sql']==cte['sql']
    untouched=preserve_saved_driver([dict(cte)],saved_driver='cte1',parsed_driver='PARSED_AMOUNT',physical_driver_matches=False)
    assert 'is_driving_source' not in untouched[0]
    existing=preserve_saved_driver([dict(cte),{'id':'other','name':'OTHER','is_driving_source':True}],
        saved_driver='cte1',parsed_driver='PARSED_AMOUNT',physical_driver_matches=True)
    assert 'is_driving_source' not in existing[0]  # explicit current choice wins


def test_model_timing_separates_mandatory_receipt_from_provider_call(monkeypatch):
    from app.agent_runtime.execution import SharedBudgetMiddleware
    import app.agent_runtime.execution as module
    times=iter([1.0,1.03,1.04]);monkeypatch.setattr(module.time,'perf_counter',lambda:next(times))
    events=[];middleware=SharedBudgetMiddleware(ExecutionBudget(model_limit=4,tool_limit=10),trace=lambda *args:events.append(args))
    middleware._focus_requested_submission=lambda request:request
    middleware._usage=lambda *args:{}
    middleware._check_complete_output=lambda *args:None
    middleware.wrap_model_call(SimpleNamespace(),lambda request:SimpleNamespace())
    metrics=next(event[3]['metrics'] for event in events if event[0]=='model.completed')
    assert metrics['pre_dispatch_persistence_ms']==30 and metrics['duration_ms']==10


def test_failed_mandatory_model_receipt_blocks_provider_even_without_usage_callback():
    from app.agent_runs.trace_writer import DurableTraceWriter
    from app.agent_runs.models import AgentRunEvent
    from app.agent_runtime.execution import SharedBudgetMiddleware
    provider=Mock()
    service=SimpleNamespace(build_event=lambda run,event,*args,**kw:AgentRunEvent(event_id='e',run_id='r',sequence=1,event_type=event,status='running',safe_summary='Starting',data=kw.get('data') or {}),
        repository=SimpleNamespace(append_events=Mock(side_effect=RuntimeError('commit failed'))))
    writer=DurableTraceWriter(service,SimpleNamespace(run_id='r'),flush_interval_seconds=.01)
    middleware=SharedBudgetMiddleware(ExecutionBudget(model_limit=3,tool_limit=3),trace=writer)
    middleware._focus_requested_submission=lambda request:request
    try:
        with pytest.raises(RuntimeError,match='trace writer failed'):
            middleware.wrap_model_call(SimpleNamespace(),provider)
        provider.assert_not_called()
    finally:
        with pytest.raises(RuntimeError):writer.close(timeout=.2)


def test_plan_failures_do_not_leak_into_a_different_run():
    r=registry(bench(),{'run_id':'old'})
    r._plan_validation_failure={'attempts':3,'error_code':'old'}
    r.begin_run({'run_id':'new'})
    assert r.plan_validation_failure is None


def test_unpublished_agent_working_copy_is_not_accepted_precedent():
    from app.agent_tools.source_orientation import unpublished_agent_draft
    generated={'status':'IN_PROGRESS','metadata':{'draft_only':True,'migration_run_id':'old-run'}}
    assert unpublished_agent_draft(generated)
    assert not unpublished_agent_draft({**generated,'status':'COMPLETE'})
    assert not unpublished_agent_draft({'status':'IN_PROGRESS','metadata':{}})


def test_project_orientation_keeps_working_copies_visible_after_accepted_designs():
    from app.agent_tools.workbench import WorkbenchWorkflowHandlers
    w=bench();w._tool=lambda *_:None
    def record(**data):return SimpleNamespace(model_dump=lambda **_:data)
    w._projects=SimpleNamespace(get_project=lambda _:record(project_id='p'),
        list_sttms=lambda _:[record(sttm_id='generated',status='DRAFT',metadata={'draft_only':True,'migration_run_id':'r'}),
                            record(sttm_id='manual',status='DRAFT',metadata={}),
                            record(sttm_id='published',status='COMPLETE',metadata={})],list_project_links=lambda _:[])
    result=WorkbenchWorkflowHandlers.get_project_context(w,'p')
    assert [value['sttm_id'] for value in result.data['mappings']]==['published','manual','generated']


def test_source_estate_uses_only_active_published_semantic_registry_rows():
    w=bench([{'DATABASE_NAME':'CRM','SCHEMA_NAME':'FIRM_A_RAW'}]);w._tool=lambda *_:None
    w._settings.resolved_semantic_native_views_table='META.CONTROL.SEM_NATIVE_VIEWS'
    result=resolve(w,{},hint='firm')
    assert result.data['resolution']=='resolved'
    assert "UPPER(STATUS) = 'ACTIVE'" in w._session.sql.call_args.args[0]

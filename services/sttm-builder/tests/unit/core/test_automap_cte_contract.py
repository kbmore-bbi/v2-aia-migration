from copy import deepcopy

import pytest
from sqlglot import exp, parse_one

from app.core.automap_cte_contract import hydrate_authored_cte_graph
from app.schema.sttm_builder import STTMBuilderEnvelopeRequest


def request(child="SELECT p.X47 FROM p", *, parent="SELECT X47 FROM D.S.T"):
    sql = f"WITH p AS ({parent}), c AS ({child}) SELECT c.X47 FROM c"
    return STTMBuilderEnvelopeRequest.model_validate({"operation": "sttm.auto_map", "data": {"intent": "AUTO_MAP"},
        "context": {"workspace_context": {"mapping_sql": sql}, "relation_graph": {"nodes": [
            {"relation_id": "t", "alias": "t", "kind": "PHYSICAL_TABLE",
             "table": {"database": "D", "schema": "S", "table": "T"}, "output_columns": [{"name": "X47"}]},
            {"relation_id": "p", "alias": "dp", "kind": "DERIVED_SOURCE", "original_cte_name": "p",
             "parent_relation_ids": ["t"], "sql_text": "SELECT * FROM p", "output_columns": [{"name": "X47"}]},
            {"relation_id": "c", "alias": "dc", "kind": "DERIVED_SOURCE", "original_cte_name": "c",
             "parent_relation_ids": ["p"], "sql_text": sql.rsplit(" SELECT c.X47 FROM c", 1)[0] + " SELECT * FROM c",
             "output_columns": [{"name": "X47"}]}]}}})


@pytest.mark.parametrize("child", ["SELECT p.X47 FROM p", "SELECT a.X47 FROM p AS a",
    "SELECT p.X47 FROM p WHERE EXISTS (WITH p AS (SELECT 1 AS X47) SELECT p.X47 FROM p)"])
def test_scoped_rebinding_preserves_qualifiers_aliases_and_shadowing(child):
    req = request(child)
    original = deepcopy(req.model_dump())
    hydrated = hydrate_authored_cte_graph(req)
    body = parse_one(hydrated.context.relation_graph.nodes[-1].sql_text, read="snowflake")
    tables = list(body.find_all(exp.Table))
    parent = next(table for table in tables if table.name == "dp")
    assert parent.alias.upper() == ("A" if " AS a" in child else "P")
    assert all(column.table.upper() in {"A", "P"} for column in body.find_all(exp.Column))
    if "EXISTS" in child:
        assert any(table.name == "P" for table in tables)  # local CTE stays local
    assert hydrate_authored_cte_graph(hydrated).model_dump() == hydrated.model_dump()
    assert req.model_dump() == original


@pytest.mark.parametrize("changed", ["SELECT X47 FROM D.S.T WHERE 1=0", "SELECT X47+1 AS X47 FROM D.S.T",
                                    "SELECT X47 FROM D.S.OTHER", "SELECT X47 AS HIDDEN FROM D.S.T"])
def test_actual_definition_mutation_is_rejected_even_with_matching_old_hash(changed):
    req = hydrate_authored_cte_graph(request())
    req.context.relation_graph.nodes[1].sql_text = changed
    with pytest.raises(ValueError, match="body differs"):
        hydrate_authored_cte_graph(req)
    from app.core.automap_fast_context import validate_derived_output_contracts
    with pytest.raises(ValueError, match="body differs"):
        validate_derived_output_contracts(req, None)


def test_self_contained_wrapper_dependency_mutation_is_rejected():
    req = request()
    req.context.relation_graph.nodes[-1].sql_text = req.context.relation_graph.nodes[-1].sql_text.replace(
        "SELECT X47 FROM D.S.T", "SELECT X47 FROM D.S.T WHERE 1=0")
    with pytest.raises(ValueError, match="dependency differs"):
        hydrate_authored_cte_graph(req)


def test_quoted_parent_case_and_column_qualifier_survive_rebinding():
    req = request()
    for node in req.context.relation_graph.nodes[1:]:
        node.sql_text = node.sql_text.replace("p", '"Parent"')
    req.context.relation_graph.nodes[1].original_cte_name = '"Parent"'
    req.context.workspace_context.mapping_sql = req.context.workspace_context.mapping_sql.replace("p", '"Parent"')
    req.context.workspace_context.raw_mapping_sql = req.context.workspace_context.mapping_sql
    hydrated = hydrate_authored_cte_graph(req)
    sql = hydrated.context.relation_graph.nodes[-1].sql_text
    assert '"Parent".X47' in sql and 'dp AS "Parent"' in sql


def test_filtered_outer_wrapper_is_not_discarded():
    req = request()
    req.context.relation_graph.nodes[-1].sql_text += " WHERE 1=0"
    with pytest.raises(ValueError, match="body differs"):
        hydrate_authored_cte_graph(req)


def test_distinct_quoted_output_case_is_not_collapsed_by_contract_validation():
    from app.core.automap_fast_context import validate_derived_output_contracts
    req = STTMBuilderEnvelopeRequest.model_validate({"operation": "sttm.auto_map", "data": {"intent": "AUTO_MAP"},
        "context": {"workspace_context": {"mapping_sql": 'WITH c AS (SELECT 1 AS "a", 2 AS "A") SELECT * FROM c',
                                          "driving_relation_id": "c"},
                    "relation_graph": {"nodes": [{"relation_id": "c", "alias": "dc", "kind": "DERIVED_SOURCE",
                        "original_cte_name": "c", "sql_text": "SELECT * FROM c", "output_columns": [
                            {"name": "a", "sql_name": '"a"'}, {"name": "A", "sql_name": '"A"'}]}]}}})
    hydrated = hydrate_authored_cte_graph(req)
    assert set(validate_derived_output_contracts(hydrated, None)) == {"c"}

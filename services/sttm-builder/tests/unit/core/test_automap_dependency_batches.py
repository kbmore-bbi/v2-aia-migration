from types import SimpleNamespace

from app.core.automap_batching import dependency_batches
from app.schema.sttm_builder import STTMBuilderEnvelopeRequest
from tests.unit.core.test_automap_retrieval import payload


def test_dependency_overlap_groups_targets_without_duplicates_or_hardcoded_names():
    value = payload(8, description_size=0)
    value["context"].pop("learning_context")
    req = STTMBuilderEnvelopeRequest.model_validate(value)
    rows = [{"target_column": f"NAME{index}", "source_columns": [f"source{index // 2}.VALUE"]}
            for index in range(8)]
    req.context.learning_context = SimpleNamespace(mapping_precedents=[SimpleNamespace(mappings=rows)])
    batches = dependency_batches(req, 4)
    assert len(batches) == 4
    assert [len(batch) for batch in batches] == [2] * 4
    assert len({item.target_attribute for batch in batches for item in batch}) == 8
    for batch in batches:
        assert int(batch[0].target_attribute[4:]) // 2 == int(batch[1].target_attribute[4:]) // 2
    assert batches == dependency_batches(req, 4)
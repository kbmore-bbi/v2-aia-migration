import json
from pathlib import Path

import yaml

from app.core.automap_tools import normalize_delegation

ROOT = Path(__file__).resolve().parents[5]


def test_source_search_more_example_matches_runtime_schema():
    spec = yaml.safe_load((ROOT / "infra/snowflake/agents/agent_spec_source_mapping.yaml").read_text(encoding="utf-8"))
    text = spec["instructions"]["orchestration"]
    start = text.index('{"meta":{"delegation":{"tool":"SearchMappingEvidence"')
    example, _end = json.JSONDecoder().raw_decode(text[start:])
    delegation = example["meta"]["delegation"]
    result = normalize_delegation(delegation, "<exact>")
    assert result["targets"] == ["LEGACY_ID__C", "NAME"] and result["operation"] == "search_more"
    assert spec["models"]["orchestration"] == "claude-haiku-4-5"
    assert spec["orchestration"]["budget"] == {"seconds": 200, "tokens": 16000}
    for phrase in ("Primary and mandatory corrections cannot be evicted", "IDs alone are not SQL",
                   "Missing selected snapshot blocks substitution", "budget_exhausted"):
        assert phrase in text


def test_specialist_and_fir_specs_preserve_execution_authority():
    for file, phrases in {
        "agent_spec_transformation_rule.yaml": ["backend-owned batched specialist", "never reselect sources", "exact_record_dictionary"],
        "agent_spec_fir_system.yaml": ["non-authoritative", "preserve original", "FIR_CANONICAL_HISTORY_V1"],
    }.items():
        text = yaml.safe_load((ROOT / "infra/snowflake/agents" / file).read_text(encoding="utf-8"))["instructions"]["orchestration"]
        for phrase in phrases:
            assert phrase.lower() in text.lower()
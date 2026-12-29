from app.rule_engine import analyze_rules


def test_rule_engine_keeps_quotes_and_open_decisions():
    source = "Build a modern website quickly. The budget is $500."
    result = analyze_rules(source)
    assert result.analysis_mode == "rule_based"
    assert "modern" in result.verification_meta.rule_flagged_vague_terms
    assert any(x.category == "budget" for x in result.analysis.confirmed)
    assert not any(x.category == "budget" for x in result.analysis.missing)
    for item in result.analysis.confirmed + result.analysis.unclear:
        assert source[item.quote_span.start:item.quote_span.end] == item.quote


def test_non_project_has_no_invented_facts():
    result = analyze_rules("Hello, how are you doing today?")
    assert not result.analysis.confirmed
    assert result.analysis.missing

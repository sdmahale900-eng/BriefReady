from app.schemas import ModelOutput
from app.verifier import find_quote, verify


def output(**overrides):
    return ModelOutput.model_validate({"confirmed": [], "unclear": [], "missing": [],
                                       "sections": [], "checklist": [], "questions": [], **overrides})


def test_exact_and_normalized_offsets():
    source = 'Please use “Hello”   World. 🚀'
    span = find_quote(source, '"hello" world')
    assert span is not None
    assert source[span.start:span.end] == '“Hello”   World'
    assert find_quote(source, "Please").start == 0
    assert find_quote(source, "invented") is None


def test_blocks_unverified_claims_and_uses_extracts():
    result = verify("Build a booking page.", output(confirmed=[
        {"category": "deliverable", "statement": "A booking page", "quote": "booking page"},
        {"category": "budget", "statement": "Budget is $500", "quote": "$500"},
    ]))
    assert len(result.analysis.confirmed) == 1
    assert result.analysis.confirmed[0].statement == "booking page"
    assert result.verification_meta.rejected_unverified_claims_count == 1
    assert all("$500" not in i.text for s in result.brief.sections for i in s.items)


def test_missing_has_no_quote_and_fixed_value():
    result = verify("Build a booking page.", output(missing=[{
        "category": "budget", "statement": "Budget", "quote": "booking page",
        "value": "$500", "quote_span": {"start": 0, "end": 5},
    }]))
    assert result.analysis.missing[0].value == "To be confirmed"
    line = next(i for s in result.brief.sections for i in s.items if i.status == "missing")
    assert line.quote is None and line.quote_span is None


def test_vague_terms_are_flagged_with_original_spans():
    source = "Build a modern site ASAP, quickly. A modernization plan is separate."
    result = verify(source, output())
    assert result.verification_meta.rule_flagged_vague_terms == ["modern", "asap", "quickly"]
    for item in result.analysis.unclear:
        assert source[item.quote_span.start:item.quote_span.end] == item.quote
    assert len(result.analysis.unclear) == 3


def test_vague_confirmed_is_downgraded():
    result = verify("Build a modern website.", output(confirmed=[
        {"category": "deliverable", "statement": "Modern website", "quote": "modern website"}]))
    assert not result.analysis.confirmed
    assert result.analysis.unclear

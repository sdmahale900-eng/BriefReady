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


def test_xml_escaped_quote_matches_original():
    source = "Build a Q&A page with response time < 2s."
    result = verify(source, output(confirmed=[
        {"category": "deliverable", "statement": "Q&A page", "quote": "Q&amp;A page"},
        {"category": "constraint", "statement": "response time < 2s", "quote": "response time &lt; 2s"},
    ]))
    assert [c.quote for c in result.analysis.confirmed] == ["Q&A page", "response time < 2s"]
    assert result.verification_meta.rejected_unverified_claims_count == 0


def test_rejects_punctuation_only_and_deduplicates_confirmed():
    source = "Build a website."
    result = verify(source, output(confirmed=[
        {"category": "deliverable", "statement": "dot", "quote": "."},
        {"category": "deliverable", "statement": "website", "quote": "website"},
        {"category": "deliverable", "statement": "website again", "quote": "website"},
    ]))
    assert [c.quote for c in result.analysis.confirmed] == ["website"]
    assert result.verification_meta.rejected_unverified_claims_count == 1


def test_best_sign_off_not_flagged_as_vague():
    source = "Build a website.\nBest regards,\nAlex"
    result = verify(source, output())
    assert "best" not in result.verification_meta.rule_flagged_vague_terms


def test_vague_terms_categorized_into_matching_sections():
    source = "Build a modern website quickly with an affordable price."
    result = verify(source, output())
    by_quote = {u.quote.lower(): u.category for u in result.analysis.unclear}
    assert by_quote["modern"] == "style"
    assert by_quote["quickly"] == "timeline"
    assert by_quote["affordable"] == "budget"
    section_titles = {s.title: [i.text.lower() for i in s.items] for s in result.brief.sections}
    assert "quickly" in section_titles["Timeline & Deadlines"]
    assert "affordable" in section_titles["Budget & Constraints"]


def test_missing_statements_are_clean_noun_phrases():
    result = verify("Build a website.", output(missing=[{"category": "pages", "statement": "pages"}]))
    assert result.analysis.missing[0].statement == "Pages or screens in scope"


def test_preserves_safe_other_missing_and_blocks_numeric():
    result = verify("Build a website.", output(missing=[
        {"category": "other", "statement": "SEO requirements"},
        {"category": "other", "statement": "Budget is $5000"},
    ]))
    statements = [m.statement for m in result.analysis.missing]
    assert "SEO requirements" in statements
    assert all("$5000" not in s for s in statements)


def test_safe_llm_reason_kept_and_numeric_reason_replaced():
    source = "Make it sleek and clean."
    result = verify(source, output(unclear=[
        {"category": "style", "statement": "sleek", "quote": "sleek", "reason": "No visual reference or brand style is given."},
        {"category": "style", "statement": "clean", "quote": "clean", "reason": "Costs $500 to polish."},
    ]))
    by_quote = {u.quote: u.reason for u in result.analysis.unclear}
    assert by_quote["sleek"] == "No visual reference or brand style is given."
    assert "$500" not in by_quote["clean"]


def test_category_aliases_and_slim_output_supported():
    from app.schemas import ModelOutput as MO
    parsed = MO.model_validate({
        "confirmed": [{"category": "deliverables", "statement": "website", "quote": "website"}],
        "unclear": [{"category": "visual", "statement": "modern", "quote": "modern", "reason": "Style is left open."}],
        "missing": [{"category": "deadline", "statement": "deadline"}],
    })
    assert parsed.confirmed[0].category == "deliverable"
    assert parsed.unclear[0].category == "style"
    assert parsed.missing[0].category == "timeline"
    assert parsed.sections == [] and parsed.checklist == [] and parsed.questions == []


def test_merges_vague_timeline_into_missing_timeline_question():
    result = verify("Build a modern website quickly.", output(
        confirmed=[{"category": "deliverable", "statement": "website", "quote": "website"}],
        missing=[{"category": "features", "statement": "features"},
                 {"category": "pages", "statement": "pages"},
                 {"category": "timeline", "statement": "timeline"}],
    ))
    qs = [q.question for q in result.questions]
    assert qs[0] == "Which core features should be included?"
    assert qs[1] == "Which pages or screens are in scope?"
    assert qs[2] == "What is the target delivery date?"
    assert all("“quickly”" not in q for q in qs)

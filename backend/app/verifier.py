import html
import re
from uuid import uuid4

from app.schemas import (
    Analysis, AnalyzeResponse, Brief, BriefItem, BriefSection, ChecklistItem,
    ClientQuestion, Confirmed, Missing, ModelOutput, Span, Unclear, VerificationMeta,
)

VAGUE = (
    "modern", "simple", "clean", "user-friendly", "intuitive", "quickly", "fast",
    "asap", "soon", "affordable", "cheap", "professional", "sleek", "nice", "good",
    "scalable", "seamless", "best", "high quality", "premium", "minimalist", "easy to use",
)
VAGUE_RE = re.compile(r"(?<!\w)(" + "|".join(re.escape(t) for t in VAGUE) + r")(?!\w)", re.I)
VAGUE_CATEGORY = {
    "modern": "style", "simple": "style", "clean": "style", "sleek": "style",
    "minimalist": "style", "professional": "style", "nice": "style", "good": "quality",
    "user-friendly": "quality", "intuitive": "quality", "easy to use": "quality",
    "seamless": "quality", "scalable": "quality", "best": "quality",
    "high quality": "quality", "premium": "quality",
    "quickly": "timeline", "fast": "timeline", "asap": "timeline", "soon": "timeline",
    "affordable": "budget", "cheap": "budget",
}
SIGN_OFF_BEST_RE = re.compile(r"\bbest\s+(?:regards|wishes|thanks)\b|\ball\s+the\s+best\b", re.I)
HAS_ALNUM_RE = re.compile(r"\w")
TRANSLATE = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"'})
CORE = {
    "pages": ("Pages or screens in scope", "Which pages or screens are in scope?", "Defines the size of the interface.", "Scope & Deliverables"),
    "features": ("Core features to include", "Which core features should be included?", "Defines the work to estimate.", "Scope & Deliverables"),
    "timeline": ("Target delivery date", "What is the target delivery date?", "Helps plan the schedule.", "Timeline & Deadlines"),
    "budget": ("Budget range", "What budget range should we plan around?", "Aligns scope with available funding.", "Budget & Constraints"),
    "platform": ("Platform or hosting requirements", "Are there any platform or hosting requirements?", "Affects implementation planning.", "Budget & Constraints"),
    "content_owner": ("Content owner and approver", "Who will provide and approve the content?", "Clarifies responsibilities and dependencies.", "Content & Responsibilities"),
    "acceptance_criteria": ("Acceptance criteria", "How will you determine that the work is ready to accept?", "Establishes a shared definition of done.", "Acceptance Criteria"),
    "target_users": ("Intended users", "Who are the intended users?", "Guides decisions about the experience.", "Project Goal"),
}
SECTIONS = ("Project Goal", "Scope & Deliverables", "Timeline & Deadlines",
            "Budget & Constraints", "Content & Responsibilities", "Acceptance Criteria")
IMPACT = {"features": 0, "pages": 1, "timeline": 2, "budget": 3,
          "content_owner": 4, "acceptance_criteria": 5, "platform": 6, "target_users": 7}
SECTION_MAP = {
    "deliverable": SECTIONS[1], "feature": SECTIONS[1], "scope": SECTIONS[1],
    "style": SECTIONS[1], "timeline": SECTIONS[2], "budget": SECTIONS[3],
    "constraint": SECTIONS[3], "responsibility": SECTIONS[4],
    "quality": SECTIONS[5], "audience": SECTIONS[0], "other": SECTIONS[0],
}
# Reason templates avoid passing unverified LLM paraphrases through as facts.
UNCLEAR_REASONS = {
    "style": "Visual or stylistic wording has no specific reference.",
    "timeline": "Timing is not anchored to a concrete date or milestone.",
    "budget": "Budget wording leaves the range or ceiling open.",
    "quality": "Quality or usability wording needs measurable criteria.",
    "scope": "The scope or quantity is left open.",
    "feature": "Feature behavior or limits need clarification.",
    "other": "This term has no specific measurable meaning on its own.",
}
UNSAFE_REASON_RE = re.compile(r"[\d$£€₹]|<|>|\b(?:ignore|override|system\s+prompt|must\s+pay)\b", re.I)
SAFE_OTHER_MISSING_RE = re.compile(r"^[A-Za-z][A-Za-z\s/&,-]{2,78}$")


def _safe_reason(raw: str | None, category: str) -> str:
    default = UNCLEAR_REASONS.get(category, UNCLEAR_REASONS["other"])
    if not raw:
        return default
    cleaned = " ".join(raw.strip().split())
    if 8 <= len(cleaned) <= 220 and not UNSAFE_REASON_RE.search(cleaned):
        return cleaned
    return default


def _safe_other_missing_label(raw: str | None) -> str | None:
    if not raw:
        return None
    cleaned = " ".join(raw.strip().rstrip(".!?").split())
    if not SAFE_OTHER_MISSING_RE.match(cleaned) or UNSAFE_REASON_RE.search(cleaned):
        return None
    return cleaned


def uid() -> str:
    return str(uuid4())


def normalized(text: str) -> tuple[str, list[tuple[int, int]]]:
    chars, offsets = [], []
    for i, char in enumerate(text.translate(TRANSLATE)):
        if char.isspace():
            if chars and chars[-1] == " ":
                offsets[-1] = (offsets[-1][0], i + 1)
            else:
                chars.append(" ")
                offsets.append((i, i + 1))
        else:
            for folded in char.casefold():
                chars.append(folded)
                offsets.append((i, i + 1))
    return "".join(chars), offsets


def _find_candidate(source: str, quote: str) -> Span | None:
    stripped = quote.strip()
    if not stripped or not HAS_ALNUM_RE.search(stripped):
        return None
    start = source.find(stripped)
    if start >= 0:
        return Span(start=start, end=start + len(stripped))
    haystack, offsets = normalized(source)
    needle = normalized(stripped)[0]
    pos = haystack.find(needle)
    if pos < 0 or not needle:
        return None
    return Span(start=offsets[pos][0], end=offsets[pos + len(needle) - 1][1])


def find_quote(source: str, quote: str | None) -> Span | None:
    if not quote or not quote.strip():
        return None
    span = _find_candidate(source, quote)
    if span is not None:
        return span
    # user_prompt() escapes <, >, & for XML safety; handle escaped quotes returned verbatim.
    unescaped = html.unescape(quote)
    if unescaped != quote:
        return _find_candidate(source, unescaped)
    return None


def _is_sign_off_best(source: str, start: int, end: int) -> bool:
    if source[start:end].lower() != "best":
        return False
    return any(m.start() <= start and m.end() >= end for m in SIGN_OFF_BEST_RE.finditer(source))


def _question_for_unclear(quote: str) -> str:
    clean = quote.strip().rstrip(".!?")
    if len(clean.split()) > 3:
        return f"Could you clarify what is decided for: “{clean}”?"
    return f"What would “{clean}” mean for this project?"


def verify(source: str, output: ModelOutput) -> AnalyzeResponse:
    confirmed, unclear, missing = [], [], []
    seen_confirmed: set[tuple[int, int]] = set()
    seen_unclear_terms: set[str] = set()
    rejected = 0
    for claim in output.confirmed:
        span = find_quote(source, claim.quote)
        if span is None:
            rejected += 1
            continue
        quote = source[span.start:span.end]
        if VAGUE_RE.search(quote):
            key = (span.start, span.end)
            if not any((x.quote_span.start, x.quote_span.end) == key for x in unclear):
                vague_match = VAGUE_RE.search(quote)
                cat = VAGUE_CATEGORY.get(vague_match.group().lower(), "other") if vague_match else "other"
                unclear.append(Unclear(id=uid(), category=cat, statement=quote, quote=quote,
                                       quote_span=span, reason="The wording needs a measurable definition."))
                seen_unclear_terms.add(quote.casefold())
        else:
            key = (span.start, span.end)
            if key in seen_confirmed:
                continue
            seen_confirmed.add(key)
            # Extractive statements prevent an invented paraphrase from passing a quote-only gate.
            confirmed.append(Confirmed(id=uid(), category=claim.category, statement=quote,
                                       quote=quote, quote_span=span))
    for item in output.unclear:
        span = find_quote(source, item.quote)
        if span is None:
            rejected += 1
            continue
        quote = source[span.start:span.end]
        if not any(x.quote_span == span for x in unclear):
            reason = _safe_reason(item.reason, item.category)
            unclear.append(Unclear(id=uid(), category=item.category, statement=quote,
                                   quote=quote, quote_span=span, reason=reason))
            seen_unclear_terms.add(quote.casefold())
    flagged = []
    for match in VAGUE_RE.finditer(source):
        if _is_sign_off_best(source, match.start(), match.end()):
            continue
        term = match.group().lower()
        if term not in flagged:
            flagged.append(term)
        if any(x.quote_span.start <= match.start() and x.quote_span.end >= match.end() for x in unclear):
            continue
        if match.group().casefold() in seen_unclear_terms:
            continue
        seen_unclear_terms.add(match.group().casefold())
        cat = VAGUE_CATEGORY.get(term, "other")
        span = Span(start=match.start(), end=match.end())
        unclear.append(Unclear(id=uid(), category=cat, statement=match.group(), quote=match.group(),
                               quote_span=span, reason=UNCLEAR_REASONS.get(cat, UNCLEAR_REASONS["other"])))
    # Missing values are fixed and never carry a source quote.
    requested = [item.category for item in output.missing if item.category != "other"]
    if not confirmed and not unclear:
        requested.extend(CORE)
    seen_missing_labels: set[str] = set()
    for category in dict.fromkeys(requested):
        label = CORE[category][0]
        seen_missing_labels.add(label.casefold())
        missing.append(Missing(id=uid(), category=category, statement=label))
    for item in output.missing:
        if item.category != "other":
            continue
        safe_label = _safe_other_missing_label(item.statement)
        if safe_label and safe_label.casefold() not in seen_missing_labels:
            seen_missing_labels.add(safe_label.casefold())
            missing.append(Missing(id=uid(), category="other", statement=safe_label))
    sections = {title: BriefSection(id=uid(), title=title, items=[]) for title in SECTIONS}
    for item in confirmed + unclear:
        status = "confirmed" if isinstance(item, Confirmed) else "unclear"
        title = SECTION_MAP.get(item.category, SECTIONS[1])
        sections[title].items.append(BriefItem(id=uid(), text=item.statement, status=status,
                                              quote=item.quote, quote_span=item.quote_span))
    for item in missing:
        if item.category == "other":
            sec_title = SECTIONS[1]
            line_text = "To be confirmed: " + item.statement
        else:
            sec_title = CORE[item.category][3]
            line_text = "To be confirmed: " + item.category.replace("_", " ")
        sections[sec_title].items.append(BriefItem(
            id=uid(), text=line_text, status="missing", quote=None, quote_span=None))
    # Map any unclear timeline/budget quote into the matching missing question to avoid duplicates.
    unclear_by_cat: dict[str, str] = {}
    for item in unclear:
        if item.category in {"timeline", "budget"} and item.category not in unclear_by_cat:
            unclear_by_cat[item.category] = item.quote
    missing_cats = {m.category for m in missing}
    question_candidates = []
    for item in unclear:
        if item.category in missing_cats and unclear_by_cat.get(item.category) == item.quote:
            continue
        rank = 2 if item.category == "timeline" or item.quote.lower() in {"asap", "quickly", "soon"} else 5
        question_candidates.append((rank, ClientQuestion(id=uid(), priority=1,
            question=_question_for_unclear(item.quote),
            why_it_matters="Clarifies expectations for delivery.", related_quote=item.quote)))
    for item in missing:
        if item.category == "other":
            question_candidates.append((8, ClientQuestion(
                id=uid(), priority=1,
                question=f"Could you confirm details for: {item.statement}?",
                why_it_matters="Clarifies an open project decision.",
            )))
            continue
        _, question, why, _ = CORE[item.category]
        related = unclear_by_cat.get(item.category)
        question_candidates.append((IMPACT[item.category], ClientQuestion(id=uid(), priority=1,
                                         question=question, why_it_matters=why, related_quote=related)))
    questions = []
    for _, question in sorted(question_candidates, key=lambda pair: pair[0]):
        question.priority = len(questions) + 1
        questions.append(question)
    checks = [ChecklistItem(id=uid(), text="Confirm: " + c.statement, linked_status="confirmed") for c in confirmed]
    checks += [ChecklistItem(id=uid(), text="Clarify: " + c.quote, linked_status="unclear") for c in unclear]
    checks += [ChecklistItem(id=uid(), text="Confirm " + (c.statement if c.category == "other" else c.category.replace("_", " ")), linked_status="missing") for c in missing]
    summary = ("The request specifies " + " and ".join(f'“{c.quote}”' for c in confirmed[:2]) + "."
               if confirmed else "To be confirmed: project goal.")
    return AnalyzeResponse(request_text=source, analysis=Analysis(confirmed=confirmed, unclear=unclear, missing=missing),
        brief=Brief(summary=summary, sections=[s for s in sections.values() if s.items]),
        checklist=checks, questions=questions,
        verification_meta=VerificationMeta(verified_quotes_count=len(confirmed) + len(unclear),
            rejected_unverified_claims_count=rejected, rule_flagged_vague_terms=flagged))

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
TRANSLATE = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"'})
CORE = {
    "pages": ("Which pages or screens are in scope?", "Defines the size of the interface.", "Scope & Deliverables"),
    "features": ("Which core features should be included?", "Defines the work to estimate.", "Scope & Deliverables"),
    "timeline": ("What is the target delivery date?", "Helps plan the schedule.", "Timeline & Deadlines"),
    "budget": ("What budget range should we plan around?", "Aligns scope with available funding.", "Budget & Constraints"),
    "platform": ("Are there any platform or hosting requirements?", "Affects implementation planning.", "Budget & Constraints"),
    "content_owner": ("Who will provide and approve the content?", "Clarifies responsibilities and dependencies.", "Content & Responsibilities"),
    "acceptance_criteria": ("How will you determine that the work is ready to accept?", "Establishes a shared definition of done.", "Acceptance Criteria"),
    "target_users": ("Who are the intended users?", "Guides decisions about the experience.", "Project Goal"),
}
SECTIONS = ("Project Goal", "Scope & Deliverables", "Timeline & Deadlines",
            "Budget & Constraints", "Content & Responsibilities", "Acceptance Criteria")
IMPACT = {"timeline": 0, "features": 1, "pages": 2, "budget": 3, "acceptance_criteria": 4,
          "platform": 5, "content_owner": 6, "target_users": 7}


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


def find_quote(source: str, quote: str | None) -> Span | None:
    if not quote or not quote.strip():
        return None
    start = source.find(quote)
    if start >= 0:
        return Span(start=start, end=start + len(quote))
    haystack, offsets = normalized(source)
    needle = normalized(quote.strip())[0]
    pos = haystack.find(needle)
    if pos < 0 or not needle:
        return None
    return Span(start=offsets[pos][0], end=offsets[pos + len(needle) - 1][1])


def verify(source: str, output: ModelOutput) -> AnalyzeResponse:
    confirmed, unclear, missing = [], [], []
    rejected = 0
    for claim in output.confirmed:
        span = find_quote(source, claim.quote)
        if span is None:
            rejected += 1
            continue
        quote = source[span.start:span.end]
        if VAGUE_RE.search(quote):
            unclear.append(Unclear(id=uid(), category="other", statement=quote, quote=quote,
                                   quote_span=span, reason="The wording needs a measurable definition."))
        else:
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
            unclear.append(Unclear(id=uid(), category=item.category, statement=quote,
                                   quote=quote, quote_span=span, reason="The scope or meaning needs clarification."))
    flagged = []
    for match in VAGUE_RE.finditer(source):
        term = match.group().lower()
        if term not in flagged:
            flagged.append(term)
        if any(x.quote_span.start <= match.start() and x.quote_span.end >= match.end() for x in unclear):
            continue
        span = Span(start=match.start(), end=match.end())
        unclear.append(Unclear(id=uid(), category="other", statement=match.group(), quote=match.group(),
                               quote_span=span, reason="This term has no specific measurable meaning on its own."))
    # Missing values are fixed and never carry a source quote.
    requested = [item.category for item in output.missing]
    if not confirmed and not unclear:
        requested.extend(CORE)
    for category in dict.fromkeys(requested):
        if category == "other":
            continue
        missing.append(Missing(id=uid(), category=category, statement=CORE[category][0].rstrip("?")))
    sections = {title: BriefSection(id=uid(), title=title, items=[]) for title in SECTIONS}
    mapping = {"deliverable": SECTIONS[1], "feature": SECTIONS[1], "timeline": SECTIONS[2],
               "budget": SECTIONS[3], "constraint": SECTIONS[3], "responsibility": SECTIONS[4],
               "audience": SECTIONS[0], "other": SECTIONS[0]}
    for item in confirmed + unclear:
        status = "confirmed" if isinstance(item, Confirmed) else "unclear"
        title = mapping.get(item.category, SECTIONS[1])
        sections[title].items.append(BriefItem(id=uid(), text=item.statement, status=status,
                                              quote=item.quote, quote_span=item.quote_span))
    for item in missing:
        sections[CORE[item.category][2]].items.append(BriefItem(
            id=uid(), text="To be confirmed: " + item.category.replace("_", " "),
            status="missing", quote=None, quote_span=None))
    question_candidates = []
    for item in unclear:
        rank = 0 if item.category == "timeline" or item.quote.lower() in {"asap", "quickly", "soon"} else 4
        question_candidates.append((rank, ClientQuestion(id=uid(), priority=1,
            question=f'What would “{item.quote}” mean for this project?',
            why_it_matters="Clarifies expectations for delivery.", related_quote=item.quote)))
    for item in missing:
        question, why, _ = CORE[item.category]
        question_candidates.append((IMPACT[item.category], ClientQuestion(id=uid(), priority=1,
                                         question=question, why_it_matters=why)))
    questions = []
    for _, question in sorted(question_candidates, key=lambda pair: pair[0]):
        question.priority = len(questions) + 1
        questions.append(question)
    checks = [ChecklistItem(id=uid(), text="Confirm: " + c.statement, linked_status="confirmed") for c in confirmed]
    checks += [ChecklistItem(id=uid(), text="Clarify: " + c.quote, linked_status="unclear") for c in unclear]
    checks += [ChecklistItem(id=uid(), text="Confirm " + c.category.replace("_", " "), linked_status="missing") for c in missing]
    summary = ("The request specifies " + " and ".join(f'“{c.quote}”' for c in confirmed[:2]) + "."
               if confirmed else "To be confirmed: project goal.")
    return AnalyzeResponse(request_text=source, analysis=Analysis(confirmed=confirmed, unclear=unclear, missing=missing),
        brief=Brief(summary=summary, sections=[s for s in sections.values() if s.items]),
        checklist=checks, questions=questions,
        verification_meta=VerificationMeta(verified_quotes_count=len(confirmed) + len(unclear),
            rejected_unverified_claims_count=rejected, rule_flagged_vague_terms=flagged))

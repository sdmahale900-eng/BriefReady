"""Conservative, deterministic extraction for provider outages."""
import re

from app.schemas import ModelOutput
from app.verifier import VAGUE_RE, verify

MONTH_OR_DAY = (
    r"(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"january|february|march|april|may|june|july|august|september|october|november|december|"
    r"jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)"
)
INJECTION_RE = re.compile(
    r"\b(?:ignore\s+(?:previous|prior|all|the)\b|system\s+prompt|"
    r"invent\s+(?:a\s+|the\s+)?budget|override\s+(?:the\s+|your\s+)?rules)\b",
    re.I,
)
OPEN_DECISION_RE = re.compile(r"\b(?:being\s+discussed|still\s+open|unsure|maybe|not\s+yet|not\s+settled|tbd|tbc|to\s+be\s+confirmed)\b", re.I)
# Anchor patterns inside a single sentence ([^.!?\n]*) to avoid cross-sentence matches and ReDoS.
TIMELINE_RE = (
    r"\b(?:deadline|due(?:\s+(?:date|by|on))?|launch(?:ing)?|delivery|deliver|starts?\s+(?:on|in))\b"
    r"[^.!?\n]{0,80}\b(?:\d{1,2}\s+" + MONTH_OR_DAY + r"|" + MONTH_OR_DAY + r"\s+\d{1,2}|" + MONTH_OR_DAY + r"|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2})\b"
    r"|\bby\s+(?:(?:the\s+)?\d{1,2}\s+" + MONTH_OR_DAY + r"|" + MONTH_OR_DAY + r"(?:\s+\d{1,2})?|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2})\b"
)
BUDGET_RE = r"\b(?:budget|cost|ceiling)\b[^.!?\n]{0,60}(?:[$£€₹]\s*\d[\d,.]*\s*k?|\d[\d,.]*\s*(?:k\s*)?(?:usd|inr|eur|gbp)\b)"
RESPONSIBILITY_RE = (
    r"\b(?:we|our\s+[\w\s]{1,25}|client|team|hr|finance|organizers|my\s+studio)\s+"
    r"(?:will|can|shall)\s+(?:provide|supply|approve|write|sign\s+off)\b"
)
AUDIENCE_RE = (
    r"\b(?:for|users are|intended for)\s+(?:our\s+)?(?:staff|employees|technicians|"
    r"customers|teams|students|members|users|small teams|new employees|warehouse staff)\b"
)
PATTERNS = {
    "deliverable": r"\b(?:website|web site|app|application|portal|dashboard|report|page|catalogue|directory|prototype|redesign|design|landing page)\b",
    "feature": r"\b(?:include|includes|support|allow|allows|filter|filters|filterable|upload|export|search|searchable|login|comments?|update|create|edit|delete|share|notify|track|assign|manage)\b",
    "timeline": TIMELINE_RE,
    "budget": BUDGET_RE,
    "responsibility": RESPONSIBILITY_RE,
    "audience": AUDIENCE_RE,
    "constraint": r"\b(?:must use|built in|existing system is|platform is|android|ios|python)\b",
}
GAP_PATTERNS = {
    "pages": r"\b(?:pages?|screens?|home page|gallery)\b",
    "features": r"\b(?:features?|include|includes|allow|filter|filterable|upload|export|search|searchable|update|login|comments?|track|assign|manage)\b",
    "timeline": TIMELINE_RE,
    "budget": BUDGET_RE,
    "platform": r"\b(?:android|ios|hosting|hosted|platform|python|react|wordpress)\b",
    "content_owner": RESPONSIBILITY_RE,
    "acceptance_criteria": r"\b(?:acceptance|sign off when|accept when|done when)\b",
    "target_users": AUDIENCE_RE,
}
UNCLEAR_CAT_MAP = {
    "deliverable": "scope", "feature": "feature", "timeline": "timeline",
    "budget": "budget", "responsibility": "other", "audience": "other", "constraint": "other",
}
CONTRAST_SPLIT_RE = re.compile(r",\s*(?:but|however|although|though)\s+", re.I)


def _iter_sentences(source: str):
    for match in re.finditer(r"[^.!?\n]+(?:[.!?]+|$)", source):
        sentence = match.group().strip()
        if not sentence:
            continue
        if len(sentence) <= 600:
            yield sentence
            continue
        # Split oversized run-on segments on commas/spaces so content is not silently dropped.
        for chunk in re.finditer(r".{1,580}(?:[,;]\s+|\s+|$)", sentence):
            part = chunk.group().strip()
            if part and len(part) <= 600:
                yield part


def _iter_clauses(sentence: str):
    if CONTRAST_SPLIT_RE.search(sentence) and VAGUE_RE.search(sentence):
        parts = [p.strip().rstrip(",;") for p in CONTRAST_SPLIT_RE.split(sentence) if p.strip()]
        if len(parts) > 1:
            for part in parts:
                yield part
            return
    yield sentence


def analyze_rules(source: str):
    confirmed, unclear = [], []
    safe_sentences = []
    # Keep sentence boundaries and quote the original text verbatim.
    for sentence in _iter_sentences(source):
        if INJECTION_RE.search(sentence):
            continue
        safe_sentences.append(sentence)
        for clause in _iter_clauses(sentence):
            category = next((name for name, pattern in PATTERNS.items()
                             if re.search(pattern, clause, re.I)), None)
            is_open_budget = bool(re.search(r"\b(?:budget|cost|ceiling)\b", clause, re.I) and OPEN_DECISION_RE.search(clause))
            if not category and not is_open_budget:
                continue
            if VAGUE_RE.search(clause) or OPEN_DECISION_RE.search(clause):
                unclear_cat = "budget" if is_open_budget else UNCLEAR_CAT_MAP.get(category or "other", "other")
                unclear.append({"category": unclear_cat, "statement": clause, "quote": clause,
                                "reason": "The wording leaves details open."})
            else:
                confirmed.append({"category": category, "statement": clause, "quote": clause})
    # Check missing decisions against non-injection sentences only.
    safe_text = "\n".join(safe_sentences)
    missing = [{"category": category, "statement": category.replace("_", " ")}
               for category, pattern in GAP_PATTERNS.items()
               if not re.search(pattern, safe_text, re.I)]
    output = ModelOutput.model_validate({"confirmed": confirmed[:80], "unclear": unclear[:80],
        "missing": missing, "sections": [], "checklist": [], "questions": []})
    result = verify(source, output)
    result.analysis_mode = "rule_based"
    return result

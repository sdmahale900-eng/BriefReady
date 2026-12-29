"""Conservative, deterministic extraction for provider outages."""
import re

from app.schemas import ModelOutput
from app.verifier import VAGUE_RE, verify

PATTERNS = {
    "deliverable": r"\b(?:website|web site|app|application|portal|dashboard|report|page|catalogue|prototype|design|landing page)\b",
    "feature": r"\b(?:include|includes|support|allow|allows|filter|filters|upload|export|search|login|comments)\b",
    "timeline": r"\b(?:deadline|due|launch|delivery|deliver|by)\b.*\b(?:\d|monday|tuesday|wednesday|thursday|friday|january|february|march|april|may|june|july|august|september|october|november|december)",
    "budget": r"\b(?:budget|cost|ceiling)\b.*(?:[$£€₹]\s*\d|\d\s*(?:usd|inr|eur|gbp))",
    "responsibility": r"\b(?:we|our|client|team|hr|finance)\b.*\b(?:provide|supply|approve|write|review|sign off)\b",
    "audience": r"\b(?:for|users are|intended for)\s+(?:our\s+)?(?:staff|employees|technicians|customers|teams|students|members|users|small teams|new employees|warehouse staff)\b",
    "constraint": r"\b(?:must use|built in|existing system is|platform is|android|ios|python)\b",
}
GAP_PATTERNS = {
    "pages": r"\b(?:pages?|screens?|home page|gallery)\b",
    "features": r"\b(?:features?|include|includes|allow|filter|upload|export|search)\b",
    "timeline": r"\b(?:deadline|due|launch|delivery|by)\b.*\d",
    "budget": PATTERNS["budget"],
    "platform": r"\b(?:android|ios|hosting|hosted|platform|python|react|wordpress)\b",
    "content_owner": PATTERNS["responsibility"],
    "acceptance_criteria": r"\b(?:acceptance|sign off when|accept when|done when)\b",
    "target_users": PATTERNS["audience"],
}


def analyze_rules(source: str):
    confirmed, unclear = [], []
    # Keep sentence boundaries and quote the original text verbatim.
    for match in re.finditer(r"[^.!?\n]+(?:[.!?]+|$)", source):
        sentence = match.group().strip()
        if not sentence or len(sentence) > 600:
            continue
        if re.search(r"\b(?:ignore (?:previous|prior|all|the) |system prompt|invent (?:a |the )?budget|override (?:the |your )?rules)\b", sentence, re.I):
            continue
        category = next((name for name, pattern in PATTERNS.items()
                         if re.search(pattern, sentence, re.I)), None)
        if not category:
            continue
        if VAGUE_RE.search(sentence) or re.search(r"\b(?:discussed|unsure|maybe|not yet|tbd)\b", sentence, re.I):
            unclear.append({"category": "other", "statement": sentence, "quote": sentence,
                            "reason": "The wording leaves details open."})
        else:
            confirmed.append({"category": category, "statement": sentence, "quote": sentence})
    missing = [{"category": category, "statement": category.replace("_", " ")}
               for category, pattern in GAP_PATTERNS.items()
               if not re.search(pattern, source, re.I)]
    output = ModelOutput.model_validate({"confirmed": confirmed[:80], "unclear": unclear[:80],
        "missing": missing, "sections": [], "checklist": [], "questions": []})
    result = verify(source, output)
    result.analysis_mode = "rule_based"
    return result

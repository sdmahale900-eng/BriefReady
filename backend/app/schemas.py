from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Status = Literal["confirmed", "unclear", "missing"]
ConfirmedCategory = Literal["deliverable", "feature", "constraint", "timeline", "budget", "responsibility", "audience", "other"]
UnclearCategory = Literal["style", "timeline", "scope", "budget", "quality", "feature", "other"]
MissingCategory = Literal["pages", "features", "timeline", "budget", "platform", "content_owner", "acceptance_criteria", "target_users", "other"]
SectionTitle = Literal["Project Goal", "Scope & Deliverables", "Timeline & Deadlines", "Budget & Constraints", "Content & Responsibilities", "Acceptance Criteria"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AnalyzeRequest(StrictModel):
    request_text: str = Field(min_length=10, max_length=8000)

    @field_validator("request_text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        if len(value.strip()) < 10:
            raise ValueError("Provide at least 10 non-padding characters")
        return value


CONFIRMED_ALIASES = {
    "deliverables": "deliverable", "output": "deliverable", "artifact": "deliverable",
    "features": "feature", "functionality": "feature", "capability": "feature",
    "constraints": "constraint", "requirement": "constraint", "platform": "constraint", "tech": "constraint",
    "deadline": "timeline", "date": "timeline", "schedule": "timeline", "milestone": "timeline",
    "cost": "budget", "price": "budget", "pricing": "budget", "funding": "budget",
    "owner": "responsibility", "content_owner": "responsibility", "role": "responsibility",
    "users": "audience", "target_users": "audience", "user": "audience",
}
UNCLEAR_ALIASES = {
    "visual": "style", "design": "style", "aesthetic": "style", "look": "style", "tone": "style",
    "deadline": "timeline", "timing": "timeline", "date": "timeline", "schedule": "timeline",
    "deliverable": "scope", "pages": "scope", "size": "scope",
    "cost": "budget", "price": "budget", "pricing": "budget",
    "performance": "quality", "usability": "quality", "ux": "quality",
    "features": "feature", "functionality": "feature",
}
MISSING_ALIASES = {
    "page": "pages", "page_count": "pages", "screens": "pages",
    "feature": "features", "functionality": "features", "scope": "features",
    "deadline": "timeline", "date": "timeline", "schedule": "timeline",
    "cost": "budget", "price": "budget", "pricing": "budget",
    "hosting": "platform", "tech": "platform", "stack": "platform", "technology": "platform",
    "content": "content_owner", "owner": "content_owner", "copy_owner": "content_owner", "responsibility": "content_owner",
    "acceptance": "acceptance_criteria", "definition_of_done": "acceptance_criteria", "done": "acceptance_criteria",
    "audience": "target_users", "users": "target_users", "target_audience": "target_users",
}


def _normalize_category(value: object, valid: set[str], aliases: dict[str, str]) -> object:
    if not isinstance(value, str):
        return value
    key = value.strip().lower().replace(" ", "_").replace("-", "_")
    if key in valid:
        return key
    return aliases.get(key, "other")


class Claim(StrictModel):
    category: ConfirmedCategory
    statement: str = Field(min_length=1, max_length=600)
    quote: str = Field(min_length=1, max_length=8000)

    @field_validator("category", mode="before")
    @classmethod
    def normalize_category(cls, value: object) -> object:
        return _normalize_category(
            value,
            {"deliverable", "feature", "constraint", "timeline", "budget", "responsibility", "audience", "other"},
            CONFIRMED_ALIASES,
        )


class Ambiguity(StrictModel):
    category: UnclearCategory
    statement: str = Field(min_length=1, max_length=600)
    quote: str = Field(min_length=1, max_length=8000)
    reason: str = Field(min_length=1, max_length=600)

    @field_validator("category", mode="before")
    @classmethod
    def normalize_category(cls, value: object) -> object:
        return _normalize_category(
            value,
            {"style", "timeline", "scope", "budget", "quality", "feature", "other"},
            UNCLEAR_ALIASES,
        )


class Gap(StrictModel):
    category: MissingCategory
    statement: str = Field(min_length=1, max_length=300)

    @field_validator("category", mode="before")
    @classmethod
    def normalize_category(cls, value: object) -> object:
        return _normalize_category(
            value,
            {"pages", "features", "timeline", "budget", "platform", "content_owner", "acceptance_criteria", "target_users", "other"},
            MISSING_ALIASES,
        )

    @model_validator(mode="before")
    @classmethod
    def discard_source_fields(cls, value):
        if isinstance(value, dict):
            return {key: item for key, item in value.items()
                    if key not in {"quote", "quote_span", "value"}}
        return value


class DraftLine(StrictModel):
    text: str = Field(min_length=1, max_length=600)
    status: Status
    quote: str | None = None


class DraftSection(StrictModel):
    title: SectionTitle
    items: list[DraftLine] = Field(max_length=40)


class Check(StrictModel):
    text: str = Field(min_length=1, max_length=400)
    linked_status: Status


class Question(StrictModel):
    priority: int = Field(ge=1, le=500)
    question: str = Field(min_length=1, max_length=500)
    why_it_matters: str = Field(min_length=1, max_length=500)
    related_quote: str | None = None


class LLMExtractionSchema(StrictModel):
    """Slim schema sent to the LLM — avoids wasting tokens on server-built fields."""
    confirmed: list[Claim] = Field(max_length=80)
    unclear: list[Ambiguity] = Field(max_length=80)
    missing: list[Gap] = Field(max_length=40)


class ModelOutput(StrictModel):
    confirmed: list[Claim] = Field(max_length=80)
    unclear: list[Ambiguity] = Field(max_length=80)
    missing: list[Gap] = Field(max_length=40)
    sections: list[DraftSection] = Field(default_factory=list, max_length=6)
    checklist: list[Check] = Field(default_factory=list, max_length=60)
    questions: list[Question] = Field(default_factory=list, max_length=40)


class Span(StrictModel):
    start: int
    end: int


class Confirmed(Claim):
    id: str
    quote_span: Span
    provenance: Literal["extracted"] = "extracted"


class Unclear(Ambiguity):
    id: str
    quote_span: Span
    provenance: Literal["extracted"] = "extracted"


class Missing(Gap):
    id: str
    value: Literal["To be confirmed"] = "To be confirmed"
    provenance: Literal["extracted"] = "extracted"


class Analysis(StrictModel):
    confirmed: list[Confirmed]
    unclear: list[Unclear]
    missing: list[Missing]


class BriefItem(StrictModel):
    id: str
    text: str
    status: Status
    quote: str | None
    quote_span: Span | None
    provenance: Literal["extracted"] = "extracted"


class BriefSection(StrictModel):
    id: str
    title: SectionTitle
    items: list[BriefItem]


class Brief(StrictModel):
    summary: str
    sections: list[BriefSection]


class ChecklistItem(Check):
    id: str
    checked: bool = False
    provenance: Literal["extracted"] = "extracted"


class ClientQuestion(Question):
    id: str
    provenance: Literal["extracted"] = "extracted"


class VerificationMeta(StrictModel):
    verified_quotes_count: int
    rejected_unverified_claims_count: int
    rule_flagged_vague_terms: list[str]


class AnalyzeResponse(StrictModel):
    analysis_mode: Literal["ai", "rule_based"] = "ai"
    request_text: str
    analysis: Analysis
    brief: Brief
    checklist: list[ChecklistItem]
    questions: list[ClientQuestion]
    verification_meta: VerificationMeta

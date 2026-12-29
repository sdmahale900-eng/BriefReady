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


class Claim(StrictModel):
    category: ConfirmedCategory
    statement: str = Field(min_length=1, max_length=600)
    quote: str = Field(min_length=1, max_length=8000)


class Ambiguity(StrictModel):
    category: UnclearCategory
    statement: str = Field(min_length=1, max_length=600)
    quote: str = Field(min_length=1, max_length=8000)
    reason: str = Field(min_length=1, max_length=600)


class Gap(StrictModel):
    category: MissingCategory
    statement: str = Field(min_length=1, max_length=300)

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


class ModelOutput(StrictModel):
    confirmed: list[Claim] = Field(max_length=80)
    unclear: list[Ambiguity] = Field(max_length=80)
    missing: list[Gap] = Field(max_length=40)
    sections: list[DraftSection] = Field(max_length=6)
    checklist: list[Check] = Field(max_length=60)
    questions: list[Question] = Field(max_length=40)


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

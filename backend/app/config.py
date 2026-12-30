from functools import lru_cache
import os
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

Provider = Literal["gemini", "openai", "groq", "openrouter"]
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
DEFAULT_MODELS: dict[Provider, str] = {
    "gemini": "gemini-2.5-flash",
    "openai": "gpt-4o-mini",
    "groq": "llama-3.3-70b-versatile",
    "openrouter": "openai/gpt-4o-mini",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")
    llm_provider: Provider = Field(default="gemini", validation_alias=AliasChoices("LLM_PROVIDER", "DEFAULT_LLM_PROVIDER"))
    llm_model: str = Field(default="", validation_alias=AliasChoices("LLM_MODEL", "DEFAULT_LLM_MODEL"))
    gemini_api_key: str = ""
    openai_api_key: str = ""
    groq_api_key: str = ""
    openrouter_api_key: str = ""
    allowed_origins: str = "http://localhost:5173"
    rate_limit_per_minute: int = Field(default=20, ge=1, le=10000)
    llm_timeout_seconds: float = Field(default=35, gt=0, le=300)
    enable_rule_fallback: bool = True

    @field_validator("gemini_api_key", "openai_api_key", "groq_api_key", "openrouter_api_key", "llm_model", mode="before")
    @classmethod
    def strip_strings(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def choose_model(self):
        # If LLM_PROVIDER overrides DEFAULT_LLM_PROVIDER without an explicit LLM_MODEL,
        # do not reuse DEFAULT_LLM_MODEL from a different provider.
        explicit_model = os.environ.get("LLM_MODEL", "").strip()
        other_defaults = {model for prov, model in DEFAULT_MODELS.items() if prov != self.llm_provider}
        if not self.llm_model or (not explicit_model and self.llm_model in other_defaults):
            self.llm_model = DEFAULT_MODELS[self.llm_provider]
        return self

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

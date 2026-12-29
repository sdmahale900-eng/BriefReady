from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

Provider = Literal["gemini", "openai", "groq", "openrouter"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    llm_provider: Provider = Field(default="gemini", validation_alias=AliasChoices("LLM_PROVIDER", "DEFAULT_LLM_PROVIDER"))
    llm_model: str = Field(default="", validation_alias=AliasChoices("LLM_MODEL", "DEFAULT_LLM_MODEL"))
    gemini_api_key: str = ""
    openai_api_key: str = ""
    groq_api_key: str = ""
    openrouter_api_key: str = ""
    allowed_origins: str = "http://localhost:5173"
    rate_limit_per_minute: int = 20
    llm_timeout_seconds: float = 35

    @model_validator(mode="after")
    def choose_model(self):
        if not self.llm_model:
            self.llm_model = {"gemini": "gemini-2.5-flash", "openai": "gpt-4o-mini",
                              "groq": "llama-3.3-70b-versatile",
                              "openrouter": "openai/gpt-4o-mini"}[self.llm_provider]
        return self

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

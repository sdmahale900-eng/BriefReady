import asyncio
import json

import httpx
import pytest

from app.config import Settings
from app.llm_client import LLMClient, ProviderError, ProviderTimeout

EMPTY = {"confirmed": [], "unclear": [], "missing": [], "sections": [], "checklist": [], "questions": []}


@pytest.mark.parametrize(("provider", "host"), [
    ("gemini", "generativelanguage.googleapis.com"),
    ("openai", "api.openai.com"),
    ("groq", "api.groq.com"),
    ("openrouter", "openrouter.ai"),
])
def test_provider_requests_and_single_repair(monkeypatch, provider, host):
    calls = []
    def handle(request):
        calls.append(request)
        content = "not json" if len(calls) == 1 else json.dumps(EMPTY)
        if provider == "gemini":
            return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": content}]}}]})
        return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(transport=httpx.MockTransport(handle), **kwargs))
    cfg = Settings(LLM_PROVIDER=provider, LLM_MODEL="test-model", **{provider + "_api_key": "test-key"})
    result = asyncio.run(LLMClient(cfg).analyze("Build a website."))
    assert result.confirmed == []
    assert len(calls) == 2
    assert calls[0].url.host == host


def test_invalid_response_stops_after_two_calls(monkeypatch):
    calls = []
    def handle(request):
        calls.append(request)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(transport=httpx.MockTransport(handle), **kwargs))
    cfg = Settings(LLM_PROVIDER="openai", LLM_MODEL="test-model", openai_api_key="test-key")
    with pytest.raises(ProviderError):
        asyncio.run(LLMClient(cfg).analyze("Build a website."))
    assert len(calls) == 2


def test_timeout_is_reported(monkeypatch):
    def handle(request):
        raise httpx.ReadTimeout("private details", request=request)
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(transport=httpx.MockTransport(handle), **kwargs))
    cfg = Settings(LLM_PROVIDER="openai", LLM_MODEL="test-model", openai_api_key="test-key")
    with pytest.raises(ProviderTimeout):
        asyncio.run(LLMClient(cfg).analyze("Build a website."))


def test_strips_markdown_code_fence(monkeypatch):
    def handle(request):
        fenced = "```json\n" + json.dumps(EMPTY) + "\n```"
        return httpx.Response(200, json={"choices": [{"message": {"content": fenced}}]})
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(transport=httpx.MockTransport(handle), **kwargs))
    cfg = Settings(LLM_PROVIDER="openai", LLM_MODEL="test-model", openai_api_key="test-key")
    result = asyncio.run(LLMClient(cfg).analyze("Build a website."))
    assert result.confirmed == []


def test_empty_gemini_candidates_does_not_retry(monkeypatch):
    calls = []
    def handle(request):
        calls.append(request)
        return httpx.Response(200, json={"candidates": []})
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(transport=httpx.MockTransport(handle), **kwargs))
    cfg = Settings(LLM_PROVIDER="gemini", LLM_MODEL="test-model", gemini_api_key="test-key")
    with pytest.raises(ProviderError):
        asyncio.run(LLMClient(cfg).analyze("Build a website."))
    assert len(calls) == 1


def test_provider_override_does_not_reuse_other_provider_default(monkeypatch):
    monkeypatch.delenv("LLM_MODEL", raising=False)
    monkeypatch.setenv("DEFAULT_LLM_PROVIDER", "gemini")
    monkeypatch.setenv("DEFAULT_LLM_MODEL", "gemini-2.5-flash")
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    cfg = Settings()
    assert cfg.llm_provider == "openai"
    assert cfg.llm_model == "gpt-4o-mini"

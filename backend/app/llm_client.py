import re
from urllib.parse import quote as url_quote

import httpx
from pydantic import ValidationError

from app.config import Settings
from app.prompts import SYSTEM_PROMPT, user_prompt
from app.schemas import ModelOutput

FENCE_RE = re.compile(r"^\s*```(?:json)?\s*\n?(.*?)\n?\s*```\s*$", re.S | re.I)


def _strip_code_fence(text: str) -> str:
    match = FENCE_RE.match(text)
    return match.group(1).strip() if match else text.strip()


class ProviderError(Exception):
    pass


class ProviderTimeout(ProviderError):
    pass


class LLMClient:
    def __init__(self, settings: Settings):
        self.settings = settings

    async def analyze(self, text: str) -> ModelOutput:
        cfg = self.settings
        key = getattr(cfg, cfg.llm_provider + "_api_key", "").strip()
        if not key:
            raise ProviderError("The AI provider is not configured.")
        prompt = user_prompt(text)
        try:
            async with httpx.AsyncClient(timeout=cfg.llm_timeout_seconds) as client:
                for attempt in range(2):
                    instruction = SYSTEM_PROMPT
                    if attempt:
                        instruction += "\nThe previous response was invalid. Return only valid JSON matching the schema."
                    if cfg.llm_provider == "gemini":
                        model_id = url_quote(cfg.llm_model, safe="-._")
                        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent"
                        response = await client.post(url, headers={"x-goog-api-key": key}, json={
                            "systemInstruction": {"parts": [{"text": instruction}]},
                            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                            "generationConfig": {"responseMimeType": "application/json", "temperature": 0},
                        })
                    else:
                        base = {"openai": "https://api.openai.com/v1",
                                "groq": "https://api.groq.com/openai/v1",
                                "openrouter": "https://openrouter.ai/api/v1"}[cfg.llm_provider]
                        response = await client.post(base + "/chat/completions",
                            headers={"Authorization": "Bearer " + key}, json={
                                "model": cfg.llm_model,
                                "temperature": 0,
                                "messages": [{"role": "system", "content": instruction},
                                             {"role": "user", "content": prompt}],
                                "response_format": {"type": "json_object"},
                            })
                    response.raise_for_status()
                    try:
                        payload = response.json()
                        if cfg.llm_provider == "gemini":
                            candidates = payload.get("candidates") or []
                            if not candidates:
                                raise ProviderError("The AI provider returned no candidates.")
                            parts = candidates[0].get("content", {}).get("parts") or []
                            content = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
                        else:
                            content = payload["choices"][0]["message"]["content"]
                        if not isinstance(content, str) or not content.strip():
                            raise ValueError("Empty content")
                        return ModelOutput.model_validate_json(_strip_code_fence(content))
                    except (ValueError, KeyError, IndexError, TypeError, ValidationError):
                        if attempt:
                            raise ProviderError("The AI provider returned an invalid response.") from None
        except httpx.TimeoutException:
            raise ProviderTimeout("The AI provider timed out.") from None
        except httpx.HTTPError:
            raise ProviderError("The AI provider could not complete the request.") from None
        raise ProviderError("The AI provider returned an invalid response.")

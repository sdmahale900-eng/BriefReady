import logging
from time import perf_counter

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config import get_settings
from app.llm_client import LLMClient, ProviderError, ProviderTimeout
from app.rate_limit import RateLimiter
from app.rule_engine import analyze_rules
from app.schemas import AnalyzeRequest, AnalyzeResponse
from app.verifier import verify

settings = get_settings()
app = FastAPI(title="BriefReady", docs_url=None, redoc_url=None, openapi_url=None)


class BodyLimitMiddleware:
    """Bound memory use before JSON decoding, including chunked requests."""

    def __init__(self, app: ASGIApp, max_bytes: int = 131072):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http" or scope.get("path") != "/api/analyze" or scope.get("method") != "POST":
            return await self.app(scope, receive, send)
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body.extend(message.get("body", b""))
            if len(body) > self.max_bytes:
                response = JSONResponse({"detail": "Request payload is too large."}, status_code=413)
                return await response(scope, receive, send)
            if not message.get("more_body", False):
                break
        delivered = False

        async def replay():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay, send)


app.add_middleware(BodyLimitMiddleware)
app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"], allow_credentials=False)
limiter = RateLimiter(settings.rate_limit_per_minute)
logger = logging.getLogger("briefready")


def get_client() -> LLMClient:
    return LLMClient(settings)


@app.middleware("http")
async def security_metadata(request: Request, call_next):
    start = perf_counter()
    if request.url.path == "/api/analyze" and request.method == "POST":
        ip = request.client.host if request.client else "unknown"
        if not limiter.allow(ip):
            response = JSONResponse({"detail": "Too many requests. Please try again in a minute."},
                                    status_code=429, headers={"Retry-After": "60"})
        else:
            response = await call_next(request)
    else:
        response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    logger.info("status=%s latency_ms=%d", response.status_code, (perf_counter() - start) * 1000)
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, _exc: RequestValidationError):
    # FastAPI's default validation response can echo the submitted text.
    return JSONResponse({"detail": "Provide a request between 10 and 8,000 characters."}, status_code=422)


@app.get("/api/health")
async def health():
    return {"status": "ok", "provider": settings.llm_provider}


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze(body: AnalyzeRequest, client: LLMClient = Depends(get_client)):
    try:
        output = await client.analyze(body.request_text)
        return verify(body.request_text, output)
    except ProviderTimeout:
        return analyze_rules(body.request_text)
    except ProviderError:
        return analyze_rules(body.request_text)

"""Evaluate live API output against hand-labelled synthetic requests."""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path


def norm(text: str) -> str:
    return " ".join(re.findall(r"\w+", text.casefold()))


def tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.casefold()))


def matches(a: str, b: str, *, allow_short_in_long: bool = False) -> bool:
    na, nb = norm(a), norm(b)
    if not na or not nb:
        return False
    if na == nb:
        return True
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return False
    if ta == tb:
        return True
    smaller, larger = min(len(ta), len(tb)), max(len(ta), len(tb))
    if not allow_short_in_long and smaller == 1 and larger > 2:
        return False
    overlap = len(ta & tb) / smaller
    return overlap >= 0.75 and (na in nb or nb in na or overlap >= 0.85)


def post_analyze(url: str, payload: bytes) -> dict:
    for attempt in range(3):
        req = urllib.request.Request(url, data=payload,
                                     headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=90) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < 2:
                retry_after = int(exc.headers.get("Retry-After", "60")) if exc.headers else 60
                time.sleep(min(max(retry_after, 1), 65))
                continue
            raise


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8000")
    args = parser.parse_args()
    cases = json.loads(Path(__file__).with_name("sample_requests.json").read_text(encoding="utf-8"))
    correct = predicted = expected = unsupported = missed = 0
    missing_hits = missing_total = missing_pred = 0
    fallback_cases = 0
    total_ms = 0.0
    endpoint = args.url.rstrip("/") + "/api/analyze"
    for case in cases:
        payload = json.dumps({"request_text": case["request"]}).encode()
        try:
            started = time.perf_counter()
            result = post_analyze(endpoint, payload)
            total_ms += (time.perf_counter() - started) * 1000
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            print(f'{case["id"]}: API request failed ({type(exc).__name__})', file=sys.stderr)
            return 1
        mode = result.get("analysis_mode", "unknown")
        if mode != "ai":
            fallback_cases += 1
        claims = result["analysis"]["confirmed"]
        truth = case["expected_confirmed"]
        used = set()
        for claim in claims:
            quote = claim["quote"]
            span = claim["quote_span"]
            supported = (case["request"][span["start"]:span["end"]] == quote
                         and claim["statement"] == quote)
            if not supported:
                unsupported += 1
            for i, label in enumerate(truth):
                if i not in used and matches(quote, label):
                    correct += 1
                    used.add(i)
                    break
        predicted += len(claims)
        expected += len(truth)
        unclear_items = result["analysis"]["unclear"]
        for item in unclear_items:
            quote = item["quote"]
            span = item["quote_span"]
            if case["request"][span["start"]:span["end"]] != quote:
                unsupported += 1
        unclear = [x["quote"] + " " + x["statement"] for x in unclear_items]
        missed += sum(not any(matches(label, x, allow_short_in_long=True) for x in unclear) for label in case["expected_unclear"])
        gaps = {x["category"] for x in result["analysis"]["missing"]}
        missing_hits += sum(x in gaps for x in case["expected_missing"])
        missing_total += len(case["expected_missing"])
        missing_pred += len(gaps)
        print(f'{case["id"]} [{mode}]: {len(claims)} confirmed, {len(unclear_items)} unclear, {len(gaps)} missing')
    print(f"Confirmed Precision: {correct / predicted if predicted else 0:.1%}")
    print(f"Confirmed Recall: {correct / expected if expected else 0:.1%}")
    print(f"False Positives (Confirmed): {predicted - correct}")
    print(f"Unsupported Facts: {unsupported}")
    print(f"Missed Ambiguities: {missed}")
    print(f"Missing decision precision: {missing_hits / missing_pred if missing_pred else 0:.1%}")
    print(f"Missing decision recall: {missing_hits / missing_total if missing_total else 0:.1%}")
    print(f"Average Latency: {total_ms / len(cases) if cases else 0:.0f} ms")
    if fallback_cases:
        print(f"WARNING: {fallback_cases}/{len(cases)} cases used non-AI fallback mode!", file=sys.stderr)
    return int(unsupported > 0)


if __name__ == "__main__":
    raise SystemExit(main())

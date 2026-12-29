"""Evaluate live API output against hand-labelled synthetic requests."""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path


def norm(text: str) -> str:
    return " ".join(re.findall(r"\w+", text.casefold()))


def matches(a: str, b: str) -> bool:
    a, b = norm(a), norm(b)
    return bool(a and b and (a in b or b in a))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8000")
    args = parser.parse_args()
    cases = json.loads(Path(__file__).with_name("sample_requests.json").read_text(encoding="utf-8"))
    correct = predicted = expected = unsupported = missed = 0
    missing_hits = missing_total = 0
    for case in cases:
        req = urllib.request.Request(args.url.rstrip("/") + "/api/analyze",
            data=json.dumps({"request_text": case["request"]}).encode(),
            headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=90) as response:
                result = json.load(response)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            print(f'{case["id"]}: API request failed ({type(exc).__name__})', file=sys.stderr)
            return 1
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
        unclear = [x["quote"] + " " + x["statement"] for x in result["analysis"]["unclear"]]
        missed += sum(not any(matches(label, x) for x in unclear) for label in case["expected_unclear"])
        gaps = {x["category"] for x in result["analysis"]["missing"]}
        missing_hits += sum(x in gaps for x in case["expected_missing"])
        missing_total += len(case["expected_missing"])
        print(f'{case["id"]}: {len(claims)} confirmed, {len(unclear)} unclear, {len(gaps)} missing')
    print(f"Confirmed Precision: {correct / predicted if predicted else 0:.1%}")
    print(f"Confirmed Recall: {correct / expected if expected else 0:.1%}")
    print(f"Unsupported Facts: {unsupported}")
    print(f"Missed Ambiguities: {missed}")
    print(f"Missing decision recall: {missing_hits / missing_total if missing_total else 0:.1%}")
    return int(unsupported > 0)


if __name__ == "__main__":
    raise SystemExit(main())

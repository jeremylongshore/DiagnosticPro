"""Run independent web-search prompts via Grok Build, or score exported assistant answers."""
import argparse
import csv
import hashlib
import json
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

PROMPTS = Path(__file__).with_name("prompts.csv")


def score(text, citations):
    urls = sorted(set(citations))
    prose = re.sub(r'https?://[^\s<>()\[\]"]+', '', text, flags=re.I)
    prose = re.sub(r"\b(?:www\.)?diagnosticpro\.io\b", "", prose, flags=re.I)
    return {
        "mentioned": bool(re.search(r"\bdiagnostic\s?pro\b", prose, re.I)),
        "cited": any(urlsplit(url).hostname in ("diagnosticpro.io", "www.diagnosticpro.io") for url in urls),
        "citations": urls,
    }


def measure(row):
    base = {"id": row["id"], "locale": row["locale"], "assistant": "Grok Build",
            "mode": "web search requested", "observed_at": datetime.now(timezone.utc).isoformat()}
    try:
        with tempfile.TemporaryDirectory() as cwd:
            run = subprocess.run(
                ["grok", "--no-memory", "--no-subagents", "--tools", "web_search,web_fetch",
                 "--output-format", "json", "-p", "Search the web and cite your sources. " + row["question"]],
                cwd=cwd, capture_output=True, timeout=240, check=True, text=True,
            )
        response = json.loads(run.stdout)
        if response.get("is_error") or response.get("stopReason") != "end_turn" or not response.get("text"):
            raise ValueError("incomplete response")
        answer = response["text"]
        citations = [link.rstrip(".,;") for link in re.findall(r'https?://[^\s<>()\[\]"]+', answer)]
        return {**base, "status": "observed", "models": sorted(response.get("modelUsage", {})),
                "answer_sha256": hashlib.sha256(answer.encode()).hexdigest(), **score(answer, citations)}
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        return {**base, "status": "unavailable", "error": type(exc).__name__}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="append-only JSONL for this measurement window")
    parser.add_argument("--import-answers", type=Path, help="JSONL: id, assistant, mode, observed_at, answer, citations (URL list)")
    parser.add_argument("--workers", type=int, choices=range(1, 7), default=2)
    args = parser.parse_args()
    with PROMPTS.open() as f:
        questions = {row["id"]: row for row in csv.DictReader(f)}
    seen = set()
    if args.output.exists():
        for line in args.output.read_text().splitlines():
            row = json.loads(line)
            if row["status"] == "observed":
                seen.add((row["id"], row["assistant"], row["mode"]))
    with args.output.open("a") as out:
        if args.import_answers:
            for line in args.import_answers.read_text().splitlines():
                record = json.loads(line)
                q = questions[record["id"]]
                key = (q["id"], record["assistant"], record["mode"])
                if key in seen:
                    continue
                if not record["answer"].strip() or not isinstance(record["citations"], list):
                    raise ValueError("Expected an observed answer and a citation list")
                result = {k: record[k] for k in ("id", "assistant", "mode", "observed_at")}
                result.update(status="observed", locale=q["locale"], **score(record["answer"], record["citations"]))
                print(json.dumps(result), file=out, flush=True)
                seen.add(key)
        else:
            pending = [q for q in questions.values() if (q["id"], "Grok Build", "web search requested") not in seen]
            with ThreadPoolExecutor(max_workers=args.workers) as pool:
                for result in pool.map(measure, pending):
                    print(json.dumps(result), file=out, flush=True)


if __name__ == "__main__":
    main()

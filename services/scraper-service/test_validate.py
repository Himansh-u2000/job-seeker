#!/usr/bin/env python3
"""Quick local validation of scraper-service logic without hitting real sites."""

import asyncio
import sys, os

# Ensure the package root is on sys.path so 'src.main' can be resolved
_svcdir = os.path.dirname(os.path.abspath(__file__))
if _svcdir not in sys.path:
    sys.path.insert(0, _svcdir)

from src.main import _dedup_jobs, _score_job, _enrich_jobs


def test_dedup():
    jobs = [
        {"sourceUrl": "https://a.com/1", "title": "Eng", "company": "A", "location": "Remote", "description": "x", "source": "linkedin", "postedDate": "2024-01-01", "scrapedAt": "2024-01-01"},
        {"sourceUrl": "https://a.com/1", "title": "Eng", "company": "A", "location": "Remote", "description": "x", "source": "linkedin", "postedDate": "2024-01-01", "scrapedAt": "2024-01-01"},
        {"sourceUrl": "https://b.com/2", "title": "Dev", "company": "B", "location": "Noida", "description": "y", "source": "indeed", "postedDate": "2024-01-01", "scrapedAt": "2024-01-01"},
    ]
    result = _dedup_jobs(jobs)
    assert len(result) == 2, f"Expected 2 unique jobs, got {len(result)}"
    print("[PASS] dedup works")


def test_scoring():
    job = {"title": "AI Engineer", "description": "We are looking for an AI Engineer with experience in LLM, React, and machine learning to build next-gen AI applications.", "location": "Remote"}
    scored = _score_job(job, ["react", "llm"], ["Remote"])
    assert scored["score"] > 6, f"Expected high score got {scored['score']}"
    print(f"[PASS] scoring works (score={scored['score']})")


async def test_enrich():
    jobs = [
        {"title": "Dev", "company": "ExampleCorp", "location": "Noida", "description": "Contact us at jobs@example.com", "source": "indeed", "sourceUrl": "x", "postedDate": "2024-01-01", "scrapedAt": "2024-01-01"}
    ]
    result = await _enrich_jobs(jobs)
    assert len(result[0]["contacts"]) > 0
    print(f"[PASS] enrich works ({len(result[0]['contacts'])} contacts)")


def main():
    print("=== Scraper Service Unit Tests ===")
    test_dedup()
    test_scoring()
    asyncio.run(test_enrich())
    print("\n=== All Tests Passed ===")


if __name__ == "__main__":
    main()

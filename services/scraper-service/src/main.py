import asyncio
import logging
import random
from datetime import datetime
from typing import List, Dict, Any, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

from .config import DEFAULT_DAILY_TARGET, INDIA_KEYWORDS
from .scrapers.linkedin import search_linkedin_jobs
from .scrapers.indeed import search_indeed_jobs
from .scrapers.naukri import search_naukri_jobs
from .scrapers.xdotcom import search_xdotcom_jobs
from .contact_finder.linkedin_enrich import find_contacts_for_company, scrape_company_website_emails

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Job Seeker Scraper Service", version="1.0.0")


class ScrapePayload(BaseModel):
    keywords: List[str]
    locations: Optional[List[str]] = []
    remote: bool = True
    india_only: bool = True
    daily_target: int = DEFAULT_DAILY_TARGET
    enrich_contacts: bool = True
    company_website: Optional[str] = None  # optional hint for a single company


class ContactOut(BaseModel):
    name: str
    role: str
    email: str
    emailStatus: str = "pending"
    source: str
    confidence: float


class JobOut(BaseModel):
    title: str
    company: str
    location: str
    description: str
    source: str
    sourceUrl: str
    postedDate: str
    scrapedAt: str
    score: float = 0.0
    contacts: List[ContactOut] = []


class ScrapeResponse(BaseModel):
    jobs: List[JobOut]
    total_scraped: int
    unique_jobs: int
    enriched_contacts: int


@app.get("/health")
def health():
    return {"status": "ok", "service": "scraper-service"}


@app.post("/scrape", response_model=ScrapeResponse)
async def scrape_jobs(payload: ScrapePayload):
    logger.info(f"[Scrape] starting with payload: {payload.model_dump()}")

    target = payload.daily_target

    # Run scrapers concurrently
    tasks = [
        search_linkedin_jobs(
            payload.keywords, payload.locations, payload.remote, payload.india_only, target
        ),
        search_indeed_jobs(
            payload.keywords, payload.locations, payload.remote, payload.india_only, target
        ),
        search_naukri_jobs(
            payload.keywords, payload.locations, payload.remote, payload.india_only, target
        ),
        search_xdotcom_jobs(
            payload.keywords, payload.india_only, target
        ),
    ]

    results = await asyncio.gather(*tasks, return_exceptions=True)
    all_jobs: List[Dict[str, Any]] = []
    for i, r in enumerate(results):
        source_name = ["linkedin", "indeed", "naukri", "xcom"][i]
        if isinstance(r, Exception):
            logger.error(f"[Scrape] {source_name} failed: {r}")
            continue
        logger.info(f"[Scrape] {source_name} returned {len(r)} jobs")
        all_jobs.extend(r)

    total_scraped = len(all_jobs)

    # Deduplicate by sourceUrl
    deduped = _dedup_jobs(all_jobs)

    # Score & sort
    scored = [_score_job(j, payload.keywords, payload.locations) for j in deduped]
    scored.sort(key=lambda x: x["score"], reverse=True)

    # Take top target
    selected = scored[:target]

    # Optional contact enrichment
    enriched_count = 0
    if payload.enrich_contacts:
        selected = await _enrich_jobs(selected, payload.company_website)
        enriched_count = sum(1 for j in selected if j.get("contacts"))

    logger.info(
        f"[Scrape] completed. total={total_scraped} unique={len(deduped)} "
        f"selected={len(selected)} enriched={enriched_count}"
    )

    return ScrapeResponse(
        jobs=[JobOut(**j) for j in selected],
        total_scraped=total_scraped,
        unique_jobs=len(deduped),
        enriched_contacts=enriched_count,
    )


def _dedup_jobs(jobs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen = set()
    unique = []
    for j in jobs:
        key = j.get("sourceUrl", "") or f"{j.get('title', '')}@{j.get('company', '')}"
        norm = key.lower().strip()
        if not norm:
            continue
        if norm in seen:
            continue
        seen.add(norm)
        unique.append(j)
    return unique


def _score_job(job: Dict[str, Any], keywords: List[str], locations: List[str]) -> Dict[str, Any]:
    score = 0.0
    title = (job.get("title") or "").lower()
    desc = (job.get("description") or "").lower()
    loc = (job.get("location") or "").lower()
    combined = f"{title} {desc} {loc}"

    # Keyword match
    for kw in keywords:
        kwl = kw.lower()
        if kwl in title:
            score += 3.0
        elif kwl in desc:
            score += 1.5

    # Location priority
    tier1 = ["noida", "gurgaon", "delhi", "gurugram", "mohali"]
    tier2 = ["pune", "bengaluru", "bangalore", "dehradun"]
    tier3 = ["hyderabad", "chennai", "mumbai", "kolkata", "ahmedabad"]

    for t in tier1:
        if t in loc:
            score += 2.5
    for t in tier2:
        if t in loc:
            score += 2.0
    for t in tier3:
        if t in loc:
            score += 1.0
    if "remote" in loc or "wfh" in loc or "work from home" in loc or "anywhere" in loc:
        score += 2.0

    # AI/ML keyword boost
    ai_terms = ["ai", "ml", "llm", "genai", "rag", "machine learning", "deep learning", "nlp"]
    for term in ai_terms:
        if term in combined:
            score += 1.0

    # Penalize generic / low-quality postings
    if not desc or len(desc) < 50:
        score -= 2.0

    job["score"] = round(score, 2)
    return job


async def _enrich_jobs(jobs: List[Dict[str, Any]], company_website_hint: Optional[str] = None):
    for job in jobs:
        company = job.get("company", "")
        if not company:
            continue
        website = company_website_hint or ""
        try:
            contacts = await find_contacts_for_company(company, website, job.get("description", ""))
            if not contacts and website:
                contacts = await scrape_company_website_emails(website)
            job["contacts"] = [
                {
                    "name": c.get("name", "Unknown"),
                    "role": c.get("role", "HR"),
                    "email": c.get("email", ""),
                    "emailStatus": c.get("emailStatus", "pending"),
                    "source": c.get("source", "guess"),
                    "confidence": c.get("confidence", 0.5),
                }
                for c in contacts
            ]
            enriched_count = len(job["contacts"])
        except Exception as e:
            logger.warning(f"[Enrich] failed for {company}: {e}")
            job["contacts"] = []
    return jobs

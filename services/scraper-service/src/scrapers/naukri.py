import asyncio
import random
import logging
from datetime import datetime
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup

from ..config import REQUEST_DELAY_MIN, REQUEST_DELAY_MAX, USER_AGENTS, INDIA_KEYWORDS

logger = logging.getLogger(__name__)
NAUKRI_BASE = "https://www.naukri.com"


def _make_headers():
    return {
        "User-Agent": random.choice(USER_AGENTS),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
    }


def _is_india_or_remote(title: str, location: str) -> bool:
    text = f"{title} {location}".lower()
    return any(kw.lower() in text for kw in INDIA_KEYWORDS)


async def search_naukri_jobs(keywords, locations, remote=True, india_only=True, target=15):
    """
    Scrape Naukri job listings.
    Returns list of normalized job dicts.
    """
    jobs = []
    queries = []
    base_kw = " ".join(keywords)

    locs = locations or []
    if remote and "Remote" not in locs:
        locs.append("Remote")
    if not locs:
        locs = ["India"]

    for loc in locs:
        queries.append(f"{base_kw} in {loc}")
    # also search without location to cast a wider net
    queries.append(base_kw)

    seen_ids = set()

    async with httpx.AsyncClient(
        headers=_make_headers(),
        timeout=httpx.Timeout(30.0),
        follow_redirects=True,
    ) as client:
        for query in queries:
            if len(jobs) >= target:
                break
            await asyncio.sleep(random.uniform(REQUEST_DELAY_MIN, REQUEST_DELAY_MAX))

            q = quote_plus(query)
            url = f"{NAUKRI_BASE}/{q}-jobs"
            if remote:
                url += "?wfhType=1"  # WFH filter if available in path

            logger.info(f"[Naukri] fetching {url}")
            try:
                resp = await client.get(url)
                resp.raise_for_status()
            except Exception as e:
                logger.warning(f"[Naukri] request failed for '{query}': {e}")
                continue

            soup = BeautifulSoup(resp.text, "html.parser")
            cards = soup.select("a.title") or soup.select("[data-job-id]") or soup.select(".jobTuple")

            # Naukri HTML is heavily obfuscated/JS-rendered; fallback to JSON-LD / script tags
            if not cards:
                cards = _extract_from_scripts(soup)

            for card in cards:
                if len(jobs) >= target:
                    break
                job = _parse_card(card, soup)
                if not job:
                    continue
                if job.get("sourceUrl") in seen_ids:
                    continue
                if india_only and not _is_india_or_remote(job.get("title", ""), job.get("location", "")):
                    continue
                seen_ids.add(job.get("sourceUrl"))
                jobs.append(job)

    logger.info(f"[Naukri] collected {len(jobs)} jobs")
    return jobs


def _extract_from_scripts(soup: BeautifulSoup):
    """Fallback: extract job data from JSON-LD or inline scripts."""
    jobs = []
    scripts = soup.find_all("script", type="application/ld+json")
    for script in scripts:
        try:
            import json
            data = json.loads(script.string)
            if isinstance(data, list):
                for item in data:
                    if item.get("@type") == "JobPosting":
                        jobs.append(item)
            elif data.get("@type") == "JobPosting":
                jobs.append(data)
        except Exception:
            continue
    return jobs


def _parse_card(card, soup):
    """Parse a single Naukri job card."""
    try:
        if isinstance(card, dict):
            # JSON-LD case
            title = card.get("title", "")
            company = card.get("hiringOrganization", {}).get("name", "") if isinstance(card.get("hiringOrganization"), dict) else ""
            location = card.get("jobLocation", {}).get("address", {}).get("addressLocality", "") if isinstance(card.get("jobLocation"), dict) else ""
            desc = card.get("description", "")
            url = card.get("url", "")
            posted = card.get("datePosted", "")
        else:
            # BeautifulSoup element case
            title_el = card.select_one("a.title") or card.select_one("[title]") or card
            title = title_el.get_text(strip=True) if hasattr(title_el, "get_text") else title_el.get("title", "")
            company_el = card.select_one("a.subTitle") or card.select_one(".company-name") or card.parent.select_one(".company-name") if hasattr(card, "parent") else None
            company = company_el.get_text(strip=True) if company_el else ""
            loc_el = card.select_one("[data-job-location]") or card.select_one(".loc") or card.parent.select_one(".loc") if hasattr(card, "parent") else None
            location = loc_el.get_text(strip=True) if loc_el else ""
            desc = ""
            url = card.get("href", "") if hasattr(card, "get") else ""
            posted = ""

        if not title:
            return None

        if url and not url.startswith("http"):
            url = NAUKRI_BASE + url
        job_id = url or title.replace(" ", "_").lower()

        return {
            "title": title,
            "company": company,
            "location": location,
            "description": desc,
            "source": "naukri",
            "sourceUrl": url or f"https://naukri.com/job/{job_id}",
            "postedDate": posted or datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.debug(f"[Naukri] parse_card error: {e}")
        return None

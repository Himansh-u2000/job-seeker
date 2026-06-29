import asyncio
import random
import logging
import json
from datetime import datetime
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup

from ..config import REQUEST_DELAY_MIN, REQUEST_DELAY_MAX, USER_AGENTS, INDIA_KEYWORDS

logger = logging.getLogger(__name__)
INDEED_BASE = "https://in.indeed.com"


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


async def search_indeed_jobs(keywords, locations, remote=True, india_only=True, target=15):
    """
    Scrape Indeed India job listings.
    Strategy: search via URL params, parse mosaic/inline JSON or HTML cards.
    """
    jobs = []
    seen_ids = set()

    base_kw = " ".join(keywords)
    locs = locations or []
    if remote and "Remote" not in locs:
        locs.append("Remote")
    if not locs:
        locs = ["India"]

    async with httpx.AsyncClient(
        headers=_make_headers(),
        timeout=httpx.Timeout(30.0),
        follow_redirects=True,
    ) as client:
        for loc in locs:
            if len(jobs) >= target:
                break
            await asyncio.sleep(random.uniform(REQUEST_DELAY_MIN, REQUEST_DELAY_MAX))

            q = quote_plus(base_kw)
            l = quote_plus(loc)
            url = f"{INDEED_BASE}/jobs?q={q}&l={l}"
            if remote:
                url += "&remotejob=032b3046-06a3-4176-5640-f702e69a3e4c"

            logger.info(f"[Indeed] fetching {url}")
            try:
                resp = await client.get(url)
                resp.raise_for_status()
            except Exception as e:
                logger.warning(f"[Indeed] request failed for loc='{loc}': {e}")
                continue

            page_jobs = _parse_indeed_page(resp.text)
            for job in page_jobs:
                if len(jobs) >= target:
                    break
                if not job.get("title"):
                    continue
                jid = job.get("sourceUrl")
                if jid in seen_ids:
                    continue
                if india_only and not _is_india_or_remote(job.get("title", ""), job.get("location", "")):
                    continue
                seen_ids.add(jid)
                jobs.append(job)

    logger.info(f"[Indeed] collected {len(jobs)} jobs")
    return jobs


def _parse_indeed_page(html: str):
    """Parse Indeed page: prefer embedded JSON (mosaicStore) then fallback to HTML cards."""
    jobs = []
    soup = BeautifulSoup(html, "html.parser")

    # Strategy 1: extract mosaicStore inline JSON
    scripts = soup.find_all("script")
    for script in scripts:
        text = script.string or ""
        idx = text.find("window.mosaicStore")
        if idx != -1:
            try:
                start = text.find("{", idx)
                # simplistic extraction; mosaic json is huge, scan for jobKeys
                jkeys_prefix = '"jobKeys":'
                jk_idx = text.find(jkeys_prefix, start)
                if jk_idx != -1:
                    brace_start = text.find("[", jk_idx)
                    brace_end = text.find("]", brace_start) + 1
                    job_keys = json.loads(text[brace_start:brace_end])
                    for jk in job_keys:
                        job_data = _extract_mosaic_job(text, jk)
                        if job_data:
                            jobs.append(job_data)
            except Exception as e:
                logger.debug(f"[Indeed] mosaic parse error: {e}")
            break

    if jobs:
        return jobs

    # Strategy 2: HTML card extraction (in case JS not loaded / mobile view)
    for card in soup.select("[data-testid='jobTitle']") or soup.select("h2 a") or soup.select(".result") or soup.select(".slider_container .slider_item"):
        job = _parse_html_card(card, soup)
        if job:
            jobs.append(job)

    return jobs


def _extract_mosaic_job(text: str, job_key: str):
    """Extract job details from mosaicStore JSON blob by jobKey."""
    try:
        # Find the segment that starts with the job key
        key_ptr = f'"{job_key}"'
        idx = text.find(key_ptr)
        if idx == -1:
            return None
        # Scan forward a window of text to grab title / company / location / description
        window = text[idx:idx + 3000]

        def _extract(field: str):
            p = window.find(f'"{field}":')
            if p == -1:
                return ""
            v_start = window.find('"', p + len(field) + 3)
            v_end = window.find('"', v_start + 1)
            return window[v_start + 1:v_end].replace("\\n", "\n").replace("\\u002F", "/")

        title = _extract("title") or _extract("jobTitle")
        company = _extract("company") or _extract("companyName")
        location = _extract("formattedLocation") or _extract("jobLocationCity")
        desc = _extract("snippet") or _extract("jobDescription")
        date = _extract("date") or _extract("pubDate")

        if not title:
            return None

        return {
            "title": title,
            "company": company,
            "location": location,
            "description": desc,
            "source": "indeed",
            "sourceUrl": f"{INDEED_BASE}/viewjob?jk={job_key}",
            "postedDate": date or datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.debug(f"[Indeed] mosaic job extract error: {e}")
        return None


def _parse_html_card(card, soup):
    try:
        if hasattr(card, "get_text"):
            # If card is the <a> inside <h2>
            title = card.get_text(strip=True)
            href = card.get("href", "")
            # Parent card
            parent = card.find_parent("div", class_=lambda x: x and "result" in x.lower()) if hasattr(card, "find_parent") else None
            if not parent:
                parent = card.find_parent("div") if hasattr(card, "find_parent") else None
            company_el = parent.select_one("[data-testid='company-name']") if parent else None
            company = company_el.get_text(strip=True) if company_el else ""
            loc_el = parent.select_one("[data-testid='job-location']") if parent else None
            location = loc_el.get_text(strip=True) if loc_el else ""
            desc = ""
        else:
            return None

        if not title:
            return None
        if href and not href.startswith("http"):
            href = INDEED_BASE + href

        return {
            "title": title,
            "company": company,
            "location": location,
            "description": desc,
            "source": "indeed",
            "sourceUrl": href or f"{INDEED_BASE}/jobs?q={quote_plus(title)}",
            "postedDate": datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.debug(f"[Indeed] html card parse error: {e}")
        return None

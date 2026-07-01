import asyncio
import random
import logging
import json
import re
from datetime import datetime
from urllib.parse import quote_plus, urlencode

import httpx
from bs4 import BeautifulSoup

from ..config import REQUEST_DELAY_MIN, REQUEST_DELAY_MAX, USER_AGENTS, INDIA_KEYWORDS, SCRAPER_API_KEY, SCRAPER_API_URL, MAX_KEYWORDS_PER_QUERY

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


def _scraperapi_url(target_url: str, render_js: bool = False, country_code: str = "in", premium: bool = False, session: int = 0) -> str:
    if not SCRAPER_API_KEY:
        return target_url
    params = {
        "api_key": SCRAPER_API_KEY,
        "url": target_url,
        "country_code": country_code,
    }
    if render_js:
        params["render"] = "true"
    if premium:
        params["premium"] = "true"
    if session:
        params["session_number"] = str(session)
    return f"{SCRAPER_API_URL}?{urlencode(params)}"


def _is_india_or_remote(title: str, location: str) -> bool:
    text = f"{title} {location}".lower()
    return any(kw.lower() in text for kw in INDIA_KEYWORDS)


async def search_naukri_jobs(keywords, locations, remote=True, india_only=True, target=15):
    """
    Scrape Naukri job listings.
    Returns list of normalized job dicts.
    """
    jobs = []
    seen_ids = set()

    # Chunk keywords to avoid overly long URLs
    kw_chunks = [keywords[i:i+MAX_KEYWORDS_PER_QUERY] for i in range(0, len(keywords), MAX_KEYWORDS_PER_QUERY)]

    async with httpx.AsyncClient(
        headers=_make_headers(),
        timeout=httpx.Timeout(120.0),
        follow_redirects=True,
    ) as client:
        for chunk in kw_chunks:
            if len(jobs) >= target:
                break
            base_kw = " ".join(chunk)
            # Naukri uses hyphens in URL slug, not plus signs
            kw_slug = base_kw.lower().replace(" ", "-").replace("/", "")

            urls = []
            urls.append(f"{NAUKRI_BASE}/{kw_slug}-jobs")
            if remote:
                urls.append(f"{NAUKRI_BASE}/{kw_slug}-jobs?wfhType=1")

            for url in urls:
                if len(jobs) >= target:
                    break
                await asyncio.sleep(random.uniform(REQUEST_DELAY_MIN, REQUEST_DELAY_MAX))

                scraperapi_url = _scraperapi_url(url, render_js=True, country_code="in", premium=True, session=1)
                logger.info(f"[Naukri] fetching via ScraperAPI")
                try:
                    resp = await client.get(scraperapi_url)
                    resp.raise_for_status()
                except Exception as e:
                    logger.warning(f"[Naukri] request failed for url='{url}': {e}")
                    continue

                page_jobs = _parse_naukri_page(resp.text)
                if not page_jobs:
                    logger.warning(f"[Naukri] no jobs found in HTML ({len(resp.text)} bytes) for url='{url}'")

                for job in page_jobs:
                    if len(jobs) >= target:
                        break
                    if not job.get("title"):
                        continue
                    jid = job.get("sourceUrl") or job.get("title")
                    if jid in seen_ids:
                        continue
                    if india_only and not _is_india_or_remote(job.get("title", ""), job.get("location", "")):
                        continue
                    seen_ids.add(jid)
                    jobs.append(job)

    logger.info(f"[Naukri] collected {len(jobs)} jobs")
    return jobs


def _parse_naukri_page(html: str):
    """Parse Naukri page using multiple strategies."""
    jobs = []
    soup = BeautifulSoup(html, "html.parser")

    # Strategy 1: JSON-LD script tags
    jobs = _extract_jsonld(soup)
    if jobs:
        logger.info(f"[Naukri] Strategy 1 (JSON-LD): found {len(jobs)} jobs")
        return jobs

    # Strategy 2: __NEXT_DATA__ inline JSON
    jobs = _extract_next_data(soup)
    if jobs:
        logger.info(f"[Naukri] Strategy 2 (__NEXT_DATA__): found {len(jobs)} jobs")
        return jobs

    # Strategy 3: HTML card extraction with multiple selector chains
    jobs = _extract_html_cards(soup)
    if jobs:
        logger.info(f"[Naukri] Strategy 3 (HTML cards): found {len(jobs)} jobs")
        return jobs

    # Strategy 4: Regex-based extraction from raw HTML
    jobs = _extract_regex_fallback(html)
    if jobs:
        logger.info(f"[Naukri] Strategy 4 (regex fallback): found {len(jobs)} jobs")
        return jobs

    logger.debug(f"[Naukri] all strategies failed. HTML snippet: {html[:500]}")
    return []


def _extract_jsonld(soup: BeautifulSoup):
    """Strategy 1: Extract job data from JSON-LD script tags."""
    jobs = []
    scripts = soup.find_all("script", type="application/ld+json")
    for script in scripts:
        if not script.string:
            continue
        try:
            data = json.loads(script.string)
            # Handle various JSON-LD structures
            items = []
            if isinstance(data, list):
                items = data
            elif isinstance(data, dict):
                if data.get("@type") == "JobPosting":
                    items = [data]
                elif "@graph" in data:
                    items = data["@graph"]
                elif "itemListElement" in data:
                    for elem in data["itemListElement"]:
                        if isinstance(elem, dict):
                            if elem.get("@type") == "JobPosting":
                                items.append(elem)
                            elif "item" in elem and isinstance(elem["item"], dict):
                                items.append(elem["item"])

            for item in items:
                if not isinstance(item, dict):
                    continue
                if item.get("@type") != "JobPosting":
                    continue
                job = _normalize_job_dict(item)
                if job.get("title"):
                    jobs.append(job)
        except Exception as e:
            logger.debug(f"[Naukri] JSON-LD parse error: {e}")
    return jobs


def _extract_next_data(soup: BeautifulSoup):
    """Strategy 2: Extract from __NEXT_DATA__ embedded JSON."""
    jobs = []
    script = soup.find("script", id="__NEXT_DATA__")
    if not script or not script.string:
        return jobs
    try:
        data = json.loads(script.string)
        props = data.get("props", {}).get("pageProps", {})
        # Try various keys where job data might be stored
        results = (
            props.get("jobs") or
            props.get("results") or
            props.get("data", {}).get("jobs") if isinstance(props.get("data"), dict) else None
        ) or props.get("data", []) if isinstance(props.get("data"), list) else None

        if not results:
            # Search recursively for job-like structures
            results = _find_job_dicts_in_json(props)

        if isinstance(results, list):
            for item in results:
                if isinstance(item, dict):
                    job = _normalize_job_dict(item)
                    if job.get("title"):
                        jobs.append(job)
    except Exception as e:
        logger.debug(f"[Naukri] __NEXT_DATA__ parse error: {e}")
    return jobs


def _find_job_dicts_in_json(obj, depth=0):
    """Recursively search a JSON object for arrays of job-like dicts."""
    if depth > 5:
        return []
    if isinstance(obj, list):
        if len(obj) > 0 and isinstance(obj[0], dict):
            first = obj[0]
            if any(k in first for k in ("title", "jobTitle", "designation", "companyName", "hiringOrganization")):
                return obj
        for item in obj:
            result = _find_job_dicts_in_json(item, depth + 1)
            if result:
                return result
    elif isinstance(obj, dict):
        for key, value in obj.items():
            result = _find_job_dicts_in_json(value, depth + 1)
            if result:
                return result
    return []


def _normalize_job_dict(item: dict):
    """Normalize a job dict from various Naukri JSON formats."""
    title = (
        item.get("title") or
        item.get("jobTitle") or
        item.get("designation") or
        item.get("jobTitleUrl", {}).get("title") if isinstance(item.get("jobTitleUrl"), dict) else ""
    )

    # Company
    company = ""
    if isinstance(item.get("hiringOrganization"), dict):
        company = item["hiringOrganization"].get("name", "")
    elif isinstance(item.get("companyName"), dict):
        company = item["companyName"].get("label", "")
    elif isinstance(item.get("companyName"), str):
        company = item["companyName"]
    elif item.get("company"):
        company = item["company"] if isinstance(item["company"], str) else item["company"].get("name", "")

    # Location
    location = ""
    if isinstance(item.get("jobLocation"), dict):
        addr = item["jobLocation"].get("address", {})
        location = addr.get("addressLocality", "") or addr.get("addressRegion", "")
    elif isinstance(item.get("jobLocation"), list) and item["jobLocation"]:
        first_loc = item["jobLocation"][0]
        if isinstance(first_loc, dict):
            addr = first_loc.get("address", {})
            location = addr.get("addressLocality", "")
    elif item.get("location"):
        location = item["location"] if isinstance(item["location"], str) else ""

    # Description
    desc = item.get("description", "")
    if not desc:
        desc = item.get("jobDescription", "")

    # URL
    url = item.get("url", "")
    if not url:
        url = item.get("jobUrl", "")
    if not url:
        url = item.get("applyUrl", "")
    if url and not url.startswith("http"):
        url = NAUKRI_BASE + url

    # Date
    posted = item.get("datePosted", "") or item.get("startDate", "") or ""

    # Skills / tags (bonus)
    skills = item.get("skills", [])
    if isinstance(skills, str):
        skills = [s.strip() for s in skills.split(",") if s.strip()]

    return {
        "title": title,
        "company": company,
        "location": location,
        "description": desc,
        "source": "naukri",
        "sourceUrl": url or f"{NAUKRI_BASE}/{quote_plus(title)}-jobs" if title else "",
        "postedDate": posted or datetime.utcnow().isoformat(),
        "scrapedAt": datetime.utcnow().isoformat(),
    }


def _extract_html_cards(soup: BeautifulSoup):
    """Strategy 3: Extract job cards from HTML using multiple selector chains."""
    jobs = []

    card_selector_chains = [
        # Naukri standard patterns
        "[data-job-id]",
        "[data-jobid]",
        # Card containers
        ".cust-jobTuples",
        ".jobTuple",
        "[class*='jobTuple']",
        "[class*='jobtuple']",
        # Title-based
        "a.title",
        "a[class*='title']",
        # SRP card elements
        ".srp-cardElements",
        # Generic card patterns
        "[class*='cardElement']",
        "[class*='_card_']",
        # Naukri's obfuscated class patterns
        "div[class*='sjcocbLi']",
        "div[id*='sjcocbLi']",
        # Link-based: any link to a job listing page
        "a[href*='/job-listings-']",
        "a[href*='/jobs/']",
        # Very generic: cards inside the results container
        "#srp-cardElements > div",
        "#srp-cardElements li",
    ]

    for selector_chain in card_selector_chains:
        cards = soup.select(selector_chain)
        if cards:
            logger.debug(f"[Naukri] HTML cards found with selector: {selector_chain} ({len(cards)} cards)")
            for card in cards:
                job = _parse_html_card(card, soup)
                if job:
                    jobs.append(job)
            if jobs:
                break

    return jobs


def _parse_html_card(card, soup):
    """Parse a single Naukri job card."""
    try:
        if isinstance(card, dict):
            return _normalize_job_dict(card)

        # BeautifulSoup element case
        title = ""
        url = ""

        # Find title
        title_el = (
            card.select_one("a.title") or
            card.select_one("[class*='title']") or
            card.select_one("a[href*='/job-listings-']") or
            card.select_one("a[href*='/jobs/']") or
            card.select_one("[title]")
        )
        if title_el:
            title = title_el.get_text(strip=True) or title_el.get("title", "")
            url = title_el.get("href", "")

        if not title:
            # Try getting title from the card's own text if it's a link
            if card.name == "a":
                title = card.get_text(strip=True)
                url = card.get("href", "")

        if not title:
            return None

        # Find company
        company = ""
        company_selectors = [
            "a.subTitle",
            "[class*='company']",
            "[class*='subTitle']",
            ".company-name",
            "[data-company-name]",
        ]
        parent = card if card.name in ("li", "div") else card.parent
        for sel in company_selectors:
            if parent:
                el = parent.select_one(sel)
                if el:
                    company = el.get_text(strip=True)
                    if company:
                        break

        # Find location
        location = ""
        location_selectors = [
            "[data-job-location]",
            "[class*='location']",
            ".loc",
            "[class*='loc']",
        ]
        for sel in location_selectors:
            if parent:
                el = parent.select_one(sel)
                if el:
                    location = el.get_text(strip=True)
                    if location:
                        break

        # Find description snippet
        desc = ""
        desc_selectors = [
            "[class*='description']",
            "[class*='snippet']",
            "[class*='summary']",
        ]
        for sel in desc_selectors:
            if parent:
                el = parent.select_one(sel)
                if el:
                    desc = el.get_text(strip=True)
                    if desc:
                        break

        if url and not url.startswith("http"):
            url = NAUKRI_BASE + url

        job_id = url or title.replace(" ", "_").lower()

        return {
            "title": title,
            "company": company,
            "location": location,
            "description": desc,
            "source": "naukri",
            "sourceUrl": url or f"{NAUKRI_BASE}/job/{job_id}",
            "postedDate": datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.debug(f"[Naukri] parse_card error: {e}")
        return None


def _extract_regex_fallback(html: str):
    """Strategy 4: Regex extraction from raw HTML as last resort."""
    jobs = []
    # Find all job listing URLs
    url_pattern = r'href="(https?://www\.naukri\.com/job-listings-[^"]+)"'
    urls = re.findall(url_pattern, html)

    seen = set()
    for url in urls:
        if url in seen:
            continue
        seen.add(url)

        # Extract job title from URL slug
        # e.g., /job-listings-python-developer-company-name-location-1234567890
        slug_match = re.search(r'/job-listings-(.+?)(?:-\d{8,})?$', url)
        if slug_match:
            slug = slug_match.group(1)
            # Convert slug to title
            title = slug.replace("-", " ").title()
        else:
            continue

        # Try to find surrounding context for company name
        url_pos = html.find(url)
        if url_pos > -1:
            window = html[max(0, url_pos - 1000):url_pos + 1000]
            company = ""
            company_match = re.search(r'class="[^"]*company[^"]*"[^>]*>([^<]+)<', window)
            if company_match:
                company = company_match.group(1).strip()

            location = ""
            loc_match = re.search(r'class="[^"]*location[^"]*"[^>]*>([^<]+)<', window)
            if loc_match:
                location = loc_match.group(1).strip()
        else:
            company = ""
            location = ""

        jobs.append({
            "title": title,
            "company": company,
            "location": location,
            "description": "",
            "source": "naukri",
            "sourceUrl": url,
            "postedDate": datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        })

    return jobs

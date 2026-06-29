import asyncio
import random
import logging
from datetime import datetime
from typing import List, Dict, Any

from playwright.async_api import async_playwright

from ..config import (
    LINKEDIN_SESSION_COOKIE,
    REQUEST_DELAY_MIN,
    REQUEST_DELAY_MAX,
    MAX_RETRIES,
    RETRY_BACKOFF_BASE,
    PAGE_TIMEOUT_MS,
    INDIA_KEYWORDS,
)

logger = logging.getLogger(__name__)
LINKEDIN_JOBS_URL = "https://www.linkedin.com/jobs/search"


def _is_india_or_remote(title: str, location: str) -> bool:
    text = f"{title} {location}".lower()
    return any(kw.lower() in text for kw in INDIA_KEYWORDS)


async def search_linkedin_jobs(keywords, locations, remote=True, india_only=True, target=15):
    """
    Scrape LinkedIn jobs using Playwright.
    Requires LINKEDIN_SESSION_COOKIE (li_at) for logged-in experience.
    Falls back to public (non-logged-in) view if no cookie.
    """
    jobs: List[Dict[str, Any]] = []
    seen_ids = set()

    base_kw = " ".join(keywords)
    locs = locations or []
    if remote and "Remote" not in locs:
        locs.append("Remote")
    if not locs:
        locs = ["India"]

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1280, "height": 800},
            locale="en-US",
        )

        # Inject session cookie if available
        if LINKEDIN_SESSION_COOKIE:
            await context.add_cookies([{
                "name": "li_at",
                "value": LINKEDIN_SESSION_COOKIE,
                "domain": ".linkedin.com",
                "path": "/",
                "httpOnly": True,
                "secure": True,
            }])
            logger.info("[LinkedIn] injected li_at cookie")

        page = await context.new_page()
        page.set_default_timeout(PAGE_TIMEOUT_MS)

        for loc in locs:
            if len(jobs) >= target:
                break
            loc_jobs = await _search_location(page, base_kw, loc, remote, india_only, target - len(jobs), seen_ids)
            jobs.extend(loc_jobs)
            await asyncio.sleep(random.uniform(REQUEST_DELAY_MIN, REQUEST_DELAY_MAX))

        await browser.close()

    logger.info(f"[LinkedIn] collected {len(jobs)} jobs")
    return jobs


async def _search_location(page, query: str, location: str, remote: bool, india_only: bool, remaining: int, seen_ids: set):
    jobs = []
    geo_id = _resolve_geo_id(location)
    f_WRA = "true" if remote else ""

    # Build LinkedIn search URL
    params = f"?keywords={_esc(query)}&location={_esc(location)}"
    if geo_id:
        params += f"&geoId={geo_id}"
    if f_WRA:
        params += "&f_WRA=true"
    # India geo id ~ 102713980
    if india_only and not geo_id:
        params += "&geoId=102713980"

    url = f"{LINKEDIN_JOBS_URL}{params}"
    logger.info(f"[LinkedIn] navigating {url}")

    for attempt in range(MAX_RETRIES):
        try:
            await page.goto(url, wait_until="domcontentloaded")
            # Wait for job cards container
            await page.wait_for_selector("[data-testid='job-search-results']", timeout=10000)
        except Exception:
            # Fallback selectors
            try:
                await page.wait_for_selector(".jobs-search__results-list", timeout=10000)
            except Exception as e:
                logger.warning(f"[LinkedIn] page load failed (attempt {attempt+1}): {e}")
                if attempt < MAX_RETRIES - 1:
                    await asyncio.sleep(RETRY_BACKOFF_BASE ** attempt)
                    continue
                return jobs
        break

    # Scroll to load more cards
    scroll_attempts = 0
    max_scrolls = max(3, (remaining // 5) + 2)
    while len(jobs) < remaining and scroll_attempts < max_scrolls:
        cards = await page.query_selector_all(".jobs-search__results-list > li") \
                or await page.query_selector_all("[data-testid='job-card']") \
                or await page.query_selector_all(".job-search-card")

        for card in cards:
            if len(jobs) >= remaining:
                break
            job = await _parse_linkedin_card(page, card)
            if not job:
                continue
            jid = job.get("sourceUrl")
            if jid in seen_ids:
                continue
            if india_only and not _is_india_or_remote(job.get("title", ""), job.get("location", "")):
                continue
            seen_ids.add(jid)
            jobs.append(job)

        if len(jobs) >= remaining:
            break
        # Scroll down
        await page.evaluate("window.scrollBy(0, 800)")
        await asyncio.sleep(random.uniform(1.5, 3.0))
        scroll_attempts += 1

    return jobs


async def _parse_linkedin_card(page, card):
    try:
        title_el = await card.query_selector("h3 a") or await card.query_selector(".job-card-list__title") or await card.query_selector("a")
        if not title_el:
            return None
        title = await title_el.inner_text()
        href = await title_el.get_attribute("href") or ""

        company_el = await card.query_selector("h4 a") or await card.query_selector(".job-card-container__company-name") or await card.query_selector("[data-testid='company-name']")
        company = await company_el.inner_text() if company_el else ""

        loc_el = await card.query_selector(".job-search-card__location") or await card.query_selector(".job-card-container__metadata-item")
        location = await loc_el.inner_text() if loc_el else ""

        # Try to get description from card tooltip / snippet
        desc_el = await card.query_selector(".job-card-list__description") or await card.query_selector("[data-testid='job-description']")
        description = await desc_el.inner_text() if desc_el else ""

        date_el = await card.query_selector("time")
        posted = await date_el.get_attribute("datetime") if date_el else ""

        if not title:
            return None
        if href and not href.startswith("http"):
            href = "https://www.linkedin.com" + href

        return {
            "title": title.strip(),
            "company": company.strip(),
            "location": location.strip(),
            "description": description.strip(),
            "source": "linkedin",
            "sourceUrl": href or f"https://www.linkedin.com/jobs/search/?keywords={_esc(title)}",
            "postedDate": posted or datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.debug(f"[LinkedIn] parse card error: {e}")
        return None


def _resolve_geo_id(location: str) -> str:
    """Simple mapping for popular India locations to LinkedIn geoIds."""
    mapping = {
        "india": "102713980",
        "bengaluru": "105214831",
        "bangalore": "105214831",
        "hyderabad": "105556768",
        "chennai": "106888725",
        "mumbai": "106888845",
        "pune": "106888855",
        "delhi": "107721540",
        "noida": "102801045",
        "gurgaon": "102801046",
        "gurugram": "102801046",
        "kolkata": "106888845",
        "ahmedabad": "106888835",
        "jaipur": "106888825",
        "remote": "92000000",
    }
    return mapping.get(location.lower().strip(), "")


def _esc(s: str) -> str:
    from urllib.parse import quote_plus
    return quote_plus(s)

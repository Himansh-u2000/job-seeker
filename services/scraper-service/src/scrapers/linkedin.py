import asyncio
import random
import logging
from datetime import datetime
from typing import List, Dict, Any
from urllib.parse import quote_plus

try:
    from playwright.async_api import async_playwright
    _PLAYWRIGHT_AVAILABLE = True
except ModuleNotFoundError:
    async_playwright = None  # type: ignore
    _PLAYWRIGHT_AVAILABLE = False

from ..config import (
    LINKEDIN_SESSION_COOKIE,
    REQUEST_DELAY_MIN,
    REQUEST_DELAY_MAX,
    MAX_RETRIES,
    RETRY_BACKOFF_BASE,
    PAGE_TIMEOUT_MS,
    INDIA_KEYWORDS,
    MAX_KEYWORDS_PER_QUERY,
)

logger = logging.getLogger(__name__)
LINKEDIN_JOBS_URL = "https://www.linkedin.com/jobs/search"

# Stealth user agents
_USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
]


def _is_india_or_remote(title: str, location: str) -> bool:
    text = f"{title} {location}".lower()
    return any(kw.lower() in text for kw in INDIA_KEYWORDS)


async def search_linkedin_jobs(keywords, locations, remote=True, india_only=True, target=15):
    """
    Scrape LinkedIn jobs using Playwright.
    Requires LINKEDIN_SESSION_COOKIE (li_at) for logged-in experience.
    Falls back to public (non-logged-in) view if no cookie.
    """
    if not _PLAYWRIGHT_AVAILABLE:
        logger.warning("[LinkedIn] Playwright not installed. Skipping.")
        return []
    jobs: List[Dict[str, Any]] = []
    seen_ids = set()

    # Chunk keywords to avoid overly long URLs
    kw_chunks = [keywords[i:i+MAX_KEYWORDS_PER_QUERY] for i in range(0, len(keywords), MAX_KEYWORDS_PER_QUERY)]

    locs = locations or []
    if remote and "Remote" not in locs:
        locs.append("Remote")
    if not locs:
        locs = ["India"]

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--disable-dev-shm-usage",
                "--no-sandbox",
            ]
        )
        ua = random.choice(_USER_AGENTS)
        context = await browser.new_context(
            viewport={"width": 1366, "height": 768},
            locale="en-US",
            user_agent=ua,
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

        # Stealth: remove webdriver property
        await page.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
            window.chrome = { runtime: {} };
        """)

        for chunk in kw_chunks:
            if len(jobs) >= target:
                break
            base_kw = " ".join(chunk)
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
    if india_only and not geo_id:
        params += "&geoId=102713980"

    url = f"{LINKEDIN_JOBS_URL}{params}"
    logger.info(f"[LinkedIn] navigating {url}")

    for attempt in range(MAX_RETRIES):
        try:
            await page.goto(url, wait_until="domcontentloaded")
            await asyncio.sleep(2)  # Let page settle

            # Check for challenge/captcha page
            current_url = page.url
            if "checkpoint" in current_url or "challenge" in current_url or "authwall" in current_url:
                logger.warning(f"[LinkedIn] challenge/captcha page detected at {current_url}")
                # Save page for debugging
                try:
                    content = await page.content()
                    with open("linkedin_challenge.html", "w", encoding="utf-8") as f:
                        f.write(content)
                    logger.info("[LinkedIn] saved challenge page to linkedin_challenge.html")
                except Exception:
                    pass
                if attempt < MAX_RETRIES - 1:
                    await asyncio.sleep(RETRY_BACKOFF_BASE ** (attempt + 2))
                    continue
                return jobs

            # Wait for job cards container with multiple selector fallbacks
            container_selectors = [
                "[data-testid='job-search-results']",
                ".jobs-search__results-list",
                ".jobs-search-two-pane__container",
                ".scaffold-layout__list-container",
                "div.jobs-search-results-list",
                "ul.scaffold-layout__list-container",
                ".job-search-searchbox__cluster-results",
                # Very generic fallback
                "[class*='jobs-search'] [class*='results']",
            ]

            container_found = False
            for sel in container_selectors:
                try:
                    await page.wait_for_selector(sel, timeout=5000)
                    container_found = True
                    logger.debug(f"[LinkedIn] container found with: {sel}")
                    break
                except Exception:
                    continue

            if not container_found:
                logger.warning(f"[LinkedIn] no results container found (attempt {attempt+1})")
                if attempt < MAX_RETRIES - 1:
                    await asyncio.sleep(RETRY_BACKOFF_BASE ** attempt)
                    continue
                # Save page for debugging
                try:
                    content = await page.content()
                    with open("linkedin_no_container.html", "w", encoding="utf-8") as f:
                        f.write(content)
                    logger.info("[LinkedIn] saved page to linkedin_no_container.html")
                except Exception:
                    pass
                return jobs

            break  # Success, exit retry loop

        except Exception as e:
            logger.warning(f"[LinkedIn] page load failed (attempt {attempt+1}): {e}")
            if attempt < MAX_RETRIES - 1:
                await asyncio.sleep(RETRY_BACKOFF_BASE ** attempt)
                continue
            return jobs

    # Scroll to load more cards
    scroll_attempts = 0
    max_scrolls = max(3, (remaining // 5) + 2)
    empty_count = 0

    while len(jobs) < remaining and scroll_attempts < max_scrolls:
        # Try multiple card selectors
        cards = await _find_job_cards(page)

        if not cards:
            empty_count += 1
            if empty_count >= 3:
                logger.debug("[LinkedIn] no cards found after 3 attempts, stopping scroll")
                break
        else:
            empty_count = 0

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


async def _find_job_cards(page):
    """Find job card elements using multiple selector strategies."""
    # CSS selectors
    css_selectors = [
        ".jobs-search__results-list > li",
        "[data-testid='job-card']",
        ".job-search-card",
        ".scaffold-layout__list-container > li",
        "[data-job-id]",
        "[data-occludable-job-id]",
        ".job-card-container",
        # Very generic
        "li[class*='jobs-search']",
        "li[class*='result']",
    ]

    for sel in css_selectors:
        cards = await page.query_selector_all(sel)
        if cards:
            return cards

    # XPath selectors (more stable than CSS for LinkedIn)
    xpath_selectors = [
        "//li[contains(@class, 'jobs-search-results__list-item')]",
        "//div[contains(@class, 'job-card-container')]",
        "//li[contains(@data-occludable-job-id, '')]",
        "//a[contains(@class, 'job-card-list__title')]/ancestor::li",
        "//li[@data-job-id]",
    ]

    for xpath in xpath_selectors:
        try:
            cards = await page.query_selector_all(f"xpath={xpath}")
            if cards:
                return cards
        except Exception:
            continue

    return []


async def _parse_linkedin_card(page, card):
    """Parse a single LinkedIn job card for title, company, location, etc."""
    try:
        # Extract title
        title = ""
        href = ""
        title_selectors = [
            "h3 a",
            ".job-card-list__title",
            "a.job-card-list__title",
            "a[data-testid='job-title']",
            "[data-testid='job-title']",
            "h3",
            "a[aria-label]",
            "a",
        ]
        for sel in title_selectors:
            el = await card.query_selector(sel)
            if el:
                title = await el.inner_text()
                href = await el.get_attribute("href") or ""
                if not href:
                    # Try aria-label on parent link
                    link = await card.query_selector("a[aria-label]")
                    if link:
                        href = await link.get_attribute("href") or ""
                if title.strip():
                    break

        # Also try getting title from aria-label (often contains full title)
        if not title.strip():
            aria_el = await card.query_selector("a[aria-label]")
            if aria_el:
                title = await aria_el.get_attribute("aria-label") or ""

        title = title.strip()
        if not title:
            return None

        # Extract company
        company = ""
        company_selectors = [
            "h4 a",
            ".job-card-container__company-name",
            "[data-testid='company-name']",
            "h4",
            ".artdeco-entity-lockup__subtitle",
            "a[data-tracking-control-name='public_jobs_jserp-result-job-company']",
            "img[alt]",  # Company logo alt text sometimes has company name
        ]
        for sel in company_selectors:
            el = await card.query_selector(sel)
            if el:
                if sel == "img[alt]":
                    company = await el.get_attribute("alt") or ""
                    # Clean up: often "Company Logo" suffix
                    company = company.replace(" Logo", "").strip()
                else:
                    company = await el.inner_text()
                if company.strip():
                    break

        # Extract location
        location = ""
        location_selectors = [
            ".job-search-card__location",
            ".job-card-container__metadata-item",
            "[data-testid='text-details']",
            ".artdeco-entity-lockup__caption",
            ".job-card-container__metadata-wrapper span",
        ]
        for sel in location_selectors:
            el = await card.query_selector(sel)
            if el:
                location = await el.inner_text()
                if location.strip():
                    break

        # Extract description snippet
        description = ""
        desc_selectors = [
            ".job-card-list__description",
            "[data-testid='job-description']",
            ".job-card-container__description",
        ]
        for sel in desc_selectors:
            el = await card.query_selector(sel)
            if el:
                description = await el.inner_text()
                if description.strip():
                    break

        # Extract date
        posted = ""
        date_el = await card.query_selector("time")
        if date_el:
            posted = await date_el.get_attribute("datetime") or ""
            if not posted:
                posted = await date_el.inner_text() or ""

        if href and not href.startswith("http"):
            href = "https://www.linkedin.com" + href

        return {
            "title": title,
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
    return quote_plus(s)

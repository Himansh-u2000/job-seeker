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


def _scraperapi_url(target_url: str, render_js: bool = False, country_code: str = "in") -> str:
    """Wrap target URL with ScraperAPI."""
    if not SCRAPER_API_KEY:
        return target_url
    params = {
        "api_key": SCRAPER_API_KEY,
        "url": target_url,
        "country_code": country_code,
    }
    if render_js:
        params["render"] = "true"
    return f"{SCRAPER_API_URL}?{urlencode(params)}"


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

    # Chunk keywords to avoid overly long URLs
    kw_chunks = [keywords[i:i+MAX_KEYWORDS_PER_QUERY] for i in range(0, len(keywords), MAX_KEYWORDS_PER_QUERY)]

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
        for chunk in kw_chunks:
            if len(jobs) >= target:
                break
            base_kw = " ".join(chunk)
            for loc in locs:
                if len(jobs) >= target:
                    break
                await asyncio.sleep(random.uniform(REQUEST_DELAY_MIN, REQUEST_DELAY_MAX))

                q = quote_plus(base_kw)
                l = quote_plus(loc)
                url = f"{INDEED_BASE}/jobs?q={q}&l={l}"
                if remote:
                    url += "&remotejob=032b3046-06a3-4176-5640-f702e69a3e4c"

                scraperapi_url = _scraperapi_url(url, render_js=False, country_code="in")
                logger.info(f"[Indeed] fetching via ScraperAPI")
                try:
                    resp = await client.get(scraperapi_url)
                    resp.raise_for_status()
                except Exception as e:
                    logger.warning(f"[Indeed] request failed for loc='{loc}': {e}")
                    continue

                page_jobs = _parse_indeed_page(resp.text)
                if not page_jobs:
                    logger.warning(f"[Indeed] no jobs found in HTML ({len(resp.text)} bytes) for loc='{loc}'")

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
    """Parse Indeed page: try multiple strategies to extract job listings."""
    jobs = []
    soup = BeautifulSoup(html, "html.parser")

    # Strategy 1: extract mosaicStore inline JSON
    jobs = _extract_mosaic_store(soup, html)
    if jobs:
        logger.info(f"[Indeed] Strategy 1 (mosaicStore): found {len(jobs)} jobs")
        return jobs

    # Strategy 2: extract from __NEXT_DATA__ or other inline JSON
    jobs = _extract_next_data(soup)
    if jobs:
        logger.info(f"[Indeed] Strategy 2 (__NEXT_DATA__): found {len(jobs)} jobs")
        return jobs

    # Strategy 3: HTML card extraction with multiple selector chains
    jobs = _extract_html_cards(soup)
    if jobs:
        logger.info(f"[Indeed] Strategy 3 (HTML cards): found {len(jobs)} jobs")
        return jobs

    # Strategy 4: Regex-based extraction from raw HTML
    jobs = _extract_regex_fallback(html)
    if jobs:
        logger.info(f"[Indeed] Strategy 4 (regex fallback): found {len(jobs)} jobs")
        return jobs

    logger.debug(f"[Indeed] all strategies failed. HTML snippet: {html[:500]}")
    return []


def _extract_mosaic_store(soup: BeautifulSoup, html: str):
    """Strategy 1: Extract jobs from window.mosaicStore JSON blob."""
    jobs = []
    scripts = soup.find_all("script")
    for script in scripts:
        text = script.string or ""
        idx = text.find("window.mosaicStore")
        if idx == -1:
            continue
        try:
            start = text.find("{", idx)
            if start == -1:
                continue
            # Try to find jobKeys array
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
            else:
                # Alternative: try to find the entire mosaic JSON object
                # Look for "jobs" key instead
                jobs_key_idx = text.find('"jobs":', start)
                if jobs_key_idx != -1:
                    jobs_data = _extract_json_value(text, jobs_key_idx + 7)
                    if isinstance(jobs_data, list):
                        for item in jobs_data:
                            if isinstance(item, dict) and item.get("title"):
                                jobs.append(_normalize_mosaic_job(item))
        except Exception as e:
            logger.debug(f"[Indeed] mosaic parse error: {e}")
        break
    return jobs


def _extract_json_value(text: str, start_idx: int):
    """Extract a JSON value (object or array) starting at the given index."""
    for i in range(start_idx, min(start_idx + 5, len(text))):
        if text[i] in ('{', '['):
            depth = 0
            in_string = False
            escape = False
            opener = text[i]
            closer = '}' if opener == '{' else ']'
            for j in range(i, len(text)):
                c = text[j]
                if escape:
                    escape = False
                    continue
                if c == '\\' and in_string:
                    escape = True
                    continue
                if c == '"' and not escape:
                    in_string = not in_string
                    continue
                if not in_string:
                    if c == opener:
                        depth += 1
                    elif c == closer:
                        depth -= 1
                        if depth == 0:
                            try:
                                return json.loads(text[i:j+1])
                            except json.JSONDecodeError:
                                return None
            break
    return None


def _normalize_mosaic_job(item: dict):
    """Normalize a job dict from mosaic JSON."""
    title = item.get("title") or item.get("jobTitle") or ""
    company = item.get("company") or item.get("companyName") or ""
    location = item.get("formattedLocation") or item.get("jobLocationCity") or ""
    desc = item.get("snippet") or item.get("jobDescription") or ""
    date = item.get("date") or item.get("pubDate") or ""
    jk = item.get("jobKey") or item.get("jk") or ""
    href = item.get("link") or item.get("url") or ""

    if not href and jk:
        href = f"{INDEED_BASE}/viewjob?jk={jk}"
    elif href and not href.startswith("http"):
        href = INDEED_BASE + href

    return {
        "title": title,
        "company": company,
        "location": location,
        "description": desc,
        "source": "indeed",
        "sourceUrl": href or f"{INDEED_BASE}/jobs?q={quote_plus(title)}",
        "postedDate": date or datetime.utcnow().isoformat(),
        "scrapedAt": datetime.utcnow().isoformat(),
    }


def _extract_next_data(soup: BeautifulSoup):
    """Strategy 2: Extract from __NEXT_DATA__ or similar embedded JSON."""
    jobs = []
    script = soup.find("script", id="__NEXT_DATA__")
    if script and script.string:
        try:
            data = json.loads(script.string)
            # Navigate typical Next.js props structure
            props = data.get("props", {}).get("pageProps", {})
            results = props.get("results") or props.get("jobs") or props.get("data", {}).get("results", [])
            if isinstance(results, list):
                for item in results:
                    if isinstance(item, dict):
                        job = _normalize_mosaic_job(item)
                        if job.get("title"):
                            jobs.append(job)
        except Exception as e:
            logger.debug(f"[Indeed] __NEXT_DATA__ parse error: {e}")
    return jobs


def _extract_html_cards(soup: BeautifulSoup):
    """Strategy 3: Extract job cards from HTML using multiple selector chains."""
    jobs = []

    # Try various selector chains (most specific to most generic)
    card_selector_chains = [
        # Indeed 2026: mosaic job results
        "#mosaic-jobResults > li",
        "#mosaic-jobResults li",
        # Indeed standard job results list
        "div.jobsearch-ResultsList > div",
        "div.jobsearch-ResultsList li",
        # data-testid based (works on some Indeed versions)
        "[data-testid='jobTitle']",
        # Job card with jcs-JobTitle class
        "a.jcs-JobTitle",
        "a[data-jk]",
        # Generic h2 > a pattern
        "h2.jobTitle a",
        "h2 a[href*='/viewjob']",
        "h2 a[href*='/jobs']",
        # Slider / carousel patterns
        ".slider_container .slider_item",
        ".slider_item",
        # Legacy patterns
        ".result",
        ".resultContent",
        # Very generic: any link to a job listing
        "a[href*='/viewjob?jk=']",
    ]

    for selector_chain in card_selector_chains:
        cards = soup.select(selector_chain)
        if cards:
            logger.debug(f"[Indeed] HTML cards found with selector: {selector_chain} ({len(cards)} cards)")
            for card in cards:
                job = _parse_html_card_v2(card, soup)
                if job:
                    jobs.append(job)
            if jobs:
                break

    return jobs


def _parse_html_card_v2(card, soup):
    """Parse a single Indeed job card element."""
    try:
        title = ""
        href = ""

        # Handle different card types
        tag_name = card.name if hasattr(card, "name") else ""

        if tag_name == "a":
            # Card IS the link (e.g., a.jcs-JobTitle or a[href*='/viewjob'])
            title = card.get_text(strip=True)
            href = card.get("href", "")
        elif tag_name == "li":
            # Card is a list item (e.g., #mosaic-jobResults > li)
            # Find title link inside
            title_el = (
                card.select_one("a.jcs-JobTitle") or
                card.select_one("[data-testid='jobTitle']") or
                card.select_one("h2 a") or
                card.select_one("a[href*='/rc/clk']") or
                card.select_one("a[href*='/viewjob']")
            )
            if title_el:
                title = title_el.get_text(strip=True)
                href = title_el.get("href", "")
        elif tag_name == "div":
            # Card is a div container
            title_el = (
                card.select_one("a.jcs-JobTitle") or
                card.select_one("[data-testid='jobTitle']") or
                card.select_one("h2 a") or
                card.select_one("a[href*='/rc/clk']") or
                card.select_one("a[href*='/viewjob']")
            )
            if title_el:
                title = title_el.get_text(strip=True)
                href = title_el.get("href", "")
        else:
            # For any other element, try to find a link inside
            title_el = card.select_one("a[href*='/rc/clk']") or card.select_one("a[href*='/viewjob']")
            if title_el:
                title = title_el.get_text(strip=True)
                href = title_el.get("href", "")

        if not title:
            return None

        # Filter out navigation/salary/career links — only keep actual job listings
        if href:
            _bad_patterns = ("/q-", "/salary", "/career/", "/cmp/", "/internships/", "/articles/", "/resas/")
            if any(p in href for p in _bad_patterns):
                return None
            # Must look like an actual job link
            if not any(p in href for p in ("/rc/clk", "/viewjob", "/.jobs.", "jk=")):
                return None

        # Find parent container for company/location
        parent = card
        if tag_name == "a":
            parent = card.find_parent("li") or card.find_parent("div", class_=True) or card.parent

        # Extract company
        company = ""
        company_selectors = [
            "[data-testid='company-name']",
            "span[data-testid='company-name']",
            ".companyName",
            ".company_location .companyName",
            "span.css-1h7lukg",
            "[class*='companyName']",
            "[class*='company']",
        ]
        for sel in company_selectors:
            el = parent.select_one(sel) if parent else None
            if el:
                company = el.get_text(strip=True)
                if company:
                    break

        # Extract location
        location = ""
        location_selectors = [
            "[data-testid='text-location']",
            "[data-testid='job-location']",
            ".companyLocation",
            ".company_location .companyLocation",
            "div.css-1restlb",
            "[class*='location']",
        ]
        for sel in location_selectors:
            el = parent.select_one(sel) if parent else None
            if el:
                location = el.get_text(strip=True)
                if location:
                    break

        # If parent didn't have company/location, try going up more levels
        if not company or not location:
            grandparent = parent.find_parent("li") if parent else None
            if grandparent:
                if not company:
                    for sel in company_selectors:
                        el = grandparent.select_one(sel)
                        if el:
                            company = el.get_text(strip=True)
                            if company:
                                break
                if not location:
                    for sel in location_selectors:
                        el = grandparent.select_one(sel)
                        if el:
                            location = el.get_text(strip=True)
                            if location:
                                break

        if href and not href.startswith("http"):
            href = INDEED_BASE + href

        return {
            "title": title,
            "company": company,
            "location": location,
            "description": "",
            "source": "indeed",
            "sourceUrl": href or f"{INDEED_BASE}/jobs?q={quote_plus(title)}",
            "postedDate": datetime.utcnow().isoformat(),
            "scrapedAt": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.debug(f"[Indeed] html card parse error: {e}")
        return None


def _extract_regex_fallback(html: str):
    """Strategy 4: Regex extraction from raw HTML as last resort."""
    jobs = []
    # Find all job listing URLs and extract surrounding context
    pattern = r'href="(/viewjob\?jk=([a-f0-9]+)[^"]*)"'
    matches = re.findall(pattern, html)

    seen_keys = set()
    for href, jk in matches:
        if jk in seen_keys:
            continue
        seen_keys.add(jk)

        # Try to find title near this link
        link_start = html.find(href)
        if link_start == -1:
            continue

        # Look for title in surrounding 1000 chars
        window = html[max(0, link_start - 500):link_start + 500]

        title = ""
        title_match = re.search(r'<(?:h2|span|div)[^>]*>([^<]{10,100})</(?:h2|span|div)>', window)
        if title_match:
            title = title_match.group(1).strip()

        company = ""
        company_match = re.search(r'<span[^>]*data-testid="company-name"[^>]*>([^<]+)</span>', window)
        if company_match:
            company = company_match.group(1).strip()

        location = ""
        loc_match = re.search(r'<div[^>]*data-testid="text-location"[^>]*>([^<]+)</div>', window)
        if loc_match:
            location = loc_match.group(1).strip()

        if not title:
            # Try to extract from aria-label
            aria_match = re.search(r'aria-label="([^"]+)"', window)
            if aria_match:
                title = aria_match.group(1).strip()

        if title:
            full_href = INDEED_BASE + href if not href.startswith("http") else href
            jobs.append({
                "title": title,
                "company": company,
                "location": location,
                "description": "",
                "source": "indeed",
                "sourceUrl": full_href,
                "postedDate": datetime.utcnow().isoformat(),
                "scrapedAt": datetime.utcnow().isoformat(),
            })

    return jobs


def _extract_mosaic_job(text: str, job_key: str):
    """Extract job details from mosaicStore JSON blob by jobKey."""
    try:
        key_ptr = f'"{job_key}"'
        idx = text.find(key_ptr)
        if idx == -1:
            return None
        window = text[idx:idx + 3000]

        def _extract(field: str):
            p = window.find(f'"{field}":')
            if p == -1:
                return ""
            v_start = window.find('"', p + len(field) + 3)
            if v_start == -1:
                return ""
            v_end = window.find('"', v_start + 1)
            if v_end == -1:
                return ""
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
    """Legacy card parser - kept for backward compatibility."""
    return _parse_html_card_v2(card, soup)

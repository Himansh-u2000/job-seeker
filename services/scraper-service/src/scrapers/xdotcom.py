import asyncio
import random
import logging
import re
from datetime import datetime, timezone
from typing import List, Dict, Any
from urllib.parse import quote_plus

import httpx

from ..config import X_BEARER_TOKEN, REQUEST_DELAY_MIN, REQUEST_DELAY_MAX, INDIA_KEYWORDS

logger = logging.getLogger(__name__)
X_API_BASE = "https://api.twitter.com/2"


def _is_india_or_remote(text: str) -> bool:
    t = text.lower()
    return any(kw.lower() in t for kw in INDIA_KEYWORDS)


async def search_xdotcom_jobs(keywords, india_only=True, target=15):
    """
    Search X.com (Twitter) for hiring tweets using API v2.
    Falls back to web scraping approach if no bearer token.
    Returns normalized job dicts.
    """
    jobs: List[Dict[str, Any]] = []
    if not X_BEARER_TOKEN:
        logger.warning("[X.com] X_BEARER_TOKEN not set; skipping API search.")
        return jobs

    base_keywords = list(keywords) or ["hiring"]
    # Compose query: include hiring + keyword + India/remote context
    queries = []
    for kw in base_keywords:
        # Core hiring tweet patterns
        queries.append(f'{kw} hiring (#hiring OR "we are hiring" OR "join our team")')
        queries.append(f'{kw} jobs (#jobs OR "now hiring")')

    headers = {
        "Authorization": f"Bearer {X_BEARER_TOKEN}",
    }

    seen_ids = set()

    async with httpx.AsyncClient(headers=headers, timeout=httpx.Timeout(30.0)) as client:
        for query in queries:
            if len(jobs) >= target:
                break
            await asyncio.sleep(random.uniform(REQUEST_DELAY_MIN, REQUEST_DELAY_MAX))

            url = f"{X_API_BASE}/tweets/search/recent"
            params = {
                "query": query,
                "max_results": min(target * 2, 100),
                "tweet.fields": "created_at,author_id,entities",
                "expansions": "author_id",
                "user.fields": "username,public_metrics",
            }

            logger.info(f"[X.com] querying: {query[:80]}...")
            try:
                resp = await client.get(url, params=params)
                if resp.status_code == 429:
                    logger.warning("[X.com] rate limited; backing off.")
                    await asyncio.sleep(60)
                    continue
                resp.raise_for_status()
            except Exception as e:
                logger.warning(f"[X.com] request failed: {e}")
                continue

            data = resp.json()
            tweets = data.get("data", [])
            users = {u["id"]: u for u in data.get("includes", {}).get("users", [])}

            for t in tweets:
                if len(jobs) >= target:
                    break
                text = t.get("text", "")
                tid = t.get("id")
                if tid in seen_ids:
                    continue
                if india_only and not _is_india_or_remote(text):
                    continue

                job = _parse_tweet(t, users)
                if job:
                    seen_ids.add(tid)
                    jobs.append(job)

    logger.info(f"[X.com] collected {len(jobs)} jobs")
    return jobs


def _parse_tweet(tweet: dict, users: dict):
    text = tweet.get("text", "")
    # Try to extract role / company from tweet text using simple heuristics
    title, company = _extract_role_and_company(text)
    if not title:
        return None

    author = users.get(tweet.get("author_id"), {})
    username = author.get("username", "")
    url = f"https://x.com/{username}/status/{tweet.get('id')}"

    return {
        "title": title,
        "company": company,
        "location": "Remote / India",  # tweets usually lack precise location; assume remote
        "description": text,
        "source": "xcom",
        "sourceUrl": url,
        "postedDate": tweet.get("created_at") or datetime.now(timezone.utc).isoformat(),
        "scrapedAt": datetime.now(timezone.utc).isoformat(),
    }


def _extract_role_and_company(text: str):
    """
    Naive extraction for hiring tweets.
    Looks for patterns like:
    - "We're hiring a {Role} at {Company}"
    - "{Company} is hiring {Role}"
    - "Hiring: {Role} ({Company})"
    """
    # Extract links out of text to avoid noise
    clean = re.sub(r"https?://\S+", "", text)
    role = ""
    company = ""

    # Patterns
    patterns = [
        r"[Ww]e'?re hiring (?:a|an)?\s*([^\n@#]+?)(?:@|at|for)\s*([^\n#]+)",
        r"([^\n]+)\s+is hiring\s+(?:a|an)?\s*([^\n#]+)",
        r"[Hh]iring[:\-]?\s+(?:a|an)?\s*([^\n@#]+?)(?:@|at|for)\s*([^\n#]+)",
        r"[Oo]pen (?:role|position)[:\-]?\s+(?:a|an)?\s*([^\n@#]+?)(?:@|at|for)\s*([^\n#]+)",
        r"[Jj]oin (?:our team|us)\s+(?:as)?\s*([^\n@#]+?)(?:@|at|for)\s*([^\n#]+)",
    ]

    for pat in patterns:
        m = re.search(pat, clean)
        if m:
            g1, g2 = m.group(1).strip().strip(",.:-"), m.group(2).strip().strip(",.:-")
            # Heuristic: longer one is likely the role
            if len(g1) > len(g2):
                role, company = g1, g2
            else:
                role, company = g2, g1
            break

    # Fallback: look for first mention if no role extracted
    if not role:
        # Try hashtags as role indicators
        hashtags = re.findall(r'#(\w+)', clean)
        if hashtags:
            role = hashtags[0].replace("hiring", "").replace("jobs", "").strip()

    # Truncate and clean
    role = role.strip() if role else "Open Position"
    company = company.strip() if company else ""
    return role[:120], company[:120]

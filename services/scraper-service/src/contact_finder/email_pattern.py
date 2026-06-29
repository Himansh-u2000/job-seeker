import re
import logging
from typing import List, Dict, Any

logger = logging.getLogger(__name__)

# Common email patterns for company domains
COMMON_PATTERNS = [
    "{first}@{domain}",
    "{last}@{domain}",
    "{first}.{last}@{domain}",
    "{first}{last}@{domain}",
    "{first}_{last}@{domain}",
    "{first}-{last}@{domain}",
    "hr@{domain}",
    "careers@{domain}",
    "jobs@{domain}",
    "recruiting@{domain}",
    "talent@{domain}",
    "people@{domain}",
    "info@{domain}",
    "contact@{domain}",
    "hello@{domain}",
    "support@{domain}",
    "{first[0]}{last}@{domain}",
    "{first}{last[0]}@{domain}",
]


def extract_emails_from_text(text: str) -> List[str]:
    """Extract all emails from raw text using regex."""
    if not text:
        return []
    pattern = r'[\w.+-]+@[\w-]+\.[\w.-]+'
    found = re.findall(pattern, text)
    # Clean and dedup
    cleaned = list(dict.fromkeys([e.strip().lower() for e in found if len(e) < 100]))
    return cleaned


def guess_emails(first_name: str, last_name: str, domain: str) -> List[Dict[str, Any]]:
    """
    Given a person's name and company domain, return candidate emails.
    """
    candidates = []
    if not domain or "." not in domain:
        return candidates

    first = (first_name or "").lower().strip()
    last = (last_name or "").lower().strip()
    f_initial = first[0] if first else ""
    l_initial = last[0] if last else ""

    ctx = {
        "first": first,
        "last": last,
        "first[0]": f_initial,
        "last[0]": l_initial,
        "domain": domain.lower().strip(),
    }

    for pat in COMMON_PATTERNS:
        try:
            email = pat.format(**ctx)
        except Exception:
            continue
        # Validate basic format
        if re.match(r'^[\w.+-]+@[\w-]+\.[\w.-]+$', email):
            candidates.append({
                "email": email,
                "pattern": pat,
                "source": "pattern_guess",
                "confidence": _confidence_score(pat),
            })

    # Deduplicate while preserving order
    seen = set()
    unique = []
    for c in candidates:
        if c["email"] not in seen:
            seen.add(c["email"])
            unique.append(c)
    return unique


def _confidence_score(pattern: str) -> float:
    """Higher score for patterns more likely to be correct."""
    if "hr" in pattern or "careers" in pattern or "jobs" in pattern or "recruiting" in pattern:
        return 0.75
    if "{first}.{last}" in pattern or "{first}_{last}" in pattern:
        return 0.60
    if "{first}" in pattern and "{last}" in pattern:
        return 0.50
    if "{first}" in pattern or "{last}" in pattern:
        return 0.35
    return 0.30


def extract_domain_from_url(url: str) -> str:
    """Extract clean domain from a URL."""
    if not url:
        return ""
    url = url.lower().strip()
    if url.startswith("http"):
        from urllib.parse import urlparse
        parsed = urlparse(url)
        domain = parsed.netloc
    else:
        domain = url.split("/")[0]
    # Remove www.
    if domain.startswith("www."):
        domain = domain[4:]
    return domain

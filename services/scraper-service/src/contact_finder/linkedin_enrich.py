import re
import logging
from typing import List, Dict, Any, Optional
import httpx

from .email_pattern import guess_emails, extract_domain_from_url

logger = logging.getLogger(__name__)


def extract_company_domain(company_name: str, website_hint: str = "") -> str:
    """Best-effort domain extraction."""
    if website_hint:
        domain = extract_domain_from_url(website_hint)
        if domain:
            return domain
    # Fallback: normalize company name to potential domain
    clean = re.sub(r"[^a-z0-9]", "", company_name.lower())
    if clean:
        return f"{clean}.com"
    return ""


def generate_generic_contacts(company_name: str, domain: str) -> List[Dict[str, Any]]:
    """Generate generic HR/hiring contacts for a company."""
    if not domain:
        return []
    contacts = []
    roles = ["HR", "Hiring Manager", "Recruiter", "Talent Acquisition", "People Team"]
    prefixes = ["hr", "careers", "jobs", "recruiting", "talent", "people", "contact", "hello", "info"]
    for prefix in prefixes:
        email = f"{prefix}@{domain}"
        contacts.append({
            "name": prefix.replace("_", " ").title(),
            "role": "HR Manager",
            "email": email,
            "source": "pattern_guess",
            "confidence": 0.7,
        })
    return contacts


async def find_contacts_for_company(company_name: str, website_hint: str = "", job_description: str = "") -> List[Dict[str, Any]]:
    """
    Enrich company info and find contacts.
    This is a best-effort local implementation without a paid LinkedIn API.
    Steps:
    1. Extract emails already present in the job description.
    2. Generate generic pattern emails.
    3. Return structured contact candidates.
    """
    domain = extract_company_domain(company_name, website_hint)
    contacts: List[Dict[str, Any]] = []

    # 1. Emails visible in JD
    if job_description:
        from .email_pattern import extract_emails_from_text
        visible_emails = extract_emails_from_text(job_description)
        for email in visible_emails:
            contacts.append({
                "name": "Unknown",
                "role": "HR / Hiring",
                "email": email,
                "source": "job_description",
                "confidence": 0.9,
            })

    # 2. Generic patterns for the domain
    if domain:
        generic = generate_generic_contacts(company_name, domain)
        # Avoid duplicates
        existing_emails = {c["email"] for c in contacts}
        for g in generic:
            if g["email"] not in existing_emails:
                contacts.append(g)

    logger.info(f"[LinkedInEnrich] generated {len(contacts)} contact candidates for {company_name}")
    return contacts


async def scrape_company_website_emails(website_url: str, max_pages: int = 3) -> List[Dict[str, Any]]:
    """
    Crawl company website for emails (About, Team, Careers pages).
    Returns list of contact candidates.
    """
    contacts = []
    if not website_url:
        return contacts

    domain = extract_domain_from_url(website_url)
    paths = ["/about", "/team", "/careers", "/contact", "/jobs", "/people", "/company"]

    async with httpx.AsyncClient(timeout=httpx.Timeout(15.0), follow_redirects=True) as client:
        for path in paths[:max_pages]:
            url = website_url.rstrip("/") + path
            try:
                resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
                if resp.status_code == 200:
                    text = resp.text
                    from .email_pattern import extract_emails_from_text
                    emails = extract_emails_from_text(text)
                    for email in emails:
                        contacts.append({
                            "name": "Unknown",
                            "role": "Team Member",
                            "email": email,
                            "source": "website",
                            "confidence": 0.8,
                        })
            except Exception as e:
                logger.debug(f"[LinkedInEnrich] website crawl error for {url}: {e}")

    # Deduplicate
    seen = set()
    unique = []
    for c in contacts:
        if c["email"] not in seen:
            seen.add(c["email"])
            unique.append(c)
    return unique

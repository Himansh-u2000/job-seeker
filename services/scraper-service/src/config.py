import os
from dotenv import load_dotenv

load_dotenv()

# Service
SCRAPER_PORT = int(os.getenv("SCRAPER_PORT", "8000"))

# External tokens / cookies
LINKEDIN_SESSION_COOKIE = os.getenv("LINKEDIN_SESSION_COOKIE", "")
X_BEARER_TOKEN = os.getenv("X_BEARER_TOKEN", "")

# Proxies (comma-separated)
PROXY_LIST = [p.strip() for p in os.getenv("PROXY_LIST", "").split(",") if p.strip()]

# MongoDB & Redis (optional direct use; api-gateway is primary writer)
MONGO_URI = os.getenv("MONGO_URI", "mongodb://mongo:27017/jobseeker")
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "jobseeker")
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379")

# Rate limiting & resilience
REQUEST_DELAY_MIN = float(os.getenv("REQUEST_DELAY_MIN", "3.0"))
REQUEST_DELAY_MAX = float(os.getenv("REQUEST_DELAY_MAX", "8.0"))
MAX_RETRIES = int(os.getenv("MAX_RETRIES", "3"))
RETRY_BACKOFF_BASE = float(os.getenv("RETRY_BACKOFF_BASE", "2.0"))
PAGE_TIMEOUT_MS = int(os.getenv("PAGE_TIMEOUT_MS", "30000"))

# ScraperAPI
SCRAPER_API_KEY = os.getenv("SCRAPER_API_KEY", "")
SCRAPER_API_URL = "http://api.scraperapi.com"

# Scraping defaults
DEFAULT_DAILY_TARGET = int(os.getenv("DEFAULT_DAILY_TARGET", "15"))
MAX_KEYWORDS_PER_QUERY = int(os.getenv("MAX_KEYWORDS_PER_QUERY", "3"))
INDIA_KEYWORDS = ["India", "Indian", "Bengaluru", "Bangalore", "Hyderabad",
                  "Chennai", "Mumbai", "Pune", "Delhi", "Noida", "Gurgaon",
                  "Gurugram", "Kolkata", "Ahmedabad", "Jaipur", "Remote", "WFH",
                  "Work from home", "Anywhere"]

# User-Agent rotation
USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
]

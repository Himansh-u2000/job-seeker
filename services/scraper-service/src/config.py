import os
from dotenv import load_dotenv

load_dotenv()

SCRAPER_PORT = int(os.getenv("SCRAPER_PORT", "8000"))
LINKEDIN_SESSION_COOKIE = os.getenv("LINKEDIN_SESSION_COOKIE", "")
X_BEARER_TOKEN = os.getenv("X_BEARER_TOKEN", "")
PROXY_LIST = os.getenv("PROXY_LIST", "")

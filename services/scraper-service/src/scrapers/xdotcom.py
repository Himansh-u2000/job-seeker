import logging
from typing import List, Dict, Any

logger = logging.getLogger(__name__)


async def search_xdotcom_jobs(keywords, india_only=True, target=15):
    """
    X.com (Twitter) scraping disabled — free API tier no longer available.
    Returns empty list.
    """
    logger.info("[X.com] Scraping disabled (no free API tier). Skipping.")
    return []
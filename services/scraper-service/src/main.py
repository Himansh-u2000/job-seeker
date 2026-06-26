from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional

app = FastAPI(title="Job Seeker Scraper Service", version="1.0.0")

class ScrapePayload(BaseModel):
    keywords: List[str]
    locations: Optional[List[str]] = []
    remote: bool = True
    india_only: bool = True
    daily_target: int = 15

@app.get("/health")
def health():
    return {"status": "ok", "service": "scraper-service"}

@app.post("/scrape")
def scrape_jobs(payload: ScrapePayload):
    # TODO: implement scraper orchestration
    return {"message": "Scrape job queued", "payload": payload.model_dump()}

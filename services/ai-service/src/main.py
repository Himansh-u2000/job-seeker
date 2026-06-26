from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional
from src.generator import generate_application_content
from src.resume_parser import parse_resume_text

app = FastAPI(title="JobSeeker AI Service", version="1.0.0")

class ParseResumePayload(BaseModel):
    resume_text: str

class GeneratePayload(BaseModel):
    base_resume: str
    parsed_resume: dict
    job_description: str
    company_name: str
    role: str
    tone: Optional[str] = "professional"

@app.get("/health")
def health():
    return {"status": "ok", "service": "ai-service"}

@app.post("/parse-resume")
def parse_resume(payload: ParseResumePayload):
    result = parse_resume_text(payload.resume_text)
    return {"parsed": result}

@app.post("/generate")
def generate(payload: GeneratePayload):
    result = generate_application_content(
        base_resume=payload.base_resume,
        parsed_resume=payload.parsed_resume,
        job_description=payload.job_description,
        company_name=payload.company_name,
        role=payload.role,
        tone=payload.tone,
    )
    return result

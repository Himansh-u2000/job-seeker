import os
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

DO_INFERENCE_ENDPOINT = os.getenv("DO_INFERENCE_ENDPOINT", "https://<your-endpoint>.ondigitalocean.app/v1")
DO_API_KEY = os.getenv("DO_API_KEY", "")

client = OpenAI(base_url=DO_INFERENCE_ENDPOINT, api_key=DO_API_KEY)

PROMPTS = {
    "parse_resume": (
        "You are an expert resume parser. Extract structured data: skills[], experienceYears, targetRoles[], targetLocations[], salaryExpectation, keywords[]. Return JSON only."
    ),
    "tailor_resume": (
        "You are an expert resume writer. Given a BASE_RESUME and a JOB_DESCRIPTION, rewrite experience to ATS-match keywords. Output Markdown."
    ),
    "cover_letter": (
        "Write a 150-word cover letter connecting candidate skills to company needs."
    ),
    "subject": (
        "Generate a catchy email subject line for a cold job application."
    ),
}

def get_prompt(name: str) -> str:
    return PROMPTS.get(name, "")


def parse_resume_text(resume_text: str) -> dict:
    try:
        resp = client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[
                {"role": "system", "content": get_prompt("parse_resume")},
                {"role": "user", "content": resume_text},
            ],
            max_tokens=800,
            temperature=0.2,
        )
        import json
        return json.loads(resp.choices[0].message.content)
    except Exception as e:
        return {"error": str(e)}

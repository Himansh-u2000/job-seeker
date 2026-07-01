import os
import re
import json
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

DO_INFERENCE_ENDPOINT = os.getenv("DO_INFERENCE_ENDPOINT", "https://<your-endpoint>.ondigitalocean.app/v1")
DO_API_KEY = os.getenv("DO_API_KEY", "")

client = OpenAI(base_url=DO_INFERENCE_ENDPOINT, api_key=DO_API_KEY)

PROMPTS = {
    "parse_resume": (
        "You are an expert resume parser. Extract structured data from the resume text.\n"
        "Return JSON with these fields:\n"
        "- skills: array of technical skills found\n"
        "- experienceYears: total years of professional experience as a number (calculate from work history dates if present, e.g. '2019-2023' = 4 years. If only a explicit mention like '5 years experience' exists, use that. If neither, estimate from number of roles)\n"
        "- targetRoles: array of job titles/roles the candidate is targeting or has worked as\n"
        "- targetLocations: array of cities/locations preferred\n"
        "- salaryExpectation: string like '15 LPA' if found, empty string if not\n"
        "- keywords: array of important keywords for job matching (skills + roles combined)\n"
        "Return JSON only, no explanation."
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


def regex_parse_resume(text: str) -> dict:
    """Regex-based fallback parser when AI service is unavailable."""
    lower = text.lower()

    known_skills = [
        'javascript','typescript','python','java','c++','c#','go','golang','rust','ruby','php',
        'react','reactjs','angular','vue','vuejs','next.js','nextjs','node.js','nodejs','express',
        'fastapi','django','flask','spring','springboot','spring boot',
        'mongodb','mysql','postgresql','postgres','redis','elasticsearch','dynamodb',
        'aws','gcp','google cloud','azure','docker','kubernetes','k8s','terraform','ansible',
        'machine learning','ml','deep learning','dl','nlp','natural language processing',
        'ai','artificial intelligence','genai','generative ai','llm','large language model',
        'rag','retrieval augmented generation','langchain','llamaindex',
        'tensorflow','pytorch','keras','scikit-learn','pandas','numpy',
        'git','github','gitlab','ci/cd','jenkins','github actions',
        'html','css','sass','tailwind','bootstrap',
        'graphql','rest','restful','api','microservices',
        'linux','bash','shell scripting','figma','ui/ux',
    ]
    found_skills = [s for s in known_skills if s in lower]

    # --- Experience extraction (multiple patterns) ---
    experience_years = 0

    # Pattern 1: Explicit mention — "5+ years of experience", "3 yrs experience", etc.
    exp_match = re.search(
        r'(\d+)\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience)?',
        text, re.IGNORECASE
    )
    if exp_match:
        experience_years = int(exp_match.group(1))

    # Pattern 2: Date ranges — "2019 - 2023", "Jan 2020 to Present", "2018-present"
    if experience_years == 0:
        date_ranges = re.findall(
            r'(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+)?(\d{4})\s*[-–—to]+\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+)?(\d{4}|present|current|till\s+date|now)',
            text, re.IGNORECASE
        )
        if date_ranges:
            total_years = 0
            current_year = 2026  # approximate
            for start_str, end_str in date_ranges:
                try:
                    start_year = int(start_str)
                    end_lower = end_str.lower().strip()
                    if end_lower in ('present', 'current', 'now') or 'till' in end_lower:
                        end_year = current_year
                    else:
                        end_year = int(end_str)
                    total_years += max(0, end_year - start_year)
                except ValueError:
                    pass
            if total_years > 0:
                experience_years = total_years

    # Pattern 3: "Experience: 4 years" or "Total Experience 6+"
    if experience_years == 0:
        exp_match2 = re.search(
            r'(?:total\s+)?experience\s*[:=]?\s*(\d+)\+?\s*(?:years?|yrs?)?',
            text, re.IGNORECASE
        )
        if exp_match2:
            experience_years = int(exp_match2.group(1))

    role_patterns = [
        'software engineer','software developer','full stack','fullstack','frontend','front-end',
        'backend','back-end','data scientist','data engineer','data analyst','ml engineer',
        'machine learning engineer','ai engineer','devops','sre','site reliability',
        'product manager','project manager','tech lead','engineering manager',
        'mobile developer','ios developer','android developer','flutter developer',
        'cloud engineer','platform engineer','solutions architect',
    ]
    found_roles = [r for r in role_patterns if r in lower]

    cities = [
        'bangalore','bengaluru','mumbai','pune','hyderabad','chennai','delhi','noida','gurgaon',
        'gurugram','kolkata','ahmedabad','jaipur','lucknow','chandigarh','kochi','coimbatore',
        'indore','bhopal','visakhapatnam','vijayawada','nagpur','surat','rajkot',
        'remote','work from home','wfh','hybrid',
    ]
    found_locations = [c for c in cities if c in lower]

    salary_expectation = ''
    salary_match = re.search(r'(\d+)\s*(?:lpa|lakhs?|l\b)', text, re.IGNORECASE)
    if salary_match:
        salary_expectation = f"{salary_match.group(1)} LPA"

    keywords = list(dict.fromkeys(found_skills + found_roles))

    return {
        "skills": found_skills,
        "experienceYears": experience_years,
        "targetRoles": found_roles,
        "targetLocations": found_locations,
        "salaryExpectation": salary_expectation,
        "keywords": keywords,
    }


def parse_resume_text(resume_text: str) -> dict:
    try:
        resp = client.chat.completions.create(
            model="glm-5.1",
            messages=[
                {"role": "system", "content": get_prompt("parse_resume")},
                {"role": "user", "content": resume_text},
            ],
            max_tokens=800,
            temperature=0.2,
        )
        return json.loads(resp.choices[0].message.content)
    except Exception as e:
        # Fall back to regex parser
        return regex_parse_resume(resume_text)

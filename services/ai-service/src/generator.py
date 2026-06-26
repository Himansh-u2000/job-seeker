import os
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

DO_INFERENCE_ENDPOINT = os.getenv("DO_INFERENCE_ENDPOINT", "https://<your-endpoint>.ondigitalocean.app/v1")
DO_API_KEY = os.getenv("DO_API_KEY", "")

client = OpenAI(base_url=DO_INFERENCE_ENDPOINT, api_key=DO_API_KEY)

def parse_resume_text(resume_text: str) -> dict:
    system_prompt = (
        "You are an expert resume parser. Extract structured data: skills[], experienceYears, targetRoles[], targetLocations[], salaryExpectation, keywords[]. "
        "Return JSON only."
    )
    try:
        resp = client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": resume_text},
            ],
            max_tokens=800,
            temperature=0.2,
        )
        # TODO: robust JSON parsing
        import json
        return json.loads(resp.choices[0].message.content)
    except Exception as e:
        return {"error": str(e)}


def generate_application_content(base_resume, parsed_resume, job_description, company_name, role, tone="professional"):
    system_prompt = (
        "You are an expert resume writer and cover-letter composer. "
        "Given the candidate's base resume and a job description, produce a tailored resume in Markdown and a short cover letter. "
        "Also return a catchy email subject line. Append a P.S. disclosure line."
    )
    disclosure_footer_text = os.getenv("DISCLOSURE_FOOTER", "This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application.")
    user_prompt = (
        f"Base Resume: {base_resume}\n"
        f"Job Description: {job_description}\n"
        f"Company: {company_name}\n"
        f"Role: {role}\n"
        f"Tone: {tone}\n"
        f"Disclosure footer: {disclosure_footer_text}\n"
        f"Return JSON with fields: tailoredResumeMarkdown, coverLetterMarkdown, subject"
    )
    try:
        resp = client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            max_tokens=1200,
            temperature=0.4,
        )
        import json
        return json.loads(resp.choices[0].message.content)
    except Exception as e:
        return {"error": str(e)}

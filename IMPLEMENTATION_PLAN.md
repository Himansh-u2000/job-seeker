# JobSeeker Auto-Apply Platform — Implementation Plan

> **Goal**: Automate job discovery, contact enrichment, resume tailoring, cold outreach, and follow-ups for India/Remote companies, deployed on a self-hosted VM.  
> **Key Requirement**: Every cold email must include a disclosure that it was automated by the sender's project/system.

---

## 1. Executive Overview

### What the system does
1. **Ingests** your base resume and preferences.
2. **Scrapes** ~15 new India-based / WFH jobs daily from LinkedIn, Indeed, Naukri, and X.com.
3. **Discovers** HR, Hiring Manager, or CEO/CTO email addresses.
4. **Verifies** target emails (without sending real content) via SMTP handshake or a test-account probe.
5. **Tailors** your resume and cover letter per job using a DigitalOcean serverless LLM endpoint.
6. **Sends** applications from your original email via SMTP **with an automated disclosure footer**.
7. **Monitors** replies via IMAP and email threading.
8. **Follows up** automatically after 5 days if no reply is detected (cron + queue).

### Core Constraints & Assumptions
- You provide Gmail (or similar free SMTP/IMAP) credentials for **2 accounts**: `original@email.com` and `test@email.com`.
- DigitalOcean inference endpoint is OpenAI-SDK-compatible.
- Deployment target is a single Linux VM (e.g., DigitalOcean Droplet, AWS EC2, or your own server).
- Docker Compose is the primary deployment mechanism.
- Scraping targets have anti-bot protection; we will use stealth browser automation + rate limiting.

---

## 2. Tech Stack Summary

| Layer | Technology |
|-------|------------|
| Frontend | React 18 + Vite + Tailwind CSS |
| API Gateway / Orchestrator | Node.js 20 + Express |
| Job Scraper Service | Python 3.11 + FastAPI + Playwright (browser automation) |
| Email & IMAP Service | Node.js + Nodemailer + ImapFlow |
| AI Resume/Cover Letter | Python 3.11 (FastAPI) or Node.js; consumes DigitalOcean inference via `openai` SDK |
| Notify / Telegram Bot | Node.js + `node-telegram-bot-api` or Python `python-telegram-bot` |
| Task Queue / Scheduler | BullMQ (Redis) + Node-cron |
| Primary Database | MongoDB 7 |
| Cache / Queue Broker | Redis 7 |
| Reverse Proxy | Nginx |
| Containerization | Docker + Docker Compose |

---

## 3. System Architecture

```
┌─────────────────┐
│   React Frontend│
│   (Vite + TW)   │
└────────┬────────┘
         │ HTTP/WS
┌────────▼────────┐
│  Nginx          │
│  (Reverse Proxy)│
└────────┬────────┘
         │
┌────────▼────────┐        ┌──────────────────┐
│  API Gateway    │◄──────►│   MongoDB        │
│  Node/Express   │        │   (Persistent)   │
└────────┬────────┘        └──────────────────┘
         │
    ┌────┴────┬──────────────┐
    │         │              │
┌───▼───┐ ┌───▼────┐  ┌─────▼──────┐
│Email  │ │ Scraper│  │  AI        │
│Service│ │Service │  │  Service   │
│(Node) │ │(Python)│  │  (Python)  │
└───┬───┘ └───┬────┘  └─────┬──────┘
    │         │             │
    └─────────┴──────┬──────┘
                     │
            ┌────────▼────────┐
            │   Redis         │
            │ (BullMQ + Cache)│
            └─────────────────┘

External:
- Gmail SMTP (send)
- Gmail IMAP (read/replies)
- DigitalOcean Inference Endpoint
- LinkedIn / Indeed / Naukri / X.com
```

---

## 4. Directory Structure

```
job-seeker/
├── docker-compose.yml
├── .env.example
├── README.md
├── IMPLEMENTATION_PLAN.md
│
├── client/                     # React Frontend
│   ├── src/
│   ├── public/
│   ├── Dockerfile
│   └── nginx.conf
│
├── services/
│   ├── api-gateway/            # Node.js orchestrator
│   │   ├── src/
│   │   │   ├── config/
│   │   │   ├── routes/
│   │   │   ├── models/         # Mongoose schemas
│   │   │   ├── middleware/
│   │   │   └── index.js
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   ├── scraper-service/        # Python job scraper
│   │   ├── src/
│   │   │   ├── scrapers/
│   │   │   │   ├── linkedin.py
│   │   │   │   ├── indeed.py
│   │   │   │   ├── naukri.py
│   │   │   │   └── xdotcom.py
│   │   │   ├── contact_finder/
│   │   │   │   ├── linkedin_enrich.py
│   │   │   │   ├── email_pattern.py
│   │   │   │   └── verify.py
│   │   │   ├── main.py
│   │   │   └── config.py
│   │   ├── requirements.txt
│   │   ├── Dockerfile
│   │   └── playwright.config
│   │
│   ├── email-service/          # Node.js email/IMAP worker
│   │   ├── src/
│   │   │   ├── senders/
│   │   │   ├── imap-monitor.js
│   │   │   ├── verifier.js     # SMTP verify + test email
│   │   │   ├── threader.js     # Message-ID threading
│   │   │   └── queue-worker.js
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   ├── ai-service/             # Resume/Cover Letter generator
│   │   ├── src/
│   │   │   ├── resume_parser.py       # LLM-based resume parser
│   │   │   ├── generator.py
│   │   │   ├── prompts/
│   │   │   └── main.py
│   │   ├── requirements.txt
│   │   └── Dockerfile
│   │
│   └── notification-service/   # Telegram bot notifications
│       ├── src/
│       │   ├── bot.js            # Telegram Bot setup
│       │   ├── notifier.js       # Send notifications
│       │   └── index.js
│       ├── Dockerfile
│       └── package.json
│
└── infra/
    ├── mongodb-init.js
    ├── redis.conf
    └── nginx/
        └── default.conf
```

---

## 5. Database Schema (MongoDB)

### Collections

#### `users`
```json
{
  "_id": "ObjectId",
  "email": "original@gmail.com",
  "testEmail": "test@gmail.com",
  "telegramChatId": "123456789",
  "emailCredentials": {
    "original": { "smtpHost": "smtp.gmail.com", "imapHost": "imap.gmail.com", "appPassword": "***" },
    "test": { "smtpHost": "smtp.gmail.com", "appPassword": "***" }
  },
  "baseResume": {
    "rawText": "...",
    "skills": ["React", "Node.js", "Python", "AI/ML"],
    "experienceYears": 3,
    "preferredRoles": [],
    "locations": []
  },
  "parsedResume": {
    "skills": ["React", "Node.js", "Python", "TensorFlow"],
    "experienceYears": 3,
    "targetRoles": ["AI Engineer", "ML Engineer", "Full Stack Engineer", "Frontend Engineer"],
    "targetLocations": [
      "Noida", "Gurgaon", "Delhi", "Mohali",
      "Pune", "Bangalore", "Dehradun"
    ],
    "salaryExpectation": "30-50 LPA",
    "keywords": ["AI", "Machine Learning", "LLM", "RAG", "React", "Node.js"],
    "parsedAt": "ISODate"
  },
  "locationPriority": {
    "tier1": ["Noida", "Gurgaon", "Delhi", "Mohali"],
    "tier2": ["Pune", "Bangalore", "Dehradun"],
    "tier3": ["Hyderabad", "Chennai", "Mumbai", "Kolkata", "Ahmedabad"]
  },
  "jobFilters": {
    "indiaOnly": true,
    "remoteAllowed": true,
    "excludeLocations": [],
    "minSalaryLPA": 20,
    "priorityKeywords": ["AI", "ML", "LLM", "GenAI", "RAG", "Machine Learning"],
    "companyDedupDays": 60
  },
  "settings": {
    "dailyTarget": 15,
    "approvalMode": false,
    "followUpDays": 5,
    "telegramNotify": true
  }
}
```

#### `companies`
```json
{
  "_id": "ObjectId",
  "name": "Acme Corp",
  "domain": "acme.com",
  "website": "https://acme.com",
  "industry": "SaaS",
  "linkedinUrl": "...",
  "isRemoteFriendly": true,
  "location": "Bangalore, India",
  "verifiedEmails": ["hr@acme.com"],
  "enrichedAt": "ISODate"
}
```

#### `jobs`
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "companyId": "ObjectId",
  "title": "Senior Frontend Engineer",
  "description": "Full JD text...",
  "requirements": ["React", "TypeScript"],
  "source": "linkedin|indeed|naukri|xcom",
  "sourceUrl": "https://...",
  "location": "Remote / India",
  "postedDate": "ISODate",
  "scrapedAt": "ISODate",
  "status": "new|enriched|ready|applied|rejected|interviewing",
  "score": 0.85
}
```

#### `contacts`
```json
{
  "_id": "ObjectId",
  "companyId": "ObjectId",
  "jobId": "ObjectId",
  "name": "Jane Doe",
  "role": "HR Manager|Hiring Manager|CEO|CTO|Founder",
  "email": "jane@acme.com",
  "emailStatus": "pending|verified|invalid|risky",
  "verificationMethod": "smtp_rcpt|test_probe",
  "verificationAt": "ISODate",
  "source": "linkedin|website|pattern_guess",
  "linkedinUrl": "..."
}
```

#### `applications`
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "jobId": "ObjectId",
  "contactId": "ObjectId",
  "resumeVersionId": "ObjectId",
  "coverLetter": "...",
  "sentAt": "ISODate",
  "emailThreadId": "<unique-thread-id@yourdomain>",
  "originalMessageId": "<msg-id@gmail.com>",
  "status": "sent|replied|followed_up|hired|rejected",
  "followUpCount": 0,
  "nextFollowUpAt": "ISODate",
  "repliedAt": "ISODate|null"
}
```

#### `resume_versions`
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "jobId": "ObjectId",
  "tailoredResumeMarkdown": "...",
  "tailoredResumeHtml": "...",
  "coverLetterMarkdown": "...",
  "generationPromptTokens": 1200,
  "createdAt": "ISODate"
}
```

#### `email_threads`
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "applicationId": "ObjectId",
  "recipientEmail": "jane@acme.com",
  "recipientName": "Jane Doe",
  "subject": "Application for Senior Frontend — Himanshu",
  "messageIds": ["<original-msg-id>"],
  "lastMessageAt": "ISODate",
  "hasReply": false,
  "replyMessageId": "",
  "yearsExperience": 3
}
```

#### `activity_logs`
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "type": "scrape|enrich|verify|send|reply_detected|follow_up|error",
  "message": "Scraped 15 jobs from LinkedIn",
  "meta": {},
  "createdAt": "ISODate"
}
```

---

## 6. Services Deep-Dive

### 6.1 API Gateway (`api-gateway`)
**Language**: Node.js (Express)  
**Responsibilities**:
- REST API for frontend (auth, config, jobs, applications, logs).
- Job orchestration: triggers scraper via HTTP or BullMQ job.
- WebSocket/SSE for real-time logs / notifications.
- Reads/writes MongoDB via Mongoose.
- Enqueues email jobs in BullMQ.

**Key Endpoints**:
```
POST   /api/v1/settings/resume            # Upload base resume
GET    /api/v1/jobs?status=new&limit=15   # List jobs
POST   /api/v1/jobs/:id/apply             # Manually trigger apply
POST   /api/v1/jobs/:id/generate          # Trigger AI resume generation
GET    /api/v1/applications               # View sent applications
GET    /api/v1/stats                      # Dashboard stats
GET    /api/v1/logs/stream                # SSE stream
```

### 6.2 Scraper Service (`scraper-service`)
**Language**: Python (FastAPI + Playwright)  
**Responsibilities**:
- Run as a microservice; API Gateway calls it with search parameters derived from resume.
- Each scraper module outputs a normalized JSON list of jobs.
- Contact finder sub-module extracts/predicts emails.
- Rate limiting and proxy rotation (if proxies available; otherwise slow rotation + user-agent rotation).

**Scraper Modules**:
| Source | Method | Notes |
|--------|--------|-------|
| LinkedIn | Playwright stealth | Search jobs by keyword + India/Remote filters. Requires session cookie login. |
| Indeed | Playwright / RSS | Use `indeed.com` job search; parse listings. |
| Naukri | Playwright | Search + parse cards. |
| X.com | Official API (free tier) | Search tweets with hiring hashtags: `#hiring #remote #india #reactjs` |

**Contact Finder**:
1. Parse job post for any exposed email.
2. Scrape company `About` / `Team` / `Careers` page for names.
3. LinkedIn search company + title (`HR Manager`, `Recruiter`, `CEO`) → names.
4. Predict email from pattern: `firstname@company.com`, `hr@company.com`, etc.
5. Cross-check with SMTP verification before saving.

### 6.3 Email Service (`email-service`)
**Language**: Node.js (Nodemailer + ImapFlow)  
**Responsibilities**:
- **SMTP Verification Layer** (`verifier.js`):
  - Resolve MX records for domain.
  - Perform SMTP handshake: `HELO`, `MAIL FROM:<test@yourdomain>`, `RCPT TO:<target@domain>`.
  - If `250` → `verified`. If `550` → `invalid`. If greylisted → `risky`.
  - Fallback: send a small blank/subject-only probe from `test@gmail.com` and track bounces.
- **Sending Layer** (`senders/`):
  - Consumes BullMQ `email-queue`.
  - Sends real application email from `original@gmail.com` with tailored resume (PDF/HTML) attached.
  - **Appends a mandatory disclosure footer**: *"This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application."*
  - Generates `Message-ID` and `References` headers for threading.
- **IMAP Monitoring Layer** (`imap-monitor.js`):
  - Runs every 30 minutes via cron.
  - Connects to `original@gmail.com` IMAP inbox.
  - Searches for unread emails in last 7 days.
  - Matches by `In-Reply-To` / `References` / fuzzy subject + sender domain.
  - Marks `email_threads.hasReply = true` and updates `applications.status = replied`.
- **Follow-up Scheduler** (`queue-worker.js`):
  - BullMQ cron job runs daily at 10:00 AM.
  - Finds applications with `status: sent`, `hasReply: false`, `nextFollowUpAt <= now`.
  - Enqueues follow-up email with polite nudge.
  - Increments `followUpCount` (max 1 follow-up to avoid spam).

### 6.4 AI Service (`ai-service`)
**Language**: Python (FastAPI, OpenAI SDK)  
**Responsibilities**:
- Expose `POST /parse-resume` — **First step**: Parse base resume via LLM to extract skills, experience, target roles, salary expectation, and location preferences.
- Expose `POST /generate-application`.
- Payload for generate: `{ base_resume, parsed_resume, job_description, company_name, role, tone }`.
- Call DigitalOcean inference endpoint using `openai` SDK:
  ```python
  from openai import OpenAI
  client = OpenAI(base_url="https://<your-digitalocean-endpoint>", api_key=os.getenv("DO_API_KEY"))
  ```
- Prompt engineering for:
  1. **Resume Parsing (run once on upload)**: "Extract structured data: skills[], experienceYears, targetRoles[], targetLocations[], salaryExpectation, keywords[] from this resume."
  2. **Resume Tailoring**: Rewrite experience bullets to match JD keywords. Return Markdown + HTML.
  3. **Cover Letter**: Write personalized short cover letter referencing company mission + JD requirements. **Append disclosure**: *"P.S. This outreach is automated by my JobSeeker project — I personally reviewed and approved this application."*
  4. **Subject Line**: Generate catchy email subject.
  5. **Disclosure Footer**: Generate a professional signature block with the automation notice.
- Returns structured JSON to API Gateway, which stores in `resume_versions` and updates `users.parsedResume`.

### 6.5 Notification Service (`notification-service`)
**Language**: Node.js (or Python)  
**Responsibilities**:
- Telegram Bot setup via `TELEGRAM_BOT_TOKEN` and user's `telegramChatId`.
- Event-driven notifications via BullMQ `notification-queue`:
  - **Job Found**: "🎯 Found {count} new matching jobs"
  - **Application Sent**: "✅ Applied to {role} at {company}"
  - **Reply Detected**: "📨 Reply received from {company} for {role}"
  - **Follow-up Sent**: "🔁 Follow-up sent to {company}"
  - **Error Alert**: "⚠️ Scraper/Email error: {error}"
- HTTP endpoint `POST /notify` for services to enqueue notifications.
- Retry logic with exponential backoff.

---

## 7. Core Workflows

### Workflow A: Daily Discovery & Application Pipeline

```
[On Resume Upload / First Run]
     │
     ▼
ai-service POST /parse-resume → Extract skills, targetRoles, targetLocations, salaryExpectation, keywords
     │
     ▼
Store in users.parsedResume + Update locationPriority (Tier1/2/3)
     │
     ▼
[Daily at 00:00 AM]
     │
     ▼
Cron triggers "daily-scrape" BullMQ job
     │
     ▼
api-gateway calls scraper-service with search params from parsedResume:
  - keywords: parsedResume.keywords + targetRoles
  - locations: Tier1 + Tier2 + Tier3 + "Remote"
  - indiaOnly: true
     │
     ▼
scraper-service fetches jobs from LinkedIn, Indeed, Naukri, X.com
     │
     ▼
Filter & Rank Jobs:
  1. Location match: Tier1 > Tier2 > Tier3 > Remote > Other
  2. Salary: Parse JD for salary, prioritize >= minSalaryLPA (20 LPA)
  3. AI/ML Keywords: Boost score for ["AI", "ML", "LLM", "GenAI", "RAG", "Machine Learning"]
  4. Company Dedup: Skip if applied to same company in last 60 days
  5. India-only: Reject any non-India, non-Remote postings
     │
     ▼
Select top 15 scored jobs → Save to `jobs` (status: new)
     │
     ▼
notification-service: "🎯 Found {count} new matching jobs (AI-prioritized)"
     │
     ▼
For each selected job:
  - Enqueue "enrich-job" job
  - contact_finder runs (LinkedIn, website, pattern guess)
  - email verifier runs (SMTP RCPT or test probe)
  - Save contacts with status
     │
     ▼
api-gateway enqueues "generate-application" for top verified jobs
     │
     ▼
ai-service generates tailored resume + cover letter (with disclosure footer)
     │
     ▼
api-gateway enqueues "send-application" jobs
     │
     ▼
email-service sends emails via original Gmail SMTP (with mandatory disclosure)
     │
     ▼
notification-service: "✅ Applied to {role} at {company}"
     │
     ▼
Store thread record; set followUpAt = now + 5 days; record company application timestamp
```

### Workflow B: Reply Detection

```
every 30 min  Cron: "check-replies"
    │
    ▼
imap-monitor connects to original@gmail.com via ImapFlow
    │
    ▼
Fetch unread emails from last 7 days
    │
    ▼
For each unread:
  - Parse In-Reply-To header → match messageIds in `email_threads`
  - OR fuzzy match: same "References" thread
  - OR match sender domain + normalized subject
    │
    ▼
Update `email_threads.hasReply = true`
Update `applications.status = replied`, `repliedAt = now`
Mark IMAP message as read (optional)
```

### Workflow C: Follow-Up

```
10:00 AM Daily  Cron: "schedule-follow-ups"
    │
    ▼
Query applications where:
  status = "sent"
  hasReply = false
  nextFollowUpAt <= now
  followUpCount < 1
    │
    ▼
Enqueue "send-follow-up" email jobs
    │
    ▼
email-service sends:
  "Following up — Application for <Role> at <Company>"
  Short polite body referencing previous email
  **Re-appends disclosure footer:** "This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application."
    │
    ▼
Update followUpCount++, status = "followed_up"
```

---

## 8. Automation Disclosure & Email Footer Specification

### 8.1 Why Disclosure is Mandatory
- **Transparency**: Recipients must know this is an automated outreach.
- **Trust**: Stating *"I personally reviewed and approved"* signals human oversight, not bot spam.
- **Deliverability**: Gmail and corporate spam filters penalize bulk cold emails without transparency.
- **Legal Protection**: Demonstrates good faith effort to comply with anti-spam regulations (CAN-SPAM, GDPR, etc.).

### 8.2 Standard Disclosure Footer (HTML + Plain Text)

**HTML Version**:
```html
<div style="margin-top: 24px; padding-top: 12px; border-top: 1px solid #e0e0e0; font-size: 12px; color: #888;">
  <p>This email was automated by my JobSeeker outreach project — 
     I personally reviewed and approved this application.</p>
  <p>If you prefer not to receive automated outreach, please reply with "UNSUBSCRIBE".</p>
</div>
```

**Plain Text Version**:
```
---
This email was automated by my JobSeeker outreach project — 
I personally reviewed and approved this application.
If you prefer not to receive automated outreach, please reply with "UNSUBSCRIBE".
```

### 8.3 Where the Footer is Injected
- **Cover Letter**: AI Service appends the disclosure in the `P.S.` section during generation.
- **Application Email**: Email Service injects the footer into both HTML and text bodies before sending.
- **Follow-Up Emails**: Email Service re-appends the same footer to every follow-up.
- **Test Emails**: Test probe emails do NOT contain the disclosure (they are blank/subject-only bounces).

### 8.4 Customization via Frontend
- The disclosure text is stored in the `users` collection as `settings.disclosureFooter`.
- Default is the standard message above.
- In the **Settings** page, users can edit the footer text (with a character limit of 300).
- The AI Service receives the footer text as a parameter and includes it in system prompt instructions.

### 8.5 Enforcement机制
- Email Service validates that the footer string exists in the final email body before dispatch.
- If missing (e.g., custom template override), the job throws an error and retries with auto-injection.
- Activity logs record the footer version used for each sent email.

---

## 9. Implementation Roadmap (Phased)

### ✅ Phase 0: Project Skeleton & DevOps
1. Initialize monorepo with `services/`, `client/`, `infra/`.
2. Write root `docker-compose.yml` with MongoDB, Redis, Nginx.
3. Add `.env.example` with all required variables.
4. Set up Dockerfiles for each service.
5. Test local `docker compose up`.

### ✅ Phase 1: API Gateway + Database
1. Set up Express with Mongoose.
2. Implement all Mongoose models (`users`, `jobs`, `companies`, `contacts`, `applications`, `resume_versions`, `email_threads`, `activity_logs`).
3. Implement core REST endpoints.
4. Integrate BullMQ connection to Redis.
5. Add JWT-based simple auth (or session) if multi-user; otherwise skip and use single-user saved config.

### ✅ Phase 2: Scraper Service
1. Set up FastAPI + Playwright in Docker.
2. Implement `linkedin.py` scraper (keyword + India/Remote filters).
3. Implement `indeed.py` scraper.
4. Implement `naukri.py` scraper.
5. Implement `xdotcom.py` using X API v2 search tweets endpoint.
6. Implement deduplication logic (by URL + title + company).
7. Write `/scrape` endpoint that accepts search params and returns normalized jobs.

### ✅ Phase 3: Contact Discovery & Email Verification
1. Implement company website scraper (`/about`, `/team`, `/careers`).
2. Implement LinkedIn profile finder stub (name + role extraction).
3. Implement email pattern guesser (`firstname.lastname@co.com`).
4. Implement **SMTP verifier** using `aiosmtpd` / `smtplib`: check MX, issue `RCPT TO`, catch response.
5. Implement **test-probe** fallback: send minimal email from `test@gmail.com`, monitor bounces.
6. Store results in `contacts` collection.

### ✅ Phase 4: AI Service (Resume + Cover Letter)
1. Set up FastAPI service.
2. Integrate `openai` SDK pointing to DigitalOcean endpoint.
3. Design system prompts:
   - **Resume prompt**: "You are an expert resume writer. Given BASE_RESUME and JOB_DESCRIPTION, rewrite experience to ATS-match keywords. Output Markdown."
   - **Cover Letter prompt**: "Write a 150-word cover letter connecting candidate skills to company needs."
4. Add PDF generation endpoint (or return markdown to API Gateway which converts).
5. Endpoint: `POST /generate` → returns `{ tailoredResume, coverLetter, subject }`.

### ✅ Phase 5: Email Service (Send + IMAP + Follow-ups)
1. Configure Nodemailer for `original@gmail.com` and `test@gmail.com`.
2. Implement SMTP verification module as described.
3. Implement send-application worker (BullMQ consumer).
   - Generate PDF attachment from `resume_versions.tailoredResumeHtml`.
   - Inject headers: `Message-ID`, `X-Application-Id`.
   - **Inject mandatory disclosure footer** into both HTML and text bodies (fallback auto-injection if missing).
4. Implement IMAP monitor (ImapFlow).
   - Connect, fetch unseen, parse threading headers.
   - Match to `email_threads.messageIds`.
5. Implement daily cron for follow-ups via BullMQ delayed jobs.
6. Ensure follow-up emails also re-apply the disclosure footer.

### ✅ Phase 6: Frontend Dashboard
1. Scaffold React + Vite + Tailwind.
2. Pages:
   - **Settings**: Upload resume, add email credentials (secure), set preferences.
   - **Jobs Feed**: Table of scraped jobs with status badges.
   - **Preview Modal**: Before sending, show tailored resume + cover letter (if approvalMode ON).
   - **Applications Tracker**: Sent, Replied, Followed Up columns.
   - **Logs**: Real-time activity stream (SSE).
3. Integrate with API Gateway.

### ✅ Phase 7: Integration & End-to-End Testing
1. Wire all services via docker-compose.
2. Manual test: upload resume → scrape 1 job → enrich → verify email → generate AI content → send → detect fake reply → follow up.
3. Add retry logic and exponential backoff for scraping.
4. Add global rate limiting (15 companies/day = 1 queue batch).

### ✅ Phase 8: VM Deployment
1. Provision VM (Ubuntu 22.04 LTS).
2. Install Docker + Docker Compose.
3. Clone repo, create `.env` from `.env.example`.
4. `docker compose up -d --build`
5. Set up Nginx with domain (optional) or access via `IP:80`.
6. Set up systemd service or cron on host for backup mongodumps (optional).

---

## 9. Environment Variables (`.env`)

```bash
# MongoDB
MONGO_URI=mongodb://mongo:27017/jobseeker
MONGO_DB_NAME=jobseeker

# Redis
REDIS_URL=redis://redis:6379

# API Gateway
PORT=3000
NODE_ENV=production
JWT_SECRET=change-me

# Scraper
SCRAPER_PORT=8000
PROXY_LIST=                          # optional: http://user:pass@host:port
LINKEDIN_SESSION_COOKIE=             # li_at cookie for logged-in scraping
X_BEARER_TOKEN=                      # X API v2 bearer token

# AI / DigitalOcean Inference
DO_INFERENCE_ENDPOINT=https://<your-endpoint>.ondigitalocean.app/v1
DO_API_KEY=<your-do-api-key>

# Telegram Bot Notifications
TELEGRAM_BOT_TOKEN=<your-telegram-bot-token>
TELEGRAM_CHAT_ID=<your-telegram-chat-id>

# Email (Original Account)
ORIGINAL_EMAIL=original@gmail.com
ORIGINAL_EMAIL_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx
SMTP_HOST_ORIGINAL=smtp.gmail.com
SMTP_PORT_ORIGINAL=587
IMAP_HOST_ORIGINAL=imap.gmail.com

# Email (Test Account)
TEST_EMAIL=test@gmail.com
TEST_EMAIL_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx
SMTP_HOST_TEST=smtp.gmail.com
SMTP_PORT_TEST=587

# App Settings
DAILY_JOB_TARGET=15
FOLLOW_UP_DAYS=5
APPROVAL_MODE=false
MAX_FOLLOW_UPS=1
DISCLOSURE_FOOTER="This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application."
```

> **Note on Gmail App Passwords**: Since May 2022, Gmail requires App Passwords for SMTP/IMAP. Enable 2FA → generate App Password in Google Account settings.

---

## 10. Critical Technical Considerations

### 10.1 Scraping without getting blocked
- **Playwright Stealth**: Use `playwright-stealth` plugin to evade bot detection.
- **Headed Mode in Docker**: Run Playwright with XvFB (`playwright install-deps`).
- **Rate Limits**:
  - Max 1 page per 5 seconds per source.
  - Random delays between requests.
  - Rotate User-Agent + viewport per session.
- **Session Persistence**: Save LinkedIn cookies to Redis/Mongo after login; reuse to avoid repeated auth challenges.
- **Fallback**: If scraping fails, expose a manual job-adder in the frontend.

### 10.2 Email Deliverability & Reputation
- **Warmup**: Start by sending only 3–5 emails/day from `original@gmail.com`, then gradually increase to 15/day to avoid spam flagging.
- **Email Content**:
  - Personalized subject lines (AI-generated).
  - Plain text + HTML multipart.
  - **Mandatory Disclosure**: Every email **must** include the footer:  
    *"This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application."*  
    This is non-negotiable for transparency and reputation protection.
- **Test Mailbox**: Use `test@gmail.com` for SMTP verification probes only; avoid sending actual payload from it to maintain its reputation.
- **SPF/DKIM**: You cannot control SPF for gmail.com, so rely on Gmail's built-in reputation. Do NOT spoof headers.

### 10.3 Reply Matching Accuracy
- **Primary**: Match on `In-Reply-To` header containing the original `Message-ID`.
- **Secondary**: Match on `References` header array intersection with stored `messageIds`.
- **Tertiary (fuzzy)**: Match sender domain against company domain + normalized subject string similarity (Levenshtein distance < threshold).
- Store all detected `messageIds` in the thread document incrementally.

### 10.4 Legal / Compliance Disclaimer
- This tool automates personal job searching. Ensure it does not violate any job platform's Terms of Service.
- **Transparency Requirement**: Every email must include the mandatory disclosure footer to inform recipients that the message was automated by your project.
- Always include an opt-out or note that it is an automated application if required by local law.
- Respect robots.txt; implement crawl-delay.

---

## 11. Monitoring & Observability

- **BullMQ Dashboard**: Mount a lightweight `bull-board` or `@bull-board/express` in API Gateway to inspect queues (scraping, email sending, follow-ups).
- **Logs**: Use Winston (Node) and Python `logging` → stdout. Docker captures logs for `docker logs -f`.
- **Alerts**: If email bounce rate > 10% or scraper fails 3 times, write to `activity_logs` and surface on frontend dashboard.

---

## 12. Future Enhancements (Post-MVP)

- [ ] LinkedIn OAuth API for more stable job data (if approved).
- [ ] Telegram/Discord bot for notifications.
- [ ] Auto-interview scheduler (Calendly link injection).
- [ ] A/B testing subject lines using AI.
- [ ] Chrome Extension to one-click add jobs found manually.
- [ ] Proxy rotation service for geo-targeted scraping.

---

## 13. Decision Checklist for You

Before implementation begins, please confirm:

1. [ ] Do you want an **approval mode** where you manually approve each resume/cover-letter before sending? Or fully autonomous?
2. [ ] Do you have **Gmail App Passwords** ready for both accounts?
3. [ ] DigitalOcean inference endpoint URL + API Key ready?
4. [ ] Do you want SMS/Telegram notifications on replies?
5. [ ] Do you have a list of **target job titles** or should the system auto-extract from resume?
6. [ ] Should the system avoid applying to the same company more than once in 30 days?
7. [ ] Any specific **skills/technologies** to prioritize in filtering?

If you approve this plan, I will begin implementing **Phase 0 through Phase 3** (skeleton, database, scraper, and email verification) in code.

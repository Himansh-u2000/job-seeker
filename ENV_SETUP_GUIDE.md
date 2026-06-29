# Environment Variables Guide — JobSeeker Auto-Apply

This document explains where to get every value needed in your `.env` file.  
After collecting all values, copy `.env.example` to `.env` and fill them in.

---

## 1. MongoDB

**Purpose**: Primary database for jobs, applications, users, activity logs.

### Option A — Local MongoDB (no internet needed)
- Download: https://www.mongodb.com/try/download/community
- Install (select "Install as a Service")
- Verify:
  ```bash
  mongosh
  ```
- `.env`:
  ```env
  MONGO_URI=mongodb://127.0.0.1:27017/jobseeker
  MONGO_DB_NAME=jobseeker
  ```

### Option B — MongoDB Atlas (free cloud)
- Go to https://www.mongodb.com/atlas → Sign up → Create a **free M0 cluster**
- Click **Connect** → **Drivers** → copy the connection string
- Replace `<password>`, `<dbname>` in the string
- `.env`:
  ```env
  MONGO_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/jobseeker?retryWrites=true&w=majority
  MONGO_DB_NAME=jobseeker
  ```

---

## 2. Redis

**Purpose**: Queue broker (BullMQ) and cache. Required for BullMQ workers.

### Option A — Memurai (Windows, free)
- Download: https://www.memurai.com/get-started (Developer edition is free)
- Install — runs automatically as a Windows service on `127.0.0.1:6379`
- `.env`:
  ```env
  REDIS_URL=redis://127.0.0.1:6379
  ```

### Option B — Redis Cloud (free tier, no install)
- Go to https://redis.io/cloud/ → Sign up → Create a free 30MB database
- Copy the **Public Endpoint** (format: `redis://user:password@host:port`)
- `.env`:
  ```env
  REDIS_URL=redis://default:<password>@<host>:<port>
  ```

---

## 3. API Gateway

**Purpose**: Express server config.

| Variable | Description | Value |
|----------|-------------|-------|
| `PORT` | Port for the API server | `3000` |
| `NODE_ENV` | Environment mode | `development` (local) / `production` |
| `JWT_SECRET` | Secret for future auth tokens | Any random string (e.g., `local-dev-secret-key`) |

---

## 4. LinkedIn Session Cookie (`li_at`)

**Purpose**: Allows the scraper to search LinkedIn jobs while logged in.

1. Open **Chrome** → go to https://www.linkedin.com → log in
2. Press **F12** → **Application** tab → **Cookies** → `https://www.linkedin.com`
3. Find cookie **`li_at`**, double-click the **Value** column, copy the full string

```env
LINKEDIN_SESSION_COOKIE=AQEDAT... (very long string)
```

> ⚠️ This cookie expires after a few weeks. When scraping stops working, refresh it.

---

## 5. X (Twitter) API — Bearer Token

**Purpose**: Search posts with hiring hashtags via X API v2.

1. Go to https://developer.twitter.com/en/portal/dashboard
2. Apply for a **free developer account** (usually instant for individual use)
3. Create a **Project** → **App** inside the project
4. Go to **Keys and Tokens** → copy **Bearer Token** (starts with `AAAAAAAA...`)

```env
X_BEARER_TOKEN=AAAAAAAAAAAAAAAAAAAAAA...
```

---

## 6. Gmail App Passwords

**Purpose**: Send application emails (original account) and verify emails (test account).

### Enable 2FA (required before creating App Passwords):
1. Go to https://myaccount.google.com/security
2. Turn on **2-Step Verification**
3. Under "Signing in to Google" → **App passwords**
4. Select: **App** = Mail, **Device** = Windows Computer → **Generate**

### Original Account (sends applications):
```env
ORIGINAL_EMAIL=youremail@gmail.com
ORIGINAL_EMAIL_APP_PASSWORD=abcd efgh ijkl mnop
SMTP_HOST_ORIGINAL=smtp.gmail.com
SMTP_PORT_ORIGINAL=587
IMAP_HOST_ORIGINAL=imap.gmail.com
```

### Test Account (verifies target emails — create a separate Gmail):
```env
TEST_EMAIL=yourtestemail@gmail.com
TEST_EMAIL_APP_PASSWORD=wxyz wxyz wxyz wxyz
SMTP_HOST_TEST=smtp.gmail.com
SMTP_PORT_TEST=587
```

> ⚠️ Gmail App Passwords are **16 characters** with spaces every 4 chars. Include the spaces.

---

## 7. DigitalOcean Inference (AI)

**Purpose**: LLM endpoint for parsing resumes and generating cover letters.

### Option A — DigitalOcean GenAI Platform
1. Go to https://cloud.digitalocean.com/gen-ai
2. Create an **Inference Endpoint** (select Llama or Mistral model)
3. Copy the **Endpoint URL** (looks like `https://<name>.ondigitalocean.app/v1`)
4. Generate an **API key** from the DigitalOcean API dashboard

```env
DO_INFERENCE_ENDPOINT=https://my-endpoint.ondigitalocean.app/v1
DO_API_KEY=dop_v1_xxxxxxxxxxxxxxxxxxxx
```

### Option B — OpenAI API (alternative)
```env
DO_INFERENCE_ENDPOINT=https://api.openai.com/v1
DO_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxx
```

---

## 8. Telegram Bot Token & Chat ID

**Purpose**: Receive notifications (new jobs found, replies detected, errors).

### Step 1 — Create the bot:
1. Open Telegram → search **@BotFather**
2. Send `/newbot` → choose a name → choose a username
3. BotFather replies with an **HTTP API Token**:

```env
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrSTUvwxYZ
```

### Step 2 — Get your Chat ID:
1. Search for your bot in Telegram → click **Start**
2. Visit this URL in a browser:
   ```
   https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates
   ```
3. Send `/start` to your bot again, then refresh the URL
4. Find `"chat":{"id":123456789` — that number is your Chat ID

```env
TELEGRAM_CHAT_ID=123456789
```

---

## 9. App Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `DAILY_JOB_TARGET` | Max jobs to apply per day | `15` |
| `FOLLOW_UP_DAYS` | Days to wait before follow-up | `5` |
| `APPROVAL_MODE` | `true` = manually approve each application | `false` |
| `MAX_FOLLOW_UPS` | Max follow-ups per application | `1` |
| `DISCLOSURE_FOOTER` | Mandatory transparency footer in every email | `"This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application."` |

---

## Quickstart — Minimum Viable `.env`

If you just want to **test the app skeleton locally** (no scraping, no emails, no AI), you only need:

```env
MONGO_URI=mongodb://127.0.0.1:27017/jobseeker
REDIS_URL=redis://127.0.0.1:6379
NODE_ENV=development
JWT_SECRET=test-secret
```

Leave everything else blank — the services will start and respond to health checks.

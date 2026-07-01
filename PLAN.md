# JobSeeker — Implementation & Deployment Plan

> Generated: 2026-07-02
> Status: PLANNING

---

## Part 1: Resume Fix & Auto-Fill

### Problem
The `POST /api/v1/settings/resume` endpoint only saves raw text. It never calls the AI service, so `parsedResume` is always empty.

### Changes

#### `services/api-gateway/src/index.js`
1. **Fix `POST /api/v1/settings/resume`** — after saving `baseResume.rawText`:
   - Call `POST http://ai-service:8001/parse-resume` with the raw text
   - Save the result to `user.parsedResume` (skills, experienceYears, targetRoles, targetLocations, salaryExpectation, keywords)
   - Return the parsed result in the response so the frontend can show it immediately

2. **Add `GET /api/v1/resume`** — fetch current user's `baseResume` and `parsedResume`

3. **Auto-fill logic** — when parsedResume is saved, also populate:
   - `jobFilters.priorityKeywords` from `parsedResume.keywords`
   - `jobFilters.minSalaryLPA` from `parsedResume.salaryExpectation`
   - `locationPriority` from `parsedResume.targetLocations`

#### `services/ai-service/src/resume_parser.py`
4. **Add regex fallback parser** — when the DO Inference API fails or is unreachable, fall back to a regex-based parser that extracts:
   - Skills: match common tech keywords from the text
   - Experience: look for "X years" or "X+ years" patterns
   - Roles: match common job titles
   - Locations: match known Indian city names
   - This ensures the UI always shows something, even if AI is down

#### `client/src/pages/Settings.jsx` (ResumeSection)
5. **Load existing resume on mount** — call `GET /api/v1/resume` to show previously saved data
6. **Show parsing progress** — after "Save & Parse", show a step-by-step indicator:
   - "Saving text..." → "AI parsing..." → "Extracted!" (with results)
7. **Display parsed results** — show extracted fields in a card below the textarea:
   - Skills (as tags)
   - Experience years
   - Target roles (as tags)
   - Target locations (as tags)
   - Salary expectation
   - Keywords (as tags)
8. **Auto-fill indicator** — show "Auto-filled to Preferences" badge on fields that were populated from resume

---

## Part 2: Companies Page

### Changes

#### `services/api-gateway/src/index.js`
9. **Add `GET /api/v1/companies`** — query Company collection, join with Contact counts:
   ```json
   {
     "companies": [
       {
         "_id": "...",
         "name": "Acme Corp",
         "domain": "acme.com",
         "industry": "Tech",
         "location": "Bangalore",
         "contactCount": 3,
         "verifiedEmails": 2,
         "jobCount": 5
       }
     ],
     "total": 42
   }
   ```

10. **Add `GET /api/v1/companies/:id/contacts`** — list contacts for a specific company

#### `client/src/pages/Companies.jsx` (new page)
11. **Company list view** — table with columns:
    - Name
    - Domain
    - Industry
    - Location
    - Contacts count (with verified badge count)
    - Jobs count
    - Enriched date
12. **Search & filter** — search by name/domain, filter by industry
13. **Company detail drawer** — click a company to expand contacts list (name, role, email, verification status)

#### `client/src/App.jsx`
14. **Add route** — `/companies` → `<Companies />`

#### `client/src/components/Layout.jsx`
15. **Add nav item** — "Companies" with Building2 icon

---

## Part 3: Email Content Display

### Changes

#### `services/api-gateway/src/models/Application.js`
16. **Add fields** to ApplicationSchema:
    - `emailSubject: String`
    - `emailBody: String`
    - `toEmail: String`

#### `services/api-gateway/src/index.js`
17. **Store email content in `POST /api/v1/jobs/:id/apply`** — save subject/body before queuing to BullMQ
18. **Add `GET /api/v1/emails`** — list all sent emails with subject, recipient, status, sentAt
19. **Add `GET /api/v1/emails/:id`** — get full email body for a specific application

#### `client/src/pages/Applications.jsx`
20. **Add "Email Content" column** — show subject line, truncated
21. **Expandable row** — click to see full email body in a slide-out panel
22. **Summary cards** — update to show "Emails Sent" count from applications

---

## Part 4: Dashboard Enhancements

### Changes

#### `services/api-gateway/src/index.js`
23. **Enhance `GET /api/v1/stats`** — add:
    - `emailsSent` (count of applications with status 'sent')
    - `companiesEnriched` (count of companies with enrichedAt)
    - `contactsFound` (count of contacts)
    - `jobsToday` (jobs scraped today)

#### `client/src/pages/Dashboard.jsx`
24. **Update stat cards** — add "Companies" and "Emails Sent" cards
25. **Show email stats** — small chart or indicator of emails sent per day

---

## Part 5: Deployment to VM

### Target
- **VM**: 2GB RAM, 2 CPU, Docker installed
- **Domain**: `jobseeker.himanshuhaldar.online`
- **Stack**: Docker Compose (production)

### Changes

#### `docker-compose.prod.yml` (new file)
26. **Production overrides**:
    - Remove `--reload` from scraper and ai-service commands
    - Use `npm start` instead of `npm run dev` for email/notification services
    - Add memory limits per container:
      - mongo: 300MB
      - redis: 64MB
      - api-gateway: 128MB
      - scraper: 512MB (Chromium needs room)
      - ai-service: 128MB
      - email-service: 64MB
      - notification-service: 64MB
      - nginx: 32MB
    - Only expose nginx (port 80) publicly
    - Set `restart: always`
    - Set `NODE_ENV=production`

#### `services/email-service/Dockerfile`
27. **Fix CMD** — change `npm run dev` to `npm start` (or add a `start` script)

#### `services/notification-service/Dockerfile`
28. **Fix CMD** — same as email-service

#### `infra/nginx/nginx.prod.conf` (new file)
29. **Production nginx config**:
    ```nginx
    server {
        listen 80;
        server_name jobseeker.himanshuhaldar.online;

        # Redirect HTTP → HTTPS (after certbot)
        # return 301 https://$host$request_uri;
    }

    server {
        listen 443 ssl http2;
        server_name jobseeker.himanshuhaldar.online;

        ssl_certificate /etc/letsencrypt/live/jobseeker.himanshuhaldar.online/fullchain.pem;
        ssl_certificate_key /etc/letsencrypt/live/jobseeker.himanshuhaldar.online/privkey.pem;

        root /usr/share/nginx/html;
        index index.html;

        location / {
            try_files $uri $uri/ /index.html;
        }

        location /api/ {
            proxy_pass http://api-gateway:3000/;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }
    ```

#### `.env.production` (new file)
30. **Production environment**:
    - `NODE_ENV=production`
    - Keep secrets the same (or rotate for prod)
    - Set `MONGO_URI=mongodb://mongo:27017/jobseeker`
    - Set `REDIS_URL=redis://redis:6379`

### Deployment Steps (on VM)

31. **Clone repo**:
    ```bash
    git clone https://github.com/Himansh-u2000/job-seeker.git
    cd job-seeker
    ```

32. **Install Docker Compose** (if not already):
    ```bash
    sudo apt install docker-compose-plugin
    ```

33. **Build client**:
    ```bash
    cd client && npm install && npm run build && cd ..
    ```

34. **Start services**:
    ```bash
    cp .env .env.production  # edit if needed
    docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
    ```

35. **Install Certbot** (for SSL):
    ```bash
    sudo apt install certbot
    sudo certbot certonly --standalone -d jobseeker.himanshuhaldar.online
    ```

36. **Point DNS**: Add A record `jobseeker.himanshuhaldar.online` → VM IP

37. **Final nginx reload** after SSL cert:
    ```bash
    docker compose exec nginx nginx -s reload
    ```

---

## File Summary

| # | File | Action | Part |
|---|------|--------|------|
| 1 | `services/api-gateway/src/index.js` | Edit (resume fix, new endpoints) | 1,2,3,4 |
| 2 | `services/ai-service/src/resume_parser.py` | Edit (add fallback) | 1 |
| 3 | `services/api-gateway/src/models/Application.js` | Edit (add fields) | 3 |
| 4 | `client/src/pages/Settings.jsx` | Edit (resume fix, auto-fill, display) | 1 |
| 5 | `client/src/pages/Companies.jsx` | Create new | 2 |
| 6 | `client/src/pages/Applications.jsx` | Edit (email content display) | 3 |
| 7 | `client/src/pages/Dashboard.jsx` | Edit (enhanced stats) | 4 |
| 8 | `client/src/App.jsx` | Edit (add /companies route) | 2 |
| 9 | `client/src/components/Layout.jsx` | Edit (add Companies nav) | 2 |
| 10 | `docker-compose.prod.yml` | Create new | 5 |
| 11 | `infra/nginx/nginx.prod.conf` | Create new | 5 |
| 12 | `services/email-service/Dockerfile` | Edit (fix CMD) | 5 |
| 13 | `services/notification-service/Dockerfile` | Edit (fix CMD) | 5 |
| 14 | `.env.production` | Create new | 5 |
| 15 | `DEPLOY.md` | Create new (VM instructions) | 5 |

---

## Estimated Effort

| Part | Complexity | Files Touched |
|------|-----------|---------------|
| Part 1: Resume Fix | Medium | 3 |
| Part 2: Companies Page | Medium | 4 |
| Part 3: Email Content | Low | 3 |
| Part 4: Dashboard | Low | 2 |
| Part 5: Deployment | Medium | 5 |
| **Total** | | **15 files** |

---

## Execution Order

1. Part 1 (Resume) — foundation, other parts depend on parsed resume data
2. Part 3 (Email content) — store data before building UI for it
3. Part 2 (Companies) — uses data from jobs/contacts already in DB
4. Part 4 (Dashboard) — combines all stats
5. Part 5 (Deployment) — after all features are working locally

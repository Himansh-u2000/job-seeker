# JobSeeker Auto-Apply Platform

> Automate job discovery, contact enrichment, resume tailoring, cold outreach, and follow-ups for India/Remote companies, deployed on a self-hosted VM.

## Quick Start

1. Clone the repo and copy the environment file:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` with your actual credentials (Gmail App Passwords, DigitalOcean API key, Telegram Bot token, etc.).

3. Build and start all services with Docker Compose:
   ```bash
   docker compose up -d --build
   ```

4. Open the dashboard at http://localhost (served by Nginx).

## Structure

- `client/` — React 18 + Vite + Tailwind CSS frontend
- `services/api-gateway/` — Node.js Express orchestrator
- `services/scraper-service/` — Python FastAPI + Playwright job scrapers
- `services/email-service/` — Node.js Nodemailer + ImapFlow email worker
- `services/ai-service/` — Python FastAPI resume/cover-letter generator
- `services/notification-service/` — Node.js Telegram bot notifier
- `infra/` — MongoDB init, Redis config, Nginx reverse proxy

## Development

Each service has its own `Dockerfile` and `docker-compose.yml` mounts source code for hot-reload.

## Tech Stack

- Frontend: React 18, Vite, Tailwind CSS
- API Gateway: Node.js 20, Express, Mongoose, BullMQ
- Job Scraper: Python 3.11, FastAPI, Playwright
- Email & IMAP: Node.js, Nodemailer, ImapFlow
- AI Resume/Cover Letter: Python 3.11, FastAPI, OpenAI SDK (DigitalOcean endpoint)
- Notifications: Node.js, node-telegram-bot-api
- Queue / Scheduler: BullMQ + Redis 7
- Database: MongoDB 7
- Proxy / Reverse Proxy: Nginx
- Orchestration: Docker + Docker Compose

## Mandatory Disclosure

Every cold email sent by this system includes a footer:  
> "This email was automated by my JobSeeker outreach project — I personally reviewed and approved this application."

This is non-negotiable for transparency, deliverability, and anti-spam compliance.

## License

MIT

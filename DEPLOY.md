# Deployment Guide — JobSeeker on Ubuntu VM

## Prerequisites
- Ubuntu 22.04+ VM with 2GB RAM, 2 CPU
- Docker & Docker Compose installed
- Domain: `jobseeker.himanshuhaldar.online` pointing to VM IP

## Step 1: Clone the repo

```bash
git clone https://github.com/Himansh-u2000/job-seeker.git
cd job-seeker
```

## Step 2: Create production environment file

```bash
cp .env .env.production
nano .env.production
# Verify all values are correct
chmod 600 .env.production
```

## Step 3: Build the client (frontend)

```bash
cd client
npm install
npm run build
cd ..
```

Verify `client/dist/` exists with `index.html` inside.

## Step 4: Start services with production config

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

This will:
- Build all service Docker images
- Start all 8 containers with memory limits
- Only expose port 80 (nginx) publicly
- Cron job runs daily at 9 AM (configured via `SCRAPE_CRON` in `.env.production`)

## Step 5: Verify services are running

```bash
docker compose ps
curl http://localhost:3000/health    # API Gateway
curl http://localhost:8000/health    # Scraper
curl http://localhost:8001/health    # AI Service
curl http://localhost:3001/health    # Email Service
curl http://localhost:3002/health    # Notification Service
```

## Step 6: Configure DNS

Add an A record at your domain registrar:
```
jobseeker.himanshuhaldar.online  →  YOUR_VM_IP
```

Wait for DNS propagation (usually 5-30 minutes).

## Step 7: Install SSL with Certbot

```bash
# Stop nginx temporarily for standalone certbot
docker compose stop nginx

# Install certbot
sudo apt update && sudo apt install -y certbot

# Get certificate (standalone mode)
sudo certbot certonly --standalone -d jobseeker.himanshuhaldar.online

# Copy certs to a location nginx can access
sudo mkdir -p /etc/letsencrypt
sudo cp -r /etc/letsencrypt/live /etc/letsencrypt/

# Start nginx again
docker compose start nginx
```

## Step 8: Update nginx config for SSL

Edit `infra/nginx/nginx.prod.conf`:
1. Uncomment the HTTPS server block
2. Uncomment the HTTP → HTTPS redirect
3. Update the `server_name` if needed

Then rebuild nginx:
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build nginx
```

## Step 9: Set up auto-renewal

```bash
sudo crontab -e
# Add this line:
0 0 1 * * certbot renew --quiet && docker compose -f /path/to/job-seeker/docker-compose.yml -f /path/to/job-seeker/docker-compose.prod.yml restart nginx
```

## Troubleshooting

### View logs
```bash
docker compose logs -f api-gateway
docker compose logs -f scraper-service
docker compose logs -f nginx
```

### Restart a service
```bash
docker compose restart api-gateway
```

### Rebuild a single service
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build api-gateway
```

### Check memory usage
```bash
docker stats --no-stream
```

### If scraper OOMs
The scraper uses Playwright + Chromium which is memory-heavy. If it gets OOM-killed:
- Increase the memory limit in `docker-compose.prod.yml` (scraper-service: memory: 768M)
- Or reduce concurrent scraping

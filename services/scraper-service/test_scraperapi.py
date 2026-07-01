import os, httpx, json, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv()

api_key = os.getenv("SCRAPER_API_KEY")
if not api_key:
    print("ERROR: SCRAPER_API_KEY not found in .env")
    sys.exit(1)

# Test 1: Simple ScraperAPI status check
test_url = "http://httpbin.org/get"
scraperapi_url = f"http://api.scraperapi.com?api_key={api_key}&url={test_url}&country_code=us"

try:
    resp = httpx.get(scraperapi_url, timeout=30)
    print("=== HTTPBIN Test ===")
    print(f"Status: {resp.status_code}")
    data = json.loads(resp.text)
    print(f"Origin IP: {data.get('origin', 'N/A')}")
    print(f"URL used: {data.get('url', 'N/A')}")
    print("HTTPBIN -> WORKING")
except Exception as e:
    print(f"HTTPBIN Test FAILED: {e}")

# Test 2: Indeed via ScraperAPI
print()
indeed_url = "https://in.indeed.com/jobs?q=python&l=India"
scraper_indeed = f"http://api.scraperapi.com?api_key={api_key}&url={indeed_url}&country_code=in"
try:
    resp = httpx.get(scraper_indeed, timeout=60)
    print("=== Indeed via ScraperAPI ===")
    print(f"Status: {resp.status_code}")
    print(f"Content length: {len(resp.text)}")
    if resp.status_code == 200 and len(resp.text) > 1000:
        print("Indeed via ScraperAPI -> WORKING")
    else:
        print("Indeed via ScraperAPI -> FAILED (too short or error page)")
    print(f"Contains mosaicStore: {'mosaicStore' in resp.text[:5000]}")
    print(f"First 300 chars: {resp.text[:300]}")
except Exception as e:
    print(f"Indeed Test FAILED: {e}")

# Test 3: Naukri via ScraperAPI
print()
naukri_url = "https://www.naukri.com/python-jobs"
scraper_naukri = f"http://api.scraperapi.com?api_key={api_key}&url={naukri_url}&country_code=in&render=true"
try:
    resp = httpx.get(scraper_naukri, timeout=120)
    print("=== Naukri via ScraperAPI ===")
    print(f"Status: {resp.status_code}")
    print(f"Content length: {len(resp.text)}")
    if resp.status_code == 200 and len(resp.text) > 1000:
        print("Naukri via ScraperAPI -> WORKING")
    else:
        print("Naukri via ScraperAPI -> FAILED (too short or error page)")
    print(f"First 300 chars: {resp.text[:300]}")
except Exception as e:
    print(f"Naukri Test FAILED: {e}")

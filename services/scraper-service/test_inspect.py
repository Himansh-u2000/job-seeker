import httpx, os, json, re
from dotenv import load_dotenv
load_dotenv()
api_key = os.getenv("SCRAPER_API_KEY")
if not api_key:
    print("No SCRAPER_API_KEY")
    exit(1)

# Test 1: Indeed without render
url = "https://in.indeed.com/jobs?q=python&l=India"
sapi_url = f"http://api.scraperapi.com?api_key={api_key}&url={url}&country_code=in"
print("=== Indeed (no render) ===")
resp = httpx.get(sapi_url, timeout=60)
print(f"Status: {resp.status_code}, Length: {len(resp.text)}")
with open("test_indeed.html", "w", encoding="utf-8") as f:
    f.write(resp.text)
print(f"Contains mosaicStore: {'mosaicStore' in resp.text}")
testids = re.findall(r'data-testid=["\x27]([^"\x27]+)["\x27]', resp.text[:100000])
print(f"data-testid values (first 30): {testids[:30]}")
# Check for common Indeed selectors
for sel in ["jobsearch-ResultsList", "jobsearch-SerpJobCard", "job_seen_beacon", "jobTitle", "companyName", "slider_container", "mosaic-provider", "serp-ia-carousel"]:
    count = resp.text.count(sel)
    if count > 0:
        print(f"  '{sel}' found {count} times")
# Print a snippet around any job-related div
idx = resp.text.find("jobsearch-ResultsList")
if idx == -1:
    idx = resp.text.find("mosaic-provider")
if idx == -1:
    idx = resp.text.find("resultContent")
if idx > -1:
    print(f"\nSnippet around job content (pos {idx}):")
    print(resp.text[max(0,idx-100):idx+500])

# Test 2: Indeed WITH render
print("\n=== Indeed (with render) ===")
sapi_url_render = f"http://api.scraperapi.com?api_key={api_key}&url={url}&country_code=in&render=true"
resp2 = httpx.get(sapi_url_render, timeout=120)
print(f"Status: {resp2.status_code}, Length: {len(resp2.text)}")
with open("test_indeed_rendered.html", "w", encoding="utf-8") as f:
    f.write(resp2.text)
print(f"Contains mosaicStore: {'mosaicStore' in resp2.text}")
testids2 = re.findall(r'data-testid=["\x27]([^"\x27]+)["\x27]', resp2.text[:100000])
print(f"data-testid values (first 30): {testids2[:30]}")
for sel in ["jobsearch-ResultsList", "jobsearch-SerpJobCard", "job_seen_beacon", "jobTitle", "companyName", "slider_container", "mosaic-provider", "resultContent"]:
    count = resp2.text.count(sel)
    if count > 0:
        print(f"  '{sel}' found {count} times")
idx2 = resp2.text.find("jobsearch-ResultsList")
if idx2 == -1:
    idx2 = resp2.text.find("mosaic-provider")
if idx2 == -1:
    idx2 = resp2.text.find("resultContent")
if idx2 > -1:
    print(f"\nSnippet around job content (pos {idx2}):")
    print(resp2.text[max(0,idx2-100):idx2+500])

# Test 3: Naukri with render
print("\n=== Naukri (with render) ===")
naukri_url = "https://www.naukri.com/python-jobs"
sapi_naukri = f"http://api.scraperapi.com?api_key={api_key}&url={naukri_url}&country_code=in&render=true"
resp3 = httpx.get(sapi_naukri, timeout=120)
print(f"Status: {resp3.status_code}, Length: {len(resp3.text)}")
with open("test_naukri.html", "w", encoding="utf-8") as f:
    f.write(resp3.text)
testids3 = re.findall(r'data-testid=["\x27]([^"\x27]+)["\x27]', resp3.text[:100000])
print(f"data-testid values (first 30): {testids3[:30]}")
for sel in ["a.title", "jobTuple", "data-job-id", "srp-cardElements", "cust-jobTuples", "nguyenj-2-card", "jobTupleHeader", "jobTupleMain"]:
    count = resp3.text.count(sel)
    if count > 0:
        print(f"  '{sel}' found {count} times")
# Look for class patterns on job cards
card_classes = re.findall(r'class=["\x27]([^"\x27]*?(?:tuple|job|card)[^"\x27]*?)["\x27]', resp3.text[:200000], re.IGNORECASE)
print(f"Job/card related classes (unique, first 20): {list(set([c for c in card_classes if len(c) < 100]))[:20]}")
# Check for JSON-LD
ld_count = resp3.text.count("application/ld+json")
print(f"JSON-LD script tags: {ld_count}")
# Check for Naukri-specific data attributes
naukri_attrs = re.findall(r'data-(?:job-id|job|nc-[a-z]+|trk)[^"\x27\s]*', resp3.text[:200000])
print(f"Naukri data attributes (unique, first 20): {list(set(naukri_attrs))[:20]}")
idx3 = resp3.text.find("cust-jobTuples")
if idx3 == -1:
    idx3 = resp3.text.find("jobTuple")
if idx3 == -1:
    idx3 = resp3.text.find("srp-cardElements")
if idx3 > -1:
    print(f"\nSnippet around job content (pos {idx3}):")
    print(resp3.text[max(0,idx3-200):idx3+500])

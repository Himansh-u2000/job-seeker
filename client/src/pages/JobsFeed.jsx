import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Search, MapPin, ExternalLink, UserCheck, Play, RefreshCw,
  Loader2, CheckCircle2, Clock, AlertCircle, Zap, BarChart3,
  RotateCcw,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import API from '../api/client.js';

const statusFilters = ['all', 'new', 'enriched', 'ready', 'applied', 'rejected', 'interviewing'];

export default function JobsFeed() {
  const [jobs, setJobs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [scraping, setScraping] = useState(false);
  const [scrapeResult, setScrapeResult] = useState(null);
  const [scrapeStatus, setScrapeStatus] = useState(null);
  const pollRef = useRef(null);

  async function fetchJobs() {
    setLoading(true);
    try {
      const statusParam = filter !== 'all' ? `&status=${filter}` : '';
      const searchParam = search ? `&search=${encodeURIComponent(search)}` : '';
      const { data } = await API.get(`/v1/jobs?limit=50${statusParam}${searchParam}`);
      setJobs(data.jobs || []);
    } catch (err) {
      console.error('Jobs fetch failed:', err.message);
    }
    setLoading(false);
  }

  async function fetchScrapeStatus() {
    try {
      const { data } = await API.get('/v1/scrape/status');
      setScrapeStatus(data);

      // If scraping was in progress and just finished, show results
      if (scraping && !data.isScraping) {
        setScraping(false);
        if (data.lastResult) {
          setScrapeResult(data.lastResult);
        } else if (data.error) {
          setScrapeResult({ error: data.error });
        }
        stopPolling();
        fetchJobs();
      }

      // If backend says scraping is happening but UI doesn't know (e.g. page reloaded)
      if (data.isScraping && !scraping) {
        setScraping(true);
        startPolling();
      }

      return data;
    } catch {
      return null;
    }
  }

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const data = await fetchScrapeStatus();
      if (data && !data.isScraping) {
        stopPolling();
      }
    }, 3000);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => {
    fetchJobs();
    fetchScrapeStatus();

    return () => stopPolling();
  }, [filter]);

  // Start polling if we load the page and scraping is already in progress
  useEffect(() => {
    if (scrapeStatus?.isScraping && !pollRef.current) {
      setScraping(true);
      startPolling();
    }
  }, [scrapeStatus]);

  const handleSearch = () => fetchJobs();

  const handleScrape = async () => {
    setScraping(true);
    setScrapeResult(null);
    startPolling();

    try {
      const { data } = await API.post('/v1/scrape');
      // Request finished — but keep polling briefly to confirm state
      setScrapeResult(data);
      setScraping(false);
      fetchJobs();
      fetchScrapeStatus();
      stopPolling();
    } catch (err) {
      setScrapeResult({ error: err.response?.data?.error || err.message });
      setScraping(false);
      stopPolling();
    }
  };

  const handleApply = async (jobId) => {
    try {
      await API.post(`/v1/jobs/${jobId}/apply`);
      alert('Application queued successfully!');
      fetchJobs();
    } catch (err) {
      alert('Apply failed: ' + err.message);
    }
  };

  // Compute elapsed time from scrape start
  const elapsedMs = scraping && scrapeStatus?.startedAt
    ? Date.now() - new Date(scrapeStatus.startedAt).getTime()
    : 0;
  const elapsedSec = Math.floor(elapsedMs / 1000);

  return (
    <div className="space-y-6">
      {/* Header with scrape controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Jobs Feed</h2>
          <p className="text-sm text-gray-500 mt-1">Scraped jobs from LinkedIn, Indeed, Naukri, and X</p>
        </div>
        <button
          onClick={handleScrape}
          disabled={scraping}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-sm"
        >
          {scraping ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Scraping all platforms...
            </>
          ) : (
            <>
              <Play size={16} />
              Start Scraping
            </>
          )}
        </button>
      </div>

      {/* Live scraping progress banner */}
      {scraping && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <div className="flex items-center gap-3">
            <Loader2 size={18} className="animate-spin text-indigo-600" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-indigo-800">Scraping in progress...</p>
              <p className="text-xs text-indigo-600 mt-0.5">
                Fetching jobs from LinkedIn, Indeed, Naukri, and X. This may take up to 2 minutes.
              </p>
            </div>
            <span className="text-xs font-mono text-indigo-500 tabular-nums">
              {elapsedSec}s
            </span>
          </div>
          <div className="mt-3 w-full bg-indigo-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-indigo-500 h-full rounded-full animate-pulse" style={{ width: '60%' }} />
          </div>
        </div>
      )}

      {/* Scrape result banner (shown after scrape completes) */}
      {scrapeResult && !scraping && (
        <div className={`rounded-xl border p-4 ${
          scrapeResult.error
            ? 'bg-red-50 border-red-200 text-red-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
        }`}>
          {scrapeResult.error ? (
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              <span className="text-sm font-medium">Scrape failed: {scrapeResult.error}</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} />
                  <span className="text-sm font-semibold">Scrape Complete</span>
                </div>
                {scrapeResult.completedAt && (
                  <span className="text-xs text-emerald-600">
                    {new Date(scrapeResult.completedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2">
                <MiniStat label="Total Scraped" value={scrapeResult.totalScraped} />
                <MiniStat label="Unique Jobs" value={scrapeResult.uniqueJobs} />
                <MiniStat label="Saved (New)" value={scrapeResult.saved} />
                <MiniStat label="Contacts Found" value={scrapeResult.enrichedContacts} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Scrape status bar */}
      {scrapeStatus && !scraping && (
        <div className="flex items-center gap-6 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <BarChart3 size={12} />
            <strong className="text-gray-700">{scrapeStatus.totalJobs}</strong> total jobs
          </span>
          <span className="flex items-center gap-1.5">
            <Zap size={12} />
            <strong className="text-gray-700">{scrapeStatus.jobsToday}</strong> scraped today
          </span>
          {scrapeStatus.lastScrape && (
            <span className="flex items-center gap-1.5">
              <Clock size={12} />
              Last scrape: {new Date(scrapeStatus.lastScrape.createdAt).toLocaleString()}
            </span>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border p-4">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="relative flex-1 max-w-md flex gap-2">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search by title, company, or location"
                className="w-full pl-9 pr-4 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
            </div>
            <button onClick={handleSearch} className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm hover:bg-gray-900 transition-colors">
              Search
            </button>
          </div>
          <div className="flex gap-2 flex-wrap">
            {statusFilters.map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filter === s
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 font-medium">
              <tr>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Company</th>
                <th className="px-5 py-3">Location</th>
                <th className="px-5 py-3">Source</th>
                <th className="px-5 py-3">Score</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Posted</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-gray-500">
                    <RefreshCw size={16} className="mx-auto mb-2 animate-spin" />
                    Loading jobs...
                  </td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <Search size={24} />
                      <p className="text-sm">No jobs found.</p>
                      <button
                        onClick={handleScrape}
                        disabled={scraping}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-200 hover:bg-indigo-100 transition"
                      >
                        <Play size={12} /> Run first scrape
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job._id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4 font-medium text-gray-900">{job.title}</td>
                    <td className="px-5 py-4 text-gray-700">{(job.companyId?.name || job.company || '—')}</td>
                    <td className="px-5 py-4 text-gray-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} />
                        {job.location || '—'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="capitalize text-gray-600">{job.source}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-semibold text-blue-600">{job.score != null ? (job.score * 100).toFixed(0) + '%' : '—'}</span>
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-5 py-4 text-gray-500 text-xs">
                      {job.postedDate ? new Date(job.postedDate).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {job.status === 'ready' && (
                          <button
                            onClick={() => handleApply(job._id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
                          >
                            <UserCheck size={13} /> Apply
                          </button>
                        )}
                        {job.sourceUrl && (
                          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="View source">
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="bg-white/60 rounded-lg px-3 py-2 border border-emerald-100">
      <p className="text-[10px] uppercase tracking-wider font-semibold text-emerald-600">{label}</p>
      <p className="text-lg font-bold text-emerald-800">{value ?? 0}</p>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import API from '../api/client.js';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Briefcase,
  MapPin,
  Clock,
  Building2,
  Star,
  ChevronRight,
  ExternalLink,
  Filter,
  RefreshCw,
} from 'lucide-react';

const SOURCES = ['LinkedIn', 'Naukri', 'Indeed', 'Wellfound', 'Manual'];

export default function ScrapingActivityFeed() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [stats, setStats] = useState({ totalJobs: 0, newToday: 0 });
  const intervalRef = useRef(null);

  async function load() {
    setLoading(true);
    try {
      const { data } = await API.get('/v1/jobs?limit=20');
      const j = data.jobs || [];
      setJobs(j);
      setStats({
        totalJobs: data.total || 0,
        newToday: j.filter((x) => new Date(x.scrapedAt).toDateString() === new Date().toDateString()).length,
      });
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    if (autoRefresh) {
      intervalRef.current = setInterval(load, 30000);
      return () => clearInterval(intervalRef.current);
    }
  }, [autoRefresh]);

  const filtered = filter === 'all' ? jobs : jobs.filter((j) => j.source?.toLowerCase() === filter.toLowerCase());

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Scraping Activity Feed</h3>
          <p className="text-xs text-gray-500 mt-0.5">Real-time incoming jobs from all sources</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              autoRefresh ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-600 border border-gray-200'
            }`}
          >
            <RefreshCw size={12} className={autoRefresh ? 'animate-spin' : ''} />
            {autoRefresh ? 'Auto-refresh ON' : 'Auto-refresh OFF'}
          </button>
          <button onClick={load} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Total Scraped</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{stats.totalJobs.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">New Today</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">{stats.newToday}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Sources Active</p>
          <p className="text-2xl font-bold text-sky-600 mt-1">{SOURCES.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Avg Score</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {jobs.length ? (jobs.reduce((a, j) => a + (j.score ?? 0), 0) / jobs.length * 100).toFixed(0) : 0}%
          </p>
        </div>
      </div>

      {/* filter tabs */}
      <div className="flex items-center gap-2 overflow-auto pb-1">
        <Filter size={14} className="text-gray-400 flex-shrink-0" />
        {['all', ...SOURCES].map((src) => (
          <button
            key={src}
            onClick={() => setFilter(src)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              filter === src
                ? 'bg-gray-900 text-white'
                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {src === 'all' ? 'All Sources' : src}
          </button>
        ))}
      </div>

      {/* feed */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Job Title</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Company</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Location</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Source</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Score</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading && !jobs.length ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">
                    <RefreshCw size={18} className="mx-auto mb-2 animate-spin" />
                    Loading jobs...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">No jobs yet.</td>
                </tr>
              ) : (
                filtered.map((job) => (
                  <tr key={job._id} className="group hover:bg-gray-50 transition">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{job.title}</p>
                      <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">{job.description?.slice(0, 80)}...</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Building2 size={14} className="text-gray-400" />
                        <span className="text-gray-700">{job.companyId?.name || job.company || 'Unknown'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-gray-600">
                        <MapPin size={12} className="text-gray-400" />
                        {job.location || 'Remote'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-gray-50 text-gray-600 text-[11px] font-medium border border-gray-100">
                        <Globe size={10} />
                        {job.source || 'Unknown'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-gray-700 font-mono text-xs">
                        <Star size={12} className="text-amber-400" />
                        {job.score != null ? (job.score * 100).toFixed(0) : '--'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={job.status} />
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

function StatusBadge({ status }) {
  if (status === 'new') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-medium border border-sky-200">
        <Search size={10} />
        New
      </span>
    );
  }
  if (status === 'score') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[11px] font-medium border border-violet-200">
        <Star size={10} />
        Scored
      </span>
    );
  }
  if (status === 'applied') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium border border-emerald-200">
        <CheckCircle2 size={10} />
        Applied
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-medium border border-rose-200">
        <AlertTriangle size={10} />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-gray-50 text-gray-600 text-[11px] font-medium border border-gray-100">
      {status || 'New'}
    </span>
  );
}

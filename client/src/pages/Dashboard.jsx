import { useEffect, useState } from 'react';
import {
  Briefcase,
  Send,
  MailOpen,
  Clock,
  TrendingUp,
  ArrowRight,
  Activity,
  CheckCircle2,
  AlertCircle,
  Wifi,
  Building2,
  Mail,
  Zap,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import ServiceHealth from '../components/ServiceHealth.jsx';
import API from '../api/client.js';

export default function Dashboard() {
  const [stats, setStats] = useState({ jobsFound: 0, applied: 0, replies: 0, followUps: 0, jobsToday: 0, companiesEnriched: 0, contactsFound: 0 });
  const [recentJobs, setRecentJobs] = useState([]);
  const [recentApps, setRecentApps] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [{ data: statsData }, { data: jobsData }, { data: appsData }] = await Promise.all([
          API.get('/v1/stats'),
          API.get('/v1/jobs?limit=5'),
          API.get('/v1/applications?limit=5'),
        ]);
        setStats(statsData);
        setRecentJobs(jobsData.jobs || []);
        setRecentApps(appsData.applications || []);
      } catch (err) {
        console.error('Dashboard load failed:', err.message);
      }
      setLoading(false);
    }
    load();
  }, []);

  const statCards = [
    { title: 'Total Jobs', icon: Briefcase, value: stats.jobsFound, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { title: 'Jobs Today', icon: Zap, value: stats.jobsToday || 0, color: 'text-sky-600', bg: 'bg-sky-50' },
    { title: 'Applied', icon: Send, value: stats.applied, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { title: 'Replies', icon: MailOpen, value: stats.replies, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: 'Follow-ups', icon: Clock, value: stats.followUps, color: 'text-amber-600', bg: 'bg-amber-50' },
    { title: 'Companies', icon: Building2, value: stats.companiesEnriched || 0, color: 'text-violet-600', bg: 'bg-violet-50' },
    { title: 'Contacts', icon: Mail, value: stats.contactsFound || 0, color: 'text-rose-600', bg: 'bg-rose-50' },
    { title: 'Hired', icon: CheckCircle2, value: stats.hired || 0, color: 'text-emerald-600', bg: 'bg-emerald-50' },
];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-gray-500">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Dashboard</h2>
          <p className="text-sm text-gray-500 mt-1">Overview of your job search automation</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Fully Operational
        </span>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-4">
        {statCards.map(({ title, icon: Icon, value, color, bg }) => (
          <div key={title} className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center gap-3 hover:shadow-md transition group">
            <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center ${color} flex-shrink-0`}>
              <Icon size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-gray-500 font-medium truncate">{title}</p>
              <p className="text-xl font-bold text-gray-900 mt-0.5">{(value || 0).toLocaleString()}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Service Health + Recent Jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Service Health (compact) */}
        <div className="lg:col-span-1">
          <ServiceHealth variant="compact" />
        </div>

        {/* Right: Recent Jobs + Applications */}
        <div className="lg:col-span-2 space-y-6">
          {/* Recent Jobs */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900 text-sm">Recent Jobs</h3>
                <p className="text-[11px] text-gray-400 mt-0.5">Last 5 scraped jobs</p>
              </div>
              <a href="/jobs" className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">
                View all <ArrowRight size={12} />
              </a>
            </div>
            <div className="divide-y divide-gray-50">
              {recentJobs.length === 0 && (
                <div className="px-5 py-8 text-sm text-gray-400 text-center flex flex-col items-center gap-2">
                  <Briefcase size={24} className="text-gray-200" />
                  No jobs found yet. Start the scraper service.
                </div>
              )}
              {recentJobs.map((job) => (
                <div key={job._id} className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-gray-50/60 transition">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{job.title}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {job.companyId?.name || job.company || 'Unknown'} · {job.location}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    {job.score != null && (
                      <span className="text-[11px] text-gray-400 flex items-center gap-1">
                        <TrendingUp size={12} className="text-amber-400" />
                        {(job.score * 100).toFixed(0)}%
                      </span>
                    )}
                    <StatusBadge status={job.status} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Applications */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900 text-sm">Recent Applications</h3>
                <p className="text-[11px] text-gray-400 mt-0.5">Last 5 applications sent</p>
              </div>
              <a href="/applications" className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">
                View all <ArrowRight size={12} />
              </a>
            </div>
            <div className="divide-y divide-gray-50">
              {recentApps.length === 0 && (
                <div className="px-5 py-8 text-sm text-gray-400 text-center flex flex-col items-center gap-2">
                  <Send size={24} className="text-gray-200" />
                  No applications sent yet.
                </div>
              )}
              {recentApps.map((app) => (
                <div key={app._id} className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-gray-50/60 transition">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{app.title || `Application`}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">{app.company || 'Unknown'}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Sent {app.sentAt ? new Date(app.sentAt).toLocaleDateString() : '—'}
                    </p>
                  </div>
                  <StatusBadge status={app.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

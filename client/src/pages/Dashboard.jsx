import { useEffect, useState } from 'react';
import { Briefcase, Send, MailOpen, Clock, TrendingUp } from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import API from '../api/client.js';

export default function Dashboard() {
  const [stats, setStats] = useState({ jobsFound: 0, applied: 0, replies: 0, followUps: 0 });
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
    { title: 'Jobs Found', icon: Briefcase, value: stats.jobsFound },
    { title: 'Applied', icon: Send, value: stats.applied },
    { title: 'Replies', icon: MailOpen, value: stats.replies },
    { title: 'Follow-ups Sent', icon: Clock, value: stats.followUps },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Dashboard</h2>
        <p className="text-sm text-gray-500 mt-1">Overview of your job search automation</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map(({ title, icon: Icon, value }) => (
          <div key={title} className="bg-white rounded-xl border p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Icon size={20} />
            </div>
            <div>
              <p className="text-sm text-gray-500">{title}</p>
              <p className="text-xl font-bold text-gray-900">{value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Jobs */}
        <div className="bg-white rounded-xl border">
          <div className="p-4 border-b flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">Recent Jobs</h3>
            <span className="text-xs text-gray-500">Last 5 jobs</span>
          </div>
          <div className="divide-y">
            {recentJobs.length === 0 && (
              <div className="p-6 text-sm text-gray-500 text-center">No jobs found yet.</div>
            )}
            {recentJobs.map((job) => (
              <div key={job._id} className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{job.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{(job.companyId?.name || job.company || 'Unknown')} · {job.location}</p>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  {job.score != null && (
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <TrendingUp size={12} />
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
        <div className="bg-white rounded-xl border">
          <div className="p-4 border-b flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">Recent Applications</h3>
            <span className="text-xs text-gray-500">Last 5 sent</span>
          </div>
          <div className="divide-y">
            {recentApps.length === 0 && (
              <div className="p-6 text-sm text-gray-500 text-center">No applications sent yet.</div>
            )}
            {recentApps.map((app) => (
              <div key={app._id} className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{app.title || `Application`}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{app.company || 'Unknown'}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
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
  );
}

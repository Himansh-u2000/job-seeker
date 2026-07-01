import { useEffect, useState } from 'react';
import {
  Send, Reply, Clock, CheckCircle, Mail, ChevronDown, ChevronUp,
  RefreshCw, X, ExternalLink, Building2, MapPin,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import API from '../api/client.js';

const tabs = [
  { key: 'all', label: 'All' },
  { key: 'sent', label: 'Sent' },
  { key: 'replied', label: 'Replied' },
  { key: 'followed_up', label: 'Followed Up' },
  { key: 'hired', label: 'Hired' },
];

export default function Applications() {
  const [apps, setApps] = useState([]);
  const [tab, setTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [emailDetail, setEmailDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  async function fetchApps() {
    setLoading(true);
    try {
      const { data } = await API.get(`/v1/applications?limit=50${tab !== 'all' ? `&status=${tab}` : ''}`);
      setApps(data.applications || []);
    } catch (err) {
      console.error('Applications fetch failed:', err.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchApps();
  }, [tab]);

  async function toggleExpand(app) {
    if (expandedId === app._id) {
      setExpandedId(null);
      setEmailDetail(null);
      return;
    }
    setExpandedId(app._id);
    if (app.emailSubject) {
      setDetailLoading(true);
      try {
        const { data } = await API.get(`/v1/applications/${app._id}`);
        setEmailDetail(data.application);
      } catch {
        setEmailDetail(app);
      }
      setDetailLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Applications</h2>
        <p className="text-sm text-gray-500 mt-1">Track sent applications, emails, and replies</p>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl border">
        <div className="flex border-b overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-5 py-3 text-sm font-medium transition-colors border-b-2 -mb-px whitespace-nowrap ${
                tab === t.key
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Applications table */}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 font-medium">
              <tr>
                <th className="px-5 py-3 w-8"></th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Company</th>
                <th className="px-5 py-3">Email Subject</th>
                <th className="px-5 py-3">To</th>
                <th className="px-5 py-3">Sent</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Follow-ups</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-gray-500">
                    <RefreshCw size={16} className="mx-auto mb-2 animate-spin" />
                    Loading applications...
                  </td>
                </tr>
              ) : apps.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-gray-500">
                    <Mail size={24} className="mx-auto mb-2 text-gray-200" />
                    No applications in this category.
                  </td>
                </tr>
              ) : (
                apps.map((app) => (
                  <>
                    <tr
                      key={app._id}
                      className="hover:bg-gray-50/60 transition-colors cursor-pointer"
                      onClick={() => toggleExpand(app)}
                    >
                      <td className="px-5 py-4">
                        {app.emailSubject && (
                          expandedId === app._id
                            ? <ChevronUp size={14} className="text-gray-400" />
                            : <ChevronDown size={14} className="text-gray-400" />
                        )}
                      </td>
                      <td className="px-5 py-4 font-medium text-gray-900">
                        {app.jobId?.title || app.title || '—'}
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 text-gray-700">
                          <Building2 size={12} className="text-gray-400" />
                          {app.jobId?.company || app.company || '—'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-gray-700 truncate max-w-[200px] block">
                          {app.emailSubject || <span className="text-gray-400 italic">No subject</span>}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-gray-600 text-xs font-mono">{app.toEmail || '—'}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 text-gray-600">
                          <Send size={12} className="text-gray-400" />
                          {app.sentAt ? new Date(app.sentAt).toLocaleDateString() : '—'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={app.status} />
                      </td>
                      <td className="px-5 py-4">
                        {app.followUpCount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-gray-700">
                            <Clock size={12} className="text-amber-500" />
                            {app.followUpCount}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>

                    {/* Expanded email content */}
                    {expandedId === app._id && (
                      <tr key={`${app._id}-detail`}>
                        <td colSpan={8} className="px-5 py-4 bg-gray-50/80 border-b">
                          {detailLoading ? (
                            <div className="text-sm text-gray-400 py-2">Loading email details...</div>
                          ) : emailDetail ? (
                            <div className="space-y-3 max-w-3xl">
                              <div className="flex items-center gap-4 text-xs text-gray-500">
                                <span className="flex items-center gap-1">
                                  <Mail size={12} /> To: <span className="font-mono text-gray-700">{emailDetail.toEmail || '—'}</span>
                                </span>
                                {emailDetail.jobId?.location && (
                                  <span className="flex items-center gap-1">
                                    <MapPin size={12} /> {emailDetail.jobId.location}
                                  </span>
                                )}
                              </div>
                              {emailDetail.emailBody ? (
                                <div className="p-4 rounded-lg bg-white border border-gray-200 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                                  {emailDetail.emailBody}
                                </div>
                              ) : (
                                <div className="p-4 rounded-lg bg-white border border-gray-200 text-sm text-gray-400 italic">
                                  Email body not stored. Content was sent via the email service queue.
                                </div>
                              )}
                              {emailDetail.repliedAt && (
                                <div className="flex items-center gap-2 text-sm text-blue-600">
                                  <Reply size={14} />
                                  Reply received {new Date(emailDetail.repliedAt).toLocaleDateString()}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-sm text-gray-400">No details available.</div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <SummaryCard
          icon={Send}
          label="Total Sent"
          value={apps.filter((a) => a.status !== 'rejected').length}
          color="blue"
        />
        <SummaryCard
          icon={Mail}
          label="Emails Sent"
          value={apps.filter((a) => a.emailSubject).length}
          color="indigo"
        />
        <SummaryCard
          icon={Reply}
          label="Replies"
          value={apps.filter((a) => a.status === 'replied').length}
          color="emerald"
        />
        <SummaryCard
          icon={CheckCircle}
          label="Hired"
          value={apps.filter((a) => a.status === 'hired').length}
          color="amber"
        />
      </div>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, color }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
  };
  return (
    <div className="bg-white rounded-xl border p-5 flex items-center gap-4">
      <div className={`w-10 h-10 rounded-lg ${colors[color]} flex items-center justify-center`}>
        <Icon size={20} />
      </div>
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-xl font-bold text-gray-900">{value}</p>
      </div>
    </div>
  );
}

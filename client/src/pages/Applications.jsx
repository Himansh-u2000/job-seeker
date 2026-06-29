import { useEffect, useState } from 'react';
import { Send, Reply, Clock, CheckCircle } from 'lucide-react';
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

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Applications</h2>
        <p className="text-sm text-gray-500 mt-1">Track sent applications and replies</p>
      </div>

      <div className="bg-white rounded-xl border mb-6">
        <div className="flex border-b">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-5 py-3 text-sm font-medium transition-colors border-b-2 -mb-px ${
                tab === t.key
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 font-medium">
              <tr>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Company</th>
                <th className="px-5 py-3">Sent</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Follow-ups</th>
                <th className="px-5 py-3">Reply Date</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-gray-500">Loading applications...</td>
                </tr>
              ) : apps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-gray-500">No applications in this category.</td>
                </tr>
              ) : (
                apps.map((app) => (
                  <tr key={app._id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4 font-medium text-gray-900">{app.title || '—'}</td>
                    <td className="px-5 py-4 text-gray-700">{app.company || '—'}</td>
                    <td className="px-5 py-4 text-gray-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Send size={13} className="text-gray-400" />
                        {app.sentAt ? new Date(app.sentAt).toLocaleDateString() : '—'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-5 py-4">
                      {app.followUpCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-gray-700">
                          <Clock size={13} className="text-amber-500" />
                          {app.followUpCount}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-gray-600">
                      {app.repliedAt ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Reply size={13} className="text-blue-500" />
                          {new Date(app.repliedAt).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
            <Send size={20} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Total Sent</p>
            <p className="text-xl font-bold text-gray-900">{apps.filter((a) => a.status !== 'rejected').length}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
            <Reply size={20} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Replies</p>
            <p className="text-xl font-bold text-gray-900">{apps.filter((a) => a.status === 'replied').length}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
            <CheckCircle size={20} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Hired</p>
            <p className="text-xl font-bold text-gray-900">{apps.filter((a) => a.status === 'hired').length}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

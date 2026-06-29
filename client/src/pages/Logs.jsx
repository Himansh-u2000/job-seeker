import { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle, Clock, Send } from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import API from '../api/client.js';

const iconMap = {
  scrape: Clock,
  enrich: Activity,
  verify: CheckCircle,
  send: Send,
  reply_detected: CheckCircle,
  follow_up: Clock,
  error: AlertCircle,
};

export default function Logs() {
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let es;
    function connect() {
      es = new EventSource('/api/v1/logs/stream');
      es.onopen = () => setConnected(true);
      es.onmessage = (e) => {
        const log = JSON.parse(e.data);
        if (log.type === 'heartbeat') return;
        setLogs((prev) => [log, ...prev].slice(0, 200));
      };
      es.onerror = () => {
        setConnected(false);
        es.close();
        setTimeout(connect, 5000);
      };
    }

    // Load initial logs via REST API
    async function loadInitial() {
      try {
        const { data } = await API.get('/v1/logs?limit=50');
        setLogs(data.logs || []);
      } catch (err) {
        console.error('Initial logs load failed:', err.message);
      }
    }
    loadInitial();
    connect();
    return () => { if (es) es.close(); };
  }, []);

  const filtered = filter === 'all' ? logs : logs.filter((l) => l.type === filter);
  const types = ['all', 'scrape', 'enrich', 'verify', 'send', 'reply_detected', 'follow_up', 'error'];

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Activity Logs</h2>
        <p className="text-sm text-gray-500 mt-1">Real-time stream of system events</p>
      </div>

      <div className="bg-white rounded-xl border flex flex-col" style={{ height: 'calc(100vh - 220px)' }}>
        {/* Toolbar */}
        <div className="p-3 border-b flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-2 flex-wrap">
            {types.map((t) => (
              <button
                key={t}
                onClick={() => setFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors capitalize ${
                  filter === t ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {t === 'all' ? 'All' : t.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-gray-600">{connected ? 'Streaming' : 'Disconnected'}</span>
          </div>
        </div>

        {/* Log stream */}
        <div className="flex-1 overflow-y-auto p-0">
          {filtered.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-500 text-sm">No logs to display.</div>
          ) : (
            <div className="divide-y">
              {filtered.map((log, idx) => {
                const Icon = iconMap[log.type] || Activity;
                return (
                  <div key={`${log._id || idx}`} className="px-5 py-3 flex items-start gap-3 hover:bg-gray-50 transition-colors">
                    <div className={`mt-0.5 ${log.type === 'error' ? 'text-red-500' : 'text-blue-500'}`}>
                      <Icon size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge status={log.type} />
                        <span className="text-xs text-gray-400">
                          {log.createdAt ? new Date(log.createdAt).toLocaleTimeString() : ''}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 mt-1">{log.message}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

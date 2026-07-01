import API from '../api/client.js';
import { useEffect, useState } from 'react';
import {
  Cpu,
  Database,
  Layers,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  WifiOff,
  LayoutGrid,
  Star,
  Globe,
} from 'lucide-react';

/* ─── visual helpers ────────────────────────────────────────── */
const stateColors = {
  ok: 'bg-emerald-500',
  error: 'bg-rose-500',
  offline: 'bg-slate-300',
};
const stateBadge = {
  ok: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  error: 'bg-rose-50 text-rose-700 border-rose-200',
  offline: 'bg-slate-100 text-slate-600 border-slate-200',
};
const stateLabel = {
  ok: 'Online',
  error: 'Error',
  offline: 'Offline',
};

/* ─── service definitions ───────────────────────────────────── */
const SERVICES = [
  { key: 'api-gateway', name: 'API Gateway',    icon: LayoutGrid,    color: 'text-indigo-600', bg: 'bg-indigo-50', desc: 'Central orchestrator for all requests.' },
  { key: 'scraper',     name: 'Scraper Service', icon: Search,       color: 'text-sky-600',    bg: 'bg-sky-50',    desc: 'Multi-platform job scraping pipeline.', scrapers: ['LinkedIn', 'Naukri', 'Indeed', 'Wellfound'] },
  { key: 'ai',          name: 'AI Service',      icon: Cpu,          color: 'text-violet-600', bg: 'bg-violet-50', desc: 'Resume matching & email generation.' },
  { key: 'email',       name: 'Email Service',   icon: Mail,         color: 'text-rose-600',   bg: 'bg-rose-50',   desc: 'SMTP/IMAP email send & receive.' },
  { key: 'notification',name: 'Notification',    icon: MessageSquare,color: 'text-amber-600',  bg: 'bg-amber-50',  desc: 'Telegram alerts & push messaging.' },
  { key: 'mongo',       name: 'MongoDB',         icon: Database,     color: 'text-emerald-600',bg: 'bg-emerald-50', desc: 'Primary document database.', infra: true },
  { key: 'redis',       name: 'Redis',           icon: Layers,       color: 'text-red-600',    bg: 'bg-red-50',    desc: 'Queue & caching layer.', infra: true },
];

/* ─── single service card ──────────────────────────────────── */
function ServiceCard({ svc, info }) {
  const Icon = svc.icon;
  const online = info?.status === 'ok';
  const state = info === null ? 'offline' : online ? 'ok' : 'error';
  const rt = info?.latencyMs ?? null;
  const body = info?.body ?? info;

  return (
    <div className="group relative bg-white rounded-2xl border border-gray-200 p-5 transition hover:shadow-lg hover:border-gray-300">
      <div className={`absolute top-4 right-4 w-2.5 h-2.5 rounded-full animate-pulse ${stateColors[state]}`} />

      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-xl ${svc.bg} flex items-center justify-center ${svc.color}`}>
          <Icon size={20} />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{svc.name}</h3>
          <p className="text-[11px] text-gray-400">{svc.desc}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 mb-4">
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border ${stateBadge[state]}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${stateColors[state]}`} />
          {stateLabel[state]}
        </span>
        {online && rt != null && <span className="text-[11px] text-gray-400">{rt}ms</span>}
      </div>

      {svc.scrapers && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {svc.scrapers.map((s) => (
            <span key={s} className="px-2 py-0.5 rounded-md bg-gray-50 text-gray-600 text-[11px] font-medium border border-gray-100">{s}</span>
          ))}
        </div>
      )}

      {/* show body info if available */}
      {online && body && typeof body === 'object' && (
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(body)
            .filter(([k]) => k !== 'status')
            .slice(0, 4)
            .map(([k, v]) => (
              <div key={k} className="bg-gray-50 rounded-lg p-2.5 border border-gray-100">
                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium truncate">{k.replace(/_/g, ' ')}</p>
                <p className="text-sm font-bold text-gray-800 mt-0.5 truncate">{String(v)}</p>
              </div>
            ))}
        </div>
      )}

      {!online && (
        <div className="flex items-center gap-2 text-rose-600 bg-rose-50 rounded-lg px-3 py-2 text-xs font-medium">
          <WifiOff size={14} /> Unreachable — check container
        </div>
      )}

      <div className="absolute inset-0 rounded-2xl border-2 border-transparent group-hover:border-indigo-100 pointer-events-none transition" />
    </div>
  );
}

/* ─── hook: poll health from backend ────────────────────────── */
function useSystemHealth() {
  const [health, setHealth] = useState({});
  const [overall, setOverall] = useState('loading');
  const [timestamp, setTimestamp] = useState(null);

  async function ping() {
    try {
      const { data } = await API.get('/v1/health/all', { timeout: 5000 });
      setHealth(data.services || {});
      setOverall(data.overall || 'unknown');
      setTimestamp(data.timestamp);
    } catch {
      setHealth({});
      setOverall('offline');
    }
  }

  useEffect(() => {
    ping();
    const id = setInterval(ping, 8000);
    return () => clearInterval(id);
  }, []);

  const up = SERVICES.filter((s) => health[s.key]?.status === 'ok').length;
  const total = SERVICES.length;

  return { health, overall, timestamp, up, total, refresh: ping };
}

/* ─── main export ──────────────────────────────────────────── */
export default function ServiceHealth({ variant = 'compact' }) {
  const { health, overall, up, total, refresh } = useSystemHealth();

  if (variant === 'compact') {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">System Health</h3>
            <p className="text-xs text-gray-500 mt-0.5">{up}/{total} services operational</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border ${
              overall === 'healthy' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${overall === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {overall === 'healthy' ? 'All Online' : 'Degraded'}
            </span>
            <button onClick={refresh} className="p-1.5 rounded-md hover:bg-gray-100 text-gray-400" title="Refresh">
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
        <div className="space-y-2">
          {SERVICES.map((svc) => {
            const info = health[svc.key];
            const online = info?.status === 'ok';
            return (
              <div key={svc.key} className="flex items-center justify-between py-1.5">
                <div className="flex items-center gap-2.5">
                  <span className={`w-2 h-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  <span className="text-sm text-gray-700">{svc.name}</span>
                </div>
                <span className="text-[11px] text-gray-400 font-mono">
                  {info?.latencyMs != null ? `${info.latencyMs}ms` : '--'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* ─── full grid ── */
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Services</h3>
          <p className="text-xs text-gray-500 mt-0.5">{up}/{total} healthy, {total - up} down</p>
        </div>
        <button onClick={refresh} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 transition">
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
        {SERVICES.map((svc) => (
          <ServiceCard key={svc.key} svc={svc} info={health[svc.key]} />
        ))}
      </div>
    </div>
  );
}

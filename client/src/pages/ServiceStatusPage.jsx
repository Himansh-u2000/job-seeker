import { useState } from 'react';
import ServiceHealth from '../components/ServiceHealth.jsx';
import {
  Activity,
  ArrowUpRight,
  Cpu,
  Database,
  Globe,
  Mail,
  MessageSquare,
  Monitor,
  Search,
  Server,
  Wifi,
  Zap,
  LayoutGrid,
  Layers,
} from 'lucide-react';

/* micro-port-mappers for the details table */
const SERVICE_META = [
  { key: 'api-gateway', name: 'API Gateway', port: 3000, icon: LayoutGrid, accent: 'indigo', desc: 'Express.js orchestrator. Handles routing, auth, queues, and aggregates data for UI.' },
  { key: 'scraper', name: 'Scraper Service', port: 8000, icon: Search, accent: 'sky', desc: 'Playwright-based multi-platform scraper (LinkedIn, Naukri, Indeed, Wellfound).' },
  { key: 'ai', name: 'AI Service', port: 8001, icon: Cpu, accent: 'violet', desc: 'DigitalOcean Inference. Resume matching, job scoring, and personalized email drafting.' },
  { key: 'email', name: 'Email Service', port: 3001, icon: Mail, accent: 'rose', desc: 'SMTP + IMAP via Nodemailer. Sends applications and monitors recruiter replies.' },
  { key: 'notification', name: 'Notification Service', port: 3002, icon: MessageSquare, accent: 'amber', desc: 'Telegram bot integration. Alerts on new jobs, applications, and replies.' },
  { key: 'mongo', name: 'MongoDB', port: 27017, icon: Database, accent: 'emerald', desc: 'Document database for jobs, applications, emails, and user settings.' },
  { key: 'redis', name: 'Redis', port: 6379, icon: Layers, accent: 'red', desc: 'BullMQ message broker + caching layer for queues and pub/sub.' },
];

const ACCENT_BG = {
  indigo: 'bg-indigo-50',
  sky: 'bg-sky-50',
  violet: 'bg-violet-50',
  rose: 'bg-rose-50',
  amber: 'bg-amber-50',
  emerald: 'bg-emerald-50',
  red: 'bg-red-50',
};
const ACCENT_TEXT = {
  indigo: 'text-indigo-600',
  sky: 'text-sky-600',
  violet: 'text-violet-600',
  rose: 'text-rose-600',
  amber: 'text-amber-600',
  emerald: 'text-emerald-600',
  red: 'text-red-600',
};

export default function ServiceStatusPage() {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="space-y-8">
      {/* page header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Service Status</h2>
        <p className="text-sm text-gray-500 mt-1">Live health, latency, and workload for every component.</p>
      </div>

      {/* tabs */}
      <div className="flex items-center gap-1 border-b border-gray-200">
        {['overview', 'details', 'infrastructure'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 text-sm font-medium transition border-b-2 ${
              activeTab === tab
                ? 'border-gray-900 text-gray-900'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* overview tab */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <ServiceHealth variant="full" />
        </div>
      )}

      {/* details tab */}
      {activeTab === 'details' && (
        <div className="space-y-6">
          {SERVICE_META.map((svc) => {
            const Icon = svc.icon;
            return (
              <div key={svc.key} className="bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-md transition">
                <div className="flex items-start gap-4">
                  <div className={`w-12 h-12 rounded-xl ${ACCENT_BG[svc.accent]} flex items-center justify-center ${ACCENT_TEXT[svc.accent]} flex-shrink-0`}>
                    <Icon size={24} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-gray-900">{svc.name}</h3>
                      <span className="font-mono text-xs text-gray-400">localhost:{svc.port}</span>
                    </div>
                    <p className="text-sm text-gray-500 mt-1">{svc.desc}</p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
                      <div className="rounded-lg bg-gray-50 p-3 border border-gray-100">
                        <p className="text-[11px] uppercase text-gray-400 font-semibold">Endpoint</p>
                        <p className="text-sm font-mono text-gray-700 mt-0.5">/health</p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3 border border-gray-100">
                        <p className="text-[11px] uppercase text-gray-400 font-semibold">Protocol</p>
                        <p className="text-sm font-mono text-gray-700 mt-0.5">HTTP</p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3 border border-gray-100">
                        <p className="text-[11px] uppercase text-gray-400 font-semibold">Type</p>
                        <p className="text-sm font-mono text-gray-700 mt-0.5">
                          {['mongo', 'redis', 'nginx'].includes(svc.key) ? 'Infrastructure' : 'Application'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* infrastructure tab */}
      {activeTab === 'infrastructure' && (
        <div className="space-y-6">
          {/* Docker */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-600">
                <Server size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Docker Infrastructure</h3>
                <p className="text-xs text-gray-500">All containers run via Docker Compose</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SERVICE_META.filter((s) => s.key !== 'api-gateway' || true).map((svc) => {
                const Icon = svc.icon;
                return (
                  <div key={svc.key} className="flex items-center gap-3 py-3 border-b border-gray-50 last:border-0">
                    <div className={`w-8 h-8 rounded-lg ${ACCENT_BG[svc.accent]} flex items-center justify-center ${ACCENT_TEXT[svc.accent]}`}>
                      <Icon size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900">{svc.name}</p>
                      <p className="text-[11px] text-gray-400">Port {svc.port}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-medium border border-emerald-100">
                      Running
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Data Flow */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-violet-50 flex items-center justify-center text-violet-600">
                <Zap size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Data Flow</h3>
                <p className="text-xs text-gray-500">How a job moves through the system</p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-2 md:gap-4 py-4">
              {[
                { name: 'Scraper', color: 'bg-sky-100 text-sky-700 border-sky-200' },
                { name: 'AI Scoring', color: 'bg-violet-100 text-violet-700 border-violet-200' },
                { name: 'API Gateway', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
                { name: 'Email Service', color: 'bg-rose-100 text-rose-700 border-rose-200' },
                { name: 'Notification', color: 'bg-amber-100 text-amber-700 border-amber-200' },
              ].map((step, i) => (
                <div key={step.name} className="flex items-center gap-2 md:gap-4 w-full md:w-auto">
                  <span className={`flex-1 md:flex-none text-center px-4 py-2 rounded-lg text-xs font-semibold border ${step.color}`}>
                    {step.name}
                  </span>
                  {i < 4 && (
                    <ArrowUpRight size={16} className="text-gray-300 rotate-45 md:rotate-0 flex-shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

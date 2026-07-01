import { useEffect, useState } from 'react';
import {
  Building2, Search, Mail, Globe, MapPin, Users, Briefcase,
  CheckCircle2, ChevronRight, X, ExternalLink, RefreshCw, Filter,
} from 'lucide-react';
import API from '../api/client.js';

export default function Companies() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (search) params.set('search', search);
      const { data } = await API.get(`/v1/companies?${params}`);
      setCompanies(data.companies || []);
    } catch (err) {
      console.error('Companies fetch failed:', err.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [search]);

  async function openCompany(company) {
    setSelectedCompany(company);
    setContactsLoading(true);
    try {
      const { data } = await API.get(`/v1/companies/${company._id}/contacts`);
      setContacts(data.contacts || []);
    } catch {
      setContacts([]);
    }
    setContactsLoading(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Companies</h2>
          <p className="text-sm text-gray-500 mt-1">Enriched company data from scraped jobs</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 transition">
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search companies by name, domain, or industry..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Companies" value={companies.length} color="indigo" />
        <StatCard label="With Contacts" value={companies.filter((c) => c.contactCount > 0).length} color="emerald" />
        <StatCard label="Verified Emails" value={companies.reduce((a, c) => a + (c.verifiedEmailCount || 0), 0)} color="sky" />
        <StatCard label="Total Jobs" value={companies.reduce((a, c) => a + (c.jobCount || 0), 0)} color="amber" />
      </div>

      {/* Company table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Company</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Domain</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Industry</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Location</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Contacts</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Jobs</th>
                <th className="px-4 py-3 font-semibold text-gray-600 text-xs"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-400 text-sm">
                    <RefreshCw size={18} className="mx-auto mb-2 animate-spin" />
                    Loading companies...
                  </td>
                </tr>
              ) : companies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-400 text-sm">
                    <Building2 size={24} className="mx-auto mb-2 text-gray-200" />
                    {search ? 'No companies match your search.' : 'No companies found yet. Start scraping jobs.'}
                  </td>
                </tr>
              ) : (
                companies.map((c) => (
                  <tr
                    key={c._id}
                    className="group hover:bg-gray-50/60 transition cursor-pointer"
                    onClick={() => openCompany(c)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 flex-shrink-0">
                          <Building2 size={14} />
                        </div>
                        <span className="font-medium text-gray-900">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.domain ? (
                        <span className="inline-flex items-center gap-1 text-gray-600">
                          <Globe size={12} className="text-gray-400" />
                          {c.domain}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-gray-600">{c.industry || '—'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-gray-600">
                        <MapPin size={12} className="text-gray-400" />
                        {c.location || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5">
                        <Users size={12} className="text-gray-400" />
                        <span className="text-gray-700">{c.contactCount || 0}</span>
                        {c.verifiedEmailCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium border border-emerald-100">
                            <CheckCircle2 size={8} /> {c.verifiedEmailCount}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-gray-600">
                        <Briefcase size={12} className="text-gray-400" />
                        {c.jobCount || 0}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <ChevronRight size={14} className="text-gray-300 group-hover:text-gray-600 transition" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Contact detail drawer */}
      {selectedCompany && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setSelectedCompany(null)} />
          <div className="relative w-full max-w-md bg-white shadow-2xl overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h3 className="font-semibold text-gray-900">{selectedCompany.name}</h3>
                <p className="text-xs text-gray-500">{selectedCompany.domain || 'No domain'}</p>
              </div>
              <button onClick={() => setSelectedCompany(null)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Company info */}
              <div className="grid grid-cols-2 gap-3">
                <InfoCard icon={Globe} label="Domain" value={selectedCompany.domain || '—'} />
                <InfoCard icon={MapPin} label="Location" value={selectedCompany.location || '—'} />
                <InfoCard icon={Briefcase} label="Industry" value={selectedCompany.industry || '—'} />
                <InfoCard icon={Users} label="Contacts" value={String(selectedCompany.contactCount || 0)} />
              </div>

              {selectedCompany.linkedinUrl && (
                <a
                  href={selectedCompany.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700"
                >
                  <ExternalLink size={14} /> View on LinkedIn
                </a>
              )}

              {/* Contacts list */}
              <div>
                <h4 className="text-sm font-semibold text-gray-900 mb-3">Contacts</h4>
                {contactsLoading ? (
                  <div className="text-sm text-gray-400 py-4 text-center">Loading contacts...</div>
                ) : contacts.length === 0 ? (
                  <div className="text-sm text-gray-400 py-4 text-center">No contacts found.</div>
                ) : (
                  <div className="space-y-2">
                    {contacts.map((c) => (
                      <div key={c._id} className="p-3 rounded-lg border border-gray-100 bg-gray-50/50">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-900">{c.name || 'Unknown'}</p>
                            <p className="text-xs text-gray-500">{c.role || '—'}</p>
                          </div>
                          <StatusPill status={c.emailStatus} />
                        </div>
                        <div className="flex items-center gap-1.5 mt-2">
                          <Mail size={12} className="text-gray-400" />
                          <span className="text-xs text-gray-600 font-mono">{c.email}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    sky: 'bg-sky-50 text-sky-600 border-sky-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
  };
  return (
    <div className={`rounded-xl border p-4 ${colors[color]}`}>
      <p className="text-[10px] uppercase tracking-wider font-semibold opacity-70">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  );
}

function InfoCard({ icon: Icon, label, value }) {
  return (
    <div className="p-3 rounded-lg border border-gray-100 bg-gray-50/50">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon size={12} className="text-gray-400" />
        <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">{label}</span>
      </div>
      <p className="text-sm font-medium text-gray-900 truncate">{value}</p>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pending: 'bg-gray-50 text-gray-600 border-gray-200',
    invalid: 'bg-red-50 text-red-700 border-red-200',
    risky: 'bg-amber-50 text-amber-700 border-amber-200',
  };
  const icons = {
    verified: CheckCircle2,
    pending: Mail,
    invalid: X,
    risky: Mail,
  };
  const Icon = icons[status] || Mail;

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border ${map[status] || map.pending}`}>
      <Icon size={10} />
      {status || 'pending'}
    </span>
  );
}

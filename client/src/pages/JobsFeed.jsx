import { useEffect, useState } from 'react';
import { Search, MapPin, ExternalLink, UserCheck } from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import API from '../api/client.js';

const statusFilters = ['all', 'new', 'enriched', 'ready', 'applied', 'rejected', 'interviewing'];

export default function JobsFeed() {
  const [jobs, setJobs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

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

  useEffect(() => {
    fetchJobs();
  }, [filter]);

  const handleSearch = () => fetchJobs();

  const handleApply = async (jobId) => {
    try {
      await API.post(`/v1/jobs/${jobId}/apply`);
      alert('Application queued successfully!');
      fetchJobs();
    } catch (err) {
      alert('Apply failed: ' + err.message);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Jobs Feed</h2>
        <p className="text-sm text-gray-500 mt-1">Scraped jobs from LinkedIn, Indeed, Naukri, and X</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border p-4 mb-6">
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
                  <td colSpan={8} className="px-5 py-8 text-center text-gray-500">Loading jobs...</td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-gray-500">No jobs match your filters.</td>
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

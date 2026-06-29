import { useMemo } from 'react';

const statusMap = {
  new: { label: 'New', color: 'bg-gray-100 text-gray-700' },
  enriched: { label: 'Enriched', color: 'bg-blue-100 text-blue-700' },
  ready: { label: 'Ready', color: 'bg-purple-100 text-purple-700' },
  applied: { label: 'Applied', color: 'bg-green-100 text-green-700' },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
  interviewing: { label: 'Interviewing', color: 'bg-amber-100 text-amber-700' },
  sent: { label: 'Sent', color: 'bg-green-100 text-green-700' },
  replied: { label: 'Replied', color: 'bg-blue-100 text-blue-700' },
  followed_up: { label: 'Followed Up', color: 'bg-amber-100 text-amber-700' },
  hired: { label: 'Hired', color: 'bg-emerald-100 text-emerald-700' },
  pending: { label: 'Pending', color: 'bg-gray-100 text-gray-700' },
  verified: { label: 'Verified', color: 'bg-green-100 text-green-700' },
  invalid: { label: 'Invalid', color: 'bg-red-100 text-red-700' },
  risky: { label: 'Risky', color: 'bg-amber-100 text-amber-700' },
};

export default function StatusBadge({ status }) {
  const config = useMemo(() => statusMap[status] || { label: status || 'Unknown', color: 'bg-gray-100 text-gray-700' }, [status]);

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${config.color}`}>
      {config.label}
    </span>
  );
}

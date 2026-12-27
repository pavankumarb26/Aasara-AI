import { useApp } from '../context/AppContext';
import { getIncidentLabel, getStatusLabel } from '../utils/formatters';

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { language } = useApp();

  const styleMap: Record<string, string> = {
    'Recorded - Prototype': 'bg-sky-50 text-sky-800 border-sky-200',
    'Under review': 'bg-amber-50 text-amber-800 border-amber-200',
    'Action needed': 'bg-rose-50 text-rose-800 border-rose-200',
    Resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Closed: 'bg-slate-100 text-slate-700 border-slate-300',
    Pending: 'bg-amber-50 text-amber-800 border-amber-200',
    Verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };

  const classes = styleMap[status] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      {getStatusLabel(status, language)}
    </span>
  );
}

interface IncidentBadgeProps {
  incidentType: string;
}

export function IncidentBadge({ incidentType }: IncidentBadgeProps) {
  const { language } = useApp();

  const styleMap: Record<string, string> = {
    missing_fisherman: 'bg-red-50 text-red-800 border-red-200',
    fishing_accident: 'bg-orange-50 text-orange-800 border-orange-200',
    injury: 'bg-amber-50 text-amber-800 border-amber-200',
    other: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const classes = styleMap[incidentType] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      {getIncidentLabel(incidentType, language)}
    </span>
  );
}

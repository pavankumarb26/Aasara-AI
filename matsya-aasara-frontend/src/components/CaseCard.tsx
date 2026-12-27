import { ChevronRight, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { IncidentBadge, StatusBadge } from './StatusBadge';

interface CaseCardProps {
  caseReference: string;
  fishermanName: string;
  incidentType: string;
  location: string;
  status: string;
  onSelect: (reference: string) => void;
}

export function CaseCard({
  caseReference,
  fishermanName,
  incidentType,
  location,
  status,
  onSelect,
}: CaseCardProps) {
  const { t } = useApp();

  return (
    <button
      type="button"
      onClick={() => onSelect(caseReference)}
      className="group flex w-full flex-col gap-3 rounded-xl border border-sand-200 bg-white p-4 text-left shadow-xs transition hover:border-teal-500 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-500/40"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wide text-teal-700">
            {caseReference}
          </p>
          <h3 className="mt-0.5 text-base font-bold text-ocean-900 group-hover:text-teal-700">
            {fishermanName}
          </h3>
        </div>
        <StatusBadge status={status} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-100 pt-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <IncidentBadge incidentType={incidentType} />
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {location}
          </span>
        </div>
        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-teal-700">
          {t.common.viewDetails}
          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </button>
  );
}

import type { CaseStatus, IncidentType, PreferredLanguage } from '../types/api';
import { translations } from '../i18n/translations';

export function formatCurrencyINR(amount: number | undefined, currency = 'INR'): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '—';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString('en-IN')}`;
  }
}

export function formatDate(value: string | null | undefined, language: PreferredLanguage): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  try {
    return new Intl.DateTimeFormat(language === 'Telugu' ? 'te-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return parsed.toLocaleDateString('en-IN');
  }
}

export function getIncidentLabel(type: string, language: PreferredLanguage): string {
  const t = translations[language].incidentTypes;
  if (type in t) {
    return t[type as IncidentType];
  }
  return type.replace(/_/g, ' ');
}

export function getStatusLabel(status: string, language: PreferredLanguage): string {
  const t = translations[language].caseStatuses;
  if (status in t) {
    return t[status as CaseStatus];
  }
  return status;
}

export function formatSchemeStatus(status: string | undefined): string {
  if (!status) return '';
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function humanizeKey(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

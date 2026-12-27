import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';

type BannerVariant = 'info' | 'warning' | 'error' | 'success';

interface AlertBannerProps {
  variant?: BannerVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}

const variantConfig: Record<
  BannerVariant,
  { container: string; iconColor: string; Icon: typeof Info }
> = {
  info: {
    container: 'bg-sky-50 border-sky-200 text-sky-900',
    iconColor: 'text-sky-600',
    Icon: Info,
  },
  warning: {
    container: 'bg-amber-50 border-amber-300 text-amber-950',
    iconColor: 'text-amber-600',
    Icon: AlertTriangle,
  },
  error: {
    container: 'bg-red-50 border-red-200 text-red-900',
    iconColor: 'text-red-600',
    Icon: AlertCircle,
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    iconColor: 'text-emerald-600',
    Icon: CheckCircle2,
  },
};

export function AlertBanner({
  variant = 'info',
  title,
  children,
  className = '',
}: AlertBannerProps) {
  const { container, iconColor, Icon } = variantConfig[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${container} ${className}`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

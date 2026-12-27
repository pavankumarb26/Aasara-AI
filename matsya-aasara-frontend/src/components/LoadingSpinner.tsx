import { Loader2 } from 'lucide-react';

interface LoadingSpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function LoadingSpinner({ label, size = 'md', className = '' }: LoadingSpinnerProps) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8',
  };

  return (
    <div className={`flex flex-col items-center justify-center gap-2.5 text-slate-600 ${className}`}>
      <Loader2 className={`${sizes[size]} animate-spin text-teal-600`} aria-hidden="true" />
      {label && <p className="text-sm font-medium">{label}</p>}
    </div>
  );
}

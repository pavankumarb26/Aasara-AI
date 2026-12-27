interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'h-9 w-9' }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="url(#matsyaGrad)" />
      <path
        d="M9 24.5C11.5 22 14.2 22 16.5 24.5C18.8 27 21.5 27 23.8 24.5C26.1 22 28.8 22 31 24.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M11.5 29C13.6 27.2 15.8 27.2 17.8 29C19.8 30.8 22 30.8 24 29C26 27.2 28.1 27.2 30 29"
        stroke="#99E6E6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M20 9.5V19.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="20" cy="9" r="2.2" fill="#FFFFFF" />
      <path
        d="M15.5 13.5C16.2 15.8 18 17.5 20 17.5C22 17.5 23.8 15.8 24.5 13.5"
        stroke="#CCF4F4"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="matsyaGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0E7C7B" />
          <stop offset="1" stopColor="#0B2545" />
        </linearGradient>
      </defs>
    </svg>
  );
}

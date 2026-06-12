export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-[#1d1d1f] text-white shadow-sm ${className}`} aria-hidden="true">
      <svg viewBox="0 0 48 48" className="h-full w-full" role="img">
        <rect width="48" height="48" rx="12" fill="#1d1d1f" />
        <path d="M14 13.2h15.3c2 0 3.7 1.7 3.7 3.7v18.9H14V13.2Z" fill="#F8FAF7" />
        <path d="M18 19.2h10.5M18 24.2h8.1M18 29.2h11" stroke="#1d1d1f" strokeWidth="1.9" strokeLinecap="round" opacity="0.72" />
        <path d="M13.8 35.2C19.4 24.2 27.7 29.4 34.4 17.4" fill="none" stroke="#70F0C7" strokeWidth="4" strokeLinecap="round" />
        <circle cx="13.8" cy="35.2" r="4.3" fill="#E5A23B" />
        <circle cx="35.1" cy="16.3" r="5.5" fill="#F8FAF7" />
        <path d="M32.8 16.4l1.6 1.7 3.2-3.8" fill="none" stroke="#1d1d1f" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

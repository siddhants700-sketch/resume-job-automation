export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-[#101716] text-white shadow-sm ${className}`} aria-hidden="true">
      <svg viewBox="0 0 48 48" className="h-full w-full" role="img">
        <rect width="48" height="48" rx="11" fill="#101716" />
        <path d="M12.8 10.5h13.1c6 0 10 3.2 10 8.3 0 3.6-2 6.3-5.4 7.6l7 11.1h-8.5l-6.1-9.8h-2.4v9.8h-7.8v-27Zm7.8 6.5v5h4.6c2 0 3.2-.9 3.2-2.5 0-1.6-1.2-2.5-3.2-2.5h-4.6Z" fill="#F8FAF7" />
        <path d="M12.8 37.5h7.8v-6.9h-7.8v6.9Z" fill="#E5A23B" />
        <path d="M30.4 10.5h5.3v27h-5.3v-27Z" fill="#70F0C7" />
      </svg>
    </span>
  );
}

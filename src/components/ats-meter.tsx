export function AtsMeter({ score }: { score: number }) {
  const color = score >= 90 ? "bg-mint" : score >= 70 ? "bg-saffron" : "bg-coral";
  return (
    <div className="min-w-40">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
        <span>ATS estimate</span>
        <span>{score}%</span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-slate-100">
        <div className={`${color} h-2 rounded-full`} style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
      </div>
    </div>
  );
}

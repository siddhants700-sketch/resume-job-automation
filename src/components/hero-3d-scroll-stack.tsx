"use client";

import { FileText, Radar, ShieldCheck } from "lucide-react";

export function Hero3DScrollStack() {
  return (
    <div data-testid="hero-3d-scroll-stack" aria-hidden="true" className="pointer-events-none absolute right-2 top-[16%] z-[7] hidden h-[430px] w-[52vw] min-w-[300px] max-w-[720px] opacity-55 [perspective:1400px] sm:right-8 sm:opacity-100 lg:block">
      <div className="absolute inset-0 [transform-style:preserve-3d]">
        <div
          className="hero-scroll-card-one absolute right-[18%] top-4 h-56 w-[390px] max-w-[70vw] rounded-lg border border-white/70 bg-white/84 p-5 shadow-[0_42px_120px_rgba(18,27,26,0.2)] backdrop-blur-xl"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">ATS profile</span>
            <Radar className="h-5 w-5 text-brand" />
          </div>
          <div className="mt-5 overflow-hidden rounded-md border border-white/80 bg-white shadow-[0_18px_48px_rgba(18,27,26,0.16)]">
            <img src="/hero-career-dashboard.png" alt="" className="h-32 w-full object-cover" />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="h-9 rounded-md bg-[#101716] shadow-inner" />
            <div className="h-9 rounded-md bg-[#70f0c7]" />
            <div className="h-9 rounded-md bg-[#e5a23b]" />
          </div>
        </div>
        <div
          className="hero-scroll-card-two absolute right-0 top-36 h-48 w-[350px] max-w-[64vw] rounded-lg border border-white/58 bg-[#101716] p-5 text-white shadow-[0_38px_110px_rgba(0,0,0,0.36)]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a7f5dc]">Resume draft</span>
            <FileText className="h-5 w-5 text-[#a7f5dc]" />
          </div>
          <p className="mt-10 text-5xl font-semibold tracking-normal">92%</p>
          <p className="mt-3 text-sm leading-6 text-white/68">Matched keywords and review-ready PDF generated from verified profile facts.</p>
        </div>
        <div
          className="hero-scroll-card-three absolute right-[42%] top-48 h-40 w-[300px] max-w-[56vw] rounded-lg border border-white/68 bg-white/76 p-5 shadow-[0_32px_90px_rgba(18,27,26,0.16)] backdrop-blur-xl"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#60706c]">Human gate</span>
            <ShieldCheck className="h-5 w-5 text-brand" />
          </div>
          <div className="mt-9 h-2 w-full rounded-full bg-[#dce5df]" />
          <div className="mt-3 h-2 w-4/5 rounded-full bg-[#dce5df]" />
          <div className="mt-7 h-10 w-32 rounded-full bg-[#101716]" />
        </div>
      </div>
    </div>
  );
}

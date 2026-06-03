"use client";

import { FileText, Radar, ShieldCheck } from "lucide-react";

export function Hero3DScrollStack() {
  return (
    <div data-testid="hero-3d-scroll-stack" aria-hidden="true" className="pointer-events-none absolute right-8 top-[11%] z-[7] hidden h-[500px] w-[54vw] min-w-[520px] max-w-[780px] [perspective:1500px] lg:block">
      <div className="absolute inset-0 [transform-style:preserve-3d]">
        <div
          className="hero-scroll-card-one absolute right-[12%] top-0 h-[300px] w-[500px] max-w-[72vw] overflow-hidden rounded-lg border border-white/80 bg-white/90 p-5 shadow-[0_46px_130px_rgba(18,27,26,0.24)] backdrop-blur-xl"
        >
          <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(90deg,#70f0c7_0%,#7bd3ff_46%,#e5a23b_100%)]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">ATS profile</span>
            <Radar className="h-5 w-5 text-brand" />
          </div>
          <div className="mt-5 overflow-hidden rounded-md border border-white/80 bg-white shadow-[0_18px_48px_rgba(18,27,26,0.16)]">
            <img src="/hero-career-dashboard.png" alt="" className="h-48 w-full object-cover object-top saturate-[1.25] contrast-[1.04]" />
          </div>
          <div className="mt-4 grid grid-cols-[0.8fr_1.1fr_1fr] gap-3">
            <div className="h-9 rounded-md bg-[#101716] shadow-inner" />
            <div className="h-9 rounded-md bg-[#70f0c7] shadow-[0_10px_26px_rgba(112,240,199,0.35)]" />
            <div className="h-9 rounded-md bg-[#e5a23b] shadow-[0_10px_26px_rgba(229,162,59,0.28)]" />
          </div>
        </div>
        <div
          className="hero-scroll-card-two absolute right-8 top-44 h-52 w-[380px] max-w-[64vw] rounded-lg border border-white/58 bg-[#101716] p-5 text-white shadow-[0_38px_110px_rgba(0,0,0,0.36)]"
        >
          <div className="absolute inset-x-5 top-0 h-1 bg-[linear-gradient(90deg,#70f0c7,#e5a23b)]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a7f5dc]">Resume draft</span>
            <FileText className="h-5 w-5 text-[#a7f5dc]" />
          </div>
          <p className="mt-10 text-5xl font-semibold tracking-normal">92%</p>
          <p className="mt-3 text-sm leading-6 text-white/68">Matched keywords and review-ready PDF generated from verified profile facts.</p>
        </div>
        <div
          className="hero-scroll-card-three absolute right-[43%] top-56 h-44 w-[320px] max-w-[56vw] rounded-lg border border-white/68 bg-white/78 p-5 shadow-[0_32px_90px_rgba(18,27,26,0.16)] backdrop-blur-xl"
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

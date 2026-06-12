"use client";

import { CheckCircle2, FileText, Radar, ShieldCheck } from "lucide-react";

export function Hero3DScrollStack() {
  return (
    <div
      data-testid="hero-3d-scroll-stack"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-[390px] z-[7] mx-auto h-[330px] w-[94vw] max-w-[440px] [perspective:1400px] sm:top-[400px] sm:h-[360px] sm:max-w-[560px] lg:inset-x-auto lg:right-8 lg:top-[11%] lg:h-[500px] lg:w-[54vw] lg:min-w-[520px] lg:max-w-[780px]"
    >
      <div className="absolute inset-0 [transform-style:preserve-3d]">
        <div className="hero-scroll-card-one absolute left-[4%] top-0 h-[214px] w-[78%] overflow-hidden rounded-lg border border-[#cfe1d9] bg-[#f7fbf8] p-4 text-ink shadow-[0_34px_90px_rgba(18,27,26,0.24)] sm:h-[238px] sm:w-[72%] sm:p-5 lg:left-auto lg:right-[12%] lg:h-[300px] lg:w-[500px]">
          <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(90deg,#0071e3_0%,#7bd3ff_46%,#e5a23b_100%)]" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand sm:text-xs">Job match</span>
            <Radar className="h-4 w-4 text-brand sm:h-5 sm:w-5" />
          </div>
          <div className="mt-4 rounded-md border border-[#d9e8e1] bg-white p-3 shadow-[0_14px_36px_rgba(18,27,26,0.12)] sm:mt-5 sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#60706c]">BrightPath Software</p>
                <p className="mt-1 text-sm font-semibold text-ink sm:text-base">Senior Workflow Engineer</p>
                <p className="mt-1 text-[11px] text-slate-600 sm:text-xs">Remote, US</p>
              </div>
              <span className="rounded-full bg-[#daf8ec] px-2.5 py-1 text-xs font-semibold text-[#115c4d]">92%</span>
            </div>
            <div className="mt-4 grid gap-2">
              <div className="h-2 overflow-hidden rounded-full bg-[#e7eeea]"><div className="h-full w-[92%] rounded-full bg-[#0071e3]" /></div>
              <div className="h-2 overflow-hidden rounded-full bg-[#e7eeea]"><div className="h-full w-[78%] rounded-full bg-[#7bd3ff]" /></div>
              <div className="h-2 overflow-hidden rounded-full bg-[#e7eeea]"><div className="h-full w-[68%] rounded-full bg-[#e5a23b]" /></div>
            </div>
          </div>
          <div className="mt-3 flex gap-2 text-[10px] font-semibold text-[#40504c] sm:text-xs">
            <span className="rounded-full bg-[#e9f7f1] px-2.5 py-1">TypeScript</span>
            <span className="rounded-full bg-[#edf6fb] px-2.5 py-1">React</span>
            <span className="hidden rounded-full bg-[#fff2df] px-2.5 py-1 sm:inline-flex">PostgreSQL</span>
          </div>
        </div>

        <div className="hero-scroll-card-two absolute right-[1%] top-[116px] h-[168px] w-[62%] rounded-lg border border-white/14 bg-[#1d1d1f] p-4 text-white shadow-[0_34px_90px_rgba(0,0,0,0.38)] sm:top-[132px] sm:h-[184px] sm:p-5 lg:right-8 lg:top-44 lg:h-52 lg:w-[380px]">
          <div className="absolute inset-x-4 top-0 h-1 bg-[linear-gradient(90deg,#0071e3,#e5a23b)] sm:inset-x-5" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a7f5dc] sm:text-xs">Tailored resume</span>
            <FileText className="h-4 w-4 text-[#a7f5dc] sm:h-5 sm:w-5" />
          </div>
          <p className="mt-5 text-4xl font-semibold tracking-normal sm:mt-7 sm:text-5xl">92%</p>
          <p className="mt-2 text-xs leading-5 text-[#dce9e4] sm:mt-3 sm:text-sm sm:leading-6">ATS-ready draft generated from verified profile facts.</p>
        </div>

        <div className="hero-scroll-card-three absolute left-[7%] top-[176px] h-[140px] w-[54%] rounded-lg border border-[#a8dec9] bg-[#dff8ee] p-4 text-ink shadow-[0_28px_72px_rgba(18,112,93,0.22)] sm:top-[202px] sm:h-[150px] sm:p-5 lg:left-auto lg:right-[43%] lg:top-56 lg:h-44 lg:w-[320px]">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0071e3] sm:text-xs">Review ready</span>
            <ShieldCheck className="h-4 w-4 text-brand sm:h-5 sm:w-5" />
          </div>
          <div className="mt-5 flex items-center gap-2 sm:mt-7">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#0071e3] text-white"><CheckCircle2 className="h-4 w-4" /></span>
            <div>
              <p className="text-xs font-semibold sm:text-sm">Your approval</p>
              <p className="text-[10px] text-[#48655e] sm:text-xs">Required before submission</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

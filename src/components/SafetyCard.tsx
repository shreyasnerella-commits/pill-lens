'use client';

import React from 'react';
import { ShieldAlert, CheckCircle2, Loader2, Info } from 'lucide-react';
import { SafetyReport } from '@/types/medication';

interface SafetyCardProps {
  report?: SafetyReport | null;
  loading: boolean;
  unavailable: boolean;
  labels: {
    title: string;
    noConcerns: string;
    unavailable: string;
    disclaimer: string;
  };
}

export function SafetyCard({ report, loading, unavailable, labels }: SafetyCardProps) {
  const flags = report?.flags || [];

  return (
    <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-neutral-950">
          <ShieldAlert className="h-4 w-4 text-[#EA580C]" />
          {labels.title}
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
            flags.length > 0 ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
          }`}
        >
          {flags.length}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-xs font-bold text-neutral-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
          <span>Checking regimen...</span>
        </div>
      ) : unavailable && !report ? (
        <p className="text-xs font-semibold text-neutral-500">{labels.unavailable}</p>
      ) : flags.length === 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#059669]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{labels.noConcerns}</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {flags.map((flag, idx) => {
            const badgeStyle =
              flag.severity === 'warning'
                ? 'border-[#DC2626] bg-red-50 text-red-950'
                : flag.severity === 'caution'
                ? 'border-amber-500 bg-amber-50 text-amber-950'
                : 'border-neutral-300 bg-[#FAF9F6] text-neutral-900';

            return (
              <div key={idx} className={`rounded-xl border-2 p-3 text-xs ${badgeStyle}`}>
                <div className="mb-1 flex items-center justify-between font-black uppercase">
                  <span>{flag.type.replace('_', ' ')}</span>
                  <span>{flag.medicines.join(' + ')}</span>
                </div>
                <p className="font-semibold leading-snug">{flag.message}</p>
                <p className="mt-1 text-[11px] font-bold opacity-80">{flag.action}</p>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 border-t border-neutral-200 pt-2.5 text-[11px] font-semibold text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
        <span>{labels.disclaimer}</span>
      </p>
    </div>
  );
}
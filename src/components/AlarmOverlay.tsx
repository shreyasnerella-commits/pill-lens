'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Sunrise, Sun, Moon, Volume2, CheckCircle2, XCircle, X } from 'lucide-react';
import { MedicationItem, TimeSlot } from '@/types/medication';

interface AlarmOverlayProps {
  slot: TimeSlot;
  slotLabel: string;
  scheduledTime: string;
  medications: MedicationItem[];
  labels: {
    alarmTitle: string;
    tapToHear: string;
    listen: string;
    markTaken: string;
    markMissed: string;
    dismiss: string;
  };
  onSpeakAll: () => boolean;
  onMarkTaken: (med: MedicationItem) => void;
  onMarkMissed: (med: MedicationItem) => void;
  onDismiss: () => void;
}

function playAlarmChime(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);

      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.48);
    });

    if (navigator.vibrate) {
      navigator.vibrate([200, 100, 200, 100, 300]);
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function AlarmOverlay({
  slot,
  slotLabel,
  scheduledTime,
  medications,
  labels,
  onSpeakAll,
  onMarkTaken,
  onMarkMissed,
  onDismiss,
}: AlarmOverlayProps) {
  const [speechBlocked, setSpeechBlocked] = useState(false);
  const chimeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const ringAndSpeak = () => {
      const chimed = playAlarmChime();
      const spoke = onSpeakAll();
      if (!chimed && !spoke) {
        setSpeechBlocked(true);
      }
    };

    ringAndSpeak();
    chimeIntervalRef.current = setInterval(ringAndSpeak, 12000);

    return () => {
      if (chimeIntervalRef.current) clearInterval(chimeIntervalRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [onSpeakAll]);

  const SlotIcon = slot === 'morning' ? Sunrise : slot === 'afternoon' ? Sun : Moon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/90 p-4 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-y-auto rounded-3xl border-4 border-neutral-900 bg-[#FAF9F6] p-6 text-neutral-950 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between gap-3 border-b-2 border-neutral-900 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-neutral-900 bg-amber-400">
              <SlotIcon className="h-8 w-8 text-neutral-950" />
            </div>
            <div>
              <span className="inline-block rounded bg-[#EA580C] px-2 py-0.5 text-xs font-black uppercase text-white">
                {labels.alarmTitle}
              </span>
              <h2 className="text-2xl font-black text-neutral-950">
                {slotLabel} · {scheduledTime}
              </h2>
            </div>
          </div>

          <button
            onClick={onDismiss}
            aria-label={labels.dismiss}
            className="rounded-xl border-2 border-neutral-300 bg-white p-2.5 text-neutral-700 hover:border-neutral-900"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <button
          onClick={() => {
            playAlarmChime();
            onSpeakAll();
            setSpeechBlocked(false);
          }}
          className={`mt-5 flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-neutral-900 py-5 text-lg font-black transition active:translate-y-0.5 ${
            speechBlocked
              ? 'bg-[#EA580C] text-white shadow-[4px_4px_0px_0px_#111827]'
              : 'bg-amber-400 text-neutral-950 hover:bg-amber-300'
          }`}
        >
          <Volume2 className="h-7 w-7" />
          <span>{speechBlocked ? labels.tapToHear : labels.listen}</span>
        </button>

        <div className="mt-5 space-y-4">
          {medications.map((med) => (
            <div
              key={med.id}
              className="rounded-2xl border-2 border-neutral-900 bg-white p-4 shadow-[3px_3px_0px_0px_#111827]"
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-lg font-black text-neutral-950">{med.drugName}</p>
                <span className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-black text-white">
                  {med.dosageCount}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onMarkTaken(med)}
                  className="flex h-14 items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-[#059669] text-base font-black text-white hover:bg-[#047857]"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  <span>{labels.markTaken}</span>
                </button>

                <button
                  onClick={() => onMarkMissed(med)}
                  className="flex h-14 items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-[#DC2626] text-base font-black text-white hover:bg-red-700"
                >
                  <XCircle className="h-5 w-5" />
                  <span>{labels.markMissed}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
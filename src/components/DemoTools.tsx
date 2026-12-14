'use client';

import React, { useState } from 'react';
import { Wrench, BellRing, Send, AlertOctagon, Clock, RotateCcw, ChevronDown } from 'lucide-react';
import { MedicationItem, TimeSlot } from '@/types/medication';

interface DemoToolsProps {
  role: 'patient' | 'caregiver';
  medications: MedicationItem[];
  graceOverride: number | null;
  savedGrace: number;
  onTriggerAlarm: (slot: TimeSlot) => void;
  onSendTestPush: () => Promise<string>;
  onSimulateMissed: (med: MedicationItem, slot: TimeSlot) => void;
  onToggleGrace: () => void;
  onResetToday: () => void;
}

export function DemoTools({
  role,
  medications,
  graceOverride,
  savedGrace,
  onTriggerAlarm,
  onSendTestPush,
  onSimulateMissed,
  onToggleGrace,
  onResetToday,
}: DemoToolsProps) {
  const [open, setOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot>('morning');
  const [selectedMedId, setSelectedMedId] = useState<string>(medications[0]?.id || '');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const chosenMed = medications.find((m) => m.id === selectedMedId) || medications[0];

  return (
    <div className="mt-8 w-full rounded-2xl border-2 border-neutral-900 bg-white">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-black uppercase tracking-wider text-neutral-900"
      >
        <span className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[#EA580C]" />
          Demo Tools (?demo=1)
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t-2 border-neutral-200 p-5">
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-neutral-600">
                Target Slot
              </label>
              <select
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(e.target.value as TimeSlot)}
                className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-3 py-2 text-xs font-bold"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="night">Night</option>
              </select>
            </div>

            {role === 'caregiver' && (
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-neutral-600">
                  Target Medicine
                </label>
                <select
                  value={chosenMed?.id || ''}
                  onChange={(e) => setSelectedMedId(e.target.value)}
                  className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-3 py-2 text-xs font-bold"
                >
                  {medications.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.drugName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onTriggerAlarm(selectedSlot)}
              className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-amber-400 px-3.5 py-2 text-xs font-black text-neutral-950"
            >
              <BellRing className="h-4 w-4" /> Ring Alarm Now
            </button>

            {role === 'caregiver' && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    const msg = await onSendTestPush();
                    setStatusMsg(msg);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-neutral-900 px-3.5 py-2 text-xs font-black text-white"
                >
                  <Send className="h-4 w-4" /> Send Test Push
                </button>

                {chosenMed && (
                  <button
                    type="button"
                    onClick={() => {
                      onSimulateMissed(chosenMed, selectedSlot);
                      setStatusMsg(`Simulated missed ${chosenMed.drugName} (${selectedSlot}).`);
                    }}
                    className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-[#DC2626] px-3.5 py-2 text-xs font-black text-white"
                  >
                    <AlertOctagon className="h-4 w-4" /> Simulate Missed Dose
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleGrace}
                  className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-[#FAF9F6] px-3.5 py-2 text-xs font-black text-neutral-900"
                >
                  <Clock className="h-4 w-4" /> Grace:{' '}
                  {graceOverride !== null ? `1 min (override)` : `${savedGrace} min (saved)`}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onResetToday();
                    setStatusMsg("Reset today's local records.");
                  }}
                  className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-300 bg-white px-3.5 py-2 text-xs font-black text-neutral-700"
                >
                  <RotateCcw className="h-4 w-4" /> Reset Today&apos;s Records
                </button>
              </>
            )}
          </div>

          {statusMsg && (
            <p className="mt-3 rounded-lg bg-neutral-100 px-3 py-1.5 text-xs font-bold text-neutral-800">
              {statusMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
export type TimeSlot = 'morning' | 'afternoon' | 'night';
export type PillShape = 'round' | 'oval' | 'capsule';
export type SupportedLang = 'en-IN' | 'ta-IN' | 'hi-IN' | 'te-IN';
export type VerificationMethod = 'manual' | 'strip' | 'color' | 'color-offline';

export interface SlotTimes {
  morning: string; // HH:mm e.g. "08:00"
  afternoon: string; // HH:mm e.g. "14:00"
  night: string; // HH:mm e.g. "20:00"
}

export interface MedicationItem {
  id: string;
  familyId?: string;
  drugName: string;
  genericName?: string;
  dosageCount: number;
  slots: TimeSlot[];
  afterFood: boolean;
  colorHex: string;
  colorCategory: 'white' | 'yellow' | 'orange' | 'pink' | 'blue' | 'green';
  shape: PillShape;
  audioScripts: Record<SupportedLang, string>;
  audioBlobs?: Partial<Record<SupportedLang, string>>;
  createdAt?: unknown;
}

export interface DoseLog {
  id: string;
  familyId?: string;
  medId: string;
  drugName?: string;
  slot: TimeSlot;
  dateStr: string;
  status: 'taken' | 'missed' | 'pending';
  verifiedByCamera?: boolean;
  verifiedBy?: VerificationMethod;
  confidence?: 'high' | 'medium' | 'low';
  timestamp: number;
  updatedAt?: unknown;
}

export interface SafetyFlag {
  type: 'duplicate_ingredient' | 'dose_range' | 'interaction' | 'timing' | 'note';
  severity: 'info' | 'caution' | 'warning';
  medicines: string[];
  message: string;
  action: string;
}

export interface SafetyReport {
  signature: string;
  checkedAt: string;
  genericsByDrug: Record<string, string>;
  flags: SafetyFlag[];
}
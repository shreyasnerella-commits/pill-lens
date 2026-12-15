export type TimeSlot = 'morning' | 'afternoon' | 'night';

export type SupportedLang =
  | 'en-IN'
  | 'hi-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'mr-IN'
  | 'bn-IN'
  | 'gu-IN'
  | 'pa-IN';

export type PillShape = 'round' | 'oval' | 'capsule';

export type PillColorCategory =
  | 'white'
  | 'yellow'
  | 'orange'
  | 'pink'
  | 'blue'
  | 'green';

export type VerificationMethod = 'strip' | 'color' | 'color-offline' | 'manual';

export interface SlotTimes {
  morning: string;
  afternoon: string;
  night: string;
}

export interface SafetyFlag {
  type: 'duplicate_ingredient' | 'interaction' | 'food_timing' | string;
  severity: 'warning' | 'caution' | 'high' | 'medium' | 'low' | 'moderate' | 'info';
  medicines: string[];
  message: string;
  action?: string;
}

export interface SafetyReport {
  signature: string;
  checkedAt: string;
  genericsByDrug: Record<string, string>;
  flags: SafetyFlag[];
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
  colorCategory: PillColorCategory;
  shape: PillShape;
  audioScripts: Partial<Record<SupportedLang, string>> & { 'en-IN': string };
}
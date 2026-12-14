export type TimeSlot = 'morning' | 'afternoon' | 'night';
export type PillShape = 'round' | 'oval' | 'capsule';
export type SupportedLang = 'en-IN' | 'ta-IN' | 'hi-IN' | 'te-IN';

export interface MedicationItem {
  id: string;
  drugName: string;
  dosageCount: number;
  slots: TimeSlot[];
  afterFood: boolean;
  colorHex: string;
  colorCategory: 'white' | 'yellow' | 'orange' | 'pink' | 'blue' | 'green';
  shape: PillShape;
  audioScripts: Record<SupportedLang, string>;
  audioBlobs?: Partial<Record<SupportedLang, string>>;
}

export interface DoseLog {
  id: string;
  medId: string;
  slot: TimeSlot;
  dateStr: string;
  status: 'taken' | 'missed' | 'pending';
  verifiedByCamera: boolean;
  timestamp: number;
}
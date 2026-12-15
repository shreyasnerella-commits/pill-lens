'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sunrise,
  Sun,
  Moon,
  Volume2,
  Camera,
  CheckCircle2,
  XCircle,
  Upload,
  ShieldCheck,
  UserCheck,
  Utensils,
  Loader2,
  User,
  Calendar as CalendarIcon,
  Phone,
  PhoneCall,
  HeartHandshake,
  Languages,
  ArrowRight,
  LogOut,
  Plus,
  AlertTriangle,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Bell,
  Clock,
  FileCheck2,
  WifiOff,
  Send,
} from 'lucide-react';
import {
  collection,
  addDoc,
  setDoc,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { verifyPillFrame } from '@/lib/pillVerifier';
import { captureAndVerifyStrip } from '@/lib/stripVerifier';
import {
  DEFAULT_GRACE_MINUTES,
  DEFAULT_SLOT_TIMES,
  DEFAULT_TIMEZONE,
  getScheduledSlotMinutes,
  getScheduledTimeLabel,
  getZonedNowParts,
  isDoseDue,
} from '@/lib/schedule';
import {
  getPushPermissionState,
  PushPermissionState,
  registerDeviceForPush,
  subscribeForegroundPush,
  unregisterDeviceForPush,
} from '@/lib/push';
import { AlarmOverlay } from '@/components/AlarmOverlay';
import { SafetyCard } from '@/components/SafetyCard';
import { DemoTools } from '@/components/DemoTools';
import {
  MedicationItem,
  TimeSlot,
  SupportedLang,
  PillShape,
  SlotTimes,
  VerificationMethod,
  SafetyReport,
} from '@/types/medication';

type PortalRole = 'patient' | 'caregiver';

interface CaregiverPatientAlert {
  id: string;
  slot: TimeSlot;
  drugName?: string;
  title: string;
  body: string;
  sentAtMs: number;
}

interface FamilyAccount {
  id?: string;
  patientName: string;
  age: string;
  userPhone: string;
  patientPassword: string;
  caretakerPhone: string;
  caregiverPassword: string;
  language: SupportedLang;
  slotTimes?: SlotTimes;
  graceMinutes?: number;
  timezone?: string;
  safetyReport?: SafetyReport;
  latestPatientAlert?: CaregiverPatientAlert;
}

interface ActiveSession {
  role: PortalRole;
  account: FamilyAccount;
}

type DoseStatus = 'taken' | 'missed';

interface DoseStatusRecord {
  status: DoseStatus;
  medId: string;
  medName: string;
  slot: TimeSlot;
  timestamp: string;
  verifiedBy?: VerificationMethod;
  confidence?: 'high' | 'medium' | 'low';
  updatedAtMs?: number;
}

type DoseHistoryByDate = Record<string, Record<string, DoseStatusRecord>>;

const ACCOUNT_STORAGE_KEY = 'pill_lens_family_account_v2';
const SESSION_STORAGE_KEY = 'pill_lens_active_session_v2';
const DOSE_HISTORY_STORAGE_KEY = 'pill_lens_dose_history_v2';
const LOCK_WINDOW_MINUTES = 60;

const PILL_COLORS: {
  category: MedicationItem['colorCategory'];
  hex: string;
  label: string;
}[] = [
  { category: 'white', hex: '#F3F4F6', label: 'White' },
  { category: 'yellow', hex: '#FACC15', label: 'Yellow' },
  { category: 'orange', hex: '#FB923C', label: 'Orange' },
  { category: 'pink', hex: '#F472B6', label: 'Pink' },
  { category: 'blue', hex: '#38BDF8', label: 'Blue' },
  { category: 'green', hex: '#4ADE80', label: 'Green' },
];

const LANGUAGE_OPTIONS: { code: SupportedLang; native: string; sub: string }[] = [
  { code: 'en-IN', native: 'English', sub: 'EN' },
  { code: 'hi-IN', native: 'हिंदी', sub: 'Hindi' },
  { code: 'ta-IN', native: 'தமிழ்', sub: 'Tamil' },
  { code: 'te-IN', native: 'తెలుగు', sub: 'Telugu' },
  { code: 'kn-IN', native: 'ಕನ್ನಡ', sub: 'Kannada' },
  { code: 'ml-IN', native: 'മലയാളം', sub: 'Malayalam' },
  { code: 'mr-IN', native: 'मराठी', sub: 'Marathi' },
  { code: 'bn-IN', native: 'বাংলা', sub: 'Bengali' },
  { code: 'gu-IN', native: 'ગુજરાતી', sub: 'Gujarati' },
  { code: 'pa-IN', native: 'ਪੰਜਾਬੀ', sub: 'Punjabi' },
];

interface UIStrings {
  portalTitle: string;
  portalSubtitle: string;
  signInTab: string;
  registerTab: string;
  patientPortal: string;
  caregiverPortal: string;
  patientName: string;
  age: string;
  caretakerNumber: string;
  patientNumber: string;
  patientPasswordLabel: string;
  caregiverPasswordLabel: string;
  passwordLabel: string;
  selectLanguage: string;
  signInBtn: string;
  createAccountBtn: string;
  callCaretaker: string;
  logoutBtn: string;
  morning: string;
  afternoon: string;
  night: string;
  morningPrefix: string;
  afternoonPrefix: string;
  nightPrefix: string;
  afterFood: string;
  beforeFood: string;
  listen: string;
  readAllSlot: string;
  verifyPill: string;
  markTaken: string;
  markMissed: string;
  takenBadge: string;
  missedBadge: string;
  pendingBadge: string;
  lockedWindowBadge: string;
  missedLogTitle: string;
  noMissedToday: string;
  calendarTitle: string;
  selectedDateLog: string;
  scanTitle: string;
  uploadTap: string;
  uploadSub: string;
  manualAddTitle: string;
  medNameLabel: string;
  pillsPerDoseLabel: string;
  scheduleSlotsLabel: string;
  mealTimingLabel: string;
  pillAppearanceLabel: string;
  addMedBtn: string;
  activeRegimen: string;
  holdPill: string;
  pillMatched: string;
  todayProgress: string;
  patientDetailsTitle: string;
  doseTimesTitle: string;
  graceMinutesLabel: string;
  saveTimesBtn: string;
  sendPatientAlertTitle: string;
  sendAlertBtn: string;
  sendingAlert: string;
  alertSentSuccess: string;
  overdueLabel: string;
  cameraErrorMsg: string;
  turnOnReminders: string;
  turnOnAlerts: string;
  pushOn: string;
  pushBlocked: string;
  pushOff: string;
  alarmTitle: string;
  tapToHear: string;
  dismiss: string;
  checkStripMode: string;
  colorOnlyMode: string;
  checkStripBtn: string;
  checkingStrip: string;
  stripMatched: string;
  stripMismatchWarning: string;
  stripUnreadableRetry: string;
  offlineColorBadge: string;
  safetyTitle: string;
  safetyNoConcerns: string;
  safetyUnavailable: string;
  safetyDisclaimer: string;
}

const EN_STRINGS: UIStrings = {
  portalTitle: 'PillLens Portal Login',
  portalSubtitle: 'Sign in to your Patient or Caregiver portal, or create a new family account.',
  signInTab: 'Sign In',
  registerTab: 'New Setup',
  patientPortal: 'Patient Portal',
  caregiverPortal: 'Caregiver Portal',
  patientName: 'Patient Name',
  age: 'Age',
  caretakerNumber: 'Son / Daughter / Caretaker Number',
  patientNumber: 'Patient Phone Number',
  patientPasswordLabel: 'Patient Password',
  caregiverPasswordLabel: 'Caregiver Password',
  passwordLabel: 'Password',
  selectLanguage: 'Select Language',
  signInBtn: 'Sign In to Portal',
  createAccountBtn: 'Save & Open Portal',
  callCaretaker: 'Call Caretaker',
  logoutBtn: 'Logout',
  morning: 'Morning',
  afternoon: 'Afternoon',
  night: 'Night',
  morningPrefix: 'In the morning:',
  afternoonPrefix: 'In the afternoon:',
  nightPrefix: 'At night:',
  afterFood: 'After Food',
  beforeFood: 'Before Food',
  listen: 'Listen',
  readAllSlot: 'Read All Instructions',
  verifyPill: 'Check Medicine',
  markTaken: 'Taken',
  markMissed: 'Not Taken',
  takenBadge: 'Taken',
  missedBadge: 'Not Taken',
  pendingBadge: 'Pending',
  lockedWindowBadge: 'Locked (1h window ended)',
  missedLogTitle: 'Missed Medicines Today',
  noMissedToday: 'No missed medicines today.',
  calendarTitle: 'Dose Calendar',
  selectedDateLog: 'Schedule for',
  scanTitle: 'Add Prescription via Picture',
  uploadTap: 'Snap or Upload Prescription Photo',
  uploadSub: 'AI reads tablet & capsule schedules automatically',
  manualAddTitle: 'Add Medicine Manually',
  medNameLabel: 'Medicine Name',
  pillsPerDoseLabel: 'Pills / Dose',
  scheduleSlotsLabel: 'When to Take',
  mealTimingLabel: 'Food Instruction',
  pillAppearanceLabel: 'Pill Shape & Color',
  addMedBtn: 'Add Medicine',
  activeRegimen: 'Active Medicines',
  holdPill: 'Hold pill inside the circle',
  pillMatched: 'Correct Pill Verified!',
  todayProgress: 'Progress',
  patientDetailsTitle: 'Patient & Caretaker Details',
  doseTimesTitle: 'Dose Times',
  graceMinutesLabel: 'Alert delay (minutes)',
  saveTimesBtn: 'Save Times',
  sendPatientAlertTitle: 'Send Alert to Patient',
  sendAlertBtn: 'Send Alert',
  sendingAlert: 'Sending...',
  alertSentSuccess: 'Alert sent to patient!',
  overdueLabel: 'Time passed',
  cameraErrorMsg: 'Camera unavailable. Please allow camera access in browser settings.',
  turnOnReminders: 'Turn on reminders',
  turnOnAlerts: 'Turn on alerts',
  pushOn: 'On',
  pushBlocked: 'Blocked',
  pushOff: 'Off',
  alarmTitle: 'Medicine Time',
  tapToHear: 'Tap to hear',
  dismiss: 'Close',
  checkStripMode: 'Check strip',
  colorOnlyMode: 'Scan pill (color only)',
  checkStripBtn: 'Check strip',
  checkingStrip: 'Reading strip...',
  stripMatched: 'Strip Verified!',
  stripMismatchWarning: 'This looks like a different medicine. Do not take it. Call your caretaker.',
  stripUnreadableRetry: 'Could not read strip clearly. Hold steady and try again.',
  offlineColorBadge: 'Offline check, color only',
  safetyTitle: 'Safety checks',
  safetyNoConcerns: 'No concerns found',
  safetyUnavailable: 'Safety check unavailable',
  safetyDisclaimer: 'Automated suggestions only — not medical advice.',
};

const UI_TRANSLATIONS: Record<SupportedLang, UIStrings> = {
  'en-IN': EN_STRINGS,
  'ta-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens உள்நுழைவு',
    portalSubtitle: 'நோயாளி அல்லது உதவியாளர் போர்ட்டலில் உள்நுழையவும்.',
    signInTab: 'உள்நுழைக',
    registerTab: 'புதிய பதிவு',
    patientPortal: 'நோயாளி போர்ட்டல்',
    caregiverPortal: 'உதவியாளர் போர்ட்டல்',
    patientName: 'நோயாளி பெயர்',
    age: 'வயது',
    caretakerNumber: 'மகன் / மகள் / உதவியாளர் எண்',
    patientNumber: 'நோயாளி தொலைபேசி எண்',
    patientPasswordLabel: 'நோயாளி கடவுச்சொல்',
    caregiverPasswordLabel: 'உதவியாளர் கடவுச்சொல்',
    selectLanguage: 'மொழியைத் தேர்ந்தெடுக்கவும்',
    signInBtn: 'போர்ட்டலில் உள்நுழைக',
    createAccountBtn: 'சேமித்து தொடரவும்',
    callCaretaker: 'உதவியாளரை அழை',
    logoutBtn: 'வெளியேறு',
    morning: 'காலை',
    afternoon: 'மதியம்',
    night: 'இரவு',
    morningPrefix: 'காலையில்:',
    afternoonPrefix: 'மதியம்:',
    nightPrefix: 'இரவில்:',
    afterFood: 'உணவுக்குப் பிறகு',
    beforeFood: 'உணவுக்கு முன்',
    listen: 'கேட்கவும்',
    readAllSlot: 'அனைத்தையும் கேட்கவும்',
    verifyPill: 'மருந்து சரிபார்',
    markTaken: 'சாப்பிட்டேன்',
    markMissed: 'சாப்பிடவில்லை',
    takenBadge: 'சாப்பிட்டாயிற்று',
    missedBadge: 'சாப்பிடவில்லை',
    pendingBadge: 'நிலுவையில்',
    lockedWindowBadge: 'நேரம் முடிந்தது (1 மணி நேரம்)',
    missedLogTitle: 'இன்று தவறவிட்ட மருந்துகள்',
    noMissedToday: 'இன்று எந்த மருந்தும் தவறவிடவில்லை.',
    calendarTitle: 'மருந்து நாட்காட்டி',
    selectedDateLog: 'தேதி விவரம்:',
    sendPatientAlertTitle: 'நோயாளிக்கு எச்சரிக்கை அனுப்பு',
    sendAlertBtn: 'அலர்ட் அனுப்பு',
    alertSentSuccess: 'அலர்ட் அனுப்பப்பட்டது!',
    turnOnReminders: 'நினைவூட்டல் இயக்கு',
    turnOnAlerts: 'எச்சரிக்கை இயக்கு',
    alarmTitle: 'மருந்து நேரம்',
    tapToHear: 'கேட்க தட்டவும்',
    dismiss: 'மூடு',
    stripMatched: 'சரியான மருந்து அட்டை!',
    stripMismatchWarning: 'இது வேறு மருந்தாகத் தெரிகிறது. சாப்பிட வேண்டாம். உதவியாளரை அழைக்கவும்.',
  },
  'hi-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens पोर्टल लॉगिन',
    portalSubtitle: 'मरीज़ या देखभालकर्ता पोर्टल में लॉगिन करें या नया खाता बनाएं।',
    signInTab: 'लॉगिन करें',
    registerTab: 'नया पंजीकरण',
    patientPortal: 'मरीज़ पोर्टल',
    caregiverPortal: 'देखभालकर्ता पोर्टल',
    patientName: 'मरीज़ का नाम',
    age: 'उम्र',
    caretakerNumber: 'बेटा / बेटी / देखभालकर्ता नंबर',
    patientNumber: 'मरीज़ का फ़ोन नंबर',
    patientPasswordLabel: 'मरीज़ का पासवर्ड',
    caregiverPasswordLabel: 'देखभालकर्ता पासवर्ड',
    selectLanguage: 'भाषा चुनें',
    signInBtn: 'पोर्टल में प्रवेश करें',
    createAccountBtn: 'सहेजें और आगे बढ़ें',
    callCaretaker: 'कॉल करें',
    logoutBtn: 'लॉगआउट',
    morning: 'सुबह',
    afternoon: 'दोपहर',
    night: 'रात',
    morningPrefix: 'सुबह में:',
    afternoonPrefix: 'दोपहर में:',
    nightPrefix: 'रात में:',
    afterFood: 'खाने के बाद',
    beforeFood: 'खाने से पहले',
    listen: 'सुनें',
    readAllSlot: 'सभी निर्देश सुनें',
    verifyPill: 'दवा जांचें',
    markTaken: 'ले लिया',
    markMissed: 'नहीं लिया',
    takenBadge: 'ले लिया गया',
    missedBadge: 'नहीं लिया',
    pendingBadge: 'बाकी है',
    lockedWindowBadge: 'लॉक (1 घंटा समाप्त)',
    missedLogTitle: 'आज छूटी हुई दवाइयाँ',
    noMissedToday: 'आज कोई दवा नहीं छूटी है।',
    calendarTitle: 'दवा कैलेंडर',
    selectedDateLog: 'तारीख का विवरण:',
    sendPatientAlertTitle: 'मरीज़ को अलर्ट भेजें',
    sendAlertBtn: 'अलर्ट भेजें',
    alertSentSuccess: 'मरीज़ को अलर्ट भेजा गया!',
    turnOnReminders: 'रिमाइंडर चालू करें',
    turnOnAlerts: 'अलर्ट चालू करें',
    alarmTitle: 'दवा का समय',
    tapToHear: 'सुनने के लिए दबाएं',
    dismiss: 'बंद करें',
    stripMatched: 'सही दवा का पत्ता!',
    stripMismatchWarning: 'यह दूसरी दवा लग रही है। इसे न लें। अपने देखभालकर्ता को कॉल करें।',
  },
  'te-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens పోర్టల్ లాగిన్',
    portalSubtitle: 'రోగి లేదా సంరక్షకుల పోర్టల్‌లో లాగిన్ చేయండి.',
    signInTab: 'లాగిన్',
    registerTab: 'కొత్త నమోదు',
    patientPortal: 'రోగి పోర్టల్',
    caregiverPortal: 'సంరక్షకుల పోర్టల్',
    patientName: 'రోగి పేరు',
    age: 'వయస్సు',
    caretakerNumber: 'కొడుకు / కూతురు / సంరక్షకుల నంబర్',
    patientNumber: 'రోగి ఫోన్ నంబర్',
    patientPasswordLabel: 'రోగి పాస్‌వర్డ్',
    caregiverPasswordLabel: 'సంరక్షకుల పాస్‌వర్డ్',
    selectLanguage: 'భాషను ఎంచుకోండి',
    signInBtn: 'పోర్టల్‌లోకి వెళ్లండి',
    createAccountBtn: 'సేవ్ చేసి కొనసాగండి',
    callCaretaker: 'కాల్ చేయండి',
    logoutBtn: 'లాగ్ అవుట్',
    morning: 'ఉదయం',
    afternoon: 'మధ్యాహ్నం',
    night: 'రాత్రి',
    morningPrefix: 'ఉదయం పూట:',
    afternoonPrefix: 'మధ్యాహ్నం పూట:',
    nightPrefix: 'రాత్రి పూట:',
    afterFood: 'భోజనం తర్వాత',
    beforeFood: 'భోజనానికి ముందు',
    listen: 'వినండి',
    readAllSlot: 'అన్నీ వినండి',
    verifyPill: 'మాత్ర స్కాన్',
    markTaken: 'వేసుకున్నాను',
    markMissed: 'వేసుకోలేదు',
    takenBadge: 'వేసుకున్నారు',
    missedBadge: 'వేసుకోలేదు',
    pendingBadge: 'వేసుకోవాల్సి ఉంది',
    lockedWindowBadge: 'లాక్ చేయబడింది (1 గంట ముగిసింది)',
    missedLogTitle: 'ఈరోజు మిస్ అయిన మందులు',
    noMissedToday: 'ఈరోజు ఏ మందులు మిస్ అవ్వలేదు.',
    calendarTitle: 'మందుల క్యాలెండర్',
    selectedDateLog: 'తేదీ వివరాలు:',
    sendPatientAlertTitle: 'రోగికి అలర్ట్ పంపండి',
    sendAlertBtn: 'అలర్ట్ పంపండి',
    alertSentSuccess: 'రోగికి అలర్ట్ పంపబడింది!',
    turnOnReminders: 'రిమైండర్లు ఆన్ చేయండి',
    turnOnAlerts: 'అలర్ట్‌లు ఆన్ చేయండి',
    alarmTitle: 'మందు వేసుకునే సమయం',
    tapToHear: 'వినడానికి నొక్కండి',
    dismiss: 'మూసివేయండి',
    stripMatched: 'సరైన మందు స్ట్రిప్!',
    stripMismatchWarning: 'ఇది వేరే మందులా ఉంది. వేసుకోకండి. మీ సంరక్షకులకు కాల్ చేయండి.',
  },
  'kn-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens ಪೋರ್ಟಲ್ ಲಾಗಿನ್',
    patientPortal: 'ರೋಗಿ ಪೋರ್ಟಲ್',
    caregiverPortal: 'ಆರೈಕೆದಾರರ ಪೋರ್ಟಲ್',
    callCaretaker: 'ಕರೆ ಮಾಡಿ',
    logoutBtn: 'ಲಾಗ್ ಔಟ್',
    morning: 'ಬೆಳಿಗ್ಗೆ',
    afternoon: 'ಮಧ್ಯಾಹ್ನ',
    night: 'ರಾತ್ರಿ',
    morningPrefix: 'ಬೆಳಿಗ್ಗೆ:',
    afternoonPrefix: 'ಮಧ್ಯಾಹ್ನ:',
    nightPrefix: 'ರಾತ್ರಿ:',
    afterFood: 'ಊಟದ ನಂತರ',
    beforeFood: 'ಊಟಕ್ಕೆ ಮೊದಲು',
    listen: 'ಕೇಳಿ',
    readAllSlot: 'ಎಲ್ಲವನ್ನೂ ಕೇಳಿ',
    verifyPill: 'ಮಾತ್ರೆ ಪರಿಶೀಲಿಸಿ',
    markTaken: 'ತೆಗೆದುಕೊಂಡಿದ್ದೇನೆ',
    markMissed: 'ತೆಗೆದುಕೊಂಡಿಲ್ಲ',
    takenBadge: 'ತೆಗೆದುಕೊಂಡಿದ್ದಾರೆ',
    missedBadge: 'ತೆಗೆದುಕೊಂಡಿಲ್ಲ',
    pendingBadge: 'ಬಾಕಿ ಇದೆ',
    missedLogTitle: 'ಇಂದು ತಪ್ಪಿದ ಔಷಧಿಗಳು',
    noMissedToday: 'ಇಂದು ಯಾವುದೇ ಔಷಧಿ ತಪ್ಪಿಲ್ಲ.',
    alarmTitle: 'ಔಷಧಿ ಸಮಯ',
    tapToHear: 'ಕೇಳಲು ಒತ್ತಿರಿ',
    stripMismatchWarning: 'ಇದು ಬೇರೆ ಔಷಧಿಯಂತೆ ಕಾಣುತ್ತಿದೆ. ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ. ಆರೈಕೆದಾರರಿಗೆ ಕರೆ ಮಾಡಿ.',
  },
  'ml-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens പോർട്ടൽ ലോഗിൻ',
    patientPortal: 'രോഗി പോർട്ടൽ',
    caregiverPortal: 'പരിചാരക പോർട്ടൽ',
    callCaretaker: 'വിളിക്കുക',
    logoutBtn: 'ലോഗ് ഔട്ട്',
    morning: 'രാവിലെ',
    afternoon: 'ഉച്ചയ്ക്ക്',
    night: 'രാത്രി',
    morningPrefix: 'രാവിലെ:',
    afternoonPrefix: 'ഉച്ചയ്ക്ക്:',
    nightPrefix: 'രാത്രി:',
    afterFood: 'ഭക്ഷണത്തിന് ശേഷം',
    beforeFood: 'ഭക്ഷണത്തിന് മുമ്പ്',
    listen: 'കേൾക്കുക',
    readAllSlot: 'എല്ലാം കേൾക്കുക',
    verifyPill: 'മരുന്ന് പരിശോധിക്കുക',
    markTaken: 'കഴിച്ചു',
    markMissed: 'കഴിച്ചില്ല',
    takenBadge: 'കഴിച്ചു',
    missedBadge: 'കഴിച്ചില്ല',
    pendingBadge: 'ബാക്കിയുണ്ട്',
    missedLogTitle: 'ഇന്ന് മുടങ്ങിയ മരുന്നുകൾ',
    noMissedToday: 'ഇന്ന് മരുന്നുകളൊന്നും മുടങ്ങിയിട്ടില്ല.',
    alarmTitle: 'മരുന്ന് കഴിക്കേണ്ട സമയം',
    tapToHear: 'കേൾക്കാൻ അമർത്തുക',
    stripMismatchWarning: 'ഇത് മറ്റൊരു മരുന്നാണെന്ന് തോന്നുന്നു. കഴിക്കരുത്. പരിചാരകനെ വിളിക്കുക.',
  },
  'mr-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens पोर्टल लॉगिन',
    patientPortal: 'रुग्ण पोर्टल',
    caregiverPortal: 'काळजीवाहू पोर्टल',
    callCaretaker: 'कॉल करा',
    logoutBtn: 'लॉगआउट',
    morning: 'सकाळ',
    afternoon: 'दुपार',
    night: 'रात्र',
    morningPrefix: 'सकाळी:',
    afternoonPrefix: 'दुपारी:',
    nightPrefix: 'रात्री:',
    afterFood: 'जेवणानंतर',
    beforeFood: 'जेवणापूर्वी',
    listen: 'ऐका',
    readAllSlot: 'सर्व सूचना ऐका',
    verifyPill: 'औषध तपासा',
    markTaken: 'घेतले',
    markMissed: 'घेतले नाही',
    takenBadge: 'घेतले',
    missedBadge: 'घेतले नाही',
    pendingBadge: 'बाकी आहे',
    missedLogTitle: 'आज चुकलेली औषधे',
    noMissedToday: 'आज कोणतेही औषध चुकलेले नाही.',
    alarmTitle: 'औषधाची वेळ',
    tapToHear: 'ऐकण्यासाठी दाबा',
    stripMismatchWarning: 'हे वेगळे औषध वाटत आहे. घेऊ नका. काळजीवाहूला कॉल करा.',
  },
  'bn-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens পোর্টাল লগইন',
    patientPortal: 'রোগী পোর্টাল',
    caregiverPortal: 'পরিচর্যাকারী পোর্টাল',
    callCaretaker: 'কল করুন',
    logoutBtn: 'লগআউট',
    morning: 'সকাল',
    afternoon: 'দুপুর',
    night: 'রাত',
    morningPrefix: 'সকালে:',
    afternoonPrefix: 'দুপুরে:',
    nightPrefix: 'রাতে:',
    afterFood: 'খাবারের পর',
    beforeFood: 'খাবারের আগে',
    listen: 'শুনুন',
    readAllSlot: 'সব নির্দেশ শুনুন',
    verifyPill: 'ওষুধ যাচাই করুন',
    markTaken: 'খেয়েছি',
    markMissed: 'খাইনি',
    takenBadge: 'খাওয়া হয়েছে',
    missedBadge: 'খাওয়া হয়নি',
    pendingBadge: 'বাকি আছে',
    missedLogTitle: 'আজ বাদ পড়া ওষুধ',
    noMissedToday: 'আজ কোনো ওষুধ বাদ পড়েনি।',
    alarmTitle: 'ওষুধের সময়',
    tapToHear: 'শুনতে চাপুন',
    stripMismatchWarning: 'এটি অন্য ওষুধ বলে মনে হচ্ছে। খাবেন না। পরিচর্যাকারীকে কল করুন।',
  },
  'gu-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens પોર્ટલ લૉગિન',
    patientPortal: 'દર્દી પોર્ટલ',
    caregiverPortal: 'સંભાળ રાખનાર પોર્ટલ',
    callCaretaker: 'કૉલ કરો',
    logoutBtn: 'લૉગઆઉટ',
    morning: 'સવાર',
    afternoon: 'બપોર',
    night: 'રાત',
    morningPrefix: 'સવારે:',
    afternoonPrefix: 'બપોરે:',
    nightPrefix: 'રાત્રે:',
    afterFood: 'જમ્યા પછી',
    beforeFood: 'જમ્યા પહેલાં',
    listen: 'સાંભળો',
    readAllSlot: 'બધી સૂચનાઓ સાંભળો',
    verifyPill: 'દવા તપાસો',
    markTaken: 'લીધી',
    markMissed: 'નથી લીધી',
    takenBadge: 'લીધી છે',
    missedBadge: 'નથી લીધી',
    pendingBadge: 'બાકી છે',
    missedLogTitle: 'આજે ચૂકી ગયેલી દવાઓ',
    noMissedToday: 'આજે કોઈ દવા ચૂકી નથી.',
    alarmTitle: 'દવાનો સમય',
    tapToHear: 'સાંભળવા માટે દબાવો',
    stripMismatchWarning: 'આ બીજી દવા લાગે છે. લેશો નહીં. સંભાળ રાખનારને કૉલ કરો.',
  },
  'pa-IN': {
    ...EN_STRINGS,
    portalTitle: 'PillLens ਪੋਰਟਲ ਲੌਗਇਨ',
    patientPortal: 'ਮਰੀਜ਼ ਪੋਰਟਲ',
    caregiverPortal: 'ਦੇਖਭਾਲ ਕਰਨ ਵਾਲਾ ਪੋਰਟਲ',
    callCaretaker: 'ਕਾਲ ਕਰੋ',
    logoutBtn: 'ਲੌਗਆਉਟ',
    morning: 'ਸਵੇਰ',
    afternoon: 'ਦੁਪਹਿਰ',
    night: 'ਰਾਤ',
    morningPrefix: 'ਸਵੇਰੇ:',
    afternoonPrefix: 'ਦੁਪਹਿਰ ਨੂੰ:',
    nightPrefix: 'ਰਾਤ ਨੂੰ:',
    afterFood: 'ਖਾਣੇ ਤੋਂ ਬਾਅਦ',
    beforeFood: 'ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ',
    listen: 'ਸੁਣੋ',
    readAllSlot: 'ਸਾਰੀਆਂ ਹਦਾਇਤਾਂ ਸੁਣੋ',
    verifyPill: 'ਦਵਾਈ ਜਾਂਚੋ',
    markTaken: 'ਖਾ ਲਈ',
    markMissed: 'ਨਹੀਂ ਖਾਧੀ',
    takenBadge: 'ਖਾ ਲਈ ਹੈ',
    missedBadge: 'ਨਹੀਂ ਖਾਧੀ',
    pendingBadge: 'ਬਾਕੀ ਹੈ',
    missedLogTitle: 'ਅੱਜ ਛੁੱਟੀਆਂ ਦਵਾਈਆਂ',
    noMissedToday: 'ਅੱਜ ਕੋਈ ਦਵਾਈ ਨਹੀਂ ਛੁੱਟੀ।',
    alarmTitle: 'ਦਵਾਈ ਦਾ ਸਮਾਂ',
    tapToHear: 'ਸੁਣਨ ਲਈ ਦਬਾਓ',
    stripMismatchWarning: 'ਇਹ ਕੋਈ ਹੋਰ ਦਵਾਈ ਲੱਗਦੀ ਹੈ। ਨਾ ਖਾਓ। ਦੇਖਭਾਲ ਕਰਨ ਵਾਲੇ ਨੂੰ ਕਾਲ ਕਰੋ।',
  },
};

const DEMO_MEDS: MedicationItem[] = [
  {
    id: 'demo-1',
    drugName: 'Paracetamol 650mg',
    dosageCount: 1,
    slots: ['morning', 'night'],
    afterFood: true,
    colorHex: '#FACC15',
    colorCategory: 'yellow',
    shape: 'round',
    audioScripts: {
      'en-IN': 'Take 1 yellow round tablet after food.',
      'ta-IN': 'உணவுக்குப் பிறகு, 1 மஞ்சள் வட்ட மாத்திரை சாப்பிடவும்.',
      'hi-IN': 'खाने के बाद, 1 पीली गोल गोली लें।',
      'te-IN': 'భోజనం తర్వాత, 1 పసుపు గుండ్రని మాత్ర వేసుకోండి.',
      'kn-IN': 'ಊಟದ ನಂತರ, 1 ಹಳದಿ ದುಂಡಗಿನ ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ.',
      'ml-IN': 'ഭക്ഷണത്തിന് ശേഷം, 1 മഞ്ഞ ഉരുണ്ട ഗുളിക കഴിക്കുക.',
      'mr-IN': 'जेवणानंतर, 1 पिवळी गोल गोळी घ्या.',
      'bn-IN': 'খাবারের পর, ১টি হলুদ গোল ট্যাবলেট খান।',
      'gu-IN': 'જમ્યા પછી, 1 પીળી ગોળ ગોળી લો.',
      'pa-IN': 'ਖਾਣੇ ਤੋਂ ਬਾਅਦ, 1 ਪੀਲੀ ਗੋਲ ਗੋਲੀ ਲਓ।',
    },
  },
  {
    id: 'demo-2',
    drugName: 'Amoxicillin 500mg',
    dosageCount: 1,
    slots: ['morning', 'afternoon', 'night'],
    afterFood: true,
    colorHex: '#FB923C',
    colorCategory: 'orange',
    shape: 'capsule',
    audioScripts: {
      'en-IN': 'Take 1 orange capsule after food.',
      'ta-IN': 'உணவுக்குப் பிறகு, 1 ஆரஞ்சு கேப்சூல் சாப்பிடவும்.',
      'hi-IN': 'खाने के बाद, 1 नारंगी कैप्सूल लें।',
      'te-IN': 'భోజనం తర్వాత, 1 నారింజ క్యాప్సూల్ వేసుకోండి.',
      'kn-IN': 'ಊಟದ ನಂತರ, 1 ಕಿತ್ತಳೆ ಕ್ಯಾಪ್ಸುಲ್ ತೆಗೆದುಕೊಳ್ಳಿ.',
      'ml-IN': 'ഭക്ഷണത്തിന് ശേഷം, 1 ഓറഞ്ച് ക്യാപ്‌സ്യൂൾ കഴിക്കുക.',
      'mr-IN': 'जेवणानंतर, 1 केशरी कॅप्सूल घ्या.',
      'bn-IN': 'খাবারের পর, ১টি কমলা ক্যাপসুল খান।',
      'gu-IN': 'જમ્યા પછી, 1 નારંગી કેપ્સ્યુલ લો.',
      'pa-IN': 'ਖਾਣੇ ਤੋਂ ਬਾਅਦ, 1 ਸੰਤਰੀ ਕੈਪਸੂਲ ਲਓ।',
    },
  },
];

function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizePhone(phone: string): string {
  return phone.replace(/\s+/g, '').trim();
}

function resolveFamilyId(account: FamilyAccount): string {
  if (account.id) return account.id;
  const userPart = normalizePhone(account.userPhone);
  const carePart = normalizePhone(account.caretakerPhone);
  return `family_${userPart}_${carePart}`;
}

function computeRegimenSignature(meds: MedicationItem[]): string {
  return meds
    .map((m) => {
      const namePart = m.drugName.trim().toLowerCase();
      const slotsPart = [...m.slots].sort().join(',');
      return `${namePart}_${m.dosageCount}_${slotsPart}_${m.afterFood}`;
    })
    .sort()
    .join(';;');
}

function buildLocalizedScripts(
  count: number,
  color: MedicationItem['colorCategory'],
  shape: PillShape,
  afterFood: boolean
): Record<SupportedLang, string> {
  const enFood = afterFood ? 'after food' : 'before food';
  const enForm = shape === 'capsule' ? 'capsule' : 'tablet';

  return {
    'en-IN': `Take ${count} ${color} ${shape} ${enForm} ${enFood}.`,
    'ta-IN': `${afterFood ? 'உணவுக்குப் பிறகு' : 'உணவுக்கு முன்'}, ${count} ${shape === 'capsule' ? 'கேப்சூல்' : 'மாத்திரை'} சாப்பிடவும்.`,
    'hi-IN': `${afterFood ? 'खाने के बाद' : 'खाने से पहले'}, ${count} ${shape === 'capsule' ? 'कैप्सूल' : 'गोली'} लें।`,
    'te-IN': `${afterFood ? 'భోజనం తర్వాత' : 'భోజనానికి ముందు'}, ${count} ${shape === 'capsule' ? 'క్యాప్సూల్' : 'మాత్ర'} వేసుకోండి.`,
    'kn-IN': `${afterFood ? 'ಊಟದ ನಂತರ' : 'ಊಟಕ್ಕೆ ಮೊದಲು'}, ${count} ${shape === 'capsule' ? 'ಕ್ಯಾಪ್ಸುಲ್' : 'ಮಾತ್ರೆ'} ತೆಗೆದುಕೊಳ್ಳಿ.`,
    'ml-IN': `${afterFood ? 'ഭക്ഷണത്തിന് ശേഷം' : 'ഭക്ഷണത്തിന് മുമ്പ്'}, ${count} ${shape === 'capsule' ? 'ക്യാപ്‌സ്യൂൾ' : 'ഗുളിക'} കഴിക്കുക.`,
    'mr-IN': `${afterFood ? 'जेवणानंतर' : 'जेवणापूर्वी'}, ${count} ${shape === 'capsule' ? 'कॅप्सूल' : 'गोळी'} घ्या.`,
    'bn-IN': `${afterFood ? 'খাবারের পর' : 'খাবারের আগে'}, ${count}টি ${shape === 'capsule' ? 'ক্যাপসুল' : 'ট্যাবলেট'} খান।`,
    'gu-IN': `${afterFood ? 'જમ્યા પછી' : 'જમ્યા પહેલાં'}, ${count} ${shape === 'capsule' ? 'કેપ્સ્યુલ' : 'ગોળી'} લો.`,
    'pa-IN': `${afterFood ? 'ਖਾਣੇ ਤੋਂ ਬਾਅਦ' : 'ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ'}, ${count} ${shape === 'capsule' ? 'ਕੈਪਸੂਲ' : 'ਗੋਲੀ'} ਲਓ।`,
  };
}

function isSlotStatusLocked(
  slot: TimeSlot,
  targetDateKey: string,
  slotTimes: SlotTimes,
  timeZone: string
): boolean {
  if (!targetDateKey) return false;
  const zonedNow = getZonedNowParts(timeZone);
  if (targetDateKey < zonedNow.dateKey) return true;
  if (targetDateKey > zonedNow.dateKey) return false;

  const scheduledMins = getScheduledSlotMinutes(slot, slotTimes);
  return zonedNow.minutesSinceMidnight > scheduledMins + LOCK_WINDOW_MINUTES;
}

export default function PillLensApp() {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [savedAccount, setSavedAccount] = useState<FamilyAccount | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [portalRole, setPortalRole] = useState<PortalRole>('patient');
  const [authMode, setAuthMode] = useState<'register' | 'signin'>('register');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [patientPassword, setPatientPassword] = useState('');
  const [caretakerPhone, setCaretakerPhone] = useState('');
  const [caregiverPassword, setCaregiverPassword] = useState('');
  const [selectedLang, setSelectedLang] = useState<SupportedLang>('en-IN');

  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [activeSlot, setActiveSlot] = useState<TimeSlot>('morning');
  const [lang, setLang] = useState<SupportedLang>('en-IN');
  const [medications, setMedications] = useState<MedicationItem[]>(DEMO_MEDS);
  const [doseHistory, setDoseHistory] = useState<DoseHistoryByDate>({});

  const [slotTimesInput, setSlotTimesInput] = useState<SlotTimes>(DEFAULT_SLOT_TIMES);
  const [graceInput, setGraceInput] = useState<number>(DEFAULT_GRACE_MINUTES);
  const [savingTimes, setSavingTimes] = useState(false);
  const [timesSavedBadge, setTimesSavedBadge] = useState(false);

  const [pushPerm, setPushPerm] = useState<PushPermissionState>('default');
  const [pushBanner, setPushBanner] = useState<{ title: string; body: string } | null>(null);
  const [alarmSlot, setAlarmSlot] = useState<TimeSlot | null>(null);
  const [dismissedAlarmKeys, setDismissedAlarmKeys] = useState<Record<string, boolean>>({});
  const handledAlertIdRef = useRef<string | null>(null);

  // Caregiver manual alert state
  const [alertTargetSlot, setAlertTargetSlot] = useState<TimeSlot>('morning');
  const [sendingAlertKey, setSendingAlertKey] = useState<string | null>(null);
  const [alertFeedbackMsg, setAlertFeedbackMsg] = useState<string | null>(null);

  const [, setClockTick] = useState<number>(0);

  const [todayKey, setTodayKey] = useState<string>('');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date(2026, 0, 1));

  const [uploading, setUploading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [manualName, setManualName] = useState('');
  const [manualCount, setManualCount] = useState<number>(1);
  const [manualSlots, setManualSlots] = useState<TimeSlot[]>(['morning']);
  const [manualAfterFood, setManualAfterFood] = useState<boolean>(true);
  const [manualShape, setManualShape] = useState<PillShape>('round');
  const [manualColor, setManualColor] = useState<MedicationItem['colorCategory']>('yellow');
  const [addingManual, setAddingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const [verifyingMed, setVerifyingMed] = useState<MedicationItem | null>(null);
  const [verifyMode, setVerifyMode] = useState<'strip' | 'color'>('strip');
  const [verifyStatus, setVerifyStatus] = useState<
    'scanning' | 'checking_strip' | 'matched' | 'mismatch' | 'unreadable'
  >('scanning');
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [stripFailures, setStripFailures] = useState<number>(0);
  const [offlineColorFallback, setOfflineColorFallback] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [safetyLoading, setSafetyLoading] = useState(false);
  const [safetyUnavailable, setSafetyUnavailable] = useState(false);

  const [isDemoUrl, setIsDemoUrl] = useState(false);
  const [graceOverride, setGraceOverride] = useState<number | null>(null);

  const t = UI_TRANSLATIONS[session ? lang : selectedLang] || EN_STRINGS;

  useEffect(() => {
    try {
      const now = new Date();
      const currentDayKey = formatDateKey(now);
      setTodayKey(currentDayKey);
      setSelectedDateKey(currentDayKey);
      setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        setIsDemoUrl(params.get('demo') === '1');
        setPushPerm(getPushPermissionState());
      }

      const rawAccount = localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (rawAccount) {
        const parsedAcc = JSON.parse(rawAccount) as FamilyAccount;
        setSavedAccount(parsedAcc);
        setAuthMode('signin');
        setLoginPhone(parsedAcc.userPhone);
        setSlotTimesInput({ ...DEFAULT_SLOT_TIMES, ...(parsedAcc.slotTimes || {}) });
        setGraceInput(parsedAcc.graceMinutes ?? DEFAULT_GRACE_MINUTES);
      }

      const rawSession = localStorage.getItem(SESSION_STORAGE_KEY);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession) as ActiveSession;
        setSession(parsedSession);
        setLang(parsedSession.account.language || 'en-IN');
        setSelectedLang(parsedSession.account.language || 'en-IN');
        setSlotTimesInput({ ...DEFAULT_SLOT_TIMES, ...(parsedSession.account.slotTimes || {}) });
        setGraceInput(parsedSession.account.graceMinutes ?? DEFAULT_GRACE_MINUTES);
      }

      const savedHistory = localStorage.getItem(DOSE_HISTORY_STORAGE_KEY);
      if (savedHistory) {
        setDoseHistory(JSON.parse(savedHistory));
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    subscribeForegroundPush((banner) => {
      setPushBanner(banner);
    }).then((fn) => {
      unsub = fn;
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  const handleSelectPortalRole = (role: PortalRole) => {
    setPortalRole(role);
    setAuthError(null);
    if (savedAccount) {
      setLoginPhone(role === 'patient' ? savedAccount.userPhone : savedAccount.caretakerPhone);
      setLoginPassword('');
    }
  };

  useEffect(() => {
    if (!session) return;
    const familyId = resolveFamilyId(session.account);

    const qScoped = query(collection(db, 'medications'), where('familyId', '==', familyId));
    const unsub = onSnapshot(
      qScoped,
      async (snapshot) => {
        if (!snapshot.empty) {
          const items = snapshot.docs
            .map((docSnap) => ({
              id: docSnap.id,
              ...docSnap.data(),
            }))
            .sort((a, b) => {
              const ta = (a as { createdAt?: { seconds?: number } }).createdAt?.seconds || 0;
              const tb = (b as { createdAt?: { seconds?: number } }).createdAt?.seconds || 0;
              return tb - ta;
            }) as MedicationItem[];
          setMedications(items);
          return;
        }

        if (session.account.caretakerPhone) {
          try {
            const legacySnap = await getDocs(
              query(
                collection(db, 'medications'),
                where('caretakerPhone', '==', session.account.caretakerPhone)
              )
            );
            if (!legacySnap.empty) {
              const legacyItems = legacySnap.docs.map((docSnap) => ({
                id: docSnap.id,
                ...docSnap.data(),
              })) as MedicationItem[];
              setMedications(legacyItems);
            }
          } catch {
            // Keep fallback DEMO_MEDS offline
          }
        }
      },
      (err) => {
        console.warn('Medications offline fallback:', err.message);
      }
    );

    return () => unsub();
  }, [session]);

  useEffect(() => {
    if (!session) return;
    const familyId = resolveFamilyId(session.account);

    const qLogs = query(collection(db, 'dose_logs'), where('familyId', '==', familyId));
    const unsub = onSnapshot(
      qLogs,
      (snapshot) => {
        if (snapshot.empty) return;
        setDoseHistory((prev) => {
          const merged: DoseHistoryByDate = { ...prev };

          for (const docSnap of snapshot.docs) {
            const d = docSnap.data();
            const dateStr = String(d.dateStr || '');
            const medId = String(d.medId || '');
            const slot = d.slot as TimeSlot;
            const status = d.status as DoseStatus;
            if (!dateStr || !medId || !slot || (status !== 'taken' && status !== 'missed')) continue;

            const updatedAtMs =
              typeof d.updatedAt?.toMillis === 'function'
                ? d.updatedAt.toMillis()
                : typeof d.createdAt?.toMillis === 'function'
                ? d.createdAt.toMillis()
                : typeof d.timestamp === 'number'
                ? d.timestamp
                : 0;

            const entryKey = `${medId}_${slot}`;
            const existing = merged[dateStr]?.[entryKey];
            if (!existing || updatedAtMs >= (existing.updatedAtMs || 0)) {
              const timeFormatted = updatedAtMs
                ? new Date(updatedAtMs).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : existing?.timestamp || '';

              merged[dateStr] = {
                ...(merged[dateStr] || {}),
                [entryKey]: {
                  status,
                  medId,
                  medName: String(d.drugName || existing?.medName || 'Medicine'),
                  slot,
                  timestamp: timeFormatted,
                  verifiedBy: d.verifiedBy,
                  confidence: d.confidence,
                  updatedAtMs,
                },
              };
            }
          }

          try {
            localStorage.setItem(DOSE_HISTORY_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // Ignore storage write errors
          }
          return merged;
        });
      },
      (err) => {
        console.warn('Dose logs offline fallback:', err.message);
      }
    );

    return () => unsub();
  }, [session]);

  // Realtime sync of family account settings + incoming Caregiver->Patient alerts
  useEffect(() => {
    if (!session) return;
    const cleanPatientPhone = normalizePhone(session.account.userPhone);
    const qAccount = query(
      collection(db, 'family_accounts'),
      where('userPhone', '==', cleanPatientPhone)
    );

    const unsub = onSnapshot(
      qAccount,
      (snapshot) => {
        if (snapshot.empty) return;

        for (const docSnap of snapshot.docs) {
          const data = { id: docSnap.id, ...docSnap.data() } as FamilyAccount;

          if (
            session.role === 'patient' &&
            data.latestPatientAlert &&
            data.latestPatientAlert.id !== handledAlertIdRef.current &&
            Date.now() - data.latestPatientAlert.sentAtMs < 180000
          ) {
            handledAlertIdRef.current = data.latestPatientAlert.id;
            setPushBanner({
              title: data.latestPatientAlert.title,
              body: data.latestPatientAlert.body,
            });
            setAlarmSlot(data.latestPatientAlert.slot);
          }

          setSession((prev) => {
            if (!prev) return prev;
            const updatedAcc = { ...prev.account, ...data };
            const updatedSess = { ...prev, account: updatedAcc };
            localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updatedAcc));
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedSess));
            return updatedSess;
          });
        }
      },
      () => {}
    );

    return () => unsub();
  }, [session?.account.userPhone, session?.role]);

  useEffect(() => {
    if (!session || session.role !== 'caregiver') return;
    if (medications.length === 0) return;

    const sig = computeRegimenSignature(medications);
    if (session.account.safetyReport?.signature === sig) return;

    const timer = setTimeout(async () => {
      setSafetyLoading(true);
      setSafetyUnavailable(false);
      try {
        const res = await fetch('/api/check-safety', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            medications: medications.map((m) => ({
              drugName: m.drugName,
              dosageCount: m.dosageCount,
              slots: m.slots,
              afterFood: m.afterFood,
            })),
          }),
        });

        if (!res.ok) {
          setSafetyUnavailable(true);
          return;
        }

        const data = await res.json();
        const report: SafetyReport = {
          signature: sig,
          checkedAt: new Date().toISOString(),
          genericsByDrug: data.genericsByDrug || {},
          flags: data.flags || [],
        };

        const updatedAccount = { ...session.account, safetyReport: report };
        const updatedSession = { ...session, account: updatedAccount };
        setSession(updatedSession);
        setSavedAccount(updatedAccount);
        localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updatedAccount));
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedSession));

        if (session.account.id) {
          await setDoc(
            doc(db, 'family_accounts', session.account.id),
            { safetyReport: report },
            { merge: true }
          ).catch(() => {});
        }
      } catch {
        setSafetyUnavailable(true);
      } finally {
        setSafetyLoading(false);
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [session, medications]);

  const handleLanguageSwitch = (newLang: SupportedLang) => {
    setLang(newLang);
    setSelectedLang(newLang);
    if (session) {
      const updatedAccount = { ...session.account, language: newLang };
      const updatedSession = { ...session, account: updatedAccount };
      setSession(updatedSession);
      setSavedAccount(updatedAccount);
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updatedAccount));
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedSession));
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (
      !name.trim() ||
      !age.trim() ||
      !userPhone.trim() ||
      !patientPassword.trim() ||
      !caretakerPhone.trim() ||
      !caregiverPassword.trim()
    ) {
      setAuthError('Please complete all fields including both passwords.');
      return;
    }

    const detectedTz =
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE
        : DEFAULT_TIMEZONE;

    const cleanUserPhone = normalizePhone(userPhone);
    const cleanCarePhone = normalizePhone(caretakerPhone);
    const deterministicId = `family_${cleanUserPhone}_${cleanCarePhone}`;

    const newAccount: FamilyAccount = {
      id: deterministicId,
      patientName: name.trim(),
      age: age.trim(),
      userPhone: cleanUserPhone,
      patientPassword: patientPassword.trim(),
      caretakerPhone: cleanCarePhone,
      caregiverPassword: caregiverPassword.trim(),
      language: selectedLang,
      slotTimes: DEFAULT_SLOT_TIMES,
      graceMinutes: DEFAULT_GRACE_MINUTES,
      timezone: detectedTz,
    };

    setAuthLoading(true);
    try {
      await setDoc(
        doc(db, 'family_accounts', deterministicId),
        {
          ...newAccount,
          createdAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => null);

      for (const demo of DEMO_MEDS) {
        const { id: demoId, ...demoFields } = demo;
        await setDoc(
          doc(db, 'medications', `${deterministicId}_${demoId}`),
          {
            ...demoFields,
            familyId: deterministicId,
            patientName: newAccount.patientName,
            caretakerPhone: newAccount.caretakerPhone,
            createdAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => null);
      }

      const newSession: ActiveSession = { role: portalRole, account: newAccount };
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(newAccount));
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
      setSavedAccount(newAccount);
      setLang(selectedLang);
      setSlotTimesInput(DEFAULT_SLOT_TIMES);
      setGraceInput(DEFAULT_GRACE_MINUTES);
      setSession(newSession);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const cleanPhone = normalizePhone(loginPhone);
    const cleanPass = loginPassword.trim();

    if (!cleanPhone || !cleanPass) {
      setAuthError('Enter your phone number and password.');
      return;
    }

    setAuthLoading(true);
    try {
      const phoneField = portalRole === 'patient' ? 'userPhone' : 'caretakerPhone';
      const passField = portalRole === 'patient' ? 'patientPassword' : 'caregiverPassword';
      const q = query(
        collection(db, 'family_accounts'),
        where(phoneField, '==', cleanPhone),
        where(passField, '==', cleanPass)
      );
      const snap = await getDocs(q);

      if (!snap.empty) {
        const matchedDoc = snap.docs[0];
        const accountData = { id: matchedDoc.id, ...matchedDoc.data() } as FamilyAccount;
        const newSession: ActiveSession = { role: portalRole, account: accountData };
        localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(accountData));
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
        setSavedAccount(accountData);
        setLang(accountData.language || 'en-IN');
        setSlotTimesInput({ ...DEFAULT_SLOT_TIMES, ...(accountData.slotTimes || {}) });
        setGraceInput(accountData.graceMinutes ?? DEFAULT_GRACE_MINUTES);
        setSession(newSession);
        return;
      }

      if (savedAccount) {
        const expectedPhone =
          portalRole === 'patient'
            ? normalizePhone(savedAccount.userPhone)
            : normalizePhone(savedAccount.caretakerPhone);
        const expectedPass =
          portalRole === 'patient'
            ? savedAccount.patientPassword
            : savedAccount.caregiverPassword;

        if (cleanPhone === expectedPhone && cleanPass === expectedPass) {
          const newSession: ActiveSession = { role: portalRole, account: savedAccount };
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
          setLang(savedAccount.language || 'en-IN');
          setSlotTimesInput({ ...DEFAULT_SLOT_TIMES, ...(savedAccount.slotTimes || {}) });
          setGraceInput(savedAccount.graceMinutes ?? DEFAULT_GRACE_MINUTES);
          setSession(newSession);
          return;
        }
      }

      const roleLabel = portalRole === 'patient' ? 'Patient' : 'Caregiver';
      setAuthError(`Invalid ${roleLabel} phone number or password.`);
    } catch {
      setAuthError('Unable to verify credentials. Check your connection or details.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (session?.account) {
      await unregisterDeviceForPush(resolveFamilyId(session.account));
    }
    localStorage.removeItem(SESSION_STORAGE_KEY);
    if (savedAccount) {
      setAuthMode('signin');
      setLoginPhone(
        portalRole === 'patient' ? savedAccount.userPhone : savedAccount.caretakerPhone
      );
      setLoginPassword('');
    }
    setSession(null);
  };

  const handleEnablePush = async () => {
    if (!session) return;
    const res = await registerDeviceForPush({
      familyDocId: resolveFamilyId(session.account),
      role: session.role,
      language: lang,
    });
    setPushPerm(res.permission);
  };

  const handleSaveDoseTimes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSavingTimes(true);
    try {
      const updatedAccount: FamilyAccount = {
        ...session.account,
        slotTimes: slotTimesInput,
        graceMinutes: Math.max(1, Number(graceInput) || DEFAULT_GRACE_MINUTES),
      };
      const updatedSession = { ...session, account: updatedAccount };
      setSession(updatedSession);
      setSavedAccount(updatedAccount);
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updatedAccount));
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedSession));

      const familyDocId = resolveFamilyId(session.account);
      await setDoc(
        doc(db, 'family_accounts', familyDocId),
        {
          slotTimes: updatedAccount.slotTimes,
          graceMinutes: updatedAccount.graceMinutes,
        },
        { merge: true }
      ).catch(() => {});

      setTimesSavedBadge(true);
      setTimeout(() => setTimesSavedBadge(false), 2000);
    } finally {
      setSavingTimes(false);
    }
  };

  const handleSendAlertToPatient = async (slot: TimeSlot, drugName?: string, buttonKey?: string) => {
    if (!session) return;
    const key = buttonKey || `${slot}_${drugName || 'all'}`;
    setSendingAlertKey(key);
    setAlertFeedbackMsg(null);

    const familyId = resolveFamilyId(session.account);
    const effectiveSlots = session.account.slotTimes || DEFAULT_SLOT_TIMES;
    const timeLabel = getScheduledTimeLabel(slot, effectiveSlots);
    const title = 'PillLens · Caregiver Alert';
    const alertBody = drugName
      ? `${session.account.patientName}, please take ${drugName} (${slot} dose scheduled for ${timeLabel}).`
      : `${session.account.patientName}, it is time for your ${slot} medicines (${timeLabel}).`;

    try {
      await setDoc(
        doc(db, 'family_accounts', familyId),
        {
          userPhone: normalizePhone(session.account.userPhone),
          caretakerPhone: normalizePhone(session.account.caretakerPhone),
          patientName: session.account.patientName,
          latestPatientAlert: {
            id: `alert_${Date.now()}`,
            slot,
            drugName: drugName || '',
            title,
            body: alertBody,
            sentAtMs: Date.now(),
          },
        },
        { merge: true }
      ).catch(() => {});

      const res = await fetch('/api/notify-patient', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId,
          userPhone: normalizePhone(session.account.userPhone),
          slot,
          drugName,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAlertFeedbackMsg(
          `${t.alertSentSuccess}${drugName ? ` (${drugName})` : ''} · Push sent: ${data.sent ?? 0}`
        );
      } else {
        setAlertFeedbackMsg(`In-app alert sent (Push status: ${data.error || res.status})`);
      }
      setTimeout(() => setAlertFeedbackMsg(null), 4000);
    } catch (err: unknown) {
      setAlertFeedbackMsg(
        `Alert error: ${err instanceof Error ? err.message : 'Network error'}`
      );
    } finally {
      setSendingAlertKey(null);
    }
  };

  const getPeriodInstruction = useCallback(
    (med: MedicationItem, slot: TimeSlot) => {
      const slotPrefix =
        slot === 'morning'
          ? t.morningPrefix
          : slot === 'afternoon'
          ? t.afternoonPrefix
          : t.nightPrefix;
      const fallbackScripts = buildLocalizedScripts(
        med.dosageCount,
        med.colorCategory,
        med.shape,
        med.afterFood
      );
      const baseScript =
        med.audioScripts?.[lang] || fallbackScripts[lang] || med.audioScripts?.['en-IN'] || med.drugName;
      return `${slotPrefix} ${baseScript}`;
    },
    [lang, t.afternoonPrefix, t.morningPrefix, t.nightPrefix]
  );

  const speakPrompt = useCallback(
    (med: MedicationItem, slot: TimeSlot = activeSlot): boolean => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(getPeriodInstruction(med, slot));
        utterance.lang = lang;
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
        if (navigator.vibrate) navigator.vibrate(80);
        return true;
      } catch {
        return false;
      }
    },
    [activeSlot, getPeriodInstruction, lang]
  );

  const speakWarningText = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Fail safely
      }
    },
    [lang]
  );

  const slotMeds = medications.filter((m) => m.slots.includes(activeSlot));

  const speakAllForSlot = useCallback(
    (targetSlot: TimeSlot = activeSlot): boolean => {
      const medsToSpeak = medications.filter((m) => m.slots.includes(targetSlot));
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || medsToSpeak.length === 0)
        return false;
      try {
        window.speechSynthesis.cancel();
        const combined = medsToSpeak.map((m) => getPeriodInstruction(m, targetSlot)).join(' ');
        const utterance = new SpeechSynthesisUtterance(combined);
        utterance.lang = lang;
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        return false;
      }
    },
    [activeSlot, getPeriodInstruction, lang, medications]
  );

  const triggerCaregiverAlert = useCallback(
    (med: MedicationItem, slot: TimeSlot, eventType: 'missed' | 'mismatch', detectedName?: string) => {
      if (!session) return;
      fetch('/api/notify-caregiver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId: resolveFamilyId(session.account),
          medId: med.id,
          drugName: med.drugName,
          slot,
          eventType,
          detectedName,
        }),
      }).catch(() => {});
    },
    [session]
  );

  const recordDoseStatus = useCallback(
    (
      med: MedicationItem,
      slot: TimeSlot,
      status: DoseStatus,
      targetDate: string = selectedDateKey,
      options?: {
        verifiedBy?: VerificationMethod;
        confidence?: 'high' | 'medium' | 'low';
        bypassLock?: boolean;
      }
    ) => {
      const effectiveDate = targetDate || formatDateKey(new Date());
      const tz = session?.account.timezone || DEFAULT_TIMEZONE;
      const slots = session?.account.slotTimes || DEFAULT_SLOT_TIMES;

      if (!options?.bypassLock && isSlotStatusLocked(slot, effectiveDate, slots, tz)) {
        return;
      }

      const nowMs = Date.now();
      const entryKey = `${med.id}_${slot}`;
      const verifiedBy: VerificationMethod = options?.verifiedBy || 'manual';

      const record: DoseStatusRecord = {
        status,
        medId: med.id,
        medName: med.drugName,
        slot,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        verifiedBy,
        confidence: options?.confidence,
        updatedAtMs: nowMs,
      };

      setDoseHistory((prev) => {
        const updated: DoseHistoryByDate = {
          ...prev,
          [effectiveDate]: {
            ...(prev[effectiveDate] || {}),
            [entryKey]: record,
          },
        };
        try {
          localStorage.setItem(DOSE_HISTORY_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage error
        }
        return updated;
      });

      const familyId = session ? resolveFamilyId(session.account) : 'unscoped';
      const deterministicDocId = `${familyId}_${effectiveDate}_${med.id}_${slot}`;

      setDoc(
        doc(db, 'dose_logs', deterministicDocId),
        {
          familyId,
          medId: med.id,
          drugName: med.drugName,
          slot,
          dateStr: effectiveDate,
          status,
          verifiedBy,
          ...(options?.confidence ? { confidence: options.confidence } : {}),
          timestamp: nowMs,
          patientName: session?.account.patientName || 'Patient',
          caretakerPhone: session?.account.caretakerPhone || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch((err) => console.warn('Offline log sync queued:', err.message));

      if (status === 'missed') {
        triggerCaregiverAlert(med, slot, 'missed');
      }
    },
    [selectedDateKey, session, triggerCaregiverAlert]
  );

  useEffect(() => {
    if (!session) return;

    const runMinuteCheck = () => {
      setClockTick(Date.now());
      if (session.role !== 'patient') return;

      const tz = session.account.timezone || DEFAULT_TIMEZONE;
      const slots = session.account.slotTimes || DEFAULT_SLOT_TIMES;
      const zonedNow = getZonedNowParts(tz);
      const logsForToday = doseHistory[zonedNow.dateKey] || {};

      for (const slot of ['morning', 'afternoon', 'night'] as TimeSlot[]) {
        if (!isDoseDue(slot, slots, tz)) continue;
        const alarmKey = `${zonedNow.dateKey}_${slot}`;
        if (dismissedAlarmKeys[alarmKey]) continue;

        const dueUnrecorded = medications.filter(
          (m) => m.slots.includes(slot) && !logsForToday[`${m.id}_${slot}`]
        );
        if (dueUnrecorded.length > 0) {
          setAlarmSlot(slot);
          return;
        }
      }
    };

    runMinuteCheck();
    const timer = setInterval(runMinuteCheck, 30000);
    return () => clearInterval(timer);
  }, [session, medications, doseHistory, dismissedAlarmKeys]);

  const openVerifier = async (med: MedicationItem) => {
    const tz = session?.account.timezone || DEFAULT_TIMEZONE;
    const slots = session?.account.slotTimes || DEFAULT_SLOT_TIMES;
    if (isSlotStatusLocked(activeSlot, selectedDateKey, slots, tz)) return;

    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    setVerifyingMed(med);
    setVerifyMode(online ? 'strip' : 'color');
    setVerifyStatus('scanning');
    setVerifyFeedback(null);
    setStripFailures(0);
    setOfflineColorFallback(!online);
    setCameraError(null);
    speakPrompt(med, activeSlot);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError(t.cameraErrorMsg);
    }
  };

  const closeVerifier = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setVerifyingMed(null);
    setCameraError(null);
    setVerifyFeedback(null);
  }, []);

  useEffect(() => {
    if (!verifyingMed || verifyMode !== 'color') return;
    const interval = setInterval(() => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      const { matched } = verifyPillFrame(videoRef.current, verifyingMed.colorCategory);
      if (matched) {
        setVerifyStatus('matched');
        if (navigator.vibrate) navigator.vibrate([120, 60, 200]);
        recordDoseStatus(verifyingMed, activeSlot, 'taken', selectedDateKey, {
          verifiedBy: offlineColorFallback ? 'color-offline' : 'color',
        });
        clearInterval(interval);
        setTimeout(() => closeVerifier(), 1300);
      }
    }, 450);

    return () => clearInterval(interval);
  }, [
    verifyingMed,
    verifyMode,
    activeSlot,
    selectedDateKey,
    offlineColorFallback,
    recordDoseStatus,
    closeVerifier,
  ]);

  const handleCheckStrip = async () => {
    if (!verifyingMed || !videoRef.current || verifyStatus === 'checking_strip') return;
    setVerifyStatus('checking_strip');
    setVerifyFeedback(null);

    const otherNames = medications
      .filter((m) => m.id !== verifyingMed.id)
      .map((m) => m.drugName);

    const outcome = await captureAndVerifyStrip({
      video: videoRef.current,
      expectedMedicine: verifyingMed.drugName,
      otherMedicines: otherNames,
    });

    if (!outcome.ok) {
      if (outcome.offlineOrTimeout) {
        setOfflineColorFallback(true);
        setVerifyMode('color');
        setVerifyStatus('scanning');
        setVerifyFeedback(t.offlineColorBadge);
        return;
      }
      const nextFails = stripFailures + 1;
      setStripFailures(nextFails);
      setVerifyStatus('unreadable');
      setVerifyFeedback(t.stripUnreadableRetry);
      return;
    }

    const { verdict, confidence, readText } = outcome.result;

    if (verdict === 'match' && (confidence === 'high' || confidence === 'medium')) {
      setVerifyStatus('matched');
      setVerifyFeedback(readText ? `${t.stripMatched} (${readText})` : t.stripMatched);
      if (navigator.vibrate) navigator.vibrate([120, 60, 200]);
      recordDoseStatus(verifyingMed, activeSlot, 'taken', selectedDateKey, {
        verifiedBy: 'strip',
        confidence,
      });
      setTimeout(() => closeVerifier(), 1300);
      return;
    }

    if (verdict === 'mismatch') {
      setVerifyStatus('mismatch');
      setVerifyFeedback(
        readText ? `${t.stripMismatchWarning} (${readText})` : t.stripMismatchWarning
      );
      if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
      speakWarningText(t.stripMismatchWarning);
      triggerCaregiverAlert(verifyingMed, activeSlot, 'mismatch', readText || undefined);
      return;
    }

    const nextFails = stripFailures + 1;
    setStripFailures(nextFails);
    setVerifyStatus('unreadable');
    setVerifyFeedback(t.stripUnreadableRetry);
  };

  const persistUnstoredStarterMeds = async (familyId: string) => {
    const unstoredDemos = medications.filter((m) => m.id.startsWith('demo-'));
    for (const demo of unstoredDemos) {
      const { id: demoId, ...demoFields } = demo;
      await setDoc(
        doc(db, 'medications', `${familyId}_${demoId}`),
        {
          ...demoFields,
          familyId,
          patientName: session?.account.patientName || 'Patient',
          caretakerPhone: session?.account.caretakerPhone || '',
          createdAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
  };

  const handleRxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    setUploading(true);
    setScanError(null);

    try {
      const formData = new FormData();
      formData.append('image', file);

      const res = await fetch('/api/parse-rx', { method: 'POST', body: formData });
      const rawBody = await res.text();
      if (!rawBody) throw new Error('Server returned an empty response.');

      const data = JSON.parse(rawBody);
      if (!res.ok) throw new Error(data.error || 'Failed to scan prescription');

      const familyId = resolveFamilyId(session.account);
      await persistUnstoredStarterMeds(familyId);

      for (const med of data.medications || []) {
        await addDoc(collection(db, 'medications'), {
          ...med,
          familyId,
          patientName: session.account.patientName || 'Patient',
          caretakerPhone: session.account.caretakerPhone || '',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setManualError(null);

    if (!manualName.trim()) {
      setManualError('Enter a medicine name.');
      return;
    }
    if (manualSlots.length === 0) {
      setManualError('Select at least one time period.');
      return;
    }

    const familyId = resolveFamilyId(session.account);
    const colorObj = PILL_COLORS.find((c) => c.category === manualColor) || PILL_COLORS[1];
    const perDoseCount = Math.max(1, Number(manualCount) || 1);
    const newMedData = {
      familyId,
      drugName: manualName.trim(),
      dosageCount: perDoseCount,
      slots: manualSlots,
      afterFood: manualAfterFood,
      colorHex: colorObj.hex,
      colorCategory: colorObj.category,
      shape: manualShape,
      audioScripts: buildLocalizedScripts(
        perDoseCount,
        colorObj.category,
        manualShape,
        manualAfterFood
      ),
    };

    setAddingManual(true);
    try {
      await persistUnstoredStarterMeds(familyId);

      await addDoc(collection(db, 'medications'), {
        ...newMedData,
        patientName: session.account.patientName || 'Patient',
        caretakerPhone: session.account.caretakerPhone || '',
        createdAt: serverTimestamp(),
      });
      setManualName('');
      setManualCount(1);
      setManualSlots(['morning']);
    } catch {
      setMedications((prev) => [{ id: `local-${Date.now()}`, ...newMedData }, ...prev]);
      setManualName('');
    } finally {
      setAddingManual(false);
    }
  };

  const handleDeleteMed = async (medId: string) => {
    setMedications((prev) => prev.filter((m) => m.id !== medId));

    // Remove deleted medicine from local doseHistory so missed alerts clear immediately
    setDoseHistory((prev) => {
      const cleaned: DoseHistoryByDate = {};
      for (const [dateStr, entries] of Object.entries(prev)) {
        const filteredEntries: Record<string, DoseStatusRecord> = {};
        for (const [entryKey, rec] of Object.entries(entries)) {
          if (rec.medId !== medId) {
            filteredEntries[entryKey] = rec;
          }
        }
        cleaned[dateStr] = filteredEntries;
      }
      try {
        localStorage.setItem(DOSE_HISTORY_STORAGE_KEY, JSON.stringify(cleaned));
      } catch {
        // Ignore storage errors
      }
      return cleaned;
    });

    if (!medId.startsWith('demo-') && !medId.startsWith('local-')) {
      try {
        await deleteDoc(doc(db, 'medications', medId));
      } catch (err) {
        console.warn('Could not delete from Firestore:', err);
      }
    }

    // Remove Firestore dose_logs for this medicine so snapshots do not restore stale alerts
    if (session) {
      const familyId = resolveFamilyId(session.account);
      for (const slot of ['morning', 'afternoon', 'night'] as TimeSlot[]) {
        const logDocId = `${familyId}_${todayKey}_${medId}_${slot}`;
        await deleteDoc(doc(db, 'dose_logs', logDocId)).catch(() => {});
      }
    }
  };

  const toggleManualSlot = (slot: TimeSlot) => {
    setManualSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const selectedDayLogs = doseHistory[selectedDateKey] || {};
  const todayLogs = doseHistory[todayKey] || {};

  const activeMedIds = new Set(medications.map((m) => m.id));

  const missedTodayList = Object.entries(todayLogs)
    .filter(([, record]) => {
      if (record.status !== 'missed') return false;
      const med = medications.find((m) => m.id === record.medId);
      return Boolean(med && activeMedIds.has(med.id) && med.slots.includes(record.slot));
    })
    .map(([key, record]) => ({ key, ...record }));

  const selectedDateSchedule = medications.flatMap((med) =>
    med.slots.map((slot) => {
      const rec = selectedDayLogs[`${med.id}_${slot}`];
      return {
        key: `${med.id}_${slot}`,
        med,
        slot,
        status: rec?.status || 'pending',
        timestamp: rec?.timestamp || null,
      };
    })
  );

  const takenCountForSelectedDate = selectedDateSchedule.filter((d) => d.status === 'taken').length;
  const totalScheduledForSelectedDate = selectedDateSchedule.length;

  const getSlotLabel = (slot: TimeSlot) =>
    slot === 'morning' ? t.morning : slot === 'afternoon' ? t.afternoon : t.night;

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstDayWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthTitle = calendarMonth.toLocaleDateString(lang, {
    month: 'long',
    year: 'numeric',
  });

  const renderPillGraphic = (med: MedicationItem) => {
    if (med.shape === 'capsule') {
      return (
        <div
          className="flex h-10 w-22 overflow-hidden rounded-full border-2 border-neutral-900"
          style={{ backgroundColor: med.colorHex }}
        >
          <div className="h-full w-1/2 border-r-2 border-neutral-900 bg-white/50" />
        </div>
      );
    }
    if (med.shape === 'oval') {
      return (
        <div
          className="h-11 w-22 rounded-full border-2 border-neutral-900"
          style={{ backgroundColor: med.colorHex }}
        />
      );
    }
    return (
      <div
        className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-neutral-900"
        style={{ backgroundColor: med.colorHex }}
      >
        <div className="h-0.5 w-9 bg-neutral-900/30" />
      </div>
    );
  };

  const renderAdherenceCalendar = () => (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5 shadow-[4px_4px_0px_0px_#111827]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-black text-neutral-950">{t.calendarTitle}</h2>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
              aria-label="Previous Month"
              className="rounded-lg border border-neutral-300 p-1.5 hover:border-neutral-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[120px] text-center text-xs font-black text-neutral-900">
              {monthTitle}
            </span>
            <button
              onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
              aria-label="Next Month"
              className="rounded-lg border border-neutral-300 p-1.5 hover:border-neutral-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-black text-neutral-500">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDayWeekday }).map((_, idx) => (
            <div key={`empty-${idx}`} />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const cellKey = formatDateKey(new Date(year, month, dayNum));
            const isSelected = cellKey === selectedDateKey;
            const isToday = cellKey === todayKey;

            const dayRecords = Object.values(doseHistory[cellKey] || {}).filter((r) =>
              activeMedIds.has(r.medId)
            );
            const hasMissed = dayRecords.some((r) => r.status === 'missed');
            const hasTaken = dayRecords.some((r) => r.status === 'taken');

            return (
              <button
                key={cellKey}
                onClick={() => setSelectedDateKey(cellKey)}
                className={`relative flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-black transition ${
                  isSelected
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : isToday
                    ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                    : 'border-neutral-200 bg-[#FAF9F6] text-neutral-800 hover:border-neutral-900'
                }`}
              >
                <span>{dayNum}</span>
                {(hasMissed || hasTaken) && (
                  <span
                    className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                      hasMissed ? 'bg-[#DC2626]' : 'bg-[#059669]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-neutral-200 pt-3 text-[11px] font-bold text-neutral-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> {t.takenBadge}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> {t.missedBadge}
          </span>
          <span>
            {t.todayProgress}: {takenCountForSelectedDate}/{totalScheduledForSelectedDate}
          </span>
        </div>
      </div>

      {/* Selected Date Breakdown */}
      <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-black text-neutral-950">
            {t.selectedDateLog} {selectedDateKey}
          </h3>
          <span className="rounded-lg bg-neutral-100 px-2.5 py-1 text-xs font-black text-neutral-900">
            {takenCountForSelectedDate} / {totalScheduledForSelectedDate}
          </span>
        </div>

        <div className="space-y-2.5">
          {selectedDateSchedule.map((item) => (
            <div
              key={item.key}
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                item.status === 'taken'
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : item.status === 'missed'
                  ? 'border-red-200 bg-red-50/70'
                  : 'border-neutral-200 bg-[#FAF9F6]'
              }`}
            >
              <div>
                <p className="text-xs font-black text-neutral-950">{item.med.drugName}</p>
                <p className="text-[11px] font-semibold text-neutral-600">
                  {getSlotLabel(item.slot)} · {item.med.dosageCount}
                </p>
              </div>

              <span
                className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
                  item.status === 'taken'
                    ? 'bg-[#059669] text-white'
                    : item.status === 'missed'
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-neutral-200 text-neutral-700'
                }`}
              >
                {item.status === 'taken'
                  ? t.takenBadge
                  : item.status === 'missed'
                  ? t.missedBadge
                  : t.pendingBadge}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  if (!hydrated) {
    return <main className="min-h-screen w-full bg-[#FAF9F6]" />;
  }

  /* ==================== SEPARATE PORTAL LOGIN / REGISTRATION SCREEN ==================== */
  if (!session) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#FAF9F6] px-4 py-10 text-neutral-900">
        <div className="w-full max-w-2xl rounded-3xl border-2 border-neutral-900 bg-white p-7 shadow-[6px_6px_0px_0px_#111827] sm:p-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-white">
              <Lock className="h-3.5 w-3.5 text-amber-400" /> PillLens
            </span>

            <div className="flex items-center gap-2 rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-3 py-1.5">
              <Languages className="h-4 w-4 text-[#EA580C]" />
              <select
                aria-label={t.selectLanguage}
                value={selectedLang}
                onChange={(e) => handleLanguageSwitch(e.target.value as SupportedLang)}
                className="bg-transparent text-xs font-black text-neutral-950 outline-none"
              >
                {LANGUAGE_OPTIONS.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.native} ({item.sub})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <h1 className="text-3xl font-black tracking-tight text-neutral-950">{t.portalTitle}</h1>
          <p className="mt-1 text-sm text-neutral-600">{t.portalSubtitle}</p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSelectPortalRole('patient')}
              className={`flex items-center justify-center gap-2.5 rounded-2xl border-2 py-4 text-sm font-black transition ${
                portalRole === 'patient'
                  ? 'border-neutral-900 bg-neutral-900 text-white shadow-[3px_3px_0px_0px_#EA580C]'
                  : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700 hover:border-neutral-900'
              }`}
            >
              <UserCheck className="h-5 w-5" />
              <span>{t.patientPortal}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectPortalRole('caregiver')}
              className={`flex items-center justify-center gap-2.5 rounded-2xl border-2 py-4 text-sm font-black transition ${
                portalRole === 'caregiver'
                  ? 'border-neutral-900 bg-[#EA580C] text-white shadow-[3px_3px_0px_0px_#111827]'
                  : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700 hover:border-neutral-900'
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
              <span>{t.caregiverPortal}</span>
            </button>
          </div>

          <div className="mt-5 flex border-b-2 border-neutral-200">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setAuthError(null);
              }}
              className={`px-5 py-2.5 text-sm font-black transition ${
                authMode === 'signin'
                  ? 'border-b-2 border-neutral-900 text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              {t.signInTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`px-5 py-2.5 text-sm font-black transition ${
                authMode === 'register'
                  ? 'border-b-2 border-neutral-900 text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              {t.registerTab}
            </button>
          </div>

          {authMode === 'signin' ? (
            <form onSubmit={handleSignInSubmit} className="mt-6 space-y-5">
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                  <Phone className="h-3.5 w-3.5 text-[#EA580C]" />
                  {portalRole === 'patient' ? t.patientNumber : t.caretakerNumber}
                </label>
                <input
                  type="tel"
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-3 text-sm font-medium text-neutral-950 outline-none focus:border-neutral-900 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                  <KeyRound className="h-3.5 w-3.5 text-neutral-900" />
                  {portalRole === 'patient' ? t.patientPasswordLabel : t.caregiverPasswordLabel}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-3 pr-12 text-sm font-medium text-neutral-950 outline-none focus:border-neutral-900 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-900"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <p className="rounded-xl border-2 border-red-600 bg-red-50 p-3 text-xs font-bold text-red-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 py-4 text-base font-black text-white transition active:translate-y-0.5 disabled:opacity-60 ${
                  portalRole === 'patient'
                    ? 'bg-neutral-900 hover:bg-neutral-800'
                    : 'bg-[#EA580C] hover:bg-[#C2410C]'
                }`}
              >
                {authLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    {t.signInBtn} <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <User className="h-3.5 w-3.5 text-[#EA580C]" /> {t.patientName}
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Lakshmi Devi"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <CalendarIcon className="h-3.5 w-3.5 text-[#EA580C]" /> {t.age}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="68"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <Phone className="h-3.5 w-3.5 text-[#059669]" /> {t.patientNumber}
                  </label>
                  <input
                    type="tel"
                    value={userPhone}
                    onChange={(e) => setUserPhone(e.target.value)}
                    placeholder="+91 91234 56789"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <KeyRound className="h-3.5 w-3.5 text-[#059669]" /> {t.patientPasswordLabel}
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={patientPassword}
                    onChange={(e) => setPatientPassword(e.target.value)}
                    placeholder="Set patient password"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <HeartHandshake className="h-3.5 w-3.5 text-[#EA580C]" /> {t.caretakerNumber}
                  </label>
                  <input
                    type="tel"
                    value={caretakerPhone}
                    onChange={(e) => setCaretakerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <KeyRound className="h-3.5 w-3.5 text-[#EA580C]" />{' '}
                    {t.caregiverPasswordLabel}
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={caregiverPassword}
                    onChange={(e) => setCaregiverPassword(e.target.value)}
                    placeholder="Set caregiver password"
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                  <Languages className="h-3.5 w-3.5 text-neutral-900" /> {t.selectLanguage}
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {LANGUAGE_OPTIONS.map((item) => {
                    const active = selectedLang === item.code;
                    return (
                      <button
                        type="button"
                        key={item.code}
                        onClick={() => handleLanguageSwitch(item.code)}
                        className={`flex flex-col items-center justify-center rounded-xl border-2 py-2 transition ${
                          active
                            ? 'border-neutral-900 bg-neutral-900 text-white'
                            : 'border-neutral-300 bg-[#FAF9F6] text-neutral-800 hover:border-neutral-900'
                        }`}
                      >
                        <span className="text-xs font-black">{item.native}</span>
                        <span
                          className={`text-[10px] font-semibold ${
                            active ? 'text-neutral-300' : 'text-neutral-500'
                          }`}
                        >
                          {item.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {authError && (
                <p className="rounded-xl border-2 border-red-600 bg-red-50 p-3 text-xs font-bold text-red-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-[#EA580C] py-4 text-base font-black text-white transition hover:bg-[#C2410C] active:translate-y-0.5 disabled:opacity-60"
              >
                {authLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    {t.createAccountBtn} <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  /* ==================== AUTHENTICATED PORTAL WORKSPACE ==================== */
  const { role, account } = session;
  const effectiveSlotTimes = account.slotTimes || DEFAULT_SLOT_TIMES;
  const effectiveTimezone = account.timezone || DEFAULT_TIMEZONE;
  const effectiveGrace =
    graceOverride !== null ? graceOverride : account.graceMinutes ?? DEFAULT_GRACE_MINUTES;
  const genericsMap = account.safetyReport?.genericsByDrug || {};
  const isActiveSlotLocked = isSlotStatusLocked(
    activeSlot,
    selectedDateKey,
    effectiveSlotTimes,
    effectiveTimezone
  );

  const alertSlotMeds = medications.filter((m) => m.slots.includes(alertTargetSlot));

  return (
    <main className="flex min-h-screen w-full flex-col bg-[#FAF9F6] text-neutral-900 selection:bg-[#EA580C] selection:text-white">
      {/* Foreground Push Notification Banner */}
      {pushBanner && (
        <div className="w-full border-b-2 border-neutral-900 bg-amber-400 px-4 py-2.5 text-neutral-950 sm:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
              <Bell className="h-4 w-4 shrink-0" />
              <span>
                {pushBanner.title}: {pushBanner.body}
              </span>
            </div>
            <button
              onClick={() => setPushBanner(null)}
              className="rounded-lg bg-neutral-900 px-2.5 py-1 text-xs font-black text-white"
            >
              {t.dismiss}
            </button>
          </div>
        </div>
      )}

      {/* FULL-WIDTH TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-30 w-full border-b-2 border-neutral-900 bg-white px-4 py-3.5 sm:px-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`flex items-center gap-2 rounded-xl border-2 border-neutral-900 px-4 py-2 text-sm font-black text-white ${
                role === 'patient' ? 'bg-neutral-900' : 'bg-[#EA580C]'
              }`}
            >
              {role === 'patient' ? (
                <>
                  <UserCheck className="h-4 w-4" />
                  <span>{t.patientPortal}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>{t.caregiverPortal}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-neutral-300 bg-[#FAF9F6] px-4 py-2 text-sm font-bold text-neutral-900">
              <span>{account.patientName}</span>
              <span className="text-neutral-400">·</span>
              <span>{account.age} yrs</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleEnablePush}
              disabled={pushPerm === 'unsupported'}
              className={`flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-black transition ${
                pushPerm === 'granted'
                  ? 'border-[#059669] bg-emerald-50 text-[#059669]'
                  : pushPerm === 'denied'
                  ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                  : 'border-neutral-900 bg-amber-400 text-neutral-950 hover:bg-amber-300'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>{role === 'patient' ? t.turnOnReminders : t.turnOnAlerts}</span>
              <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] text-white">
                {pushPerm === 'granted'
                  ? t.pushOn
                  : pushPerm === 'denied'
                  ? t.pushBlocked
                  : t.pushOff}
              </span>
            </button>

            <a
              href={`tel:${account.caretakerPhone}`}
              className="flex items-center gap-2 rounded-xl border-2 border-neutral-900 bg-emerald-50 px-3.5 py-2 text-xs font-black text-[#059669] transition hover:bg-[#059669] hover:text-white"
            >
              <PhoneCall className="h-4 w-4" />
              <span>{t.callCaretaker}</span>
            </a>

            {/* Regional Language Dropdown (10 Indian Languages) */}
            <div className="flex items-center gap-2 rounded-xl border-2 border-neutral-900 bg-neutral-100 px-3 py-1.5">
              <Languages className="h-4 w-4 text-[#EA580C]" />
              <select
                aria-label={t.selectLanguage}
                value={lang}
                onChange={(e) => handleLanguageSwitch(e.target.value as SupportedLang)}
                className="bg-transparent text-sm font-black text-neutral-950 outline-none"
              >
                {LANGUAGE_OPTIONS.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.native} ({item.sub})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-300 px-3.5 py-2 text-xs font-black text-neutral-700 transition hover:border-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.logoutBtn}</span>
            </button>
          </div>
        </div>
      </header>

      {/* PORTAL BODY */}
      <div className="w-full flex-1 px-4 py-6 sm:px-8">
        {role === 'patient' ? (
          /* ==================== PATIENT PORTAL ==================== */
          <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Rail (3 cols): Morning / Afternoon / Night + Missed Today + Patient Card */}
            <aside className="flex flex-col gap-5 lg:col-span-3">
              <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-1">
                {[
                  {
                    id: 'morning' as TimeSlot,
                    label: t.morning,
                    timeStr: getScheduledTimeLabel('morning', effectiveSlotTimes),
                    Icon: Sunrise,
                    activeStyle: 'bg-amber-400 text-neutral-950 border-neutral-900',
                  },
                  {
                    id: 'afternoon' as TimeSlot,
                    label: t.afternoon,
                    timeStr: getScheduledTimeLabel('afternoon', effectiveSlotTimes),
                    Icon: Sun,
                    activeStyle: 'bg-[#EA580C] text-white border-neutral-900',
                  },
                  {
                    id: 'night' as TimeSlot,
                    label: t.night,
                    timeStr: getScheduledTimeLabel('night', effectiveSlotTimes),
                    Icon: Moon,
                    activeStyle: 'bg-neutral-900 text-white border-neutral-900',
                  },
                ].map(({ id, label, timeStr, Icon, activeStyle }) => {
                  const isSelected = activeSlot === id;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setActiveSlot(id);
                        if (navigator.vibrate) navigator.vibrate(40);
                      }}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 py-5 transition lg:flex-row lg:justify-between lg:px-5 lg:py-5 ${
                        isSelected
                          ? `${activeStyle} shadow-[4px_4px_0px_0px_#111827]`
                          : 'border-neutral-300 bg-white text-neutral-600 hover:border-neutral-900 hover:text-neutral-950'
                      }`}
                    >
                      <div className="flex flex-col items-center gap-2 lg:flex-row lg:gap-3.5">
                        <Icon className="h-7 w-7 shrink-0" />
                        <span className="text-base font-black lg:text-lg">{label}</span>
                      </div>
                      <span className="text-xs font-bold opacity-80">{timeStr}</span>
                    </button>
                  );
                })}
              </div>

              {/* Missed Medicines Today Log */}
              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-neutral-900">
                    <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
                    {t.missedLogTitle}
                  </h2>
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-black text-[#DC2626]">
                    {missedTodayList.length}
                  </span>
                </div>

                {missedTodayList.length === 0 ? (
                  <p className="text-xs font-medium text-neutral-500">{t.noMissedToday}</p>
                ) : (
                  <div className="space-y-2">
                    {missedTodayList.map((item) => (
                      <div
                        key={item.key}
                        className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5"
                      >
                        <p className="text-sm font-black text-neutral-900">{item.medName}</p>
                        <p className="text-xs font-semibold text-[#DC2626]">
                          {getSlotLabel(item.slot)} · {t.missedBadge} ({item.timestamp})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Patient & Emergency Contact Card */}
              <div className="rounded-2xl border-2 border-neutral-300 bg-white p-4 text-xs">
                <p className="font-black uppercase tracking-wider text-neutral-500">
                  {t.patientDetailsTitle}
                </p>
                <p className="mt-2 font-bold text-neutral-900">
                  {account.patientName} ({account.age})
                </p>
                <p className="mt-1 text-neutral-600">
                  {t.patientNumber}: <strong className="text-neutral-900">{account.userPhone}</strong>
                </p>
                <p className="mt-0.5 text-neutral-600">
                  {t.caretakerNumber}:{' '}
                  <strong className="text-[#EA580C]">{account.caretakerPhone}</strong>
                </p>
              </div>
            </aside>

            {/* Center Feed (5 cols): Active Period Medicine Cards */}
            <section className="flex flex-col gap-5 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-neutral-900 bg-white px-5 py-3.5">
                <div>
                  <h2 className="text-lg font-black text-neutral-950">
                    {getSlotLabel(activeSlot)} ({slotMeds.length})
                  </h2>
                  {isActiveSlotLocked && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-black text-neutral-500">
                      <Lock className="h-3 w-3" /> {t.lockedWindowBadge}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => speakAllForSlot(activeSlot)}
                  className="flex items-center gap-2 rounded-xl border-2 border-neutral-900 bg-amber-400 px-3.5 py-2 text-xs font-black text-neutral-950 transition hover:bg-amber-300"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{t.readAllSlot}</span>
                </button>
              </div>

              {slotMeds.map((med) => {
                const record = selectedDayLogs[`${med.id}_${activeSlot}`];
                const isTaken = record?.status === 'taken';
                const isMissed = record?.status === 'missed';

                return (
                  <div
                    key={med.id}
                    className={`flex flex-col justify-between rounded-2xl border-2 p-5 transition ${
                      isTaken
                        ? 'border-[#059669] bg-emerald-50/70'
                        : isMissed
                        ? 'border-[#DC2626] bg-red-50/70'
                        : 'border-neutral-900 bg-white shadow-[4px_4px_0px_0px_#111827]'
                    }`}
                  >
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <span className="text-base font-black text-neutral-950">{med.drugName}</span>
                      <div className="flex items-center gap-1.5">
                        {isActiveSlotLocked && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-neutral-100 px-2 py-1 text-[11px] font-black text-neutral-600">
                            <Lock className="h-3 w-3" /> {t.lockedWindowBadge}
                          </span>
                        )}
                        {(isTaken || isMissed) && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black uppercase text-white ${
                              isTaken ? 'bg-[#059669]' : 'bg-[#DC2626]'
                            }`}
                          >
                            {isTaken ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <X className="h-3.5 w-3.5" />
                            )}
                            {isTaken ? t.takenBadge : t.missedBadge}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-18 w-24 items-center justify-center rounded-xl border border-neutral-200 bg-[#FAF9F6] p-2">
                          {renderPillGraphic(med)}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {Array.from({ length: med.dosageCount }).map((_, idx) => (
                            <span
                              key={idx}
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-900 text-sm font-black text-white"
                            >
                              {idx + 1}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                        <Utensils className="h-4 w-4 text-amber-700" />
                        <span className="text-center text-xs font-bold">
                          {med.afterFood ? t.afterFood : t.beforeFood}
                        </span>
                      </div>
                    </div>

                    <p className="mb-4 rounded-xl bg-neutral-100 px-3.5 py-2.5 text-sm font-bold text-neutral-900">
                      {getPeriodInstruction(med, activeSlot)}
                    </p>

                    <div className="mb-2.5 grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => speakPrompt(med, activeSlot)}
                        className="flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-amber-400 text-sm font-black text-neutral-950 transition hover:bg-amber-300"
                      >
                        <Volume2 className="h-4 w-4" />
                        <span>{t.listen}</span>
                      </button>

                      <button
                        onClick={() => openVerifier(med)}
                        disabled={isActiveSlotLocked}
                        className="flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-[#EA580C] text-sm font-black text-white transition hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:border-neutral-300 disabled:bg-neutral-200 disabled:text-neutral-500"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{t.verifyPill}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        disabled={isActiveSlotLocked}
                        onClick={() =>
                          recordDoseStatus(med, activeSlot, 'taken', selectedDateKey, {
                            verifiedBy: 'manual',
                          })
                        }
                        className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          isTaken
                            ? 'border-[#059669] bg-[#059669] text-white'
                            : 'border-neutral-300 bg-white text-neutral-800 hover:border-[#059669] hover:text-[#059669]'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t.markTaken}</span>
                      </button>

                      <button
                        disabled={isActiveSlotLocked}
                        onClick={() =>
                          recordDoseStatus(med, activeSlot, 'missed', selectedDateKey, {
                            verifiedBy: 'manual',
                          })
                        }
                        className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          isMissed
                            ? 'border-[#DC2626] bg-[#DC2626] text-white'
                            : 'border-neutral-300 bg-white text-neutral-800 hover:border-[#DC2626] hover:text-[#DC2626]'
                        }`}
                      >
                        <XCircle className="h-4 w-4" />
                        <span>{t.markMissed}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Right Rail (4 cols): Adherence Calendar */}
            <aside className="lg:col-span-4">{renderAdherenceCalendar()}</aside>
          </div>
        ) : (
          /* ==================== CAREGIVER PORTAL ==================== */
          <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column (4 cols): Upload Prescription Picture + Manual Add + Dose Times */}
            <div className="flex flex-col gap-6 lg:col-span-4">
              {/* 1. Add Prescription Through Picture */}
              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-6 shadow-[4px_4px_0px_0px_#111827]">
                <span className="inline-block rounded-md bg-[#EA580C] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-white">
                  AI Vision OCR
                </span>
                <h2 className="mt-2 text-lg font-black text-neutral-950">{t.scanTitle}</h2>
                <label className="mt-3 flex h-36 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-neutral-400 bg-[#FAF9F6] p-4 text-center transition hover:border-neutral-900">
                  {uploading ? (
                    <Loader2 className="h-9 w-9 animate-spin text-[#EA580C]" />
                  ) : (
                    <>
                      <Upload className="mb-2 h-7 w-7 text-[#EA580C]" />
                      <span className="text-sm font-black text-neutral-900">{t.uploadTap}</span>
                      <span className="mt-1 text-xs text-neutral-500">{t.uploadSub}</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleRxUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>

                {scanError && (
                  <p className="mt-3 rounded-xl border border-red-300 bg-red-50 p-2.5 text-xs font-bold text-red-700">
                    {scanError}
                  </p>
                )}
              </div>

              {/* 2. Add Medicine Manually */}
              <form
                onSubmit={handleManualAdd}
                className="rounded-2xl border-2 border-neutral-900 bg-white p-6"
              >
                <h2 className="text-lg font-black text-neutral-950">{t.manualAddTitle}</h2>

                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="mb-1 block text-xs font-bold text-neutral-700">
                        {t.medNameLabel}
                      </label>
                      <input
                        type="text"
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="e.g., Metformin 500mg"
                        className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-neutral-700">
                        {t.pillsPerDoseLabel}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={manualCount}
                        onChange={(e) => setManualCount(Number(e.target.value))}
                        className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-sm font-bold outline-none focus:border-neutral-900 focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-neutral-700">
                      {t.scheduleSlotsLabel}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'morning' as TimeSlot, label: t.morning },
                          { id: 'afternoon' as TimeSlot, label: t.afternoon },
                          { id: 'night' as TimeSlot, label: t.night },
                        ] as const
                      ).map((slotItem) => {
                        const checked = manualSlots.includes(slotItem.id);
                        return (
                          <button
                            type="button"
                            key={slotItem.id}
                            onClick={() => toggleManualSlot(slotItem.id)}
                            className={`rounded-xl border-2 py-2 text-xs font-black transition ${
                              checked
                                ? 'border-neutral-900 bg-neutral-900 text-white'
                                : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700'
                            }`}
                          >
                            {slotItem.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-neutral-700">
                      {t.mealTimingLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setManualAfterFood(true)}
                        className={`rounded-xl border-2 py-2 text-xs font-black ${
                          manualAfterFood
                            ? 'border-neutral-900 bg-amber-400 text-neutral-950'
                            : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700'
                        }`}
                      >
                        {t.afterFood}
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualAfterFood(false)}
                        className={`rounded-xl border-2 py-2 text-xs font-black ${
                          !manualAfterFood
                            ? 'border-neutral-900 bg-amber-400 text-neutral-950'
                            : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700'
                        }`}
                      >
                        {t.beforeFood}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-neutral-700">
                      {t.pillAppearanceLabel}
                    </label>
                    <div className="mb-2.5 grid grid-cols-3 gap-2">
                      {(['round', 'oval', 'capsule'] as PillShape[]).map((sh) => (
                        <button
                          type="button"
                          key={sh}
                          onClick={() => setManualShape(sh)}
                          className={`rounded-xl border-2 py-1.5 text-xs font-bold capitalize ${
                            manualShape === sh
                              ? 'border-neutral-900 bg-neutral-900 text-white'
                              : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700'
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {PILL_COLORS.map((c) => (
                        <button
                          type="button"
                          key={c.category}
                          onClick={() => setManualColor(c.category)}
                          aria-label={c.label}
                          className={`h-8 w-8 rounded-full border-2 transition ${
                            manualColor === c.category
                              ? 'scale-110 border-neutral-950 ring-2 ring-[#EA580C]'
                              : 'border-neutral-400'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {manualError && (
                    <p className="rounded-lg bg-red-50 p-2 text-xs font-bold text-red-700">
                      {manualError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={addingManual}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-[#059669] py-3 text-sm font-black text-white transition hover:bg-[#047857] disabled:opacity-60"
                  >
                    {addingManual ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Plus className="h-4 w-4" /> {t.addMedBtn}
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* 3. Dose Times Card */}
              <form
                onSubmit={handleSaveDoseTimes}
                className="rounded-2xl border-2 border-neutral-900 bg-white p-6"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-black text-neutral-950">
                    <Clock className="h-4 w-4 text-[#EA580C]" />
                    {t.doseTimesTitle}
                  </h2>
                  {timesSavedBadge && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-black text-[#059669]">
                      ✓
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-neutral-600">
                      {t.morning}
                    </label>
                    <input
                      type="time"
                      value={slotTimesInput.morning}
                      onChange={(e) =>
                        setSlotTimesInput((p) => ({ ...p, morning: e.target.value }))
                      }
                      className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-2.5 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-neutral-600">
                      {t.afternoon}
                    </label>
                    <input
                      type="time"
                      value={slotTimesInput.afternoon}
                      onChange={(e) =>
                        setSlotTimesInput((p) => ({ ...p, afternoon: e.target.value }))
                      }
                      className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-2.5 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-neutral-600">
                      {t.night}
                    </label>
                    <input
                      type="time"
                      value={slotTimesInput.night}
                      onChange={(e) =>
                        setSlotTimesInput((p) => ({ ...p, night: e.target.value }))
                      }
                      className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-2.5 py-2 text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-bold text-neutral-700">
                    {t.graceMinutesLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={graceInput}
                    onChange={(e) => setGraceInput(Number(e.target.value))}
                    className="w-full rounded-xl border-2 border-neutral-300 bg-[#FAF9F6] px-3 py-2 text-xs font-bold"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingTimes}
                  className="mt-4 w-full rounded-xl border-2 border-neutral-900 bg-neutral-900 py-2.5 text-xs font-black text-white hover:bg-neutral-800"
                >
                  {t.saveTimesBtn}
                </button>
              </form>
            </div>

            {/* Center Column (4 cols): Patient Profile + Send Alert to Patient + Safety Checks + Missed Today + Active Medicines */}
            <div className="flex flex-col gap-6 lg:col-span-4">
              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
                <h2 className="text-xs font-black uppercase tracking-wider text-neutral-500">
                  {t.patientDetailsTitle}
                </h2>
                <div className="mt-3 space-y-1.5 text-sm">
                  <p className="font-black text-neutral-950">
                    {account.patientName} · {account.age} yrs
                  </p>
                  <p className="text-xs font-semibold text-neutral-600">
                    {t.patientNumber}: <span className="text-neutral-950">{account.userPhone}</span>
                  </p>
                  <p className="text-xs font-semibold text-neutral-600">
                    {t.caretakerNumber}:{' '}
                    <span className="text-[#EA580C]">{account.caretakerPhone}</span>
                  </p>
                </div>
              </div>

              {/* Send Alert to Patient Card */}
              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5 shadow-[4px_4px_0px_0px_#111827]">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-black text-neutral-950">
                    <Bell className="h-4 w-4 text-[#EA580C]" />
                    {t.sendPatientAlertTitle}
                  </h2>
                  <span className="text-xs font-bold text-neutral-500">
                    {getScheduledTimeLabel(alertTargetSlot, effectiveSlotTimes)}
                  </span>
                </div>

                <div className="mb-3 grid grid-cols-3 gap-2">
                  {(['morning', 'afternoon', 'night'] as TimeSlot[]).map((slot) => (
                    <button
                      type="button"
                      key={slot}
                      onClick={() => setAlertTargetSlot(slot)}
                      className={`rounded-xl border-2 py-2 text-xs font-black transition ${
                        alertTargetSlot === slot
                          ? 'border-neutral-900 bg-neutral-900 text-white'
                          : 'border-neutral-300 bg-[#FAF9F6] text-neutral-700 hover:border-neutral-900'
                      }`}
                    >
                      {getSlotLabel(slot)}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {alertSlotMeds.map((med) => {
                    const logRec = todayLogs[`${med.id}_${alertTargetSlot}`];
                    const duePassed = isDoseDue(
                      alertTargetSlot,
                      effectiveSlotTimes,
                      effectiveTimezone
                    );
                    const btnKey = `${alertTargetSlot}_${med.id}`;

                    return (
                      <div
                        key={btnKey}
                        className="flex items-center justify-between gap-2 rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3 py-2.5"
                      >
                        <div>
                          <p className="text-xs font-black text-neutral-950">{med.drugName}</p>
                          <p className="text-[11px] font-semibold text-neutral-600">
                            {logRec?.status === 'taken'
                              ? t.takenBadge
                              : logRec?.status === 'missed'
                              ? t.missedBadge
                              : duePassed
                              ? t.overdueLabel
                              : t.pendingBadge}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={sendingAlertKey === btnKey}
                          onClick={() =>
                            handleSendAlertToPatient(alertTargetSlot, med.drugName, btnKey)
                          }
                          className="flex items-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-[#EA580C] px-3 py-1.5 text-xs font-black text-white transition hover:bg-[#C2410C] disabled:opacity-60"
                        >
                          {sendingAlertKey === btnKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {sendingAlertKey === btnKey ? t.sendingAlert : t.sendAlertBtn}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {alertFeedbackMsg && (
                  <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-black text-[#059669]">
                    ✓ {alertFeedbackMsg}
                  </p>
                )}
              </div>

              <SafetyCard
                report={account.safetyReport}
                loading={safetyLoading}
                unavailable={safetyUnavailable}
                labels={{
                  title: t.safetyTitle,
                  noConcerns: t.safetyNoConcerns,
                  unavailable: t.safetyUnavailable,
                  disclaimer: t.safetyDisclaimer,
                }}
              />

              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-black text-neutral-950">
                    <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
                    {t.missedLogTitle}
                  </h2>
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-black text-[#DC2626]">
                    {missedTodayList.length}
                  </span>
                </div>

                {missedTodayList.length === 0 ? (
                  <p className="text-xs text-neutral-500">{t.noMissedToday}</p>
                ) : (
                  <div className="space-y-2">
                    {missedTodayList.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#DC2626] bg-red-50 p-3"
                      >
                        <div>
                          <p className="text-sm font-black text-neutral-950">{item.medName}</p>
                          <p className="text-xs font-bold text-[#DC2626]">
                            {getSlotLabel(item.slot)} · {t.missedBadge} ({item.timestamp})
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={sendingAlertKey === `missed_${item.key}`}
                          onClick={() =>
                            handleSendAlertToPatient(
                              item.slot,
                              item.medName,
                              `missed_${item.key}`
                            )
                          }
                          className="flex shrink-0 items-center gap-1 rounded-xl border-2 border-neutral-900 bg-[#EA580C] px-2.5 py-1.5 text-xs font-black text-white hover:bg-[#C2410C]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{t.sendAlertBtn}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
                <h2 className="mb-3 text-base font-black text-neutral-950">
                  {t.activeRegimen} ({medications.length})
                </h2>

                <div className="space-y-2.5">
                  {medications.map((m) => {
                    const generic = genericsMap[m.drugName] || m.genericName;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-xl border border-neutral-300 bg-[#FAF9F6] p-3.5"
                      >
                        <div>
                          <p className="text-sm font-black text-neutral-950">{m.drugName}</p>
                          {generic && (
                            <p className="text-[11px] font-bold text-neutral-500">{generic}</p>
                          )}
                          <p className="mt-0.5 text-xs font-medium text-neutral-600">
                            {m.dosageCount} / period · {m.slots.map(getSlotLabel).join(', ')}
                          </p>
                          <span className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            {m.afterFood ? t.afterFood : t.beforeFood}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className="h-7 w-7 shrink-0 rounded-full border-2 border-neutral-900"
                            style={{ backgroundColor: m.colorHex }}
                          />
                          <button
                            onClick={() => handleDeleteMed(m.id)}
                            aria-label="Delete Medicine"
                            className="rounded-lg border border-neutral-300 p-1.5 text-neutral-500 transition hover:border-red-600 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column (4 cols): Caregiver Adherence Calendar */}
            <aside className="lg:col-span-4">{renderAdherenceCalendar()}</aside>
          </div>
        )}

        {/* Demo Mode Panel (?demo=1) */}
        {isDemoUrl && (
          <DemoTools
            role={role}
            medications={medications}
            graceOverride={graceOverride}
            savedGrace={account.graceMinutes ?? DEFAULT_GRACE_MINUTES}
            onTriggerAlarm={(slot) => setAlarmSlot(slot)}
            onSendTestPush={async () => {
              const firstMed = medications[0] || DEMO_MEDS[0];
              const res = await fetch('/api/notify-caregiver', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  familyId: resolveFamilyId(account),
                  medId: `${firstMed.id}_test_${Date.now()}`,
                  drugName: firstMed.drugName,
                  slot: activeSlot,
                  eventType: 'missed',
                }),
              });
              const data = await res.json().catch(() => ({}));
              return res.ok
                ? `Test push dispatched (sent: ${data.sent ?? 0}).`
                : `Push error: ${data.error || res.status}`;
            }}
            onSimulateMissed={(med, slot) => {
              recordDoseStatus(med, slot, 'missed', todayKey, {
                verifiedBy: 'manual',
                bypassLock: true,
              });
            }}
            onToggleGrace={() => {
              setGraceOverride((prev) => (prev === null ? 1 : null));
            }}
            onResetToday={() => {
              setDoseHistory((prev) => {
                const updated = { ...prev };
                delete updated[todayKey];
                localStorage.setItem(DOSE_HISTORY_STORAGE_KEY, JSON.stringify(updated));
                return updated;
              });
              setDismissedAlarmKeys({});
            }}
          />
        )}
      </div>

      {/* ==================== FULL-SCREEN VOICE ALARM OVERLAY ==================== */}
      {alarmSlot && (
        <AlarmOverlay
          slot={alarmSlot}
          slotLabel={getSlotLabel(alarmSlot)}
          scheduledTime={getScheduledTimeLabel(alarmSlot, effectiveSlotTimes)}
          medications={medications.filter((m) => m.slots.includes(alarmSlot))}
          labels={{
            alarmTitle: t.alarmTitle,
            tapToHear: t.tapToHear,
            listen: t.listen,
            markTaken: t.markTaken,
            markMissed: t.markMissed,
            dismiss: t.dismiss,
          }}
          onSpeakAll={() => speakAllForSlot(alarmSlot)}
          onMarkTaken={(med) => {
            recordDoseStatus(med, alarmSlot, 'taken', todayKey, { verifiedBy: 'manual' });
            setAlarmSlot(null);
          }}
          onMarkMissed={(med) => {
            recordDoseStatus(med, alarmSlot, 'missed', todayKey, { verifiedBy: 'manual' });
            setAlarmSlot(null);
          }}
          onDismiss={() => {
            setDismissedAlarmKeys((prev) => ({
              ...prev,
              [`${todayKey}_${alarmSlot}`]: true,
            }));
            setAlarmSlot(null);
          }}
        />
      )}

      {/* ==================== STRIP + COLOR VERIFICATION MODAL ==================== */}
      {verifyingMed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/85 p-4 sm:p-6">
          <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-3xl border-2 border-neutral-900 bg-white p-6 text-neutral-900 shadow-2xl">
            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-3">
                {renderPillGraphic(verifyingMed)}
                <div>
                  <p className="text-xs font-bold uppercase text-neutral-500">
                    {getSlotLabel(activeSlot)}
                  </p>
                  <p className="text-base font-black text-neutral-950">{verifyingMed.drugName}</p>
                </div>
              </div>
              <button
                onClick={closeVerifier}
                aria-label="Close Camera"
                className="rounded-full border-2 border-neutral-300 p-2 text-neutral-700 hover:border-neutral-900"
              >
                <XCircle className="h-7 w-7" />
              </button>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 rounded-xl bg-neutral-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setVerifyMode('strip');
                  setOfflineColorFallback(false);
                  setVerifyStatus('scanning');
                  setVerifyFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                  verifyMode === 'strip'
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>{t.checkStripMode}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setVerifyMode('color');
                  setVerifyStatus('scanning');
                  setVerifyFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                  verifyMode === 'color'
                    ? 'bg-[#EA580C] text-white'
                    : 'text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{t.colorOnlyMode}</span>
              </button>
            </div>

            {offlineColorFallback && (
              <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-black text-amber-900">
                <WifiOff className="h-3.5 w-3.5" />
                <span>{t.offlineColorBadge}</span>
              </div>
            )}

            {cameraError ? (
              <div className="w-full rounded-2xl border-2 border-[#DC2626] bg-red-50 p-4 text-center text-sm font-bold text-[#DC2626]">
                {cameraError}
              </div>
            ) : (
              <div
                className={`relative overflow-hidden border-4 border-neutral-900 ${
                  verifyMode === 'strip'
                    ? 'h-56 w-full rounded-2xl'
                    : 'h-64 w-64 rounded-full'
                }`}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {verifyMode === 'color' && (
                  <div
                    className={`absolute inset-10 rounded-full border-4 border-dashed transition-colors ${
                      verifyStatus === 'matched'
                        ? 'border-[#059669] bg-emerald-500/20'
                        : 'border-[#EA580C]'
                    }`}
                  />
                )}
              </div>
            )}

            {verifyMode === 'strip' && !cameraError && (
              <button
                type="button"
                onClick={handleCheckStrip}
                disabled={verifyStatus === 'checking_strip' || verifyStatus === 'matched'}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-900 bg-[#EA580C] text-base font-black text-white transition hover:bg-[#C2410C] disabled:opacity-60"
              >
                {verifyStatus === 'checking_strip' ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>{t.checkingStrip}</span>
                  </>
                ) : (
                  <>
                    <FileCheck2 className="h-5 w-5" />
                    <span>{t.checkStripBtn}</span>
                  </>
                )}
              </button>
            )}

            {verifyFeedback && (
              <div
                className={`w-full rounded-2xl border-2 p-3 text-center text-xs font-black ${
                  verifyStatus === 'matched'
                    ? 'border-[#059669] bg-emerald-50 text-[#059669]'
                    : verifyStatus === 'mismatch'
                    ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                    : 'border-amber-500 bg-amber-50 text-amber-950'
                }`}
              >
                <p>{verifyFeedback}</p>

                {verifyStatus === 'mismatch' && (
                  <a
                    href={`tel:${account.caretakerPhone}`}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-[#DC2626] px-4 py-2 text-xs font-black text-white"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    <span>{t.callCaretaker}</span>
                  </a>
                )}

                {verifyStatus === 'unreadable' && stripFailures >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyMode('color');
                      setVerifyStatus('scanning');
                      setVerifyFeedback(null);
                    }}
                    className="mt-2.5 block w-full rounded-xl border-2 border-neutral-900 bg-amber-400 py-2 text-xs font-black text-neutral-950"
                  >
                    {t.colorOnlyMode}
                  </button>
                )}
              </div>
            )}

            {verifyMode === 'color' && (
              <div
                className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 font-black ${
                  verifyStatus === 'matched'
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-neutral-900 bg-amber-400 text-neutral-950'
                }`}
              >
                {verifyStatus === 'matched' ? (
                  <>
                    <CheckCircle2 className="h-6 w-6" />
                    <span>{t.pillMatched}</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-6 w-6" />
                    <span>{t.holdPill}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
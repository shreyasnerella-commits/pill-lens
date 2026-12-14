'use client';

import React, { useState, useEffect, useRef } from 'react';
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
} from 'lucide-react';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { verifyPillFrame } from '@/lib/pillVerifier';
import { MedicationItem, TimeSlot, SupportedLang, PillShape } from '@/types/medication';

type PortalRole = 'patient' | 'caregiver';

interface FamilyAccount {
  id?: string;
  patientName: string;
  age: string;
  userPhone: string;
  patientPassword: string;
  caretakerPhone: string;
  caregiverPassword: string;
  language: SupportedLang;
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
}

type DoseHistoryByDate = Record<string, Record<string, DoseStatusRecord>>;

const ACCOUNT_STORAGE_KEY = 'pill_lens_family_account_v2';
const SESSION_STORAGE_KEY = 'pill_lens_active_session_v2';
const DOSE_HISTORY_STORAGE_KEY = 'pill_lens_dose_history_v2';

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

const UI_TRANSLATIONS: Record<
  SupportedLang,
  {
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
  }
> = {
  'en-IN': {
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
    verifyPill: 'Scan Pill',
    markTaken: 'Taken',
    markMissed: 'Not Taken',
    takenBadge: 'Taken',
    missedBadge: 'Not Taken',
    pendingBadge: 'Pending',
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
  },
  'ta-IN': {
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
    passwordLabel: 'கடவுச்சொல்',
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
    verifyPill: 'ஸ்கேன்',
    markTaken: 'சாப்பிட்டேன்',
    markMissed: 'சாப்பிடவில்லை',
    takenBadge: 'சாப்பிட்டாயிற்று',
    missedBadge: 'சாப்பிடவில்லை',
    pendingBadge: 'நிலுவையில்',
    missedLogTitle: 'இன்று தவறவிட்ட மருந்துகள்',
    noMissedToday: 'இன்று எந்த மருந்தும் தவறவிடவில்லை.',
    calendarTitle: 'மருந்து நாட்காட்டி',
    selectedDateLog: 'தேதி விவரம்:',
    scanTitle: 'புகைப்படம் மூலம் மருந்து சீட்டு சேர்',
    uploadTap: 'மருந்து சீட்டு புகைப்படத்தை பதிவேற்றவும்',
    uploadSub: 'AI மூலம் மருந்துகளை சேர்க்கவும்',
    manualAddTitle: 'மருந்தை கைமுறையாக சேர்க்கவும்',
    medNameLabel: 'மருந்தின் பெயர்',
    pillsPerDoseLabel: 'ஒரு வேளைக்கு',
    scheduleSlotsLabel: 'எப்போது சாப்பிட வேண்டும்',
    mealTimingLabel: 'உணவு முறை',
    pillAppearanceLabel: 'மாத்திரை வடிவம் & நிறம்',
    addMedBtn: 'மருந்தை சேர்',
    activeRegimen: 'தற்போதைய மருந்துகள்',
    holdPill: 'மாத்திரையை வட்டத்திற்குள் காட்டவும்',
    pillMatched: 'சரியான மாத்திரை!',
    todayProgress: 'நிலை',
    patientDetailsTitle: 'நோயாளி & உதவியாளர் விவரங்கள்',
  },
  'hi-IN': {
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
    passwordLabel: 'पासवर्ड',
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
    verifyPill: 'स्कैन',
    markTaken: 'ले लिया',
    markMissed: 'नहीं लिया',
    takenBadge: 'ले लिया गया',
    missedBadge: 'नहीं लिया',
    pendingBadge: 'बाकी है',
    missedLogTitle: 'आज छूटी हुई दवाइयाँ',
    noMissedToday: 'आज कोई दवा नहीं छूटी है।',
    calendarTitle: 'दवा कैलेंडर',
    selectedDateLog: 'तारीख का विवरण:',
    scanTitle: 'फ़ोटो से पर्चा जोड़ें',
    uploadTap: 'पर्चे की फ़ोटो अपलोड करें',
    uploadSub: 'AI द्वारा दवाइयाँ जोड़ें',
    manualAddTitle: 'दवा मैन्युअल रूप से जोड़ें',
    medNameLabel: 'दवा का नाम',
    pillsPerDoseLabel: 'एक बार की गोली',
    scheduleSlotsLabel: 'कब लेना है',
    mealTimingLabel: 'भोजन निर्देश',
    pillAppearanceLabel: 'गोली का आकार और रंग',
    addMedBtn: 'दवा जोड़ें',
    activeRegimen: 'सक्रिय दवाइयाँ',
    holdPill: 'गोली को घेरे के अंदर रखें',
    pillMatched: 'सही गोली की पुष्टि हुई!',
    todayProgress: 'प्रगति',
    patientDetailsTitle: 'मरीज़ और देखभालकर्ता विवरण',
  },
  'te-IN': {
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
    passwordLabel: 'పాస్‌వర్డ్',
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
    verifyPill: 'స్కాన్',
    markTaken: 'వేసుకున్నాను',
    markMissed: 'వేసుకోలేదు',
    takenBadge: 'వేసుకున్నారు',
    missedBadge: 'వేసుకోలేదు',
    pendingBadge: 'వేసుకోవాల్సి ఉంది',
    missedLogTitle: 'ఈరోజు మిస్ అయిన మందులు',
    noMissedToday: 'ఈరోజు ఏ మందులు మిస్ అవ్వలేదు.',
    calendarTitle: 'మందుల క్యాలెండర్',
    selectedDateLog: 'తేదీ వివరాలు:',
    scanTitle: 'ఫోటో ద్వారా ప్రిస్క్రిప్షన్ జోడించండి',
    uploadTap: 'ప్రిస్క్రిప్షన్ ఫోటో అప్‌లోడ్ చేయండి',
    uploadSub: 'AI ద్వారా మందులను జోడించండి',
    manualAddTitle: 'మందును మాన్యువల్‌గా జోడించండి',
    medNameLabel: 'మందు పేరు',
    pillsPerDoseLabel: 'ఒక పూటకు',
    scheduleSlotsLabel: 'ఎప్పుడు వేసుకోవాలి',
    mealTimingLabel: 'భోజన సూచన',
    pillAppearanceLabel: 'మాత్ర ఆకారం & రంగు',
    addMedBtn: 'మందు జోడించండి',
    activeRegimen: 'ప్రస్తుత మందులు',
    holdPill: 'మాత్రను వృత్తంలో ఉంచండి',
    pillMatched: 'సరైన మాత్ర నిర్ధారించబడింది!',
    todayProgress: 'పురోగతి',
    patientDetailsTitle: 'రోగి & సంరక్షకుల వివరాలు',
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

function buildLocalizedScripts(
  count: number,
  color: MedicationItem['colorCategory'],
  shape: PillShape,
  afterFood: boolean
): Record<SupportedLang, string> {
  const enFood = afterFood ? 'after food' : 'before food';
  const taFood = afterFood ? 'உணவுக்குப் பிறகு' : 'உணவுக்கு முன்';
  const hiFood = afterFood ? 'खाने के बाद' : 'खाने से पहले';
  const teFood = afterFood ? 'భోజనం తర్వాత' : 'భోజనానికి ముందు';

  return {
    'en-IN': `Take ${count} ${color} ${shape} ${shape === 'capsule' ? 'capsule' : 'tablet'} ${enFood}.`,
    'ta-IN': `${taFood}, ${count} ${shape === 'capsule' ? 'கேப்சூல்' : 'மாத்திரை'} சாப்பிடவும்.`,
    'hi-IN': `${hiFood}, ${count} ${shape === 'capsule' ? 'कैप्सूल' : 'गोली'} लें।`,
    'te-IN': `${teFood}, ${count} ${shape === 'capsule' ? 'క్యాప్సూల్' : 'మాత్ర'} వేసుకోండి.`,
  };
}

export default function PillLensApp() {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [savedAccount, setSavedAccount] = useState<FamilyAccount | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Portal Auth Screen State
  const [portalRole, setPortalRole] = useState<PortalRole>('patient');
  const [authMode, setAuthMode] = useState<'register' | 'signin'>('register');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Registration Form State
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [patientPassword, setPatientPassword] = useState('');
  const [caretakerPhone, setCaretakerPhone] = useState('');
  const [caregiverPassword, setCaregiverPassword] = useState('');
  const [selectedLang, setSelectedLang] = useState<SupportedLang>('en-IN');

  // Sign-In Form State
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Main Dashboard State
  const [activeSlot, setActiveSlot] = useState<TimeSlot>('morning');
  const [lang, setLang] = useState<SupportedLang>('en-IN');
  const [medications, setMedications] = useState<MedicationItem[]>(DEMO_MEDS);
  const [doseHistory, setDoseHistory] = useState<DoseHistoryByDate>({});

  // Calendar State
  const todayKey = formatDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [calendarMonth, setCalendarMonth] = useState<Date>(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  // Caregiver Rx Scan State
  const [uploading, setUploading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Caregiver Manual Entry State
  const [manualName, setManualName] = useState('');
  const [manualCount, setManualCount] = useState<number>(1);
  const [manualSlots, setManualSlots] = useState<TimeSlot[]>(['morning']);
  const [manualAfterFood, setManualAfterFood] = useState<boolean>(true);
  const [manualShape, setManualShape] = useState<PillShape>('round');
  const [manualColor, setManualColor] = useState<MedicationItem['colorCategory']>('yellow');
  const [addingManual, setAddingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Live Camera Verification State
  const [verifyingMed, setVerifyingMed] = useState<MedicationItem | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<'scanning' | 'matched'>('scanning');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const t = UI_TRANSLATIONS[session ? lang : selectedLang];

  // Hydrate saved account & active portal session
  useEffect(() => {
    try {
      const rawAccount = localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (rawAccount) {
        const parsedAcc = JSON.parse(rawAccount) as FamilyAccount;
        setSavedAccount(parsedAcc);
        setAuthMode('signin');
        setLoginPhone(parsedAcc.userPhone);
      }

      const rawSession = localStorage.getItem(SESSION_STORAGE_KEY);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession) as ActiveSession;
        setSession(parsedSession);
        setLang(parsedSession.account.language || 'en-IN');
        setSelectedLang(parsedSession.account.language || 'en-IN');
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

  // Pre-fill phone field when switching portal tabs on Sign In screen
  const handleSelectPortalRole = (role: PortalRole) => {
    setPortalRole(role);
    setAuthError(null);
    if (savedAccount) {
      setLoginPhone(role === 'patient' ? savedAccount.userPhone : savedAccount.caretakerPhone);
      setLoginPassword('');
    }
  };

  // Sync medications from Firestore
  useEffect(() => {
    const q = query(collection(db, 'medications'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const items = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          })) as MedicationItem[];
          setMedications(items);
        }
      },
      (err) => {
        console.warn('Firestore offline fallback:', err.message);
      }
    );
    return () => unsub();
  }, []);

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

  // Register New Family Account (Sets up both Patient & Caregiver passwords)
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

    const newAccount: FamilyAccount = {
      patientName: name.trim(),
      age: age.trim(),
      userPhone: normalizePhone(userPhone),
      patientPassword: patientPassword.trim(),
      caretakerPhone: normalizePhone(caretakerPhone),
      caregiverPassword: caregiverPassword.trim(),
      language: selectedLang,
    };

    setAuthLoading(true);
    try {
      const docRef = await addDoc(collection(db, 'family_accounts'), {
        ...newAccount,
        createdAt: serverTimestamp(),
      }).catch(() => null);

      if (docRef) {
        newAccount.id = docRef.id;
      }

      const newSession: ActiveSession = { role: portalRole, account: newAccount };
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(newAccount));
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
      setSavedAccount(newAccount);
      setLang(selectedLang);
      setSession(newSession);
    } finally {
      setAuthLoading(false);
    }
  };

  // Sign In to Patient or Caregiver Portal with Phone + Password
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
      // 1. Check local cached account first (works offline)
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
          setSession(newSession);
          return;
        }
      }

      // 2. Query Firestore family_accounts for cross-device login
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
        setSession(newSession);
      } else {
        setAuthError(
          `Invalid ${
            portalRole === 'patient' ? 'Patient' : 'Caregiver'
          } phone number or password.`
        );
      }
    } catch {
      setAuthError('Unable to verify credentials. Check your connection or details.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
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

  const getPeriodInstruction = (med: MedicationItem, slot: TimeSlot) => {
    const slotPrefix =
      slot === 'morning'
        ? t.morningPrefix
        : slot === 'afternoon'
        ? t.afternoonPrefix
        : t.nightPrefix;
    const baseScript = med.audioScripts?.[lang] || med.audioScripts?.['en-IN'] || med.drugName;
    return `${slotPrefix} ${baseScript}`;
  };

  const speakPrompt = (med: MedicationItem, slot: TimeSlot = activeSlot) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(getPeriodInstruction(med, slot));
    utterance.lang = lang;
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
    if (navigator.vibrate) navigator.vibrate(80);
  };

  const speakAllForSlot = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || slotMeds.length === 0)
      return;
    window.speechSynthesis.cancel();
    const combined = slotMeds.map((m) => getPeriodInstruction(m, activeSlot)).join(' ');
    const utterance = new SpeechSynthesisUtterance(combined);
    utterance.lang = lang;
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  };

  const recordDoseStatus = (
    med: MedicationItem,
    slot: TimeSlot,
    status: DoseStatus,
    targetDate: string = selectedDateKey
  ) => {
    const entryKey = `${med.id}_${slot}`;
    const record: DoseStatusRecord = {
      status,
      medId: med.id,
      medName: med.drugName,
      slot,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setDoseHistory((prev) => {
      const updated: DoseHistoryByDate = {
        ...prev,
        [targetDate]: {
          ...(prev[targetDate] || {}),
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

    addDoc(collection(db, 'dose_logs'), {
      medId: med.id,
      drugName: med.drugName,
      slot,
      dateStr: targetDate,
      status,
      patientName: session?.account.patientName || 'Patient',
      caretakerPhone: session?.account.caretakerPhone || '',
      createdAt: serverTimestamp(),
    }).catch((err) => console.warn('Offline log sync queued:', err.message));
  };

  const openVerifier = async (med: MedicationItem) => {
    setVerifyingMed(med);
    setVerifyStatus('scanning');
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
      setScanError('Camera blocked. Allow webcam permissions or open via HTTPS.');
    }
  };

  const closeVerifier = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setVerifyingMed(null);
  };

  useEffect(() => {
    if (!verifyingMed) return;
    const interval = setInterval(() => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      const { matched } = verifyPillFrame(videoRef.current, verifyingMed.colorCategory);
      if (matched) {
        setVerifyStatus('matched');
        if (navigator.vibrate) navigator.vibrate([120, 60, 200]);
        recordDoseStatus(verifyingMed, activeSlot, 'taken', selectedDateKey);
        clearInterval(interval);
        setTimeout(() => closeVerifier(), 1300);
      }
    }, 450);

    return () => clearInterval(interval);
  }, [verifyingMed, activeSlot, selectedDateKey]);

  const handleRxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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

      for (const med of data.medications || []) {
        await addDoc(collection(db, 'medications'), {
          ...med,
          patientName: session?.account.patientName || 'Patient',
          caretakerPhone: session?.account.caretakerPhone || '',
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
    setManualError(null);

    if (!manualName.trim()) {
      setManualError('Enter a medicine name.');
      return;
    }
    if (manualSlots.length === 0) {
      setManualError('Select at least one time period.');
      return;
    }

    const colorObj = PILL_COLORS.find((c) => c.category === manualColor) || PILL_COLORS[1];
    const perDoseCount = Math.max(1, Number(manualCount) || 1);
    const newMedData = {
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
      await addDoc(collection(db, 'medications'), {
        ...newMedData,
        patientName: session?.account.patientName || 'Patient',
        caretakerPhone: session?.account.caretakerPhone || '',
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
    if (!medId.startsWith('demo-') && !medId.startsWith('local-')) {
      try {
        await deleteDoc(doc(db, 'medications', medId));
      } catch (err) {
        console.warn('Could not delete from Firestore:', err);
      }
    }
  };

  const toggleManualSlot = (slot: TimeSlot) => {
    setManualSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const slotMeds = medications.filter((m) => m.slots.includes(activeSlot));
  const selectedDayLogs = doseHistory[selectedDateKey] || {};
  const todayLogs = doseHistory[todayKey] || {};

  const missedTodayList = Object.entries(todayLogs)
    .filter(([, record]) => record.status === 'missed')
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
          className="h-10 w-22 rounded-full border-2 border-neutral-900 flex overflow-hidden"
          style={{ backgroundColor: med.colorHex }}
        >
          <div className="h-full w-1/2 bg-white/50 border-r-2 border-neutral-900" />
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
        className="h-14 w-14 rounded-full border-2 border-neutral-900 flex items-center justify-center"
        style={{ backgroundColor: med.colorHex }}
      >
        <div className="h-0.5 w-9 bg-neutral-900/30" />
      </div>
    );
  };

  const LANGUAGE_OPTIONS = [
    { code: 'en-IN' as SupportedLang, native: 'English', sub: 'EN' },
    { code: 'ta-IN' as SupportedLang, native: 'தமிழ்', sub: 'Tamil' },
    { code: 'hi-IN' as SupportedLang, native: 'हिंदी', sub: 'Hindi' },
    { code: 'te-IN' as SupportedLang, native: 'తెలుగు', sub: 'Telugu' },
  ];

  // Reusable Right-Side Adherence Calendar Component (Shared across both portals)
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

            const dayRecords = Object.values(doseHistory[cellKey] || {});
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
          {/* Top Brand + Language Switcher */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-white">
              <Lock className="h-3.5 w-3.5 text-amber-400" /> PillLens
            </span>

            <div className="flex items-center gap-1 rounded-xl border border-neutral-300 bg-[#FAF9F6] p-1">
              {LANGUAGE_OPTIONS.map((item) => (
                <button
                  type="button"
                  key={item.code}
                  onClick={() => handleLanguageSwitch(item.code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    selectedLang === item.code
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-700 hover:bg-neutral-200'
                  }`}
                >
                  {item.native}
                </button>
              ))}
            </div>
          </div>

          <h1 className="text-3xl font-black tracking-tight text-neutral-950">{t.portalTitle}</h1>
          <p className="mt-1 text-sm text-neutral-600">{t.portalSubtitle}</p>

          {/* Portal Role Selector: Patient Portal vs Caregiver Portal */}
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

          {/* Auth Mode Tabs: Sign In vs New Setup */}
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
            /* ==================== SIGN IN TO SELECTED PORTAL ==================== */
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
            /* ==================== REGISTER / NEW FAMILY SETUP ==================== */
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

              {/* Patient Phone + Patient Password */}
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

              {/* Caretaker Phone + Caregiver Password */}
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
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {LANGUAGE_OPTIONS.map((item) => {
                    const active = selectedLang === item.code;
                    return (
                      <button
                        type="button"
                        key={item.code}
                        onClick={() => handleLanguageSwitch(item.code)}
                        className={`flex flex-col items-center justify-center rounded-xl border-2 py-2.5 transition ${
                          active
                            ? 'border-neutral-900 bg-neutral-900 text-white'
                            : 'border-neutral-300 bg-[#FAF9F6] text-neutral-800 hover:border-neutral-900'
                        }`}
                      >
                        <span className="text-sm font-black">{item.native}</span>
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

  return (
    <main className="flex min-h-screen w-full flex-col bg-[#FAF9F6] text-neutral-900 selection:bg-[#EA580C] selection:text-white">
      {/* FULL-WIDTH TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-30 w-full border-b-2 border-neutral-900 bg-white px-4 py-3.5 sm:px-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          {/* Left: Active Portal Badge + Patient Details */}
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

          {/* Right: Call Caretaker + Language Switcher + Logout */}
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`tel:${account.caretakerPhone}`}
              className="flex items-center gap-2 rounded-xl border-2 border-neutral-900 bg-emerald-50 px-4 py-2 text-xs font-black text-[#059669] transition hover:bg-[#059669] hover:text-white"
            >
              <PhoneCall className="h-4 w-4" />
              <span>{t.callCaretaker}</span>
            </a>

            <div className="flex items-center gap-1 rounded-xl border-2 border-neutral-200 bg-neutral-100 p-1">
              {LANGUAGE_OPTIONS.map((item) => (
                <button
                  key={item.code}
                  onClick={() => handleLanguageSwitch(item.code)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                    lang === item.code
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-700 hover:bg-neutral-200'
                  }`}
                >
                  {item.native}
                </button>
              ))}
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
                    Icon: Sunrise,
                    activeStyle: 'bg-amber-400 text-neutral-950 border-neutral-900',
                  },
                  {
                    id: 'afternoon' as TimeSlot,
                    label: t.afternoon,
                    Icon: Sun,
                    activeStyle: 'bg-[#EA580C] text-white border-neutral-900',
                  },
                  {
                    id: 'night' as TimeSlot,
                    label: t.night,
                    Icon: Moon,
                    activeStyle: 'bg-neutral-900 text-white border-neutral-900',
                  },
                ].map(({ id, label, Icon, activeStyle }) => {
                  const isSelected = activeSlot === id;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setActiveSlot(id);
                        if (navigator.vibrate) navigator.vibrate(40);
                      }}
                      className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 py-5 transition lg:flex-row lg:justify-start lg:gap-4 lg:px-5 lg:py-6 ${
                        isSelected
                          ? `${activeStyle} shadow-[4px_4px_0px_0px_#111827]`
                          : 'border-neutral-300 bg-white text-neutral-600 hover:border-neutral-900 hover:text-neutral-950'
                      }`}
                    >
                      <Icon className="h-7 w-7 shrink-0" />
                      <span className="text-base font-black lg:text-lg">{label}</span>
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
              <div className="flex items-center justify-between rounded-2xl border-2 border-neutral-900 bg-white px-5 py-3.5">
                <h2 className="text-lg font-black text-neutral-950">
                  {getSlotLabel(activeSlot)} ({slotMeds.length})
                </h2>
                <button
                  onClick={speakAllForSlot}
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
                      {(isTaken || isMissed) && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black uppercase text-white ${
                            isTaken ? 'bg-[#059669]' : 'bg-[#DC2626]'
                          }`}
                        >
                          {isTaken ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                          {isTaken ? t.takenBadge : t.missedBadge}
                        </span>
                      )}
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
                        className="flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-neutral-900 bg-[#EA580C] text-sm font-black text-white transition hover:bg-[#C2410C]"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{t.verifyPill}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => recordDoseStatus(med, activeSlot, 'taken', selectedDateKey)}
                        className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-black transition ${
                          isTaken
                            ? 'border-[#059669] bg-[#059669] text-white'
                            : 'border-neutral-300 bg-white text-neutral-800 hover:border-[#059669] hover:text-[#059669]'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t.markTaken}</span>
                      </button>

                      <button
                        onClick={() => recordDoseStatus(med, activeSlot, 'missed', selectedDateKey)}
                        className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-black transition ${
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
            {/* Left Column (4 cols): Upload Prescription Picture + Manual Add Form */}
            <div className="flex flex-col gap-6 lg:col-span-4">
              {/* 1. Add Prescription Through Picture */}
              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-6 shadow-[4px_4px_0px_0px_#111827]">
                <span className="inline-block rounded-md bg-[#EA580C] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-white">
                  AI Vision OCR
                </span>
                <h2 className="mt-2 text-lg font-black text-neutral-950">{t.scanTitle}</h2>
                <label className="mt-3 flex h-40 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-neutral-400 bg-[#FAF9F6] p-4 text-center transition hover:border-neutral-900">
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
            </div>

            {/* Center Column (4 cols): Patient Profile Details + Missed Today + Active Medicines */}
            <div className="flex flex-col gap-6 lg:col-span-4">
              {/* Linked Patient & Caretaker Details Card */}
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

              {/* Missed Today Alert Box */}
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
                        className="rounded-xl border-2 border-[#DC2626] bg-red-50 p-3"
                      >
                        <p className="text-sm font-black text-neutral-950">{item.medName}</p>
                        <p className="text-xs font-bold text-[#DC2626]">
                          {getSlotLabel(item.slot)} · {t.missedBadge} ({item.timestamp})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Medicines List */}
              <div className="rounded-2xl border-2 border-neutral-900 bg-white p-5">
                <h2 className="mb-3 text-base font-black text-neutral-950">
                  {t.activeRegimen} ({medications.length})
                </h2>

                <div className="space-y-2.5">
                  {medications.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-xl border border-neutral-300 bg-[#FAF9F6] p-3.5"
                    >
                      <div>
                        <p className="text-sm font-black text-neutral-950">{m.drugName}</p>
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
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column (4 cols): Caregiver Adherence Calendar */}
            <aside className="lg:col-span-4">{renderAdherenceCalendar()}</aside>
          </div>
        )}
      </div>

      {/* ==================== LIVE PILL VERIFICATION MODAL ==================== */}
      {verifyingMed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/85 p-6">
          <div className="flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border-2 border-neutral-900 bg-white p-7 text-neutral-900 shadow-2xl">
            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-3">
                {renderPillGraphic(verifyingMed)}
                <div>
                  <p className="text-xs font-bold uppercase text-neutral-500">
                    {getSlotLabel(activeSlot)}
                  </p>
                  <p className="text-base font-black text-neutral-950">
                    {verifyingMed.dosageCount} {verifyingMed.shape}
                  </p>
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

            <div className="relative h-64 w-64 overflow-hidden rounded-full border-4 border-neutral-900">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              <div
                className={`absolute inset-10 rounded-full border-4 border-dashed transition-colors ${
                  verifyStatus === 'matched'
                    ? 'border-[#059669] bg-emerald-500/20'
                    : 'border-[#EA580C]'
                }`}
              />
            </div>

            <div
              className={`flex h-16 w-full items-center justify-center gap-2 rounded-2xl border-2 font-black ${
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
          </div>
        </div>
      )}
    </main>
  );
}
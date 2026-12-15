# PillLens 💊

**AI-Powered Medication Adherence & Safety Assistant for Seniors and Caregivers**

🔗 **Live App:** [https://pill-lens-gamma.vercel.app](https://pill-lens-gamma.vercel.app)

PillLens bridges the gap between caregivers and elderly patients with a dual-portal web application that turns complex paper prescriptions into voice-guided, visually verified daily routines across **10 Indian languages**.

---

## ✨ Key Features

### 👵 Patient Portal (Zero-Typing, Voice-First Experience)
* **Time-Slot Navigation:** Clean, high-contrast **Morning**, **Afternoon**, and **Night** views showing exact scheduled times, visual pill shapes/colors, dosage counts, and **Before/After Food** indicators.
* **10 Indian Regional Languages:** Full UI localization and spoken audio instructions (via Web Speech API) in **English, हिंदी (Hindi), தமிழ் (Tamil), తెలుగు (Telugu), ಕನ್ನಡ (Kannada), മലയാളം (Malayalam), मराठी (Marathi), বাংলা (Bengali), ગુજરાતી (Gujarati), and ਪੰਜਾਬੀ (Punjabi)**.
* **Dual-Mode Camera Verification:**
  * **AI Blister Strip Verification (`/api/verify-strip`):** Uses the device camera and multimodal vision to read medicine strip text, confirming the right drug before ingestion and immediately warning the patient and alerting the caregiver if a mismatch is detected.
  * **Offline Color-Fallback Scanner:** Automatically switches to real-time client-side pill color detection when internet connectivity is unavailable.
* **Full-Screen Voice Alarm & Reminders:** Triggers an audible chime, spoken dose instructions, and Web Push reminders when a scheduled dose is due or when a caregiver sends a manual alert.
* **1-Hour Edit Lock Window:** Prevents accidental late changes or double-dosing by locking dose status updates 60 minutes after the scheduled slot time.
* **One-Tap Caregiver Call:** Direct emergency dial button linked to the registered caregiver's phone number.

### 🛡️ Caregiver Portal (Remote Setup, Safety & Live Monitoring)
* **AI Prescription OCR (`/api/parse-rx`):** Snap or upload a photo of a handwritten or printed prescription to automatically extract medicine names, pill counts, Morning/Afternoon/Night schedules, food instructions, and localized audio scripts.
* **Manual Regimen Builder:** Add, customize, or remove medications with custom pill shapes (`round`, `oval`, `capsule`), colors, meal timings, and dose schedules.
* **Automated Regimen Safety Checks (`/api/check-safety`):** Scans active medications for duplicate active ingredients, potential drug interactions, and food-timing conflicts.
* **Real-Time Caregiver → Patient Alerts (`/api/notify-patient`):** Send instant push notifications and trigger the live voice alarm on the patient's device for any scheduled or overdue medicine.
* **Customizable Dose Windows & Escalations:** Configure exact Morning, Afternoon, and Night times, alert delay thresholds, and automated missed-dose alerts (`/api/notify-caregiver` + `/api/cron/dispatch`).
* **7-Day & Monthly Adherence Calendar:** Track daily **Taken**, **Not Taken**, and **Pending** doses in real time across devices.

---

## 🛠️ Tech Stack

* **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons
* **Backend & APIs:** Next.js Route Handlers, Firebase Admin SDK, Google Gemini Vision & Text Models
* **Database & Push:** Cloud Firestore (real-time family state & dose log sync), Firebase Cloud Messaging (Service Worker Web Push)
* **Deployment & Scheduling:** Vercel, `cron-job.org` (1-minute automated reminder dispatcher)

---

## 📁 Project Structure

```text
pill-lens/
├── public/
│   └── firebase-messaging-sw.js     # Background Web Push service worker
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── check-safety/        # AI duplicate & interaction checker
│   │   │   ├── cron/dispatch/       # Scheduled 1-minute dose dispatcher
│   │   │   ├── notify-caregiver/    # Missed/mismatch push alerts to caregiver
│   │   │   ├── notify-patient/      # Live caregiver-to-patient alarm & push
│   │   │   ├── parse-rx/            # Prescription image OCR parser
│   │   │   └── verify-strip/        # Blister-pack camera OCR verifier
│   │   └── page.tsx                 # Dual-portal Patient & Caregiver UI
│   ├── components/
│   │   ├── AlarmOverlay.tsx         # Full-screen voice & chime alarm modal
│   │   ├── DemoTools.tsx            # Presentation/testing controls (?demo=1)
│   │   └── SafetyCard.tsx           # Regimen safety insights card
│   ├── lib/
│   │   ├── firebase.ts              # Client Firebase & Firestore setup
│   │   ├── firebaseAdmin.ts         # Server Firebase Admin & FCM setup
│   │   ├── pillVerifier.ts          # Client-side offline pill color matcher
│   │   ├── push.ts                  # Web Push permission & token manager
│   │   ├── schedule.ts              # Timezone-aware slot & lock calculations
│   │   └── stripVerifier.ts         # Camera frame capture & strip API client
│   └── types/
│       └── medication.ts            # Shared TypeScript interfaces
└── package.json
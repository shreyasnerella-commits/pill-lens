# PillLens — Accessible Medication Companion

## Environment Variables (`.env.local` & Vercel)

Keep your existing Firebase client keys and `GEMINI_API_KEY`, and add:

```env
NEXT_PUBLIC_FIREBASE_VAPID_KEY=your_web_push_vapid_key
FIREBASE_ADMIN_PROJECT_ID=pill-lens-a2339
FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-xxxxx@pill-lens-a2339.iam.gserviceaccount.com
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
CRON_SECRET=choose_a_strong_random_secret
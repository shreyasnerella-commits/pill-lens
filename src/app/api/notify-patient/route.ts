import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb, getAdminMessaging } from '@/lib/firebaseAdmin';
import { DEFAULT_SLOT_TIMES, DEFAULT_TIMEZONE, getScheduledTimeLabel } from '@/lib/schedule';
import { TimeSlot } from '@/types/medication';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      familyId,
      slot,
      drugName,
    }: {
      familyId?: string;
      slot?: TimeSlot;
      drugName?: string;
    } = body || {};

    if (!familyId || !slot) {
      return NextResponse.json({ error: 'Invalid alert payload' }, { status: 400 });
    }

    const db = getAdminDb();
    const familyRef = db.collection('family_accounts').doc(familyId);
    const familySnap = await familyRef.get();
    const family = familySnap.exists ? familySnap.data()! : {};

    const patientName: string = family.patientName || 'Patient';
    const slotTimes = { ...DEFAULT_SLOT_TIMES, ...(family.slotTimes || {}) };
    const timeLabel = getScheduledTimeLabel(slot, slotTimes);
    const alertId = `alert_${Date.now()}`;

    const title = `PillLens · Caregiver Alert`;
    const alertBody = drugName
      ? `${patientName}, please take ${drugName} (${slot} dose scheduled for ${timeLabel}).`
      : `${patientName}, it is time for your ${slot} medicines (${timeLabel}).`;

    // Trigger realtime in-app alarm if the Patient Portal is currently open
    await familyRef.set(
      {
        latestPatientAlert: {
          id: alertId,
          slot,
          drugName: drugName || '',
          title,
          body: alertBody,
          timezone: family.timezone || DEFAULT_TIMEZONE,
          sentAtMs: Date.now(),
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    // Send Web Push notification to all registered Patient devices
    const devicesSnap = await familyRef
      .collection('devices')
      .where('role', '==', 'patient')
      .get();

    if (devicesSnap.empty) {
      return NextResponse.json({ ok: true, sent: 0, inAppTriggered: true });
    }

    const messaging = getAdminMessaging();
    let sent = 0;

    for (const deviceDoc of devicesSnap.docs) {
      try {
        await messaging.send({
          token: deviceDoc.id,
          notification: { title, body: alertBody },
          data: { title, body: alertBody, role: 'patient', slot },
        });
        sent++;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (
          code.includes('registration-token-not-registered') ||
          code.includes('invalid-registration-token') ||
          code.includes('invalid-argument')
        ) {
          await deviceDoc.ref.delete().catch(() => {});
        }
      }
    }

    return NextResponse.json({ ok: true, sent, inAppTriggered: true });
  } catch (error: unknown) {
    console.error('Notify patient error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to alert patient' },
      { status: 500 }
    );
  }
}
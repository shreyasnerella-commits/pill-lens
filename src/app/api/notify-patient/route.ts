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
      userPhone,
      slot,
      drugName,
    }: {
      familyId?: string;
      userPhone?: string;
      slot?: TimeSlot;
      drugName?: string;
    } = body || {};

    if (!familyId || !slot) {
      return NextResponse.json({ error: 'Invalid alert payload' }, { status: 400 });
    }

    const db = getAdminDb();
    let familyRef = db.collection('family_accounts').doc(familyId);
    let familySnap = await familyRef.get();

    // Fallback lookup by patient phone number if deterministic ID was passed
    if (!familySnap.exists && userPhone) {
      const byPhoneSnap = await db
        .collection('family_accounts')
        .where('userPhone', '==', userPhone)
        .limit(1)
        .get();
      if (!byPhoneSnap.empty) {
        familyRef = byPhoneSnap.docs[0].ref;
        familySnap = byPhoneSnap.docs[0];
      }
    }

    const family = familySnap.exists ? familySnap.data()! : {};
    const patientName: string = family.patientName || 'Patient';
    const slotTimes = { ...DEFAULT_SLOT_TIMES, ...(family.slotTimes || {}) };
    const timeLabel = getScheduledTimeLabel(slot, slotTimes);
    const alertId = `alert_${Date.now()}`;

    const title = 'PillLens · Caregiver Alert';
    const alertBody = drugName
      ? `${patientName}, please take ${drugName} (${slot} dose scheduled for ${timeLabel}).`
      : `${patientName}, it is time for your ${slot} medicines (${timeLabel}).`;

    // Write realtime in-app alarm trigger to both the resolved doc and deterministic doc
    const alertPayload = {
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
    };

    await familyRef.set(alertPayload, { merge: true });
    if (familyRef.id !== familyId) {
      await db.collection('family_accounts').doc(familyId).set(alertPayload, { merge: true });
    }

    // Collect Patient FCM tokens from both doc refs (deduplicated)
    const tokenSet = new Set<string>();
    const refsToCheck = [familyRef];
    if (familyRef.id !== familyId) {
      refsToCheck.push(db.collection('family_accounts').doc(familyId));
    }

    for (const ref of refsToCheck) {
      const devicesSnap = await ref.collection('devices').where('role', '==', 'patient').get();
      for (const d of devicesSnap.docs) {
        tokenSet.add(d.id);
      }
    }

    if (tokenSet.size === 0) {
      return NextResponse.json({ ok: true, sent: 0, inAppTriggered: true });
    }

    const messaging = getAdminMessaging();
    let sent = 0;

    for (const token of tokenSet) {
      try {
        await messaging.send({
          token,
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
          for (const ref of refsToCheck) {
            await ref.collection('devices').doc(token).delete().catch(() => {});
          }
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
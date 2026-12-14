import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb, getAdminMessaging } from '@/lib/firebaseAdmin';
import { DEFAULT_TIMEZONE, getZonedNowParts } from '@/lib/schedule';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      familyId,
      medId,
      drugName,
      slot,
      eventType,
      detectedName,
    }: {
      familyId?: string;
      medId?: string;
      drugName?: string;
      slot?: string;
      eventType?: 'missed' | 'mismatch';
      detectedName?: string;
    } = body || {};

    if (!familyId || !medId || !slot || (eventType !== 'missed' && eventType !== 'mismatch')) {
      return NextResponse.json({ error: 'Invalid alert payload' }, { status: 400 });
    }

    const db = getAdminDb();
    const familySnap = await db.collection('family_accounts').doc(familyId).get();
    if (!familySnap.exists) {
      return NextResponse.json({ ok: true, sent: 0, reason: 'Family not found' });
    }

    const family = familySnap.data()!;
    const patientName: string = family.patientName || 'Patient';
    const timeZone: string = family.timezone || DEFAULT_TIMEZONE;
    const zoned = getZonedNowParts(timeZone);
    const timeStr = `${String(zoned.hour).padStart(2, '0')}:${String(zoned.minute).padStart(2, '0')}`;

    const eventId = `${familyId}_${zoned.dateKey}_${medId}_${slot}_${eventType}`;
    try {
      await db.collection('notification_events').doc(eventId).create({
        familyId,
        dateStr: zoned.dateKey,
        medId,
        slot,
        type: eventType,
        sentAt: FieldValue.serverTimestamp(),
      });
    } catch {
      return NextResponse.json({ ok: true, deduplicated: true, sent: 0 });
    }

    const devicesSnap = await db
      .collection('family_accounts')
      .doc(familyId)
      .collection('devices')
      .where('role', '==', 'caregiver')
      .get();

    if (devicesSnap.empty) {
      return NextResponse.json({ ok: true, sent: 0 });
    }

    const messaging = getAdminMessaging();
    const title = `${patientName} — Medication Alert`;
    const problemText =
      eventType === 'mismatch'
        ? `Wrong medicine scanned${detectedName ? ` (${detectedName})` : ''} instead of ${drugName || 'scheduled medicine'}`
        : `Marked ${drugName || 'medicine'} as Not Taken`;
    const alertBody = `${problemText} (${slot} slot at ${timeStr}).`;

    let sent = 0;
    for (const deviceDoc of devicesSnap.docs) {
      try {
        await messaging.send({
          token: deviceDoc.id,
          notification: { title, body: alertBody },
          data: { title, body: alertBody, role: 'caregiver', eventType },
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

    return NextResponse.json({ ok: true, sent });
  } catch (error: unknown) {
    console.error('Notify caregiver error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Notification failed' },
      { status: 500 }
    );
  }
}
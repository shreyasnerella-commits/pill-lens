import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb, getAdminMessaging } from '@/lib/firebaseAdmin';
import {
  DEFAULT_GRACE_MINUTES,
  DEFAULT_SLOT_TIMES,
  DEFAULT_TIMEZONE,
  getScheduledSlotMinutes,
  getScheduledTimeLabel,
  getZonedNowParts,
} from '@/lib/schedule';
import { TimeSlot } from '@/types/medication';

const SLOTS: TimeSlot[] = ['morning', 'afternoon', 'night'];

async function sendToRoleDevices(params: {
  familyId: string;
  role: 'patient' | 'caregiver';
  title: string;
  body: string;
}): Promise<number> {
  const db = getAdminDb();
  const messaging = getAdminMessaging();

  const devicesSnap = await db
    .collection('family_accounts')
    .doc(params.familyId)
    .collection('devices')
    .where('role', '==', params.role)
    .get();

  if (devicesSnap.empty) return 0;

  let sentCount = 0;
  for (const deviceDoc of devicesSnap.docs) {
    const token = deviceDoc.id;
    try {
      await messaging.send({
        token,
        notification: { title: params.title, body: params.body },
        data: { title: params.title, body: params.body, role: params.role },
      });
      sentCount++;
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
  return sentCount;
}

async function claimNotificationEvent(
  eventId: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const db = getAdminDb();
  try {
    await db.collection('notification_events').doc(eventId).create({
      ...payload,
      sentAt: FieldValue.serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  return handleDispatch(req);
}

export async function POST(req: NextRequest) {
  return handleDispatch(req);
}

async function handleDispatch(req: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET;
    const provided =
      req.headers.get('x-cron-secret') ||
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
      req.nextUrl.searchParams.get('secret');

    if (!secret || provided !== secret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getAdminDb();
    const familiesSnap = await db.collection('family_accounts').get();

    let remindersSent = 0;
    let overdueSent = 0;

    for (const familyDoc of familiesSnap.docs) {
      const familyId = familyDoc.id;
      const family = familyDoc.data();
      const patientName: string = family.patientName || 'Patient';
      const timeZone: string = family.timezone || DEFAULT_TIMEZONE;
      const slotTimes = { ...DEFAULT_SLOT_TIMES, ...(family.slotTimes || {}) };
      const graceMinutes: number =
        typeof family.graceMinutes === 'number' ? family.graceMinutes : DEFAULT_GRACE_MINUTES;

      const zonedNow = getZonedNowParts(timeZone);
      const todayKey = zonedNow.dateKey;

      const medsSnap = await db
        .collection('medications')
        .where('familyId', '==', familyId)
        .get();

      if (medsSnap.empty) continue;

      const logsSnap = await db
        .collection('dose_logs')
        .where('familyId', '==', familyId)
        .get();

      const recordedKeys = new Set<string>();
      for (const logDoc of logsSnap.docs) {
        const d = logDoc.data();
        if (d.dateStr === todayKey && (d.status === 'taken' || d.status === 'missed')) {
          recordedKeys.add(`${d.medId}_${d.slot}`);
        }
      }

      for (const medDoc of medsSnap.docs) {
        const med = medDoc.data();
        const medId = medDoc.id;
        const drugName: string = med.drugName || 'Medicine';
        const medSlots: TimeSlot[] = Array.isArray(med.slots) ? med.slots : [];

        let createdDateKey: string | null = null;
        let createdMinutesInZone = 0;
        if (med.createdAt && typeof med.createdAt.toDate === 'function') {
          const createdZoned = getZonedNowParts(timeZone, med.createdAt.toDate());
          createdDateKey = createdZoned.dateKey;
          createdMinutesInZone = createdZoned.minutesSinceMidnight;
        }

        for (const slot of SLOTS) {
          if (!medSlots.includes(slot)) continue;
          if (recordedKeys.has(`${medId}_${slot}`)) continue;

          const scheduledMins = getScheduledSlotMinutes(slot, slotTimes);
          const timeLabel = getScheduledTimeLabel(slot, slotTimes);

          if (createdDateKey === todayKey && createdMinutesInZone > scheduledMins) {
            continue;
          }

          if (zonedNow.minutesSinceMidnight >= scheduledMins) {
            const reminderEventId = `${familyId}_${todayKey}_${medId}_${slot}_reminder`;
            const claimed = await claimNotificationEvent(reminderEventId, {
              familyId,
              dateStr: todayKey,
              medId,
              slot,
              type: 'reminder',
            });

            if (claimed) {
              const count = await sendToRoleDevices({
                familyId,
                role: 'patient',
                title: `PillLens · ${patientName}`,
                body: `Time for ${drugName} (${slot}, ${timeLabel})`,
              });
              remindersSent += count;
            }
          }

          if (zonedNow.minutesSinceMidnight >= scheduledMins + graceMinutes) {
            const overdueEventId = `${familyId}_${todayKey}_${medId}_${slot}_overdue`;
            const claimed = await claimNotificationEvent(overdueEventId, {
              familyId,
              dateStr: todayKey,
              medId,
              slot,
              type: 'overdue',
            });

            if (claimed) {
              const count = await sendToRoleDevices({
                familyId,
                role: 'caregiver',
                title: `${patientName} — Overdue Dose`,
                body: `${drugName} (${slot}) scheduled at ${timeLabel} has not been recorded.`,
              });
              overdueSent += count;
            }
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      familiesChecked: familiesSnap.size,
      remindersSent,
      overdueSent,
    });
  } catch (error: unknown) {
    console.error('Cron dispatch error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Dispatch failed' },
      { status: 500 }
    );
  }
}
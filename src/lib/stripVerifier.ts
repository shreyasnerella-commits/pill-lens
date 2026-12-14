export interface StripVerifyResult {
  readText: string;
  matchedMedicine: string;
  verdict: 'match' | 'mismatch' | 'unreadable';
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

export async function captureAndVerifyStrip(params: {
  video: HTMLVideoElement;
  expectedMedicine: string;
  otherMedicines: string[];
  timeoutMs?: number;
}): Promise<{ ok: true; result: StripVerifyResult } | { ok: false; offlineOrTimeout: boolean; error: string }> {
  const { video, expectedMedicine, otherMedicines, timeoutMs = 10000 } = params;

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, offlineOrTimeout: true, error: 'Offline' };
    }

    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const maxSide = 1024;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, offlineOrTimeout: false, error: 'Canvas unavailable' };
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
    );
    if (!blob) {
      return { ok: false, offlineOrTimeout: false, error: 'Failed to capture image' };
    }

    const formData = new FormData();
    formData.append('image', blob, 'strip.jpg');
    formData.append('expectedMedicine', expectedMedicine);
    formData.append('otherMedicines', JSON.stringify(otherMedicines));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch('/api/verify-strip', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        return { ok: false, offlineOrTimeout: res.status >= 500, error: `HTTP ${res.status}` };
      }

      const data = (await res.json()) as StripVerifyResult;
      return { ok: true, result: data };
    } catch {
      clearTimeout(timer);
      return { ok: false, offlineOrTimeout: true, error: 'Network or timeout' };
    }
  } catch (err: unknown) {
    return {
      ok: false,
      offlineOrTimeout: true,
      error: err instanceof Error ? err.message : 'Capture failed',
    };
  }
}
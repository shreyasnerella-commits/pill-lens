import { MedicationItem } from '@/types/medication';

function rgbToHsv(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (d !== 0) {
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      case b:
        h = ((r - g) / d + 4) * 60;
        break;
    }
  }
  return { h, s, v };
}

function classifyColor(h: number, s: number, v: number): MedicationItem['colorCategory'] {
  if (s < 0.22 && v > 0.65) return 'white';
  if (h >= 40 && h < 70) return 'yellow';
  if (h >= 12 && h < 40) return 'orange';
  if (h >= 315 || h < 12) return 'pink';
  if (h >= 70 && h < 165) return 'green';
  return 'blue';
}

export function verifyPillFrame(
  video: HTMLVideoElement,
  expectedColor: MedicationItem['colorCategory']
): { matched: boolean; detected: MedicationItem['colorCategory'] } {
  const canvas = document.createElement('canvas');
  const size = 60;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { matched: false, detected: 'white' };

  const sx = (video.videoWidth - size) / 2;
  const sy = (video.videoHeight - size) / 2;
  ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

  const { data } = ctx.getImageData(0, 0, size, size);
  let hSum = 0;
  let sSum = 0;
  let vSum = 0;
  let count = 0;

  for (let y = 20; y < 40; y++) {
    for (let x = 20; x < 40; x++) {
      const idx = (y * size + x) * 4;
      const { h, s, v } = rgbToHsv(data[idx], data[idx + 1], data[idx + 2]);
      hSum += h;
      sSum += s;
      vSum += v;
      count++;
    }
  }

  const detected = classifyColor(hSum / count, sSum / count, vSum / count);
  return { matched: detected === expectedColor, detected };
}
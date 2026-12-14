import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY missing' }, { status: 500 });
    }

    const formData = await req.formData();
    const file = formData.get('image') as File | null;
    const expectedMedicine = String(formData.get('expectedMedicine') || '').trim();
    const otherMedicinesRaw = String(formData.get('otherMedicines') || '[]');

    if (!file || !expectedMedicine) {
      return NextResponse.json({ error: 'Missing image or expected medicine' }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Image exceeds 4 MB limit' }, { status: 413 });
    }

    let otherMedicines: string[] = [];
    try {
      const parsed = JSON.parse(otherMedicinesRaw);
      if (Array.isArray(parsed)) otherMedicines = parsed.map(String);
    } catch {
      otherMedicines = [];
    }

    const bytes = await file.arrayBuffer();
    const base64Image = Buffer.from(bytes).toString('base64');

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: {
            mimeType: file.type || 'image/jpeg',
            data: base64Image,
          },
        },
        `You are verifying a medicine blister strip or box from printed text ONLY.
Expected medicine: "${expectedMedicine}"
Patient's other active medicines: ${JSON.stringify(otherMedicines)}

Rules:
1. Read ONLY printed text visible on the strip/box. NEVER guess from pill color, shape, or packaging appearance.
2. Tolerate brand-vs-strength formatting differences (e.g., "Paracetamol IP 650 mg" matches "Paracetamol 650mg"), but NEVER treat different active drugs or clearly wrong strengths as a match.
3. If the printed name is blurry, cut off, obscured, or absent, return verdict "unreadable" and confidence "low".
4. If the printed name clearly corresponds to a different medicine (either from the patient's other active medicines or another drug altogether), return verdict "mismatch".`,
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            readText: { type: Type.STRING },
            matchedMedicine: { type: Type.STRING },
            verdict: { type: Type.STRING, enum: ['match', 'mismatch', 'unreadable'] },
            confidence: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
            reason: { type: Type.STRING },
          },
          required: ['readText', 'matchedMedicine', 'verdict', 'confidence', 'reason'],
        },
      },
    });

    const rawText = (response.text || '{}').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(rawText);

    const validVerdicts = ['match', 'mismatch', 'unreadable'];
    const validConf = ['high', 'medium', 'low'];

    if (!validVerdicts.includes(parsed.verdict) || !validConf.includes(parsed.confidence)) {
      return NextResponse.json({
        readText: '',
        matchedMedicine: 'none',
        verdict: 'unreadable',
        confidence: 'low',
        reason: 'Could not read printed text clearly.',
      });
    }

    return NextResponse.json({
      readText: String(parsed.readText || ''),
      matchedMedicine: String(parsed.matchedMedicine || 'none'),
      verdict: parsed.verdict,
      confidence: parsed.confidence,
      reason: String(parsed.reason || ''),
    });
  } catch (error: unknown) {
    console.error('Strip verify error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Strip verification failed' },
      { status: 500 }
    );
  }
}
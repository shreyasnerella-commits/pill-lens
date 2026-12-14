import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is missing in .env.local. Restart npm run dev after adding it.' },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const formData = await req.formData();
    const file = formData.get('image') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No image provided' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const base64Image = Buffer.from(bytes).toString('base64');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: {
            mimeType: file.type || 'image/jpeg',
            data: base64Image,
          },
        },
        `Extract all prescribed medicines from this prescription or medicine strip photo.
         CRITICAL RULES:
         1. "dosageCount" MUST be the number of pills taken in ONE single sitting/period (for example, "1-0-1" means dosageCount is 1 and slots is ["morning", "night"] — NEVER sum them to 2).
         2. Infer pill color and shape (round, oval, or capsule) based on standard Indian pharmacy tablets/capsules if not written.
         3. In "audioScripts", write ONLY the single-dose instruction without mentioning a specific time of day (e.g., "Take 1 yellow round tablet after food" in English, Tamil, Hindi, and Telugu), because the app automatically announces the current time period.`,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              drugName: { type: Type.STRING },
              dosageCount: { type: Type.INTEGER },
              slots: {
                type: Type.ARRAY,
                items: { type: Type.STRING, enum: ['morning', 'afternoon', 'night'] },
              },
              afterFood: { type: Type.BOOLEAN },
              colorHex: { type: Type.STRING },
              colorCategory: {
                type: Type.STRING,
                enum: ['white', 'yellow', 'orange', 'pink', 'blue', 'green'],
              },
              shape: { type: Type.STRING, enum: ['round', 'oval', 'capsule'] },
              audioScripts: {
                type: Type.OBJECT,
                properties: {
                  'en-IN': { type: Type.STRING },
                  'ta-IN': { type: Type.STRING },
                  'hi-IN': { type: Type.STRING },
                  'te-IN': { type: Type.STRING },
                },
                required: ['en-IN', 'ta-IN', 'hi-IN', 'te-IN'],
              },
            },
            required: [
              'drugName',
              'dosageCount',
              'slots',
              'afterFood',
              'colorHex',
              'colorCategory',
              'shape',
              'audioScripts',
            ],
          },
        },
      },
    });

    const rawText = (response.text || '[]').replace(/```json|```/g, '').trim();
    const medications = JSON.parse(rawText);
    return NextResponse.json({ medications });
  } catch (error: unknown) {
    console.error('Prescription parse error:', error);
    const message = error instanceof Error ? error.message : 'Failed to parse prescription';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
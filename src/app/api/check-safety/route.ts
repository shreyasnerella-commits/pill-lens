import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

interface MedInput {
  drugName: string;
  dosageCount: number;
  slots: string[];
  afterFood: boolean;
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY missing' }, { status: 500 });
    }

    const body = await req.json();
    const medications: MedInput[] = Array.isArray(body?.medications) ? body.medications : [];

    if (medications.length === 0) {
      return NextResponse.json({
        genericsByDrug: {},
        flags: [],
      });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        `Analyze this patient medication regimen for a caregiver safety review:
${JSON.stringify(medications, null, 2)}

Instructions:
1. For each medicine, identify its primary active generic ingredient(s) (mapping common Indian brand names, e.g., Dolo 650 -> Paracetamol, Augmentin -> Amoxicillin + Clavulanic Acid).
2. Identify potential safety flags ONLY when well-established:
   - duplicate_ingredient: two medicines sharing the same active ingredient.
   - dose_range: unusually high single-sitting or daily pill count for standard adult outpatient dosing.
   - interaction: well-known clinically significant drug-drug interaction.
   - timing: notable food/spacing consideration (e.g., NSAID on empty stomach if marked before food).
   - note: brief helpful pharmacist check note if relevant.
3. Do NOT invent problems. Return an empty flags array when unsure.
4. NEVER recommend stopping, skipping, or changing a dose. Every flag's "action" must be: "Confirm with the prescribing doctor or pharmacist before making any changes."`,
      ],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            generics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  drugName: { type: Type.STRING },
                  genericName: { type: Type.STRING },
                },
                required: ['drugName', 'genericName'],
              },
            },
            flags: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    enum: ['duplicate_ingredient', 'dose_range', 'interaction', 'timing', 'note'],
                  },
                  severity: {
                    type: Type.STRING,
                    enum: ['info', 'caution', 'warning'],
                  },
                  medicines: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  message: { type: Type.STRING },
                  action: { type: Type.STRING },
                },
                required: ['type', 'severity', 'medicines', 'message', 'action'],
              },
            },
          },
          required: ['generics', 'flags'],
        },
      },
    });

    const rawText = (response.text || '{}').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(rawText);

    const genericsByDrug: Record<string, string> = {};
    if (Array.isArray(parsed.generics)) {
      for (const item of parsed.generics) {
        if (item?.drugName && item?.genericName) {
          genericsByDrug[String(item.drugName)] = String(item.genericName);
        }
      }
    }

    const flags = Array.isArray(parsed.flags)
      ? parsed.flags.map((f: Record<string, unknown>) => ({
          type: f.type || 'note',
          severity: f.severity || 'info',
          medicines: Array.isArray(f.medicines) ? f.medicines.map(String) : [],
          message: String(f.message || ''),
          action: 'Confirm with the prescribing doctor or pharmacist before making any changes.',
        }))
      : [];

    return NextResponse.json({ genericsByDrug, flags });
  } catch (error: unknown) {
    console.error('Safety check error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Safety check failed' },
      { status: 500 }
    );
  }
}
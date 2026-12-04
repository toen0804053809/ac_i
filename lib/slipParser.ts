export interface ParsedSlipResult {
  isSlip: boolean;
  amount: number;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  bankSource: string;
  category: string;
  note: string;
  transactionDate?: string;
}

const VALID_CATEGORIES = [
  'อาหารและเครื่องดื่ม',
  'การเดินทาง',
  'ช้อปปิ้ง',
  'บิลและสาธารณูปโภค',
  'สุขภาพและความงาม',
  'ความบันเทิง',
  'เงินเดือนและรายได้',
  'โอนย้ายบัญชี',
  'อื่นๆ',
];

async function callGeminiVision(
  apiKey: string,
  model: string,
  mimeType: string,
  base64Data: string
): Promise<Response> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = `คุณคือผู้ช่วยอ่านสลิปโอนเงินและใบเสร็จของประเทศไทย
จงวิเคราะห์รูปภาพนี้แล้วตอบกลับเป็น JSON เท่านั้นตามโครงสร้างนี้:
{
  "isSlip": boolean (true ถ้ารูปนี้เป็นสลิปโอนเงิน, e-Slip, ใบเสร็จรับเงิน หรือแจ้งเตือนธุรกรรมทางการเงิน),
  "amount": number (ยอดเงินเป็นตัวเลขทศนิยม เช่น 150.50 ห้ามใส่คอมม่า หากไม่ใช่สลิปให้ใส่ 0),
  "type": "EXPENSE" | "INCOME" | "TRANSFER" (สลิปโอนเงินออกหรือใบเสร็จซื้อของปกติคือ "EXPENSE", สลิปรายการรับเงินคือ "INCOME", ถ้าโอนเข้าชื่อบัญชีคนเดียวกันคือ "TRANSFER"),
  "bankSource": string (เช่น "KBank", "SCB", "Krungthai", "TTB", "Bangkok Bank", "Krungsri", "GSB", "TrueMoney", "PromptPay", หรือ "LINE Slip AI"),
  "category": string (เลือก 1 ค่าจาก: ${VALID_CATEGORIES.join(', ')}),
  "note": string (สรุปสั้นๆ ภาษาไทย เช่น "โอนให้ นายสมชาย" หรือ "ชำระค่าอาหาร ร้าน ABC" ไม่เกิน 100 ตัวอักษร),
  "transactionDate": string (ISO 8601 datetime พร้อมโซนเวลา +07:00 เช่น "2026-12-04T09:30:00+07:00" หากไม่เห็นเวลาให้ใส่ "")
}`;

  return fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });
}

export async function parseSlipFromLineImage(
  messageId: string,
  lineAccessToken: string
): Promise<{ ok: true; data: ParsedSlipResult } | { ok: false; error: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'GEMINI_API_KEY_NOT_SET' };
  }

  // 1. ดาวน์โหลดรูปภาพจาก LINE Messaging API
  const imageRes = await fetch(
    `https://api-data.line.me/v2/bot/message/${encodeURIComponent(messageId)}/content`,
    {
      headers: { Authorization: `Bearer ${lineAccessToken}` },
    }
  );

  if (!imageRes.ok) {
    return { ok: false, error: `ไม่สามารถดาวน์โหลดรูปจาก LINE ได้ (${imageRes.status})` };
  }

  const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
  const arrayBuffer = await imageRes.arrayBuffer();
  const base64Data = Buffer.from(arrayBuffer).toString('base64');

  // 2. ส่งให้ Gemini Vision วิเคราะห์ (ลอง gemini-2.5-flash ก่อน ถ้าไม่ได้สลับไป gemini-2.0-flash)
  let geminiRes = await callGeminiVision(apiKey, 'gemini-2.5-flash', contentType, base64Data);
  if (!geminiRes.ok) {
    geminiRes = await callGeminiVision(apiKey, 'gemini-2.0-flash', contentType, base64Data);
  }

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    console.error('Gemini Vision API error:', errText);
    return { ok: false, error: `Gemini API ตอบกลับผิดพลาด (${geminiRes.status})` };
  }

  const geminiJson = await geminiRes.json();
  const rawText: string =
    geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';

  if (!rawText) {
    return { ok: false, error: 'AI ไม่สามารถอ่านข้อมูลจากรูปภาพนี้ได้' };
  }

  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned);
    const amount = Number(parsed.amount);

    if (!parsed.isSlip || isNaN(amount) || amount <= 0) {
      return {
        ok: true,
        data: {
          isSlip: false,
          amount: 0,
          type: 'EXPENSE',
          bankSource: 'LINE Slip AI',
          category: 'อื่นๆ',
          note: '',
        },
      };
    }

    const type: 'INCOME' | 'EXPENSE' | 'TRANSFER' =
      parsed.type === 'INCOME' || parsed.type === 'TRANSFER' ? parsed.type : 'EXPENSE';

    const category = VALID_CATEGORIES.includes(parsed.category)
      ? parsed.category
      : type === 'INCOME'
        ? 'เงินเดือนและรายได้'
        : type === 'TRANSFER'
          ? 'โอนย้ายบัญชี'
          : 'อื่นๆ';

    let validIsoDate: string | undefined;
    if (typeof parsed.transactionDate === 'string' && parsed.transactionDate.trim()) {
      const d = new Date(parsed.transactionDate);
      if (!isNaN(d.getTime())) {
        validIsoDate = d.toISOString();
      }
    }

    return {
      ok: true,
      data: {
        isSlip: true,
        amount,
        type,
        bankSource: typeof parsed.bankSource === 'string' && parsed.bankSource.trim()
          ? parsed.bankSource.trim()
          : 'LINE Slip AI',
        category,
        note: typeof parsed.note === 'string' && parsed.note.trim()
          ? `[Slip AI] ${parsed.note.trim()}`
          : '[Slip AI] บันทึกจากรูปสลิป',
        transactionDate: validIsoDate,
      },
    };
  } catch (err) {
    console.error('Failed to parse Gemini JSON:', rawText, err);
    return { ok: false, error: 'รูปแบบข้อมูลที่ AI ส่งกลับมาไม่ถูกต้อง' };
  }
}

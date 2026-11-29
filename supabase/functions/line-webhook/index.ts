// ========================================================
// Supabase Edge Function: line-webhook
// Deno Runtime (ใช้งานได้ฟรีบน Supabase Edge Functions)
// Deploy ด้วยคำสั่ง: supabase functions deploy line-webhook --no-verify-jwt
// ========================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const LINE_CHANNEL_SECRET = Deno.env.get('LINE_CHANNEL_SECRET') || '';
const LINE_CHANNEL_ACCESS_TOKEN = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN') || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// คำนวณ HMAC-SHA256 signature ใน Deno
async function verifySignature(body: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  const base64Signature = btoa(String.fromCharCode(...new Uint8Array(signatureBytes)));
  return base64Signature === signature;
}

// Regex Parser สำหรับภาษาไทย
function parseMessage(text: string) {
  const cleanText = text.trim();
  const lowerText = cleanText.toLowerCase();

  // ตรวจสอบธนาคาร
  let bankSource = 'LINE Sync';
  if (/kbank|กสิกร/i.test(cleanText)) bankSource = 'KBank';
  else if (/scb|ไทยพาณิชย์/i.test(cleanText)) bankSource = 'SCB';
  else if (/ktb|กรุงไทย/i.test(cleanText)) bankSource = 'Krungthai';
  else if (/ttb|ทีทีบี/i.test(cleanText)) bankSource = 'TTB';
  else if (/promptpay|พร้อมเพย์/i.test(cleanText)) bankSource = 'PromptPay';

  // ตรวจสอบจำนวนเงิน
  let amount: number | null = null;
  const match = cleanText.match(/(?:[^\d,]|^)([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/);
  if (match && match[1]) {
    amount = parseFloat(match[1].replace(/,/g, ''));
  }

  if (!amount || isNaN(amount) || amount <= 0) return null;

  // ตรวจสอบประเภท INCOME หรือ EXPENSE
  let type: 'INCOME' | 'EXPENSE' = 'EXPENSE';
  const incomeKeywords = ['รับโอน', 'เงินเข้า', 'ได้รับเงิน', 'รับเงิน', 'เงินเดือน', 'โบนัส', 'รายรับ', 'cashback', 'deposit'];
  if (cleanText.startsWith('+') || incomeKeywords.some(kw => lowerText.includes(kw))) {
    type = 'INCOME';
  }

  // หมวดหมู่
  let category = type === 'INCOME' ? 'เงินเดือนและรายได้' : 'อื่นๆ';
  if (/ข้าว|อาหาร|ก๋วยเตี๋ยว|กาแฟ|หมูกระทะ|เซเว่น|ขนม|lineman|grabfood/i.test(lowerText)) {
    category = 'อาหารและเครื่องดื่ม';
  } else if (/bts|mrt|ค่ารถ|น้ำมัน|ทางด่วน|taxi|grab|bolt/i.test(lowerText)) {
    category = 'การเดินทาง';
  } else if (/ซื้อของ|shopee|lazada|เสื้อ|รองเท้า|shopping/i.test(lowerText)) {
    category = 'ช้อปปิ้ง';
  } else if (/ค่าไฟ|ค่าน้ำ|ค่าเน็ต|ค่าห้อง|ค่าบ้าน/i.test(lowerText)) {
    category = 'บิลและสาธารณูปโภค';
  }

  return { amount, type, category, bankSource, rawMessage: cleanText };
}

serve(async (req) => {
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ status: 'ok', service: 'Supabase Edge Function LINE Webhook' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-line-signature');

    if (LINE_CHANNEL_SECRET) {
      const isValid = await verifySignature(rawBody, signature, LINE_CHANNEL_SECRET);
      if (!isValid) {
        return new Response('Invalid Signature', { status: 401 });
      }
    }

    const payload = JSON.parse(rawBody);
    const events = payload.events || [];

    for (const event of events) {
      if (event.type === 'message' && event.message?.type === 'text') {
        const text = event.message.text.trim();
        const parsed = parseMessage(text);

        if (parsed) {
          await supabase.from('transactions').insert([{
            amount: parsed.amount,
            type: parsed.type,
            category: parsed.category,
            bank_source: parsed.bankSource,
            raw_message: text,
            transaction_date: new Date(event.timestamp || Date.now()).toISOString(),
          }]);

          if (LINE_CHANNEL_ACCESS_TOKEN && event.replyToken) {
            await fetch('https://api.line.me/v2/bot/message/reply', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${LINE_CHANNEL_ACCESS_TOKEN}`,
              },
              body: JSON.stringify({
                replyToken: event.replyToken,
                messages: [{
                  type: 'text',
                  text: `✅ บันทึกสำเร็จ!\n📌 ${parsed.type === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}: ฿${parsed.amount.toLocaleString()}\n🏷️ หมวดหมู่: ${parsed.category}`,
                }],
              }),
            });
          }
        }
      }
    }

    return new Response(JSON.stringify({ status: 'ok' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});

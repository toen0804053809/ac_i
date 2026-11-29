import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseServer } from '@/lib/supabaseServer';
import { parseTransactionMessage } from '@/lib/parser';

// ตรวจสอบความถูกต้องของ LINE Signature ด้วย HMAC-SHA256
function verifyLineSignature(body: string, signature: string | null, channelSecret: string): boolean {
  if (!signature || !channelSecret) return false;
  const cleanSecret = channelSecret.trim();
  const cleanSignature = signature.trim();
  const hash = crypto
    .createHmac('sha256', cleanSecret)
    .update(Buffer.from(body, 'utf8'))
    .digest('base64');
  return hash === cleanSignature;
}

// ฟังก์ชันส่งข้อความตอบกลับ LINE (Reply Message)
async function sendLineReply(replyToken: string, text: string, accessToken: string) {
  if (!accessToken || !replyToken) return;

  try {
    const res = await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        replyToken,
        messages: [{ type: 'text', text }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('Failed to send LINE reply:', errText);
    }
  } catch (err) {
    console.error('Error sending LINE reply:', err);
  }
}

// Helper: ดึงสรุปยอดปัจจุบัน
async function getCurrentSummaryText(): Promise<string> {
  const { data, error } = await supabaseServer
    .from('transactions')
    .select('type, amount');

  if (error || !data) return '❌ เกิดข้อผิดพลาดในการดึงข้อมูลสรุป';

  let totalIncome = 0;
  let totalExpense = 0;

  for (const item of data) {
    const amt = Number(item.amount) || 0;
    if (item.type === 'INCOME') totalIncome += amt;
    else if (item.type === 'EXPENSE') totalExpense += amt;
  }

  const balance = totalIncome - totalExpense;

  return `📊 สรุปยอดเงินปัจจุบัน\n` +
    `--------------------------\n` +
    `🟢 รายรับรวม: ฿${totalIncome.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
    `🔴 รายจ่ายรวม: ฿${totalExpense.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
    `💰 คงเหลือสุทธิ: ฿${balance.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
    `--------------------------\n` +
    `📈 รายการทั้งหมด: ${data.length} รายการ`;
}

// POST /api/line-webhook
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-line-signature');
    const isSimulator = request.headers.get('x-is-simulator') === 'true';
    const channelSecret = (process.env.LINE_CHANNEL_SECRET || '').trim();
    const channelAccessToken = (process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();

    // 1. ตรวจสอบ Signature ถ้ามีการกำหนด LINE_CHANNEL_SECRET ไว้ (ยกเว้นกรณีจำลองจากกล่อง Simulator บนเว็บ)
    if (!isSimulator && channelSecret && !verifyLineSignature(rawBody, signature, channelSecret)) {
      console.warn('LINE Signature verification failed');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const events = payload.events || [];

    // วนลูปประมวลผลข้อความแต่ละ Event จาก LINE
    for (const event of events) {
      if (event.type === 'message' && event.message?.type === 'text') {
        const text: string = event.message.text.trim();
        const replyToken: string = event.replyToken;

        // ดักคำสั่งขอสรุปยอด
        if (/^(สรุป|ยอดเงิน|ดูยอด|คงเหลือ|balance|summary)/i.test(text)) {
          const summaryMsg = await getCurrentSummaryText();
          await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          continue;
        }

        // 2. แกะข้อมูลด้วย Regex Parser
        const parsed = parseTransactionMessage(text, 'LINE Sync');

        if (parsed) {
          // 3. บันทึกลงตาราง transactions ใน Supabase
          const dateObj = event.timestamp ? new Date(event.timestamp) : new Date();
          const newRow = {
            transaction_date: dateObj.toISOString(),
            type: parsed.type,
            amount: parsed.amount,
            category: parsed.category,
            bank_source: parsed.bankSource,
            raw_message: text,
          };

          const { error: insertError } = await supabaseServer
            .from('transactions')
            .insert([newRow]);

          if (insertError) {
            console.error('Supabase save error:', insertError);
            if (!isSimulator) {
              await sendLineReply(
                replyToken,
                `⚠️ บันทึกลงฐานข้อมูลไม่สำเร็จ: ${insertError.message}`,
                channelAccessToken
              );
            }
          } else {
            // ส่งข้อความแจ้งเตือนกลับผู้ใช้ว่าบันทึกสำเร็จ (ถ้าไม่ใช่การจำลอง)
            if (!isSimulator) {
              const typeLabel = parsed.type === 'INCOME' ? 'รายรับ 🟢' : 'รายจ่าย 🔴';
              const formattedDate = dateObj.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
              const replyMsg =
                `✅ บันทึกรายการสำเร็จ!\n` +
                `--------------------------\n` +
                `📌 ประเภท: ${typeLabel}\n` +
                `💵 จำนวนเงิน: ฿${parsed.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
                `🏷️ หมวดหมู่: ${parsed.category}\n` +
                `🏦 ที่มา: ${parsed.bankSource}\n` +
                `🕒 เวลา: ${formattedDate}\n` +
                `--------------------------\n` +
                `💡 พิมพ์ "สรุป" เพื่อดูยอดเงินคงเหลือ`;

              await sendLineReply(replyToken, replyMsg, channelAccessToken);
            }
          }
        } else {
          // ถ้าเป็นข้อความทั่วไปที่ไม่มียอดเงิน
          if (!isSimulator) {
            const guideMsg =
              `🤖 ระบบบัญชีบันทึกอัตโนมัติ\n` +
              `⚠️ ไม่พบตัวเลขยอดเงินในข้อความ\n\n` +
              `💡 ตัวอย่างการบันทึก:\n` +
              `• ข้าวเที่ยง 60\n` +
              `• ค่ากาแฟ 65\n` +
              `• +เงินเดือน 35000\n` +
              `• หรือส่งต่อข้อความ SMS/แจ้งเตือนจากธนาคาร`;

            await sendLineReply(replyToken, guideMsg, channelAccessToken);
          }
        }
      }
    }

    return NextResponse.json({ status: 'ok', processed: events.length });
  } catch (err: unknown) {
    console.error('Webhook processing error:', err);
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// GET /api/line-webhook สำหรับทดสอบการเชื่อมต่อ endpoint
export async function GET() {
  return NextResponse.json({
    status: 'online',
    service: 'LINE Webhook Accounting Endpoint',
    timestamp: new Date().toISOString(),
  });
}

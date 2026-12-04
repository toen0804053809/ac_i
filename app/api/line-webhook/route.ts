import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseServer } from '@/lib/supabaseServer';
import { parseTransactionMessage } from '@/lib/parser';
import { parseSlipFromLineImage } from '@/lib/slipParser';
import {
  buildSummaryText,
  checkBudgetWarning,
  resolveOwnerFromLineUserId,
} from '@/lib/summaryHelper';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';

function isMissingOwnerColumnError(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes('owner_name') && (lower.includes('does not exist') || lower.includes('schema cache'));
}

async function insertTransactionSafe(row: Record<string, unknown>) {
  const first = await supabaseServer.from('transactions').insert([row]);
  if (first.error && isMissingOwnerColumnError(first.error.message)) {
    const { owner_name: _o, ...withoutOwner } = row;
    return supabaseServer.from('transactions').insert([withoutOwner]);
  }
  return first;
}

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

// ลบรายการล่าสุด 1 รายการ (คำสั่ง "ยกเลิก" / "undo")
async function undoLatestTransaction(): Promise<string> {
  const { data: latest, error: fetchErr } = await supabaseServer
    .from('transactions')
    .select('*')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchErr) {
    return `❌ ไม่สามารถดึงรายการล่าสุดได้: ${fetchErr.message}`;
  }
  if (!latest) {
    return '⚠️ ไม่มีรายการในระบบให้ยกเลิกครับ';
  }

  const { error: delErr } = await supabaseServer
    .from('transactions')
    .delete()
    .eq('id', latest.id);

  if (delErr) {
    return `❌ ลบรายการไม่สำเร็จ: ${delErr.message}`;
  }

  const typeLabel =
    latest.type === 'INCOME' ? 'รายรับ 🟢' : latest.type === 'TRANSFER' ? 'โอนย้าย 🔄' : 'รายจ่าย 🔴';

  return (
    `🗑️ ยกเลิกรายการล่าสุดสำเร็จ!\n` +
    `--------------------------\n` +
    `👤 เจ้าของ: ${latest.owner_name || 'ณัฐวุฒิ'}\n` +
    `📌 ประเภท: ${typeLabel}\n` +
    `💵 จำนวนเงิน: ฿${Number(latest.amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
    `🏷️ หมวดหมู่: ${latest.category}\n` +
    `📝 รายละเอียด: ${latest.raw_message || '-'}`
  );
}

// POST /api/line-webhook
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-line-signature');
    const wantsSimulator = request.headers.get('x-is-simulator') === 'true';

    // ความปลอดภัย: อนุญาตโหมดจำลองเฉพาะผู้ที่ล็อกอินหน้าเว็บแล้วเท่านั้น
    let isAuthorizedSimulator = false;
    if (wantsSimulator) {
      const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      const session = await verifySessionToken(sessionToken);
      isAuthorizedSimulator = Boolean(session);
    }

    const simulatorOwner = isAuthorizedSimulator
      ? decodeURIComponent(request.headers.get('x-simulator-owner') || '').trim()
      : '';

    const channelSecret = (process.env.LINE_CHANNEL_SECRET || '').trim();
    const channelAccessToken = (process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();

    if (!isAuthorizedSimulator && channelSecret && !verifyLineSignature(rawBody, signature, channelSecret)) {
      console.warn('LINE Signature verification failed');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const events = payload.events || [];

    for (const event of events) {
      const replyToken: string = event.replyToken;
      const senderUserId: string | undefined = event.source?.userId;
      const ownerName = simulatorOwner || resolveOwnerFromLineUserId(senderUserId);

      // ================================================================
      // กรณีที่ 1: ผู้ใช้ส่ง "รูปภาพสลิปโอนเงิน" (Image Slip OCR via Gemini)
      // ================================================================
      if (event.type === 'message' && event.message?.type === 'image') {
        const messageId: string = event.message.id;
        const slipRes = await parseSlipFromLineImage(messageId, channelAccessToken);

        if (!slipRes.ok) {
          if (slipRes.error === 'GEMINI_API_KEY_NOT_SET') {
            await sendLineReply(
              replyToken,
              `📸 ได้รับรูปภาพแล้วครับ!\n\nหากต้องการให้บอทอ่านรูปสลิปโอนเงินอัตโนมัติ กรุณาเพิ่มตัวแปร GEMINI_API_KEY (ฟรีจาก Google AI Studio) บน Vercel แล้ว Redeploy ครับ`,
              channelAccessToken
            );
          } else {
            await sendLineReply(replyToken, `⚠️ อ่านรูปสลิปไม่สำเร็จ: ${slipRes.error}`, channelAccessToken);
          }
          continue;
        }

        if (!slipRes.data.isSlip) {
          await sendLineReply(
            replyToken,
            `🖼️ รูปภาพนี้ไม่ใช่สลิปโอนเงินหรือใบเสร็จ จึงไม่ได้บันทึกลงบัญชีครับ`,
            channelAccessToken
          );
          continue;
        }

        const slip = slipRes.data;
        const txDate = slip.transactionDate || new Date(event.timestamp || Date.now()).toISOString();

        const { error: insertErr } = await insertTransactionSafe({
          transaction_date: txDate,
          type: slip.type,
          amount: slip.amount,
          category: slip.category,
          bank_source: slip.bankSource,
          owner_name: ownerName,
          raw_message: slip.note,
        });

        if (insertErr) {
          await sendLineReply(
            replyToken,
            `⚠️ บันทึกสลิปไม่สำเร็จ: ${insertErr.message}`,
            channelAccessToken
          );
          continue;
        }

        const typeLabel =
          slip.type === 'INCOME' ? 'รายรับ 🟢' : slip.type === 'TRANSFER' ? 'โอนย้ายบัญชี 🔄' : 'รายจ่าย 🔴';
        const budgetWarning = slip.type === 'EXPENSE' ? await checkBudgetWarning(slip.category) : null;

        let replyMsg =
          `✅ อ่านสลิปและบันทึกสำเร็จ!\n` +
          `--------------------------\n` +
          `👤 เจ้าของ: ${ownerName}\n` +
          `📌 ประเภท: ${typeLabel}\n` +
          `💵 จำนวนเงิน: ฿${slip.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
          `🏷️ หมวดหมู่: ${slip.category}\n` +
          `🏦 ธนาคาร: ${slip.bankSource}\n` +
          `📝 บันทึก: ${slip.note}`;

        if (budgetWarning) {
          replyMsg += `\n--------------------------\n${budgetWarning}`;
        }

        await sendLineReply(replyToken, replyMsg, channelAccessToken);
        continue;
      }

      // ================================================================
      // กรณีที่ 2: ผู้ใช้ส่ง "ข้อความ"
      // ================================================================
      if (event.type === 'message' && event.message?.type === 'text') {
        const text: string = event.message.text.trim();

        // คำสั่งดู User ID ของตัวเอง
        if (/^(myid|userid|ไอดี|รหัสผู้ใช้)$/i.test(text)) {
          const uid = senderUserId || 'ไม่พบ User ID';
          if (!isAuthorizedSimulator) {
            await sendLineReply(
              replyToken,
              `🆔 LINE User ID ของคุณคือ:\n${uid}\n\n` +
                `👤 ชื่อที่ระบบจับคู่ตอนนี้: ${ownerName}\n\n` +
                `💡 นำไปตั้งค่าบน Vercel:\n` +
                `• LINE_USER_ID = รหัสของ ณัฐวุฒิ\n` +
                `• LINE_PARTNER_USER_ID = รหัสของ ธัญญานุช`,
              channelAccessToken
            );
          }
          continue;
        }

        // คำสั่งช่วยเหลือ
        if (/^(help|ช่วยเหลือ|คำสั่ง|\?)$/i.test(text)) {
          if (!isAuthorizedSimulator) {
            await sendLineReply(
              replyToken,
              `🤖 คำสั่งทั้งหมดของ SmartLedger Bot\n` +
                `--------------------------\n` +
                `📝 บันทึกรายจ่าย: "ข้าวเที่ยง 65", "กาแฟ 80"\n` +
                `💰 บันทึกรายรับ: "+เงินเดือน 35000", "รับโอน 500"\n` +
                `🔄 โอนย้ายบัญชี: "โอนย้าย 5000"\n` +
                `📸 ส่งรูปสลิปโอนเงิน: AI อ่านและบันทึกให้ทันที\n` +
                `--------------------------\n` +
                `👤 "สรุปของฉัน" — ดูสรุปเดือนนี้เฉพาะของคุณ\n` +
                `📅 "สรุปวันนี้" — ดูยอดรวมวันนี้\n` +
                `📆 "สรุปเดือนนี้" — ดูยอดรวมเดือนนี้\n` +
                `📊 "สรุป" — ดูยอดรวมทั้งหมด (แยก 2 คน)\n` +
                `🗑️ "ยกเลิก" — ลบรายการล่าสุดที่เพิ่งบันทึก\n` +
                `🆔 "myid" — ดูรหัส LINE User ID`,
              channelAccessToken
            );
          }
          continue;
        }

        // คำสั่งยกเลิกรายการล่าสุด
        if (/^(ยกเลิก|ลบรายการล่าสุด|undo)$/i.test(text)) {
          const undoMsg = await undoLatestTransaction();
          if (!isAuthorizedSimulator) {
            await sendLineReply(replyToken, undoMsg, channelAccessToken);
          }
          continue;
        }

        // คำสั่งสรุปเฉพาะของผู้ส่ง ("สรุปของฉัน" / "ยอดของฉัน")
        if (/^(สรุปของฉัน|ยอดของฉัน|ของฉัน)$/i.test(text)) {
          const summaryMsg = await buildSummaryText('month', ownerName);
          if (!isAuthorizedSimulator) {
            await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          }
          continue;
        }

        // คำสั่งสรุปเจาะจงชื่อคน
        if (/^สรุป\s*ณัฐวุฒิ$/i.test(text)) {
          const summaryMsg = await buildSummaryText('month', 'ณัฐวุฒิ');
          if (!isAuthorizedSimulator) await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          continue;
        }
        if (/^สรุป\s*ธัญญานุช$/i.test(text)) {
          const summaryMsg = await buildSummaryText('month', 'ธัญญานุช');
          if (!isAuthorizedSimulator) await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          continue;
        }

        // คำสั่งสรุปยอดวันนี้
        if (/^(สรุปวันนี้|ยอดวันนี้|วันนี้|today)$/i.test(text)) {
          const summaryMsg = await buildSummaryText('today');
          if (!isAuthorizedSimulator) {
            await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          }
          continue;
        }

        // คำสั่งสรุปยอดเดือนนี้
        if (/^(สรุปเดือนนี้|ยอดเดือนนี้|เดือนนี้|month)$/i.test(text)) {
          const summaryMsg = await buildSummaryText('month');
          if (!isAuthorizedSimulator) {
            await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          }
          continue;
        }

        // คำสั่งสรุปยอดรวมทั้งหมด
        if (/^(สรุป|สรุปทั้งหมด|ยอดเงิน|ดูยอด|คงเหลือ|balance|summary)/i.test(text)) {
          const summaryMsg = await buildSummaryText('all');
          if (!isAuthorizedSimulator) {
            await sendLineReply(replyToken, summaryMsg, channelAccessToken);
          }
          continue;
        }

        // แกะข้อมูลด้วย Regex Parser
        const parsed = parseTransactionMessage(text, 'LINE Sync');

        if (parsed) {
          const dateObj = event.timestamp ? new Date(event.timestamp) : new Date();
          const newRow = {
            transaction_date: dateObj.toISOString(),
            type: parsed.type,
            amount: parsed.amount,
            category: parsed.category,
            bank_source: parsed.bankSource,
            owner_name: ownerName,
            raw_message: text,
          };

          const { error: insertError } = await insertTransactionSafe(newRow);

          if (insertError) {
            console.error('Supabase save error:', insertError);
            if (!isAuthorizedSimulator) {
              await sendLineReply(
                replyToken,
                `⚠️ บันทึกลงฐานข้อมูลไม่สำเร็จ: ${insertError.message}`,
                channelAccessToken
              );
            }
          } else if (!isAuthorizedSimulator) {
            const typeLabel =
              parsed.type === 'INCOME'
                ? 'รายรับ 🟢'
                : parsed.type === 'TRANSFER'
                  ? 'โอนย้ายบัญชี 🔄'
                  : 'รายจ่าย 🔴';
            const formattedDate = dateObj.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
            const budgetWarning =
              parsed.type === 'EXPENSE' ? await checkBudgetWarning(parsed.category) : null;

            let replyMsg =
              `✅ บันทึกรายการสำเร็จ!\n` +
              `--------------------------\n` +
              `👤 เจ้าของ: ${ownerName}\n` +
              `📌 ประเภท: ${typeLabel}\n` +
              `💵 จำนวนเงิน: ฿${parsed.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
              `🏷️ หมวดหมู่: ${parsed.category}\n` +
              `🏦 ที่มา: ${parsed.bankSource}\n` +
              `🕒 เวลา: ${formattedDate}`;

            if (budgetWarning) {
              replyMsg += `\n--------------------------\n${budgetWarning}`;
            }

            replyMsg += `\n--------------------------\n💡 พิมพ์ "สรุปของฉัน" | "สรุปเดือนนี้" | "ยกเลิก"`;
            await sendLineReply(replyToken, replyMsg, channelAccessToken);
          }
        } else if (!isAuthorizedSimulator) {
          const guideMsg =
            `🤖 SmartLedger Bot\n` +
            `⚠️ ไม่พบตัวเลขยอดเงินในข้อความ\n\n` +
            `💡 ตัวอย่าง:\n` +
            `• ข้าวเที่ยง 60\n` +
            `• +เงินเดือน 35000\n` +
            `• โอนย้าย 5000\n` +
            `• หรือส่ง "รูปสลิปโอนเงิน" ได้เลย\n` +
            `• พิมพ์ "help" ดูคำสั่งทั้งหมด`;

          await sendLineReply(replyToken, guideMsg, channelAccessToken);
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

export async function GET() {
  return NextResponse.json({
    status: 'online',
    service: 'LINE Webhook Accounting Endpoint v2 (Multi-Owner + Slip AI)',
    slipAiEnabled: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    timestamp: new Date().toISOString(),
  });
}

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { parseTransactionMessage } from '@/lib/parser';

// คำสำคัญที่ยืนยันว่า Notification นี้เป็นเรื่องการเงินจริง (ป้องกันข้อความทั่วไป เช่น "2 ข้อความใหม่" หลุดเข้ามา)
const FINANCIAL_SIGNAL_REGEX =
  /(บาท|บ\.|thb|baht|฿|เงินเข้า|เงินออก|รับโอน|โอนเงิน|โอนออก|โอนเข้า|ชำระ|จ่ายเงิน|หักบัญชี|หักเงิน|หักยอด|ถอนเงิน|ตัดบัตร|รูดบัตร|ฝากเงิน|เงินเดือน|ยอดเข้า|ยอดเงิน)/i;

// POST /api/auto-sync
// รับข้อความแจ้งเตือนอัตโนมัติจากมือถือ (Android: MacroDroid / Tasker หรือ iPhone: Shortcuts)
export async function POST(request: NextRequest) {
  try {
    const expectedSecret = (process.env.AUTO_SYNC_SECRET || '').trim();
    const { searchParams } = new URL(request.url);
    const rawBody = await request.text();

    let title = '';
    let message = '';
    let source = '';
    let bodySecret = '';

    // รองรับทั้ง JSON และ Plain Text (เผื่อข้อความแจ้งเตือนมีเครื่องหมาย " หรือขึ้นบรรทัดใหม่)
    if (rawBody.trim().startsWith('{')) {
      try {
        const json = JSON.parse(rawBody);
        title = typeof json.title === 'string' ? json.title.trim() : '';
        message = typeof json.message === 'string'
          ? json.message.trim()
          : typeof json.text === 'string'
            ? json.text.trim()
            : '';
        source = typeof json.source === 'string' ? json.source.trim() : '';
        bodySecret = typeof json.secret === 'string' ? json.secret.trim() : '';
      } catch {
        // Fallback กรณี MacroDroid/Shortcuts ส่ง JSON ที่มีอักขระพิเศษจน parse ไม่ผ่าน
        message = rawBody.trim();
      }
    } else {
      message = rawBody.trim();
    }

    // 1. ตรวจสอบ API Key (ถ้าตั้งค่า AUTO_SYNC_SECRET ไว้ใน Environment Variables)
    if (expectedSecret) {
      const providedKey = (
        request.headers.get('x-api-key') ||
        searchParams.get('key') ||
        bodySecret ||
        ''
      ).trim();

      if (providedKey !== expectedSecret) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: Invalid API key' },
          { status: 401 }
        );
      }
    }

    // รวม title และ message เข้าด้วยกันเพื่อให้ตรวจจับชื่อธนาคารได้แม่นยำขึ้น
    const combinedText = [title, message].filter(Boolean).join(' ').trim();

    if (!combinedText) {
      return NextResponse.json(
        { success: false, error: 'ไม่พบข้อความ (message หรือ text ว่างเปล่า)' },
        { status: 400 }
      );
    }

    // 2. กรองเฉพาะแจ้งเตือนที่เกี่ยวกับธุรกรรมทางการเงินจริงเท่านั้น
    if (!FINANCIAL_SIGNAL_REGEX.test(combinedText)) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: 'Not a financial notification',
      });
    }

    // 3. แกะข้อมูลด้วย Regex Parser
    const defaultSource = source || 'Mobile Auto Sync';
    const parsed = parseTransactionMessage(combinedText, defaultSource);

    if (!parsed) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: 'Could not extract valid transaction amount (or ignored OTP)',
      });
    }

    // 4. ป้องกันการบันทึกซ้ำภายใน 30 วินาที (กรณีมือถือส่งแจ้งเตือนซ้อน 2 รอบ)
    const thirtySecondsAgo = new Date(Date.now() - 30 * 1000).toISOString();
    const { data: recentMatches } = await supabaseServer
      .from('transactions')
      .select('id')
      .eq('type', parsed.type)
      .eq('amount', parsed.amount)
      .eq('raw_message', parsed.rawMessage)
      .gte('transaction_date', thirtySecondsAgo)
      .limit(1);

    if (recentMatches && recentMatches.length > 0) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: 'Duplicate notification ignored',
      });
    }

    // 5. บันทึกลงตาราง transactions ใน Supabase
    const newRow = {
      transaction_date: new Date().toISOString(),
      type: parsed.type,
      amount: parsed.amount,
      category: parsed.category,
      bank_source: parsed.bankSource,
      raw_message: parsed.rawMessage,
    };

    const { data, error } = await supabaseServer
      .from('transactions')
      .insert([newRow])
      .select()
      .single();

    if (error) {
      console.error('Auto-sync Supabase insert error:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        success: true,
        saved: true,
        data,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error('Auto-sync error:', err);
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// GET /api/auto-sync สำหรับทดสอบว่า Endpoint พร้อมใช้งาน
export async function GET() {
  return NextResponse.json({
    status: 'online',
    service: 'Mobile Notification Auto-Sync Endpoint',
    usage: 'Send POST with plain text or JSON { "title": "...", "message": "..." }',
    timestamp: new Date().toISOString(),
  });
}

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { parseTransactionMessage } from '@/lib/parser';
import { PRIMARY_OWNER } from '@/lib/constants';

// คำสำคัญที่ยืนยันว่า Notification นี้เป็นเรื่องการเงินจริง (ต้องมีหน่วยเงินที่มีตัวเลขนำหน้า หรือคำธุรกรรมการเงินจริง)
const FINANCIAL_SIGNAL_REGEX =
  /(บาท|\d\s*บ(?:\.|\s|$)|thb|baht|฿|เงินเข้า|เงินออก|รับโอน|โอนเงิน|โอนออก|โอนเข้า|ชำระค่า|ชำระเงิน|จ่ายเงิน|หักบัญชี|หักเงิน|หักยอด|ถอนเงิน|ตัดบัตร|รูดบัตร|ฝากเงิน|เงินเดือน|ยอดเข้า|ยอดเงิน|โอนย้าย|จำนวนเงิน)/i;

// หัวข้ออีเมล/แจ้งเตือนที่ไม่ใช่ธุรกรรมเงินเข้า-ออก (เช่น e-Statement รายเดือน หรือแจ้งเตือนการ Login)
const NON_TRANSACTION_TITLE_REGEX =
  /(e-statement|ใบแจ้งรายการเดินบัญชี|แจ้งเตือนการเข้าสู่ระบบ|login\s+via|เข้าสู่ระบบสำเร็จ|ยืนยันอีเมล|รหัส\s*otp|one-time\s*password|เปลี่ยนแปลงอีเมล|welcome\s+to)/i;

function isMissingOwnerColumnError(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes('owner_name') && (lower.includes('does not exist') || lower.includes('schema cache'));
}

// POST /api/auto-sync?owner=ณัฐวุฒิ หรือ ?owner=ธัญญานุช
// รับข้อความแจ้งเตือนอัตโนมัติจาก Gmail Apps Script / MacroDroid / iPhone Shortcuts
export async function POST(request: NextRequest) {
  try {
    const expectedSecret = (process.env.AUTO_SYNC_SECRET || '').trim();
    const { searchParams } = new URL(request.url);
    const rawBody = await request.text();

    let title = '';
    let message = '';
    let source = '';
    let bodyOwner = '';
    let bodySecret = '';

    // รองรับทั้ง JSON และ Plain Text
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
        bodyOwner = typeof json.owner === 'string'
          ? json.owner.trim()
          : typeof json.owner_name === 'string'
            ? json.owner_name.trim()
            : '';
        bodySecret = typeof json.secret === 'string' ? json.secret.trim() : '';
      } catch {
        message = rawBody.trim();
      }
    } else {
      message = rawBody.trim();
    }

    // 1. ตรวจสอบ API Key (ถ้าตั้งค่า AUTO_SYNC_SECRET ไว้)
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

    // ระบุเจ้าของรายการ (ลำดับความสำคัญ: query ?owner=... > JSON body > header x-owner-name > default ณัฐวุฒิ)
    const ownerName = (
      searchParams.get('owner') ||
      bodyOwner ||
      request.headers.get('x-owner-name') ||
      PRIMARY_OWNER
    ).trim();

    const combinedText = [title, message].filter(Boolean).join(' ').trim();
    if (!combinedText) {
      return NextResponse.json(
        { success: false, error: 'ไม่พบข้อความ (message หรือ text ว่างเปล่า)' },
        { status: 400 }
      );
    }

    // 2. ข้ามหัวข้ออีเมลที่ไม่ใช่รายการโอน/จ่ายจริง (เช่น e-Statement หรือแจ้งเตือนการ Login)
    if (title && NON_TRANSACTION_TITLE_REGEX.test(title)) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: 'Non-transaction email title ignored (statement/login/otp)',
      });
    }

    // กรองเฉพาะแจ้งเตือนการเงินจริง
    if (!FINANCIAL_SIGNAL_REGEX.test(combinedText)) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: 'Not a financial notification',
      });
    }

    // 3. แกะข้อมูลด้วย Regex Parser (โหมด requireCurrency: ต้องมีหน่วยเงินหรือป้ายจำนวนเงินชัดเจน)
    const defaultSource = source || 'Mobile Auto Sync';
    const parsed = parseTransactionMessage(combinedText, defaultSource, { requireCurrency: true });

    if (!parsed) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: 'Could not extract valid transaction amount (or ignored OTP)',
      });
    }

    // 4. ป้องกันการบันทึกซ้ำภายใน 30 วินาที (เช็คแยกตามคนด้วย เพื่อไม่ให้กันรายการของอีกคน)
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

    // 5. บันทึกลง Supabase พร้อมชื่อเจ้าของรายการ (owner_name)
    const newRow = {
      transaction_date: new Date().toISOString(),
      type: parsed.type,
      amount: parsed.amount,
      category: parsed.category,
      bank_source: parsed.bankSource,
      owner_name: ownerName,
      raw_message: parsed.rawMessage,
    };

    let { data, error } = await supabaseServer
      .from('transactions')
      .insert([newRow])
      .select()
      .single();

    if (error && isMissingOwnerColumnError(error.message)) {
      const { owner_name: _o, ...withoutOwner } = newRow;
      const retry = await supabaseServer.from('transactions').insert([withoutOwner]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error('Auto-sync Supabase insert error:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        success: true,
        saved: true,
        owner: ownerName,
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

export async function GET() {
  return NextResponse.json({
    status: 'online',
    service: 'Multi-Owner Auto-Sync Endpoint (ณัฐวุฒิ / ธัญญานุช)',
    usage: 'POST /api/auto-sync?owner=ณัฐวุฒิ หรือ ?owner=ธัญญานุช',
    timestamp: new Date().toISOString(),
  });
}

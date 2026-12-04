import { NextRequest, NextResponse } from 'next/server';
import { buildSummaryText } from '@/lib/summaryHelper';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';

async function isAuthorized(request: NextRequest): Promise<boolean> {
  // 1. อนุญาตถ้าล็อกอินผ่านหน้าเว็บ (กดปุ่มทดสอบส่งจาก Dashboard)
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (sessionToken) {
    const session = await verifySessionToken(sessionToken);
    if (session) return true;
  }

  // 2. อนุญาตถ้ามี Secret ตรงกับ CRON_SECRET หรือ AUTO_SYNC_SECRET (สำหรับ Vercel Cron / Apps Script)
  const validSecrets = [
    (process.env.CRON_SECRET || '').trim(),
    (process.env.AUTO_SYNC_SECRET || '').trim(),
  ].filter(Boolean);

  if (validSecrets.length === 0) return false;

  const { searchParams } = new URL(request.url);
  const authHeader = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const apiKeyHeader = (request.headers.get('x-api-key') || '').trim();
  const queryKey = (searchParams.get('key') || '').trim();

  const provided = authHeader || apiKeyHeader || queryKey;
  return Boolean(provided && validSecrets.includes(provided));
}

async function handlePushSummary(request: NextRequest) {
  try {
    const allowed = await isAuthorized(request);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: กรุณาเข้าสู่ระบบหรือระบุ CRON_SECRET ให้ถูกต้อง' },
        { status: 401 }
      );
    }

    const lineToken = (process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();
    const lineUserId = (process.env.LINE_USER_ID || '').trim();

    if (!lineToken) {
      return NextResponse.json(
        { success: false, error: 'ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN' },
        { status: 400 }
      );
    }

    if (!lineUserId) {
      return NextResponse.json(
        {
          success: false,
          error:
            'ยังไม่ได้ตั้งค่า LINE_USER_ID (พิมพ์คำว่า "myid" ในแชทบอท LINE แล้วนำรหัสมาใส่ใน .env / Vercel)',
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get('scope');
    const scope: 'today' | 'month' | 'all' =
      scopeParam === 'month' || scopeParam === 'all' ? scopeParam : 'today';

    const summaryText = await buildSummaryText(scope);
    const prefix = scope === 'month' ? '📣 สรุปยอดประจำเดือนอัตโนมัติ\n\n' : '🌙 สรุปยอดประจำวันอัตโนมัติ\n\n';

    const pushRes = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${lineToken}`,
      },
      body: JSON.stringify({
        to: lineUserId,
        messages: [{ type: 'text', text: prefix + summaryText }],
      }),
    });

    if (!pushRes.ok) {
      const errBody = await pushRes.text();
      return NextResponse.json(
        { success: false, error: `LINE Push API Error (${pushRes.status}): ${errBody}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'ส่งข้อความสรุปยอดเข้า LINE เรียบร้อยแล้ว',
      scope,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handlePushSummary(request);
}

export async function POST(request: NextRequest) {
  return handlePushSummary(request);
}

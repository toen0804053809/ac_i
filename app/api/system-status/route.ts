import { NextResponse } from 'next/server';

// GET /api/system-status (protected by middleware)
// คืนค่าสถานะการตั้งค่าฟีเจอร์เสริมโดยไม่เปิดเผยรหัสลับจริง
export async function GET() {
  return NextResponse.json({
    success: true,
    status: {
      geminiSlipAi: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      lineDailyPush: Boolean((process.env.LINE_USER_ID || '').trim()),
      autoSyncSecret: Boolean((process.env.AUTO_SYNC_SECRET || '').trim()),
      cronSecret: Boolean((process.env.CRON_SECRET || '').trim()),
    },
  });
}

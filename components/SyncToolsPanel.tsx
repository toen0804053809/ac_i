'use client';

import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Smartphone,
  Copy,
  Check,
  Send,
  Sparkles,
  Loader2,
  Link2,
  Bell,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';

interface SyncToolsPanelProps {
  onSuccess: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

interface SystemStatus {
  geminiSlipAi: boolean;
  lineDailyPush: boolean;
  autoSyncSecret: boolean;
  cronSecret: boolean;
}

export default function SyncToolsPanel({ onSuccess, onToast }: SyncToolsPanelProps) {
  const [origin, setOrigin] = useState('https://acl-snowy.vercel.app');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [sysStatus, setSysStatus] = useState<SystemStatus | null>(null);
  const [pushingScope, setPushingScope] = useState<'today' | 'month' | null>(null);

  // Simulator state
  const [simMode, setSimMode] = useState<'line' | 'autosync'>('autosync');
  const [simOwner, setSimOwner] = useState<string>('ณัฐวุฒิ');
  const [simText, setSimText] = useState(
    'KBank Live: บัญชี xxx-x-x1234-x เงินเข้า 500.00 บ. คงเหลือ 12,345.67 บ.'
  );
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
    fetch('/api/system-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.status) setSysStatus(json.status);
      })
      .catch(() => {});
  }, []);

  const lineWebhookUrl = `${origin}/api/line-webhook`;
  const autoSyncUrlNattawut = `${origin}/api/auto-sync?owner=${encodeURIComponent('ณัฐวุฒิ')}`;
  const autoSyncUrlThanyanuch = `${origin}/api/auto-sync?owner=${encodeURIComponent('ธัญญานุช')}`;
  const dailySummaryUrl = `${origin}/api/cron/daily-summary?scope=today`;

  const handleCopy = async (value: string, field: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onToast('คัดลอกลงคลิปบอร์ดแล้ว', 'success');
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      onToast('ไม่สามารถคัดลอกได้', 'error');
    }
  };

  const handlePushSummaryToLine = async (scope: 'today' | 'month') => {
    try {
      setPushingScope(scope);
      const res = await fetch(`/api/cron/daily-summary?scope=${scope}`, { method: 'POST' });
      const json = await res.json();
      if (res.ok && json.success) {
        onToast(
          `ส่งสรุปยอด${scope === 'today' ? 'วันนี้' : 'เดือนนี้'}เข้า LINE เรียบร้อยแล้ว`,
          'success'
        );
      } else {
        onToast(json.error || 'ส่งข้อความเข้า LINE ไม่สำเร็จ', 'error');
      }
    } catch {
      onToast('ไม่สามารถเชื่อมต่อ API ได้', 'error');
    } finally {
      setPushingScope(null);
    }
  };

  const handleSimulate = async () => {
    if (!simText.trim()) return;
    try {
      setSimLoading(true);
      setSimResult(null);

      if (simMode === 'line') {
        const mockPayload = {
          destination: 'U1234567890abcdef',
          events: [
            {
              type: 'message',
              message: { type: 'text', id: `msg_${Date.now()}`, text: simText },
              timestamp: Date.now(),
              source: { type: 'user', userId: 'UsimulatedUser123' },
              replyToken: `reply_${Date.now()}`,
            },
          ],
        };

        const res = await fetch('/api/line-webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-is-simulator': 'true',
            'x-simulator-owner': encodeURIComponent(simOwner),
          },
          body: JSON.stringify(mockPayload),
        });
        const json = await res.json();
        if (res.ok) {
          setSimResult({
            ok: true,
            text: `ประมวลผล LINE Webhook (${simOwner}) สำเร็จและบันทึกลง Supabase แล้ว`,
          });
          onToast(`ทดสอบ LINE Webhook (${simOwner}) สำเร็จ`, 'success');
          onSuccess();
        } else {
          setSimResult({ ok: false, text: json.error || 'ประมวลผลไม่สำเร็จ' });
        }
      } else {
        const res = await fetch(`/api/auto-sync?owner=${encodeURIComponent(simOwner)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: simText,
        });
        const json = await res.json();
        if (res.ok && json.saved) {
          setSimResult({
            ok: true,
            text: `บันทึกอัตโนมัติสำเร็จ (${json.owner || simOwner}): [${json.data.type}] ฿${Number(json.data.amount).toLocaleString()} (${json.data.category} · ${json.data.bank_source})`,
          });
          onToast(`ทดสอบ Auto-Sync (${simOwner}) สำเร็จ`, 'success');
          onSuccess();
        } else if (res.ok && json.skipped) {
          setSimResult({ ok: false, text: `ข้ามรายการนี้: ${json.reason}` });
        } else {
          setSimResult({ ok: false, text: json.error || 'เกิดข้อผิดพลาด' });
        }
      }
    } catch {
      setSimResult({ ok: false, text: 'ไม่สามารถเชื่อมต่อ API ได้' });
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feature Readiness Status Strip */}
      {sysStatus && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                <ScanLine className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">AI อ่านรูปสลิป (Gemini)</div>
                <div className="text-[11px] text-slate-400">ตัวแปร GEMINI_API_KEY</div>
              </div>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                sysStatus.geminiSlipAi
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {sysStatus.geminiSlipAi ? 'พร้อมใช้' : 'ยังไม่ตั้งค่า'}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">แจ้งสรุปรายวันเข้า LINE</div>
                <div className="text-[11px] text-slate-400">ตัวแปร LINE_USER_ID</div>
              </div>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                sysStatus.lineDailyPush
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {sysStatus.lineDailyPush ? 'พร้อมใช้' : 'ยังไม่ตั้งค่า'}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">รหัสลับ Auto-Sync</div>
                <div className="text-[11px] text-slate-400">ตัวแปร AUTO_SYNC_SECRET</div>
              </div>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                sysStatus.autoSyncSecret
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {sysStatus.autoSyncSecret ? 'ล็อกรหัสแล้ว' : 'โหมดเปิด'}
            </span>
          </div>
        </div>
      )}

      {/* Endpoint Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* LINE Webhook Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">LINE Messaging API Webhook v2</h3>
              <p className="text-xs text-slate-500">รองรับแชท, รูปสลิป AI, คำสั่งสรุปเดือนนี้ & ยกเลิก</p>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <code className="text-xs text-slate-700 font-mono truncate">{lineWebhookUrl}</code>
            <button
              type="button"
              onClick={() => handleCopy(lineWebhookUrl, 'line')}
              className="shrink-0 p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-emerald-600 hover:border-emerald-300 transition-colors"
              title="คัดลอก URL"
            >
              {copiedField === 'line' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="text-xs text-slate-500 leading-relaxed">
            คำสั่งใหม่ในแชท LINE:{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">สรุปวันนี้</code>{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">สรุปเดือนนี้</code>{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">ยกเลิก</code>{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">myid</code>{' '}
            หรือส่ง <strong>รูปสลิปโอนเงิน</strong> ได้เลย
          </div>
        </div>

        {/* Mobile / Gmail Auto-Sync Card (2 Owners) */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Gmail / Mobile Auto-Sync (แยก 2 คน)</h3>
              <p className="text-xs text-slate-500">ลิงก์เฉพาะของแต่ละคนสำหรับ Apps Script / MacroDroid / Shortcuts</p>
            </div>
          </div>

          {/* ณัฐวุฒิ URL */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-sky-700">👤 ลิงก์ของ ณัฐวุฒิ:</div>
            <div className="p-2.5 rounded-xl bg-sky-50/70 border border-sky-200/80 flex items-center justify-between gap-2">
              <code className="text-[11px] text-slate-700 font-mono truncate">{autoSyncUrlNattawut}</code>
              <button
                type="button"
                onClick={() => handleCopy(autoSyncUrlNattawut, 'autosync_nattawut')}
                className="shrink-0 p-1.5 rounded-lg bg-white border border-sky-200 text-slate-600 hover:text-sky-600 transition-colors"
                title="คัดลอกลิงก์ของณัฐวุฒิ"
              >
                {copiedField === 'autosync_nattawut' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* ธัญญานุช URL */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-pink-700">👤 ลิงก์ของ ธัญญานุช:</div>
            <div className="p-2.5 rounded-xl bg-pink-50/70 border border-pink-200/80 flex items-center justify-between gap-2">
              <code className="text-[11px] text-slate-700 font-mono truncate">{autoSyncUrlThanyanuch}</code>
              <button
                type="button"
                onClick={() => handleCopy(autoSyncUrlThanyanuch, 'autosync_thanyanuch')}
                className="shrink-0 p-1.5 rounded-lg bg-white border border-pink-200 text-slate-600 hover:text-pink-600 transition-colors"
                title="คัดลอกลิงก์ของธัญญานุช"
              >
                {copiedField === 'autosync_thanyanuch' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Daily Push Summary Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">ส่งสรุปยอดประจำวัน / ประจำเดือนเข้า LINE</h3>
          </div>
          <p className="text-xs text-slate-500">
            พิมพ์ <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">myid</code> ในแชทบอท LINE แล้วนำรหัสไปใส่ใน{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">LINE_USER_ID</code> จากนั้นกดทดสอบส่งหรือตั้งเวลาเรียก URL:{' '}
            <button
              type="button"
              onClick={() => handleCopy(dailySummaryUrl, 'cron')}
              className="text-emerald-700 underline font-mono"
            >
              {copiedField === 'cron' ? 'คัดลอกแล้ว!' : '/api/cron/daily-summary'}
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handlePushSummaryToLine('today')}
            disabled={pushingScope !== null}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {pushingScope === 'today' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>ส่งสรุปวันนี้เข้า LINE</span>
          </button>
          <button
            type="button"
            onClick={() => handlePushSummaryToLine('month')}
            disabled={pushingScope !== null}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {pushingScope === 'month' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>ส่งสรุปเดือนนี้</span>
          </button>
        </div>
      </div>

      {/* Interactive Simulator Card */}
      <div className="bg-[#0A1F1C] text-white rounded-3xl shadow-lg p-6 sm:p-8 space-y-5 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">ทดสอบจำลองการส่งข้อความเข้าระบบ</h3>
              <p className="text-xs text-slate-300/80">
                ปลอดภัยด้วย Session Auth (ใช้โหมดจำลองได้เฉพาะผู้ที่ล็อกอินหน้าเว็บแล้วเท่านั้น)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            {/* Owner Toggle */}
            <div className="inline-flex bg-white/10 p-1 rounded-xl">
              {['ณัฐวุฒิ', 'ธัญญานุช'].map((owner) => (
                <button
                  key={owner}
                  type="button"
                  onClick={() => setSimOwner(owner)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    simOwner === owner
                      ? owner === 'ณัฐวุฒิ'
                        ? 'bg-sky-400 text-[#0A1F1C]'
                        : 'bg-pink-400 text-[#0A1F1C]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {owner}
                </button>
              ))}
            </div>

            {/* Mode Toggle */}
            <div className="inline-flex bg-white/10 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setSimMode('autosync');
                  setSimText('KBank Live: บัญชี xxx-x-x1234-x เงินเข้า 500.00 บ. คงเหลือ 12,345.67 บ.');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  simMode === 'autosync'
                    ? 'bg-emerald-500 text-[#0A1F1C]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Auto-Sync
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimMode('line');
                  setSimText('จ่ายค่ากาแฟ 65 บาท');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  simMode === 'line'
                    ? 'bg-emerald-500 text-[#0A1F1C]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                LINE Bot
              </button>
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={simText}
              onChange={(e) => setSimText(e.target.value)}
              placeholder="พิมพ์ข้อความทดสอบ..."
              className="flex-1 px-4 py-3 text-sm bg-white/10 border border-white/15 rounded-2xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
            <button
              type="button"
              onClick={handleSimulate}
              disabled={simLoading}
              className="px-6 py-3 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-[#0A1F1C] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 shrink-0"
            >
              {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>ส่งทดสอบ</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Link2 className="w-3 h-3" /> ตัวอย่างด่วน:
            </span>
            {[
              'KBank Live: บัญชี xxx-x-x1234-x เงินเข้า 500.00 บ. คงเหลือ 12,345.67 บ.',
              'SCB Connect: โอนเงิน/ชำระเงิน 185.00 บาท ร้าน 7-Eleven',
              'โอนย้าย 5000 บาท เข้าบัญชีออมทรัพย์',
              'ข้าวเที่ยง 65 บาท',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSimText(preset)}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
              >
                {preset.length > 36 ? `${preset.slice(0, 36)}...` : preset}
              </button>
            ))}
          </div>

          {simResult && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-medium border ${
                simResult.ok
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/30 text-rose-200'
              }`}
            >
              {simResult.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

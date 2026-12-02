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
} from 'lucide-react';

interface SyncToolsPanelProps {
  onSuccess: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function SyncToolsPanel({ onSuccess, onToast }: SyncToolsPanelProps) {
  const [origin, setOrigin] = useState('https://acl-snowy.vercel.app');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Simulator state
  const [simMode, setSimMode] = useState<'line' | 'autosync'>('autosync');
  const [simText, setSimText] = useState(
    'KBank Live: บัญชี xxx-x-x1234-x เงินเข้า 500.00 บ. คงเหลือ 12,345.67 บ.'
  );
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const lineWebhookUrl = `${origin}/api/line-webhook`;
  const autoSyncUrl = `${origin}/api/auto-sync`;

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
          },
          body: JSON.stringify(mockPayload),
        });
        const json = await res.json();
        if (res.ok) {
          setSimResult({ ok: true, text: 'ประมวลผล LINE Webhook สำเร็จและบันทึกลง Supabase แล้ว' });
          onToast('ทดสอบ LINE Webhook สำเร็จ', 'success');
          onSuccess();
        } else {
          setSimResult({ ok: false, text: json.error || 'ประมวลผลไม่สำเร็จ' });
        }
      } else {
        const res = await fetch('/api/auto-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: simText,
        });
        const json = await res.json();
        if (res.ok && json.saved) {
          setSimResult({
            ok: true,
            text: `บันทึกอัตโนมัติสำเร็จ: [${json.data.type}] ฿${Number(json.data.amount).toLocaleString()} (${json.data.category} · ${json.data.bank_source})`,
          });
          onToast('ทดสอบ Auto-Sync บันทึกสำเร็จ', 'success');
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
      {/* Endpoint Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* LINE Webhook Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">LINE Messaging API Webhook</h3>
              <p className="text-xs text-slate-500">นำไปวางใน LINE Developers Console</p>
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
              {copiedField === 'line' ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="text-xs text-slate-500 leading-relaxed">
            รองรับการพิมพ์แชท เช่น <span className="font-semibold text-slate-700">&ldquo;ข้าวเที่ยง 65&rdquo;</span>,{' '}
            <span className="font-semibold text-slate-700">&ldquo;+เงินเดือน 35000&rdquo;</span> หรือพิมพ์{' '}
            <span className="font-semibold text-slate-700">&ldquo;สรุป&rdquo;</span> เพื่อดูยอดเงินคงเหลือ
          </div>
        </div>

        {/* Mobile Auto-Sync Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Mobile Bank Auto-Sync</h3>
              <p className="text-xs text-slate-500">สำหรับ MacroDroid (Android) / Shortcuts (iOS)</p>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <code className="text-xs text-slate-700 font-mono truncate">{autoSyncUrl}</code>
            <button
              type="button"
              onClick={() => handleCopy(autoSyncUrl, 'autosync')}
              className="shrink-0 p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-emerald-600 hover:border-emerald-300 transition-colors"
              title="คัดลอก URL"
            >
              {copiedField === 'autosync' ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="text-xs text-slate-500 leading-relaxed">
            MacroDroid: เลือก Method <span className="font-semibold text-slate-700">POST</span> · Content-Type{' '}
            <span className="font-semibold text-slate-700">text/plain</span> · Body:{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
              {'{not_title} {notification}'}
            </code>
          </div>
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
                ทดลองข้อความแจ้งเตือนธนาคารหรือแชท LINE เพื่อตรวจความแม่นยำของ Regex Parser
              </p>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="inline-flex bg-white/10 p-1 rounded-xl self-start">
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
              Auto-Sync (ธนาคาร)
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

          {/* Preset Examples */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Link2 className="w-3 h-3" /> ตัวอย่างด่วน:
            </span>
            {[
              'KBank Live: บัญชี xxx-x-x1234-x เงินเข้า 500.00 บ. คงเหลือ 12,345.67 บ.',
              'SCB Connect: โอนเงิน/ชำระเงิน 185.00 บาท ร้าน 7-Eleven',
              'Krungthai NEXT: เงินออก 47.00 บาท BTS',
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

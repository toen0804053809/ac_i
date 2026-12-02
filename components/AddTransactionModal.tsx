'use client';

import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Loader2, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { TransactionType } from '@/lib/types';
import { CATEGORY_LIST, BANK_SOURCES } from '@/lib/constants';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000];

function getLocalDateTimeValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export default function AddTransactionModal({
  isOpen,
  onClose,
  onSuccess,
  onToast,
}: AddTransactionModalProps) {
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(CATEGORY_LIST[0].name);
  const [bankSource, setBankSource] = useState('Web Manual');
  const [date, setDate] = useState(getLocalDateTimeValue);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDate(getLocalDateTimeValue());
    }
  }, [isOpen]);

  // เปลี่ยนหมวดหมู่เริ่มต้นให้สอดคล้องเมื่อสลับรายรับ-รายจ่าย
  const handleSwitchType = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === 'INCOME') {
      setCategory('เงินเดือนและรายได้');
    } else if (category === 'เงินเดือนและรายได้') {
      setCategory('อาหารและเครื่องดื่ม');
    }
  };

  const handleQuickAdd = (val: number) => {
    const current = parseFloat(amount) || 0;
    setAmount(String(current + val));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) {
      onToast('กรุณาระบุจำนวนเงินที่มากกว่า 0 บาท', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          amount: num,
          category,
          bank_source: bankSource,
          raw_message: note.trim() || `${type === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}: ${category}`,
          transaction_date: new Date(date).toISOString(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        onToast(json.error || 'ไม่สามารถบันทึกรายการได้', 'error');
        return;
      }

      setAmount('');
      setNote('');
      onToast(
        `บันทึก${type === 'INCOME' ? 'รายรับ' : 'รายจ่าย'} ฿${num.toLocaleString('th-TH', { minimumFractionDigits: 2 })} สำเร็จ`,
        'success'
      );
      onSuccess();
      onClose();
    } catch {
      onToast('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">เพิ่มรายการใหม่</h2>
            <p className="text-xs text-slate-500 mt-0.5">บันทึกรายรับหรือรายจ่ายลงฐานข้อมูลทันที</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {/* Type Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl">
            <button
              type="button"
              onClick={() => handleSwitchType('EXPENSE')}
              className={`py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                type === 'EXPENSE'
                  ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>รายจ่าย</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType('INCOME')}
              className={`py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                type === 'INCOME'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>รายรับ</span>
            </button>
          </div>

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              จำนวนเงิน (บาท) *
            </label>
            <div className="relative">
              <span
                className={`absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold ${
                  type === 'INCOME' ? 'text-emerald-600' : 'text-rose-500'
                }`}
              >
                ฿
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-10 pr-4 py-3.5 text-2xl font-bold bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all"
              />
            </div>

            {/* Quick amount buttons */}
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                >
                  +{val.toLocaleString()}
                </button>
              ))}
              {amount && (
                <button
                  type="button"
                  onClick={() => setAmount('')}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg text-rose-500 hover:bg-rose-50 transition-colors ml-auto"
                >
                  ล้างค่า
                </button>
              )}
            </div>
          </div>

          {/* Category Grid Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              หมวดหมู่
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORY_LIST.map((cat) => {
                const selected = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setCategory(cat.name)}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-1 ${
                      selected
                        ? 'bg-[#0A1F1C] border-[#0A1F1C] text-white shadow-md'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-base leading-none">{cat.emoji}</span>
                    <span className="text-[11px] font-semibold truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                บัญชี / แหล่งที่มา
              </label>
              <select
                value={bankSource}
                onChange={(e) => setBankSource(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              >
                {BANK_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                วันและเวลา
              </label>
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
              รายละเอียดเพิ่มเติม (Note)
            </label>
            <input
              type="text"
              placeholder="เช่น ข้าวมันไก่, เติมน้ำมัน, ค่าทางด่วน"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          {/* Submit Footer */}
          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`flex-[2] py-3 px-4 rounded-xl text-white font-semibold text-sm shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-60 ${
                type === 'INCOME'
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                  : 'bg-[#0A1F1C] hover:bg-slate-800 shadow-slate-900/20'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>บันทึกรายการ</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

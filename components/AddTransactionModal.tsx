'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
} from 'lucide-react';
import { CustomCategory, Transaction, TransactionType } from '@/lib/types';
import { CATEGORY_LIST, BANK_SOURCES, DEFAULT_OWNERS, PRIMARY_OWNER, getOwnerMeta } from '@/lib/constants';

interface AddTransactionModalProps {
  isOpen: boolean;
  editingTransaction?: Transaction | null;
  defaultOwner?: string;
  customCategories?: CustomCategory[];
  onClose: () => void;
  onSuccess: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000];

function toLocalDateTimeInput(iso?: string) {
  const dateObj = iso ? new Date(iso) : new Date();
  const safe = isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const offset = safe.getTimezoneOffset();
  const local = new Date(safe.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export default function AddTransactionModal({
  isOpen,
  editingTransaction = null,
  defaultOwner = PRIMARY_OWNER,
  customCategories = [],
  onClose,
  onSuccess,
  onToast,
}: AddTransactionModalProps) {
  const isEditing = Boolean(editingTransaction);

  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [ownerName, setOwnerName] = useState<string>(PRIMARY_OWNER);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(CATEGORY_LIST[0].name);
  const [bankSource, setBankSource] = useState('Web Manual');
  const [date, setDate] = useState(() => toLocalDateTimeInput());
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ownerChoices = useMemo(() => {
    const base = [...DEFAULT_OWNERS, 'ส่วนกลาง'];
    if (editingTransaction?.owner_name && !base.includes(editingTransaction.owner_name)) {
      return [...base, editingTransaction.owner_name];
    }
    return base;
  }, [editingTransaction]);

  // รวมหมวดหมู่มาตรฐาน + หมวดหมู่ที่ผู้ใช้สร้างเอง
  const allCategories = useMemo(() => {
    const base = CATEGORY_LIST.map((c) => ({ name: c.name, emoji: c.emoji }));
    const existingNames = new Set(base.map((b) => b.name));
    const extras = customCategories
      .filter((c) => !existingNames.has(c.name))
      .map((c) => ({ name: c.name, emoji: c.emoji || '📌' }));
    return [...base, ...extras];
  }, [customCategories]);

  // รวมแหล่งที่มา (เผื่อรายการเดิมมีชื่อแหล่งที่มาพิเศษ)
  const allSources = useMemo(() => {
    if (editingTransaction?.bank_source && !BANK_SOURCES.includes(editingTransaction.bank_source)) {
      return [editingTransaction.bank_source, ...BANK_SOURCES];
    }
    return BANK_SOURCES;
  }, [editingTransaction]);

  useEffect(() => {
    if (!isOpen) return;

    if (editingTransaction) {
      setType(editingTransaction.type);
      setOwnerName(editingTransaction.owner_name || PRIMARY_OWNER);
      setAmount(String(editingTransaction.amount));
      setCategory(editingTransaction.category || CATEGORY_LIST[0].name);
      setBankSource(editingTransaction.bank_source || 'Web Manual');
      setDate(toLocalDateTimeInput(editingTransaction.transaction_date));
      setNote(editingTransaction.raw_message || '');
    } else {
      setType('EXPENSE');
      setOwnerName(defaultOwner && defaultOwner !== 'ALL' ? defaultOwner : PRIMARY_OWNER);
      setAmount('');
      setCategory(CATEGORY_LIST[0].name);
      setBankSource('Web Manual');
      setDate(toLocalDateTimeInput());
      setNote('');
    }
  }, [isOpen, editingTransaction, defaultOwner]);

  const handleSwitchType = (nextType: TransactionType) => {
    setType(nextType);
    if (!isEditing) {
      if (nextType === 'INCOME') {
        setCategory('เงินเดือนและรายได้');
      } else if (nextType === 'TRANSFER') {
        setCategory('โอนย้ายบัญชี');
      } else if (category === 'เงินเดือนและรายได้' || category === 'โอนย้ายบัญชี') {
        setCategory('อาหารและเครื่องดื่ม');
      }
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
      const method = isEditing ? 'PATCH' : 'POST';
      const payload = {
        ...(isEditing && editingTransaction ? { id: editingTransaction.id } : {}),
        type,
        owner_name: ownerName,
        amount: num,
        category,
        bank_source: bankSource,
        raw_message:
          note.trim() ||
          `${type === 'INCOME' ? 'รายรับ' : type === 'TRANSFER' ? 'โอนย้ายบัญชี' : 'รายจ่าย'}: ${category}`,
        transaction_date: new Date(date).toISOString(),
      };

      const res = await fetch('/api/transactions', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        onToast(json.error || 'ไม่สามารถบันทึกรายการได้', 'error');
        return;
      }

      onToast(
        isEditing
          ? `แก้ไขรายการ #${editingTransaction?.id} สำเร็จ`
          : `บันทึก${type === 'INCOME' ? 'รายรับ' : type === 'TRANSFER' ? 'โอนย้ายบัญชี' : 'รายจ่าย'} ฿${num.toLocaleString('th-TH', { minimumFractionDigits: 2 })} สำเร็จ`,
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
            <h2 className="text-lg font-bold text-slate-900">
              {isEditing ? `แก้ไขรายการ #${editingTransaction?.id}` : 'เพิ่มรายการใหม่'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEditing
                ? 'ปรับแก้หมวดหมู่ ประเภท ยอดเงิน หรือรายละเอียดย้อนหลังได้ทันที'
                : 'บันทึกรายรับ รายจ่าย หรือโอนย้ายบัญชีลงฐานข้อมูลทันที'}
            </p>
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
          {/* Type Switcher (3 Options) */}
          <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-slate-100 rounded-2xl">
            <button
              type="button"
              onClick={() => handleSwitchType('EXPENSE')}
              className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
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
              className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                type === 'INCOME'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>รายรับ</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType('TRANSFER')}
              className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                type === 'TRANSFER'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>โอนย้าย</span>
            </button>
          </div>

          {type === 'TRANSFER' && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200/80 text-xs text-indigo-700">
              💡 รายการ <strong>โอนย้ายบัญชีตัวเอง</strong> จะถูกบันทึกเก็บประวัติไว้โดย <strong>ไม่นำไปบวกเพิ่ม</strong> ในยอดรายรับหรือรายจ่ายรวม
            </div>
          )}

          {/* Owner Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              เจ้าของรายการ (Owner)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ownerChoices.map((owner) => {
                const selected = ownerName === owner;
                const meta = getOwnerMeta(owner);
                return (
                  <button
                    key={owner}
                    type="button"
                    onClick={() => setOwnerName(owner)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                      selected
                        ? 'bg-[#0A1F1C] border-[#0A1F1C] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${meta.avatarClass}`}
                    >
                      {meta.initial}
                    </span>
                    <span className="truncate">{owner}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              จำนวนเงิน (บาท) *
            </label>
            <div className="relative">
              <span
                className={`absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold ${
                  type === 'INCOME'
                    ? 'text-emerald-600'
                    : type === 'TRANSFER'
                      ? 'text-indigo-600'
                      : 'text-rose-500'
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

            {!isEditing && (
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
            )}
          </div>

          {/* Category Grid Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              หมวดหมู่
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
              {allCategories.map((cat) => {
                const selected = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setCategory(cat.name)}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                      selected
                        ? 'bg-[#0A1F1C] border-[#0A1F1C] text-white shadow-md'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-base leading-none shrink-0">{cat.emoji}</span>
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
                {allSources.map((src) => (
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
              placeholder="เช่น ข้าวมันไก่, เติมน้ำมัน, โอนเข้าบัญชีออมทรัพย์"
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
                  : type === 'TRANSFER'
                    ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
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
                  <span>{isEditing ? 'บันทึกการแก้ไข' : 'บันทึกรายการ'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

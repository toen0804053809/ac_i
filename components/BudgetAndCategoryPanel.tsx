'use client';

import React, { useState, useMemo } from 'react';
import {
  Target,
  Tag,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Database,
} from 'lucide-react';
import { BudgetItem, CustomCategory } from '@/lib/types';
import { CATEGORY_LIST, getCategoryMeta } from '@/lib/constants';

interface BudgetAndCategoryPanelProps {
  budgets: BudgetItem[];
  customCategories: CustomCategory[];
  currentMonthExpenseByCategory: Record<string, number>;
  needsMigration: boolean;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const EMOJI_CHOICES = ['📌', '☕', '🐶', '🏠', '🎓', '🎁', '✈️', '📱', '🚗', '🏋️', '💼', '📈', '🧴', '🎮'];

export default function BudgetAndCategoryPanel({
  budgets,
  customCategories,
  currentMonthExpenseByCategory,
  needsMigration,
  onRefresh,
  onToast,
}: BudgetAndCategoryPanelProps) {
  // Budget form state
  const [budgetCategory, setBudgetCategory] = useState(CATEGORY_LIST[0].name);
  const [budgetLimit, setBudgetLimit] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  // Custom Category form state
  const [catName, setCatName] = useState('');
  const [catEmoji, setCatEmoji] = useState('☕');
  const [catType, setCatType] = useState<'EXPENSE' | 'INCOME' | 'BOTH'>('EXPENSE');
  const [savingCat, setSavingCat] = useState(false);

  const allCategoryNames = useMemo(() => {
    const names = new Set<string>(CATEGORY_LIST.map((c) => c.name));
    customCategories.forEach((c) => names.add(c.name));
    return Array.from(names);
  }, [customCategories]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = parseFloat(budgetLimit);
    if (isNaN(limit) || limit <= 0) {
      onToast('กรุณากรอกวงเงินงบประมาณที่มากกว่า 0 บาท', 'error');
      return;
    }

    try {
      setSavingBudget(true);
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: budgetCategory, monthly_limit: limit }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onToast(json.error || 'บันทึกงบประมาณไม่สำเร็จ', 'error');
        return;
      }
      setBudgetLimit('');
      onToast(`ตั้งงบหมวด "${budgetCategory}" ฿${limit.toLocaleString()} / เดือนสำเร็จ`, 'success');
      onRefresh();
    } catch {
      onToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleDeleteBudget = async (category: string) => {
    if (!confirm(`ต้องการลบงบประมาณของหมวด "${category}" ใช่ไหม?`)) return;
    try {
      const res = await fetch(`/api/budgets?category=${encodeURIComponent(category)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onToast('ลบงบประมาณแล้ว', 'success');
        onRefresh();
      } else {
        onToast(json.error || 'ลบไม่สำเร็จ', 'error');
      }
    } catch {
      onToast('เกิดข้อผิดพลาดในการลบ', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      onToast('กรุณากรอกชื่อหมวดหมู่', 'error');
      return;
    }
    try {
      setSavingCat(true);
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: catName.trim(),
          emoji: catEmoji,
          type: catType,
          color: '#10b981',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onToast(json.error || 'เพิ่มหมวดหมู่ไม่สำเร็จ', 'error');
        return;
      }
      setCatName('');
      onToast(`เพิ่มหมวดหมู่ "${catEmoji} ${catName.trim()}" สำเร็จ`, 'success');
      onRefresh();
    } catch {
      onToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (id: number, name: string) => {
    if (!confirm(`ต้องการลบหมวดหมู่ "${name}" ใช่ไหม?`)) return;
    try {
      const res = await fetch(`/api/categories?id=${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (res.ok && json.success) {
        onToast(`ลบหมวดหมู่ "${name}" แล้ว`, 'success');
        onRefresh();
      } else {
        onToast(json.error || 'ลบไม่สำเร็จ', 'error');
      }
    } catch {
      onToast('เกิดข้อผิดพลาดในการลบ', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Migration Reminder Banner */}
      {needsMigration && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-amber-900">
          <Database className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <div className="font-bold text-sm mb-0.5">ต้องอัปเดตฐานข้อมูล Supabase ครั้งเดียวก่อนใช้งานส่วนนี้</div>
            กรุณานำโค้ดจากไฟล์ <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono">supabase/migration_v2.sql</code> ไปวางและกด <strong>Run</strong> ใน Supabase SQL Editor เพื่อสร้างตาราง <code>budgets</code>, <code>categories</code> และเปิดใช้ประเภท <code>TRANSFER</code> (ไม่กระทบข้อมูลเดิม)
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Monthly Budgets (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">งบประมาณรายเดือน (Monthly Budgets)</h3>
                <p className="text-xs text-slate-500">
                  ตั้งงบจำกัดต่อหมวดหมู่ พร้อมแจ้งเตือนใน LINE อัตโนมัติเมื่อใช้ถึง 80% หรือเกินงบ
                </p>
              </div>
            </div>

            {/* Add / Update Budget Form */}
            <form onSubmit={handleSaveBudget} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                value={budgetCategory}
                onChange={(e) => setBudgetCategory(e.target.value)}
                className="sm:col-span-5 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {allCategoryNames.map((name) => (
                  <option key={name} value={name}>
                    {getCategoryMeta(name, customCategories).emoji} {name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="1"
                step="1"
                required
                placeholder="งบต่อเดือน (บาท)"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                className="sm:col-span-4 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />

              <button
                type="submit"
                disabled={savingBudget}
                className="sm:col-span-3 py-2.5 px-4 rounded-xl bg-[#0A1F1C] hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {savingBudget ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>ตั้งงบ</span>
              </button>
            </form>

            {/* Budget Progress Cards */}
            {budgets.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                ยังไม่ได้ตั้งงบประมาณ — ลองตั้งงบหมวด &ldquo;อาหารและเครื่องดื่ม&rdquo; เช่น 6,000 บาท ด้านบนได้เลย
              </div>
            ) : (
              <div className="space-y-3.5">
                {budgets.map((b) => {
                  const limit = Number(b.monthly_limit) || 1;
                  const spent = currentMonthExpenseByCategory[b.category] || 0;
                  const pct = (spent / limit) * 100;
                  const remaining = limit - spent;
                  const meta = getCategoryMeta(b.category, customCategories);

                  const isOver = pct >= 100;
                  const isNear = pct >= 80 && pct < 100;

                  return (
                    <div
                      key={b.category}
                      className={`p-4 rounded-2xl border ${
                        isOver
                          ? 'bg-rose-50/60 border-rose-200'
                          : isNear
                            ? 'bg-amber-50/60 border-amber-200'
                            : 'bg-slate-50/70 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{meta.emoji}</span>
                          <div>
                            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              <span>{b.category}</span>
                              {isOver ? (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold">
                                  <AlertTriangle className="w-3 h-3" /> เกินงบ!
                                </span>
                              ) : isNear ? (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500 text-white font-bold">
                                  ใกล้เต็มงบ
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                                  <CheckCircle2 className="w-3 h-3" /> ปกติ
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              เดือนนี้ใช้ไป <strong>฿{spent.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</strong> จากงบ{' '}
                              <strong>฿{limit.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</strong>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteBudget(b.category)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white transition-colors"
                          title="ลบงบประมาณ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/60">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isOver ? 'bg-rose-500' : isNear ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>

                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className={isOver ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                          {isOver
                            ? `เกินงบอยู่ ฿${Math.abs(remaining).toLocaleString('th-TH', { minimumFractionDigits: 2 })}`
                            : `เหลือใช้อีก ฿${remaining.toLocaleString('th-TH', { minimumFractionDigits: 2 })}`}
                        </span>
                        <span className="font-bold text-slate-700">{pct.toFixed(0)}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Custom Categories (5 cols) */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">หมวดหมู่ของคุณเอง</h3>
                <p className="text-xs text-slate-500">สร้างหมวดหมู่เพิ่มเติม เช่น ค่าสัตว์เลี้ยง, ผ่อนรถ, ค่ากาแฟ</p>
              </div>
            </div>

            <form onSubmit={handleAddCategory} className="space-y-3.5">
              {/* Emoji Picker */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
                  เลือกไอคอน
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setCatEmoji(em)}
                      className={`w-9 h-9 rounded-xl text-base flex items-center justify-center border transition-all ${
                        catEmoji === em
                          ? 'bg-[#0A1F1C] border-[#0A1F1C] scale-105 shadow-sm'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="ชื่อหมวดหมู่ใหม่..."
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="sm:col-span-2 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                <select
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as 'EXPENSE' | 'INCOME' | 'BOTH')}
                  className="px-3 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white"
                >
                  <option value="EXPENSE">รายจ่าย</option>
                  <option value="INCOME">รายรับ</option>
                  <option value="BOTH">ทั้งสองแบบ</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={savingCat}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {savingCat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>เพิ่มหมวดหมู่</span>
              </button>
            </form>

            {/* Custom categories list */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                หมวดหมู่ที่สร้างเพิ่ม ({customCategories.length})
              </div>
              {customCategories.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">ยังไม่มีหมวดหมู่เพิ่มเติม (ใช้หมวดมาตรฐาน {CATEGORY_LIST.length} หมวดอยู่)</p>
              ) : (
                <div className="space-y-2">
                  {customCategories.map((cat) => (
                    <div
                      key={cat.id || cat.name}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <span className="text-base">{cat.emoji}</span>
                        <span>{cat.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                          {cat.type === 'INCOME' ? 'รายรับ' : cat.type === 'BOTH' ? 'ทั่วไป' : 'รายจ่าย'}
                        </span>
                      </div>
                      {cat.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id!, cat.name)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                          title="ลบหมวดหมู่"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

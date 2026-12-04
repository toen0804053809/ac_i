'use client';

import React from 'react';
import { PieChart, TrendingUp } from 'lucide-react';
import { BudgetItem, CategoryBreakdownItem, CustomCategory } from '@/lib/types';
import { getCategoryMeta } from '@/lib/constants';

interface CategoryBreakdownProps {
  breakdown: CategoryBreakdownItem[];
  totalIncome: number;
  totalExpense: number;
  budgets?: BudgetItem[];
  customCategories?: CustomCategory[];
}

export default function CategoryBreakdown({
  breakdown,
  totalIncome,
  totalExpense,
  budgets = [],
  customCategories = [],
}: CategoryBreakdownProps) {
  const budgetMap = new Map(budgets.map((b) => [b.category, Number(b.monthly_limit)]));
  const totalFlow = totalIncome + totalExpense;
  const incomeRatio = totalFlow > 0 ? (totalIncome / totalFlow) * 100 : 50;
  const expenseRatio = totalFlow > 0 ? (totalExpense / totalFlow) * 100 : 50;

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between gap-6 h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <PieChart className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">วิเคราะห์รายจ่ายตามหมวดหมู่</h3>
            <p className="text-xs text-slate-400">คำนวณจากข้อมูลจริงทั้งหมดในช่วงเวลาที่เลือก</p>
          </div>
        </div>
      </div>

      {/* Category Progress List */}
      {breakdown.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          ยังไม่มีข้อมูลรายจ่ายในช่วงเวลานี้
        </div>
      ) : (
        <div className="space-y-3.5">
          {breakdown.slice(0, 6).map((item) => {
            const meta = getCategoryMeta(item.category, customCategories);
            const percent = totalExpense > 0 ? (item.amount / totalExpense) * 100 : 0;
            const limit = budgetMap.get(item.category);
            const overBudget = limit ? item.amount > limit : false;

            return (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 font-medium text-slate-700 min-w-0">
                    <span>{meta.emoji}</span>
                    <span className="truncate">{item.category}</span>
                    {overBudget && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold shrink-0">
                        เกินงบ
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-slate-900">
                      ฿{item.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 w-10 text-right">
                      {percent.toFixed(0)}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      overBudget ? 'bg-rose-500' : meta.barClass
                    }`}
                    style={{ width: `${Math.max(percent, 2)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cashflow Ratio Footer */}
      <div className="pt-4 border-t border-slate-100 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            สัดส่วนกระแสเงินสด (รับ / จ่าย)
          </span>
          <span className="text-[11px] text-slate-400">
            {totalFlow > 0
              ? `รับ ${incomeRatio.toFixed(0)}% · จ่าย ${expenseRatio.toFixed(0)}%`
              : 'ยังไม่มีรายการ'}
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
          <div
            className="h-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${incomeRatio}%` }}
          />
          <div
            className="h-full bg-rose-400 transition-all duration-500"
            style={{ width: `${expenseRatio}%` }}
          />
        </div>
      </div>
    </div>
  );
}

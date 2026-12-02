'use client';

import React, { useMemo } from 'react';
import { PieChart, TrendingUp } from 'lucide-react';
import { Transaction } from '@/lib/types';
import { getCategoryMeta } from '@/lib/constants';

interface CategoryBreakdownProps {
  transactions: Transaction[];
  totalIncome: number;
  totalExpense: number;
}

export default function CategoryBreakdown({
  transactions,
  totalIncome,
  totalExpense,
}: CategoryBreakdownProps) {
  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    transactions.forEach((tx) => {
      if (tx.type === 'EXPENSE') {
        const key = getCategoryMeta(tx.category).name;
        map.set(key, (map.get(key) || 0) + (Number(tx.amount) || 0));
      }
    });

    return Array.from(map.entries())
      .map(([name, amount]) => ({
        meta: getCategoryMeta(name),
        amount,
        percent: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions, totalExpense]);

  const totalFlow = totalIncome + totalExpense;
  const incomeRatio = totalFlow > 0 ? (totalIncome / totalFlow) * 100 : 50;
  const expenseRatio = totalFlow > 0 ? (totalExpense / totalFlow) * 100 : 50;

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <PieChart className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">วิเคราะห์รายจ่ายตามหมวดหมู่</h3>
            <p className="text-xs text-slate-400">สัดส่วนการใช้จ่ายในช่วงเวลาที่เลือก</p>
          </div>
        </div>
      </div>

      {/* Category Progress List */}
      {expenseByCategory.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          ยังไม่มีข้อมูลรายจ่ายในช่วงเวลานี้
        </div>
      ) : (
        <div className="space-y-3.5">
          {expenseByCategory.slice(0, 6).map(({ meta, amount, percent }) => (
            <div key={meta.name} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-medium text-slate-700">
                  <span>{meta.emoji}</span>
                  <span>{meta.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">
                    ฿{amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 w-10 text-right">
                    {percent.toFixed(0)}%
                  </span>
                </div>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                  style={{ width: `${Math.max(percent, 2)}%` }}
                />
              </div>
            </div>
          ))}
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

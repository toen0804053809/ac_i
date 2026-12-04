'use client';

import React from 'react';
import { BarChart3 } from 'lucide-react';
import { MonthlyTrendPoint } from '@/lib/types';

interface MonthlyTrendChartProps {
  data: MonthlyTrendPoint[];
  selectedMonth?: string;
  onSelectMonth?: (monthKey: string) => void;
}

export default function MonthlyTrendChart({
  data,
  selectedMonth,
  onSelectMonth,
}: MonthlyTrendChartProps) {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expense])
  );

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">แนวโน้มรายรับ-รายจ่าย (6 เดือนล่าสุด)</h3>
            <p className="text-xs text-slate-400">คลิกที่แท่งเดือนเพื่อดูรายละเอียดของเดือนนั้นได้ทันที</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            รายรับ
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
            รายจ่าย
          </span>
        </div>
      </div>

      {/* Bars */}
      <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
        {data.map((point) => {
          const incPct = Math.round((point.income / maxVal) * 100);
          const expPct = Math.round((point.expense / maxVal) * 100);
          const isSelected = selectedMonth === point.monthKey;

          return (
            <button
              key={point.monthKey}
              type="button"
              onClick={() => onSelectMonth?.(point.monthKey)}
              className={`group flex flex-col items-center gap-2 h-full justify-end rounded-2xl p-1.5 transition-all ${
                isSelected
                  ? 'bg-emerald-50/90 ring-1 ring-emerald-300'
                  : 'hover:bg-slate-50'
              }`}
              title={`${point.label}\nรายรับ: ฿${point.income.toLocaleString('th-TH')}\nรายจ่าย: ฿${point.expense.toLocaleString('th-TH')}`}
            >
              {/* Dual bars container */}
              <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-32">
                {/* Income Bar */}
                <div className="w-3 sm:w-4 h-full flex items-end bg-slate-100/70 rounded-t-md overflow-hidden">
                  <div
                    className="w-full bg-emerald-500 group-hover:bg-emerald-600 rounded-t-md transition-all duration-500"
                    style={{ height: `${point.income > 0 ? Math.max(incPct, 4) : 0}%` }}
                  />
                </div>
                {/* Expense Bar */}
                <div className="w-3 sm:w-4 h-full flex items-end bg-slate-100/70 rounded-t-md overflow-hidden">
                  <div
                    className="w-full bg-rose-400 group-hover:bg-rose-500 rounded-t-md transition-all duration-500"
                    style={{ height: `${point.expense > 0 ? Math.max(expPct, 4) : 0}%` }}
                  />
                </div>
              </div>

              {/* Month Label */}
              <div className="text-center">
                <div
                  className={`text-[11px] font-semibold ${
                    isSelected ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {point.label}
                </div>
                <div className="text-[10px] text-slate-400 hidden sm:block">
                  {point.income - point.expense >= 0 ? '+' : '-'}
                  {Math.abs(point.income - point.expense) >= 1000
                    ? `${(Math.abs(point.income - point.expense) / 1000).toFixed(1)}k`
                    : Math.abs(point.income - point.expense).toFixed(0)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

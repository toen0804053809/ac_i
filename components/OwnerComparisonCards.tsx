'use client';

import React from 'react';
import { Users, ChevronRight, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { OwnerSummaryItem } from '@/lib/types';
import { getOwnerMeta } from '@/lib/constants';

interface OwnerComparisonCardsProps {
  summaries: OwnerSummaryItem[];
  activeOwner: string;
  onSelectOwner: (owner: string) => void;
}

export default function OwnerComparisonCards({
  summaries,
  activeOwner,
  onSelectOwner,
}: OwnerComparisonCardsProps) {
  if (!summaries || summaries.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-bold text-slate-900">สรุปแยกรายบุคคล</h3>
          <span className="text-xs text-slate-400">คลิกการ์ดเพื่อดู Dashboard เฉพาะของคนนั้น</span>
        </div>
        {activeOwner !== 'ALL' && (
          <button
            type="button"
            onClick={() => onSelectOwner('ALL')}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            กลับไปดูรวมทั้งหมด
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {summaries.map((item) => {
          const meta = getOwnerMeta(item.owner);
          const isSelected = activeOwner === item.owner;

          return (
            <button
              key={item.owner}
              type="button"
              onClick={() => onSelectOwner(isSelected ? 'ALL' : item.owner)}
              className={`text-left bg-white rounded-3xl p-5 border transition-all group ${
                isSelected
                  ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-md'
                  : 'border-slate-200/80 shadow-sm hover:shadow-md hover:border-slate-300'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${meta.accentGradient} text-white font-bold text-base flex items-center justify-center shadow-sm`}
                  >
                    {meta.initial}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{item.owner}</span>
                      {isSelected && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                          กำลังดู
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">{item.count} รายการ</div>
                  </div>
                </div>

                <span className="p-1.5 rounded-xl bg-slate-50 text-slate-400 group-hover:text-emerald-600 group-hover:bg-emerald-50 transition-colors">
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>

              {/* Net Balance */}
              <div className="mb-3">
                <div className="text-[11px] text-slate-400 font-medium">ยอดคงเหลือสุทธิ</div>
                <div
                  className={`text-2xl font-bold tracking-tight ${
                    item.balance >= 0 ? 'text-slate-900' : 'text-rose-600'
                  }`}
                >
                  {item.balance < 0 ? '-' : ''}฿
                  {Math.abs(item.balance).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </div>
              </div>

              {/* Income / Expense mini row */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-600 font-semibold">
                  <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    ฿{item.income.toLocaleString('th-TH', { minimumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-rose-500 font-semibold justify-end">
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    ฿{item.expense.toLocaleString('th-TH', { minimumFractionDigits: 0 })}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

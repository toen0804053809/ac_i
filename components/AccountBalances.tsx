'use client';

import React from 'react';
import { Landmark } from 'lucide-react';
import { AccountBalanceItem } from '@/lib/types';

interface AccountBalancesProps {
  accounts: AccountBalanceItem[];
}

export default function AccountBalances({ accounts }: AccountBalancesProps) {
  if (!accounts || accounts.length === 0) return null;

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">แยกยอดตามบัญชี / แหล่งที่มา</h3>
            <p className="text-[11px] text-slate-400">ยอดสุทธิ (รายรับ - รายจ่าย) ของแต่ละช่องทางในช่วงเวลาที่เลือก</p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-slate-400">{accounts.length} ช่องทาง</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {accounts.slice(0, 8).map((acc) => {
          const isPositive = acc.balance >= 0;
          return (
            <div
              key={acc.source}
              className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/70 hover:border-emerald-300/80 transition-colors"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-700 truncate">{acc.source}</span>
                <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                  {acc.count} รายการ
                </span>
              </div>
              <div
                className={`text-base font-bold mt-1.5 tracking-tight ${
                  isPositive ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {isPositive ? '+' : '-'}฿
                {Math.abs(acc.balance).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                <span>รับ ฿{acc.income.toLocaleString('th-TH')}</span>
                <span>·</span>
                <span>จ่าย ฿{acc.expense.toLocaleString('th-TH')}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

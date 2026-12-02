'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Wallet,
  LayoutDashboard,
  ListOrdered,
  Link2,
  Plus,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Clock,
  ChevronRight,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  User,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Transaction, TransactionType } from '@/lib/types';
import { CATEGORY_LIST, getCategoryMeta } from '@/lib/constants';
import AddTransactionModal from '@/components/AddTransactionModal';
import CategoryBreakdown from '@/components/CategoryBreakdown';
import SyncToolsPanel from '@/components/SyncToolsPanel';

type ActiveTab = 'overview' | 'transactions' | 'sync';
type PeriodFilter = 'ALL' | 'THIS_MONTH' | 'LAST_7_DAYS';

interface ToastState {
  message: string;
  type: 'success' | 'error';
}

export default function DashboardPage() {
  const router = useRouter();

  // Navigation & Modal states
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // User & Auth states
  const [username, setUsername] = useState<string>('admin');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Data states
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [realtimeActive, setRealtimeActive] = useState(false);

  // Period & Table filter states
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | TransactionType>('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');

  // Toast notification
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  // Fetch logged-in user
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user?.username) {
          setUsername(data.user.username);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch transactions
  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/transactions?limit=300');
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setTransactions(data.data);
      }
    } catch (err) {
      console.error('Fetch error:', err);
      showToast('โหลดข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  // Setup initial fetch + Supabase Realtime
  useEffect(() => {
    fetchTransactions();

    const channel = supabase
      .channel('public:transactions')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newTx = payload.new as Transaction;
            setTransactions((prev) => [newTx, ...prev.filter((t) => t.id !== newTx.id)]);
          } else if (payload.eventType === 'DELETE') {
            const oldId = payload.old.id;
            setTransactions((prev) => prev.filter((t) => t.id !== oldId));
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Transaction;
            setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }
        }
      )
      .subscribe((status) => {
        setRealtimeActive(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTransactions]);

  // Logout handler
  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch {
      showToast('ออกจากระบบไม่สำเร็จ', 'error');
      setIsLoggingOut(false);
    }
  };

  // Delete transaction
  const handleDelete = async (id: number) => {
    if (!confirm('คุณแน่ใจว่าต้องการลบรายการนี้?')) return;
    try {
      const res = await fetch(`/api/transactions?id=${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (res.ok && json.success) {
        setTransactions((prev) => prev.filter((item) => item.id !== id));
        showToast('ลบรายการเรียบร้อยแล้ว', 'success');
      } else {
        showToast(json.error || 'ลบรายการไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('เกิดข้อผิดพลาดในการลบข้อมูล', 'error');
    }
  };

  // Filter by selected period
  const periodTransactions = useMemo(() => {
    if (periodFilter === 'ALL') return transactions;
    const now = new Date();

    if (periodFilter === 'THIS_MONTH') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return transactions.filter((tx) => new Date(tx.transaction_date) >= startOfMonth);
    }

    if (periodFilter === 'LAST_7_DAYS') {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return transactions.filter((tx) => new Date(tx.transaction_date) >= sevenDaysAgo);
    }

    return transactions;
  }, [transactions, periodFilter]);

  // Summary metrics based on periodTransactions
  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    periodTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'INCOME') {
        income += amt;
        incomeCount += 1;
      } else if (tx.type === 'EXPENSE') {
        expense += amt;
        expenseCount += 1;
      }
    });

    const balance = income - expense;
    const savingsRate = income > 0 ? ((income - expense) / income) * 100 : 0;

    return {
      income,
      expense,
      balance,
      incomeCount,
      expenseCount,
      savingsRate,
      count: periodTransactions.length,
    };
  }, [periodTransactions]);

  // Filtered list for Transactions tab
  const filteredTransactions = useMemo(() => {
    return periodTransactions.filter((tx) => {
      if (filterType !== 'ALL' && tx.type !== filterType) return false;
      if (filterCategory !== 'ALL') {
        const normalized = getCategoryMeta(tx.category).name;
        if (tx.category !== filterCategory && normalized !== filterCategory) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const cat = (tx.category || '').toLowerCase();
        const raw = (tx.raw_message || '').toLowerCase();
        const src = (tx.bank_source || '').toLowerCase();
        return cat.includes(q) || raw.includes(q) || src.includes(q);
      }
      return true;
    });
  }, [periodTransactions, filterType, filterCategory, searchQuery]);

  // Export CSV (UTF-8 BOM for Excel Thai support)
  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      showToast('ไม่มีรายการสำหรับส่งออก', 'error');
      return;
    }

    const headers = ['วันที่และเวลา', 'ประเภท', 'หมวดหมู่', 'จำนวนเงิน (บาท)', 'แหล่งที่มา', 'รายละเอียด'];
    const rows = filteredTransactions.map((tx) => [
      new Date(tx.transaction_date).toLocaleString('th-TH'),
      tx.type === 'INCOME' ? 'รายรับ' : 'รายจ่าย',
      tx.category,
      tx.type === 'INCOME' ? Number(tx.amount).toFixed(2) : (-Number(tx.amount)).toFixed(2),
      tx.bank_source,
      (tx.raw_message || '').replace(/"/g, '""'),
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartledger_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`ส่งออกไฟล์ CSV (${filteredTransactions.length} รายการ) สำเร็จ`, 'success');
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'ภาพรวม', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'transactions', label: 'รายการทั้งหมด', icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'sync', label: 'เชื่อมต่อ & ทดสอบ', icon: <Link2 className="w-4 h-4" /> },
  ];

  const tabTitles: Record<ActiveTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'ภาพรวมการเงิน',
      subtitle: 'สรุปยอดคงเหลือ รายรับ-รายจ่าย และสัดส่วนหมวดหมู่แบบเรียลไทม์',
    },
    transactions: {
      title: 'ประวัติรายการทั้งหมด',
      subtitle: 'ค้นหา กรองรายการ ลบข้อมูล และส่งออกเป็นไฟล์ Excel/CSV',
    },
    sync: {
      title: 'เชื่อมต่อ & ทดสอบระบบ',
      subtitle: 'ลิงก์ LINE Webhook, Mobile Auto-Sync และเครื่องมือจำลองข้อความ',
    },
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F6] text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#0A1F1C] text-white sticky top-0 h-screen p-5 justify-between">
        <div className="space-y-8">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Wallet className="w-5 h-5 text-[#0A1F1C]" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight">SmartLedger</div>
              <div className="text-[11px] text-emerald-300/75">LINE & Bank Auto Sync</div>
            </div>
          </div>

          {/* Primary Add CTA */}
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="w-full py-3 px-4 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-[#0A1F1C] font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>เพิ่มรายการใหม่</span>
          </button>

          {/* Navigation Menu */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-white/10 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <span className={active ? 'text-emerald-400' : ''}>{item.icon}</span>
                  <span>{item.label}</span>
                  {item.id === 'transactions' && (
                    <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-emerald-300 font-semibold">
                      {transactions.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Realtime + User + Logout */}
        <div className="space-y-3 pt-4 border-t border-white/10">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                realtimeActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-300">
              {realtimeActive ? 'Supabase Realtime Live' : 'กำลังเชื่อมต่อ Realtime...'}
            </span>
          </div>

          <div className="flex items-center justify-between px-2 py-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{username}</div>
                <div className="text-[10px] text-slate-400">ผู้ดูแลบัญชี</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 lg:pb-12">
        {/* Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#0A1F1C] text-white px-4 h-16 flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-[#0A1F1C]" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">SmartLedger</div>
              <div className="text-[10px] text-emerald-300 flex items-center gap-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    realtimeActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                {realtimeActive ? 'Realtime Live' : 'Auto Sync'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={fetchTransactions}
              disabled={loading}
              className="p-2 rounded-xl text-slate-300 hover:bg-white/10"
              aria-label="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="p-2 rounded-xl text-slate-300 hover:text-rose-300 hover:bg-white/10"
              aria-label="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Container */}
        <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 space-y-6">
          {/* Page Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                {tabTitles[activeTab].title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {tabTitles[activeTab].subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Period Filter (visible on overview & transactions) */}
              {activeTab !== 'sync' && (
                <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200/80 shadow-sm">
                  {[
                    { id: 'ALL' as PeriodFilter, label: 'ทั้งหมด' },
                    { id: 'THIS_MONTH' as PeriodFilter, label: 'เดือนนี้' },
                    { id: 'LAST_7_DAYS' as PeriodFilter, label: '7 วัน' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPeriodFilter(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        periodFilter === p.id
                          ? 'bg-[#0A1F1C] text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Desktop Refresh */}
              <button
                type="button"
                onClick={fetchTransactions}
                disabled={loading}
                className="hidden sm:inline-flex items-center justify-center p-2.5 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-slate-900 shadow-sm transition-colors"
                title="รีเฟรชข้อมูล"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
              </button>
            </div>
          </div>

          {/* ========================================================== */}
          {/* TAB 1: OVERVIEW                                            */}
          {/* ========================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 3 Hero KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Net Balance Card (Featured Dark Gradient) */}
                <div className="relative overflow-hidden rounded-3xl p-6 bg-gradient-to-br from-[#0A1F1C] via-[#10302B] to-[#114B44] text-white shadow-xl shadow-slate-900/10">
                  <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-emerald-400/15 blur-2xl pointer-events-none" />
                  <div className="relative z-10 flex items-center justify-between mb-4">
                    <span className="text-xs font-medium text-emerald-200/90 uppercase tracking-wider">
                      ยอดเงินคงเหลือสุทธิ
                    </span>
                    <div className="p-2 rounded-xl bg-white/10 text-emerald-300">
                      <Wallet className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="relative z-10">
                    <div
                      className={`text-3xl font-bold tracking-tight ${
                        summary.balance < 0 ? 'text-rose-300' : 'text-white'
                      }`}
                    >
                      {summary.balance < 0 ? '-' : ''}฿
                      {Math.abs(summary.balance).toLocaleString('th-TH', {
                        minimumFractionDigits: 2,
                      })}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-emerald-200/80">
                      <span>ทั้งหมด {summary.count} รายการ</span>
                      {summary.income > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 font-semibold">
                          ออมได้ {summary.savingsRate.toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Total Income Card */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      รายรับรวม (Income)
                    </span>
                    <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                      <ArrowDownLeft className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold tracking-tight text-slate-900">
                    ฿{summary.income.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-emerald-600 font-semibold">
                      +{summary.incomeCount} รายการรับเข้า
                    </span>
                    <span className="text-slate-400">เงินเข้ากระเป๋า</span>
                  </div>
                </div>

                {/* Total Expense Card */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      รายจ่ายรวม (Expense)
                    </span>
                    <div className="p-2.5 rounded-xl bg-rose-50 text-rose-500">
                      <ArrowUpRight className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold tracking-tight text-slate-900">
                    ฿{summary.expense.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-rose-500 font-semibold">
                      -{summary.expenseCount} รายการใช้จ่าย
                    </span>
                    <span className="text-slate-400">ยอดใช้จ่ายรวม</span>
                  </div>
                </div>
              </div>

              {/* Analytics + Recent Transactions Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Category Breakdown (5 cols) */}
                <div className="lg:col-span-5">
                  <CategoryBreakdown
                    transactions={periodTransactions}
                    totalIncome={summary.income}
                    totalExpense={summary.expense}
                  />
                </div>

                {/* Recent Transactions Card (7 cols) */}
                <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">รายการล่าสุด</h3>
                      <p className="text-xs text-slate-400">อัปเดตสดจาก LINE, ธนาคาร และหน้าเว็บ</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('transactions')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 transition-colors"
                    >
                      <span>ดูทั้งหมด</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {loading && periodTransactions.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
                      กำลังโหลดข้อมูล...
                    </div>
                  ) : periodTransactions.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                      <p className="text-sm text-slate-400">ยังไม่มีรายการธุรกรรมในช่วงเวลานี้</p>
                      <button
                        type="button"
                        onClick={() => setIsAddModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1F1C] text-white text-xs font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" /> เพิ่มรายการแรก
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {periodTransactions.slice(0, 6).map((tx) => {
                        const isIncome = tx.type === 'INCOME';
                        const meta = getCategoryMeta(tx.category);
                        const dateStr = new Date(tx.transaction_date).toLocaleString('th-TH', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                        return (
                          <div
                            key={tx.id}
                            className="py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 -mx-2 px-2 rounded-2xl transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-2xl border flex items-center justify-center text-lg shrink-0 ${meta.bgClass}`}
                              >
                                {meta.emoji}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 truncate">
                                  {tx.raw_message || tx.category}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                  <span className="font-medium text-slate-500">{tx.category}</span>
                                  <span>·</span>
                                  <span>{tx.bank_source}</span>
                                  <span>·</span>
                                  <span>{dateStr}</span>
                                </div>
                              </div>
                            </div>

                            <div
                              className={`text-sm font-bold whitespace-nowrap ${
                                isIncome ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {isIncome ? '+' : '-'}฿
                              {Number(tx.amount).toLocaleString('th-TH', {
                                minimumFractionDigits: 2,
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 2: ALL TRANSACTIONS                                    */}
          {/* ========================================================== */}
          {activeTab === 'transactions' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-3">
                {/* Search */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ค้นหาข้อความ, หมวดหมู่, หรือธนาคาร..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                {/* Type filter */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl shrink-0">
                  {[
                    { id: 'ALL' as const, label: 'ทั้งหมด' },
                    { id: 'INCOME' as const, label: 'รายรับ' },
                    { id: 'EXPENSE' as const, label: 'รายจ่าย' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterType(tab.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        filterType === tab.id
                          ? tab.id === 'INCOME'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : tab.id === 'EXPENSE'
                              ? 'bg-rose-500 text-white shadow-sm'
                              : 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Category dropdown */}
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="px-3.5 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <option value="ALL">ทุกหมวดหมู่</option>
                  {CATEGORY_LIST.map((cat) => (
                    <option key={cat.name} value={cat.name}>
                      {cat.emoji} {cat.name}
                    </option>
                  ))}
                </select>

                {/* Export CSV */}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs border border-emerald-200/70 transition-colors shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ส่งออก CSV</span>
                </button>
              </div>

              {/* Transactions List / Table */}
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                {loading && transactions.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 text-sm">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                    กำลังโหลดรายการธุรกรรม...
                  </div>
                ) : filteredTransactions.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 text-sm">
                    <SlidersHorizontal className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            <th className="py-3.5 px-5">วันที่ & เวลา</th>
                            <th className="py-3.5 px-4">หมวดหมู่</th>
                            <th className="py-3.5 px-4">รายละเอียด / ข้อความ</th>
                            <th className="py-3.5 px-4">แหล่งที่มา</th>
                            <th className="py-3.5 px-5 text-right">จำนวนเงิน</th>
                            <th className="py-3.5 px-4 text-center w-16">ลบ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredTransactions.map((tx) => {
                            const isIncome = tx.type === 'INCOME';
                            const meta = getCategoryMeta(tx.category);
                            const dateFormatted = new Date(tx.transaction_date).toLocaleString(
                              'th-TH',
                              {
                                day: 'numeric',
                                month: 'short',
                                year: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              }
                            );

                            return (
                              <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                                <td className="py-3.5 px-5 text-xs font-medium text-slate-500 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                    {dateFormatted}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.bgClass} ${meta.textClass}`}
                                  >
                                    <span>{meta.emoji}</span>
                                    <span>{tx.category}</span>
                                  </span>
                                </td>
                                <td
                                  className="py-3.5 px-4 max-w-xs truncate text-xs text-slate-700 font-medium"
                                  title={tx.raw_message || ''}
                                >
                                  {tx.raw_message || '-'}
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <span className="inline-flex items-center text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                                    {tx.bank_source}
                                  </span>
                                </td>
                                <td
                                  className={`py-3.5 px-5 text-right font-bold text-sm whitespace-nowrap ${
                                    isIncome ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {isIncome ? '+' : '-'}฿
                                  {Number(tx.amount).toLocaleString('th-TH', {
                                    minimumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(tx.id)}
                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                    title="ลบรายการ"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {filteredTransactions.map((tx) => {
                        const isIncome = tx.type === 'INCOME';
                        const meta = getCategoryMeta(tx.category);
                        const dateFormatted = new Date(tx.transaction_date).toLocaleString('th-TH', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                        return (
                          <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-2xl border flex items-center justify-center text-lg shrink-0 ${meta.bgClass}`}
                              >
                                {meta.emoji}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 truncate">
                                  {tx.raw_message || tx.category}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                  <span>{tx.category}</span>
                                  <span>·</span>
                                  <span>{tx.bank_source}</span>
                                  <span>·</span>
                                  <span>{dateFormatted}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-sm font-bold ${
                                  isIncome ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {isIncome ? '+' : '-'}฿
                                {Number(tx.amount).toLocaleString('th-TH', {
                                  minimumFractionDigits: 2,
                                })}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDelete(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600"
                                aria-label="ลบรายการ"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Footer summary */}
                <div className="py-3 px-5 bg-slate-50/80 border-t border-slate-200/80 text-xs text-slate-500 flex items-center justify-between">
                  <span>
                    แสดง {filteredTransactions.length} จาก {periodTransactions.length} รายการ
                  </span>
                  <span className="text-[11px] text-slate-400">Supabase Realtime Sync</span>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 3: SYNC & TOOLS                                        */}
          {/* ========================================================== */}
          {activeTab === 'sync' && (
            <SyncToolsPanel onSuccess={fetchTransactions} onToast={showToast} />
          )}
        </main>
      </div>

      {/* Mobile Floating Add Button */}
      <button
        type="button"
        onClick={() => setIsAddModalOpen(true)}
        className="lg:hidden fixed right-5 bottom-20 z-40 w-14 h-14 rounded-2xl bg-[#0A1F1C] text-emerald-400 shadow-xl shadow-slate-900/30 flex items-center justify-center active:scale-95 transition-transform"
        aria-label="เพิ่มรายการใหม่"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 flex items-center justify-around">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 px-4 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                active ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add Transaction Modal */}
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={fetchTransactions}
        onToast={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-5 z-50 animate-in fade-in slide-in-from-bottom-3">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-sm font-medium ${
              toast.type === 'success'
                ? 'bg-[#0A1F1C] border-emerald-500/30 text-white'
                : 'bg-rose-600 border-rose-500 text-white'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-white shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}

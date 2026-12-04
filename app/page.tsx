'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Wallet,
  LayoutDashboard,
  ListOrdered,
  Target,
  Link2,
  Plus,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Download,
  Upload,
  Clock,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  User,
  Users,
  Calendar,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  AccountBalanceItem,
  BudgetItem,
  CategoryBreakdownItem,
  CustomCategory,
  MonthlyTrendPoint,
  OwnerSummaryItem,
  Transaction,
  TransactionSummary,
  TransactionType,
} from '@/lib/types';
import { CATEGORY_LIST, DEFAULT_OWNERS, getCategoryMeta, getOwnerMeta } from '@/lib/constants';
import AddTransactionModal from '@/components/AddTransactionModal';
import CategoryBreakdown from '@/components/CategoryBreakdown';
import MonthlyTrendChart from '@/components/MonthlyTrendChart';
import AccountBalances from '@/components/AccountBalances';
import OwnerComparisonCards from '@/components/OwnerComparisonCards';
import BudgetAndCategoryPanel from '@/components/BudgetAndCategoryPanel';
import SyncToolsPanel from '@/components/SyncToolsPanel';

type ActiveTab = 'overview' | 'transactions' | 'budgets' | 'sync';
type PeriodFilter = 'ALL' | 'THIS_MONTH' | 'LAST_7_DAYS' | 'MONTH' | 'RANGE';

interface ToastState {
  message: string;
  type: 'success' | 'error';
}

const THAI_MONTH_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

function formatMonthDropdownLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) return monthKey;
  return `${THAI_MONTH_FULL[m - 1]} ${y + 543}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Navigation & Modal states
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // User & Auth states
  const [username, setUsername] = useState<string>('admin');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Server-computed analytics & paginated data states
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<TransactionSummary>({
    totalIncome: 0,
    totalExpense: 0,
    totalTransfer: 0,
    netBalance: 0,
    incomeCount: 0,
    expenseCount: 0,
    transferCount: 0,
    totalCount: 0,
  });
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyTrendPoint[]>([]);
  const [accountBalances, setAccountBalances] = useState<AccountBalanceItem[]>([]);
  const [ownerSummaries, setOwnerSummaries] = useState<OwnerSummaryItem[]>([]);
  const [availableOwners, setAvailableOwners] = useState<string[]>([...DEFAULT_OWNERS]);
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategoryBreakdownItem[]>([]);
  const [currentMonthExpenseByCategory, setCurrentMonthExpenseByCategory] = useState<Record<string, number>>({});
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 25,
    totalFiltered: 0,
    totalPages: 1,
    totalAllRecords: 0,
  });

  // Budgets & Custom Categories
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [needsMigration, setNeedsMigration] = useState(false);

  // Loading & Realtime
  const [loading, setLoading] = useState(true);
  const [realtimeActive, setRealtimeActive] = useState(false);

  // Filters
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | TransactionType>('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3400);
  }, []);

  // Fetch logged-in user
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user?.username) setUsername(data.user.username);
      })
      .catch(() => {});
  }, []);

  // Fetch budgets & custom categories
  const fetchMetaConfigs = useCallback(async () => {
    try {
      const [bRes, cRes] = await Promise.all([fetch('/api/budgets'), fetch('/api/categories')]);
      if (bRes.ok) {
        const bJson = await bRes.json();
        setBudgets(bJson.data || []);
        if (bJson.needsMigration) setNeedsMigration(true);
      }
      if (cRes.ok) {
        const cJson = await cRes.json();
        setCustomCategories(cJson.data || []);
        if (cJson.needsMigration) setNeedsMigration(true);
      }
    } catch {
      // ignore meta errors
    }
  }, []);

  // Fetch transactions & full server-side analytics
  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.set('period', periodFilter);
      if (ownerFilter !== 'ALL') params.set('owner', ownerFilter);
      if (periodFilter === 'MONTH' && selectedMonth) params.set('month', selectedMonth);
      if (periodFilter === 'RANGE') {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      }
      if (filterType !== 'ALL') params.set('type', filterType);
      if (filterCategory !== 'ALL') params.set('category', filterCategory);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      params.set('page', String(currentPage));
      params.set('pageSize', '25');

      const res = await fetch(`/api/transactions?${params.toString()}`);
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = await res.json();
      if (json.success) {
        setTransactions(json.data || []);
        setRecentTransactions(json.recent || []);
        if (json.summary) setSummary(json.summary);
        setOwnerSummaries(json.ownerSummaries || []);
        if (Array.isArray(json.availableOwners) && json.availableOwners.length > 0) {
          setAvailableOwners(json.availableOwners);
        }
        if (json.hasOwnerColumn === false) {
          setNeedsMigration(true);
        }
        setMonthlyTrend(json.monthlyTrend || []);
        setAccountBalances(json.accountBalances || []);
        setCategoryBreakdown(json.categoryBreakdown || []);
        setCurrentMonthExpenseByCategory(json.currentMonthExpenseByCategory || {});
        setAvailableMonths(json.availableMonths || []);
        if (json.pagination) setPagination(json.pagination);
      }
    } catch (err) {
      console.error('Fetch error:', err);
      showToast('โหลดข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    ownerFilter,
    periodFilter,
    selectedMonth,
    startDate,
    endDate,
    filterType,
    filterCategory,
    searchQuery,
    currentPage,
    router,
    showToast,
  ]);

  // Refetch when filters/page change
  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // Load budgets & categories once
  useEffect(() => {
    fetchMetaConfigs();
  }, [fetchMetaConfigs]);

  // Setup Supabase Realtime Subscription
  useEffect(() => {
    const channel = supabase
      .channel('public:transactions')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        () => {
          fetchTransactions();
        }
      )
      .subscribe((status) => {
        setRealtimeActive(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTransactions]);

  // Reset page to 1 when filters change
  const updateFilterAndResetPage = (fn: () => void) => {
    fn();
    setCurrentPage(1);
  };

  // Open Add / Edit Modal
  const openAddModal = () => {
    setEditingTx(null);
    setIsModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setIsModalOpen(true);
  };

  // Logout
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
        showToast('ลบรายการเรียบร้อยแล้ว', 'success');
        fetchTransactions();
      } else {
        showToast(json.error || 'ลบรายการไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('เกิดข้อผิดพลาดในการลบข้อมูล', 'error');
    }
  };

  // Export CSV (all filtered records up to 200 per fetch or current page)
  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      params.set('period', periodFilter);
      if (ownerFilter !== 'ALL') params.set('owner', ownerFilter);
      if (periodFilter === 'MONTH' && selectedMonth) params.set('month', selectedMonth);
      if (periodFilter === 'RANGE') {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      }
      if (filterType !== 'ALL') params.set('type', filterType);
      if (filterCategory !== 'ALL') params.set('category', filterCategory);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      params.set('page', '1');
      params.set('pageSize', '200');

      const res = await fetch(`/api/transactions?${params.toString()}`);
      const json = await res.json();
      const rowsToExport: Transaction[] = json.data || [];

      if (rowsToExport.length === 0) {
        showToast('ไม่มีรายการสำหรับส่งออก', 'error');
        return;
      }

      const headers = [
        'transaction_date',
        'type',
        'category',
        'amount',
        'bank_source',
        'raw_message',
        'owner_name',
      ];
      const rows = rowsToExport.map((tx) => [
        tx.transaction_date,
        tx.type,
        tx.category,
        Number(tx.amount).toFixed(2),
        tx.bank_source,
        (tx.raw_message || '').replace(/"/g, '""'),
        tx.owner_name || 'ณัฐวุฒิ',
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
      showToast(`ส่งออกไฟล์ CSV (${rowsToExport.length} รายการ) สำเร็จ`, 'success');
    } catch {
      showToast('ส่งออกไฟล์ไม่สำเร็จ', 'error');
    }
  };

  // Import CSV Backup
  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const text = await file.text();
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        showToast('ไฟล์ CSV ไม่มีข้อมูลรายการ', 'error');
        return;
      }

      const parseCsvRow = (line: string) => {
        const result: string[] = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === ',' && !inQuotes) {
            result.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        result.push(cur.trim());
        return result;
      };

      const items = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvRow(lines[i]);
        if (cols.length < 4) continue;
        const [dateCol, typeCol, catCol, amtCol, srcCol, noteCol, ownerCol] = cols;
        const amount = Math.abs(parseFloat(amtCol.replace(/,/g, '')));
        if (isNaN(amount) || amount <= 0) continue;

        const normType =
          typeCol === 'รายรับ' || typeCol.toUpperCase() === 'INCOME'
            ? 'INCOME'
            : typeCol === 'โอนย้าย' || typeCol.toUpperCase() === 'TRANSFER'
              ? 'TRANSFER'
              : 'EXPENSE';

        items.push({
          transaction_date: dateCol && !isNaN(new Date(dateCol).getTime()) ? dateCol : new Date().toISOString(),
          type: normType,
          category: catCol || 'อื่นๆ',
          amount,
          bank_source: srcCol || 'CSV Import',
          raw_message: noteCol || 'นำเข้าจาก CSV',
          owner_name: ownerCol || (ownerFilter !== 'ALL' ? ownerFilter : 'ณัฐวุฒิ'),
        });
      }

      if (items.length === 0) {
        showToast('ไม่พบรายการที่ถูกต้องในไฟล์ CSV', 'error');
        return;
      }

      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(`นำเข้าข้อมูลจาก CSV สำเร็จ ${json.importedCount} รายการ`, 'success');
        fetchTransactions();
      } else {
        showToast(json.error || 'นำเข้าไฟล์ CSV ไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('อ่านไฟล์ CSV ไม่สำเร็จ', 'error');
    }
  };

  const savingsRate =
    summary.totalIncome > 0
      ? ((summary.totalIncome - summary.totalExpense) / summary.totalIncome) * 100
      : 0;

  const allCategoryOptions = [
    ...CATEGORY_LIST.map((c) => ({ name: c.name, emoji: c.emoji })),
    ...customCategories
      .filter((cc) => !CATEGORY_LIST.some((d) => d.name === cc.name))
      .map((cc) => ({ name: cc.name, emoji: cc.emoji || '📌' })),
  ];

  const navItems: { id: ActiveTab; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'ภาพรวม', shortLabel: 'ภาพรวม', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'transactions', label: 'รายการทั้งหมด', shortLabel: 'รายการ', icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'budgets', label: 'งบประมาณ & หมวดหมู่', shortLabel: 'งบ/หมวด', icon: <Target className="w-4 h-4" /> },
    { id: 'sync', label: 'เชื่อมต่อ & ทดสอบ', shortLabel: 'เชื่อมต่อ', icon: <Link2 className="w-4 h-4" /> },
  ];

  const tabTitles: Record<ActiveTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'ภาพรวมการเงิน',
      subtitle: 'สรุปยอดจริงจากฐานข้อมูลทั้งหมด กราฟแนวโน้ม 6 เดือน และยอดแยกตามบัญชี',
    },
    transactions: {
      title: 'ประวัติรายการทั้งหมด',
      subtitle: 'ค้นหา กรองช่วงวันที่ แก้ไขรายการย้อนหลัง และนำเข้า/ส่งออกไฟล์ CSV',
    },
    budgets: {
      title: 'งบประมาณ & หมวดหมู่',
      subtitle: 'ตั้งงบจำกัดรายเดือนพร้อมแจ้งเตือนใน LINE และสร้างหมวดหมู่ของคุณเอง',
    },
    sync: {
      title: 'เชื่อมต่อ & ทดสอบระบบ',
      subtitle: 'LINE Webhook v2 (Slip AI), Gmail/Mobile Auto-Sync และส่งสรุปประจำวันเข้า LINE',
    },
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F6] text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#0A1F1C] text-white sticky top-0 h-screen p-5 justify-between">
        <div className="space-y-7">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Wallet className="w-5 h-5 text-[#0A1F1C]" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight">SmartLedger</div>
              <div className="text-[11px] text-emerald-300/75">Pro Accounting v2.0</div>
            </div>
          </div>

          {/* Primary Add CTA */}
          <button
            type="button"
            onClick={openAddModal}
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
                  <span className="truncate">{item.label}</span>
                  {item.id === 'transactions' && (
                    <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-emerald-300 font-semibold">
                      {pagination.totalAllRecords}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-3 pt-4 border-t border-white/10">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                realtimeActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-300">
              {realtimeActive ? 'Supabase Realtime Live' : 'Auto Sync Ready'}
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
          {/* Page Header & Period Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                {tabTitles[activeTab].title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {tabTitles[activeTab].subtitle}
              </p>
            </div>

            {(activeTab === 'overview' || activeTab === 'transactions') && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Quick Period Pills */}
                <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200/80 shadow-sm">
                  {[
                    { id: 'ALL' as PeriodFilter, label: 'ทั้งหมด' },
                    { id: 'THIS_MONTH' as PeriodFilter, label: 'เดือนนี้' },
                    { id: 'LAST_7_DAYS' as PeriodFilter, label: '7 วัน' },
                    { id: 'RANGE' as PeriodFilter, label: 'ช่วงวันที่' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        updateFilterAndResetPage(() => {
                          setPeriodFilter(p.id);
                          if (p.id !== 'MONTH') setSelectedMonth('');
                        })
                      }
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        periodFilter === p.id
                          ? 'bg-[#0A1F1C] text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Historical Month Picker */}
                {availableMonths.length > 0 && (
                  <div className="relative flex items-center">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                    <select
                      value={periodFilter === 'MONTH' ? selectedMonth : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateFilterAndResetPage(() => {
                          if (!val) {
                            setPeriodFilter('ALL');
                            setSelectedMonth('');
                          } else {
                            setPeriodFilter('MONTH');
                            setSelectedMonth(val);
                          }
                        });
                      }}
                      className={`pl-8 pr-3 py-2 text-xs font-semibold rounded-xl border shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${
                        periodFilter === 'MONTH'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-200/80 text-slate-700'
                      }`}
                    >
                      <option value="">เลือกเดือนย้อนหลัง...</option>
                      {availableMonths.map((mk) => (
                        <option key={mk} value={mk}>
                          {formatMonthDropdownLabel(mk)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={fetchTransactions}
                  disabled={loading}
                  className="hidden sm:inline-flex items-center justify-center p-2.5 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-slate-900 shadow-sm"
                  title="รีเฟรชข้อมูล"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
                </button>
              </div>
            )}
          </div>

          {/* Owner Switcher Bar (รวมทั้งหมด / ณัฐวุฒิ / ธัญญานุช) */}
          {(activeTab === 'overview' || activeTab === 'transactions') && (
            <div className="bg-white p-2 rounded-2xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateFilterAndResetPage(() => setOwnerFilter('ALL'))}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
                    ownerFilter === 'ALL'
                      ? 'bg-[#0A1F1C] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>รวมทั้งหมด ({availableOwners.length} คน)</span>
                </button>

                {availableOwners.map((owner) => {
                  const meta = getOwnerMeta(owner);
                  const active = ownerFilter === owner;
                  return (
                    <button
                      key={owner}
                      type="button"
                      onClick={() => updateFilterAndResetPage(() => setOwnerFilter(owner))}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
                        active
                          ? `bg-gradient-to-r ${meta.accentGradient} text-white shadow-sm`
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                          active ? 'bg-white/25 text-white' : meta.avatarClass
                        }`}
                      >
                        {meta.initial}
                      </span>
                      <span>{owner}</span>
                    </button>
                  );
                })}
              </div>

              {ownerFilter !== 'ALL' && (
                <span className="text-[11px] font-semibold text-emerald-700 px-3 py-1 rounded-lg bg-emerald-50">
                  กำลังแสดงข้อมูลเฉพาะของ: {ownerFilter}
                </span>
              )}
            </div>
          )}

          {/* Custom Date Range Strip (when RANGE is active) */}
          {periodFilter === 'RANGE' && (activeTab === 'overview' || activeTab === 'transactions') && (
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-600">กำหนดช่วงวันที่:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => updateFilterAndResetPage(() => setStartDate(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800"
              />
              <span className="text-slate-400">ถึง</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => updateFilterAndResetPage(() => setEndDate(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800"
              />
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() =>
                    updateFilterAndResetPage(() => {
                      setStartDate('');
                      setEndDate('');
                    })
                  }
                  className="text-rose-500 font-semibold hover:underline ml-auto"
                >
                  ล้างช่วงวันที่
                </button>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 1: OVERVIEW                                            */}
          {/* ========================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 3 Hero KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Net Balance Card */}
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
                        summary.netBalance < 0 ? 'text-rose-300' : 'text-white'
                      }`}
                    >
                      {summary.netBalance < 0 ? '-' : ''}฿
                      {Math.abs(summary.netBalance).toLocaleString('th-TH', {
                        minimumFractionDigits: 2,
                      })}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200/80">
                      <span>ทั้งหมด {summary.totalCount.toLocaleString()} รายการ</span>
                      {summary.totalIncome > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 font-semibold">
                          ออมได้ {savingsRate.toFixed(0)}%
                        </span>
                      )}
                    </div>
                    {summary.totalTransfer > 0 && (
                      <div className="mt-2 text-[11px] text-indigo-200/90 flex items-center gap-1">
                        <ArrowLeftRight className="w-3 h-3" />
                        โอนย้ายบัญชีตัวเอง: ฿{summary.totalTransfer.toLocaleString('th-TH')} (ไม่นับรวม)
                      </div>
                    )}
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
                    ฿{summary.totalIncome.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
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
                    ฿{summary.totalExpense.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-rose-500 font-semibold">
                      -{summary.expenseCount} รายการใช้จ่าย
                    </span>
                    <span className="text-slate-400">ยอดใช้จ่ายรวม</span>
                  </div>
                </div>
              </div>

              {/* Per-Person Comparison Cards (ณัฐวุฒิ vs ธัญญานุช) */}
              <OwnerComparisonCards
                summaries={ownerSummaries}
                activeOwner={ownerFilter}
                onSelectOwner={(owner) => updateFilterAndResetPage(() => setOwnerFilter(owner))}
              />

              {/* 6-Month Trend Bar Chart */}
              <MonthlyTrendChart
                data={monthlyTrend}
                selectedMonth={periodFilter === 'MONTH' ? selectedMonth : undefined}
                onSelectMonth={(mk) =>
                  updateFilterAndResetPage(() => {
                    setPeriodFilter('MONTH');
                    setSelectedMonth(mk);
                  })
                }
              />

              {/* Multi-Account / Wallet Balances */}
              <AccountBalances accounts={accountBalances} />

              {/* Category Breakdown + Recent Transactions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5">
                  <CategoryBreakdown
                    breakdown={categoryBreakdown}
                    totalIncome={summary.totalIncome}
                    totalExpense={summary.totalExpense}
                    budgets={budgets}
                    customCategories={customCategories}
                  />
                </div>

                <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">รายการล่าสุด</h3>
                      <p className="text-xs text-slate-400">คลิกที่รายการเพื่อแก้ไขหมวดหมู่หรือรายละเอียดได้ทันที</p>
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

                  {loading && recentTransactions.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
                      กำลังโหลดข้อมูล...
                    </div>
                  ) : recentTransactions.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                      <p className="text-sm text-slate-400">ยังไม่มีรายการธุรกรรมในช่วงเวลานี้</p>
                      <button
                        type="button"
                        onClick={openAddModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1F1C] text-white text-xs font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" /> เพิ่มรายการแรก
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {recentTransactions.map((tx) => {
                        const isIncome = tx.type === 'INCOME';
                        const isTransfer = tx.type === 'TRANSFER';
                        const meta = getCategoryMeta(tx.category, customCategories);
                        const ownerMeta = getOwnerMeta(tx.owner_name);
                        const dateStr = new Date(tx.transaction_date).toLocaleString('th-TH', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => openEditModal(tx)}
                            className="w-full text-left py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/90 -mx-2 px-2 rounded-2xl transition-colors group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-2xl border flex items-center justify-center text-lg shrink-0 ${meta.bgClass}`}
                              >
                                {meta.emoji}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
                                  <span className="truncate">{tx.raw_message || tx.category}</span>
                                  <Pencil className="w-3 h-3 text-slate-300 group-hover:text-emerald-600 shrink-0 transition-colors" />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${ownerMeta.badgeClass}`}
                                  >
                                    {ownerMeta.name}
                                  </span>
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
                                isIncome
                                  ? 'text-emerald-600'
                                  : isTransfer
                                    ? 'text-indigo-600'
                                    : 'text-rose-600'
                              }`}
                            >
                              {isIncome ? '+' : isTransfer ? '⇄ ' : '-'}฿
                              {Number(tx.amount).toLocaleString('th-TH', {
                                minimumFractionDigits: 2,
                              })}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 2: ALL TRANSACTIONS (WITH EDIT, PAGINATION, CSV)       */}
          {/* ========================================================== */}
          {activeTab === 'transactions' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col xl:flex-row items-stretch xl:items-center gap-3">
                {/* Search */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ค้นหาข้อความ, หมวดหมู่, หรือธนาคาร..."
                    value={searchQuery}
                    onChange={(e) => updateFilterAndResetPage(() => setSearchQuery(e.target.value))}
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                {/* Type filter */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl shrink-0 overflow-x-auto">
                  {[
                    { id: 'ALL' as const, label: 'ทั้งหมด' },
                    { id: 'INCOME' as const, label: 'รายรับ' },
                    { id: 'EXPENSE' as const, label: 'รายจ่าย' },
                    { id: 'TRANSFER' as const, label: 'โอนย้าย' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => updateFilterAndResetPage(() => setFilterType(tab.id))}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                        filterType === tab.id
                          ? tab.id === 'INCOME'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : tab.id === 'EXPENSE'
                              ? 'bg-rose-500 text-white shadow-sm'
                              : tab.id === 'TRANSFER'
                                ? 'bg-indigo-600 text-white shadow-sm'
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
                  onChange={(e) => updateFilterAndResetPage(() => setFilterCategory(e.target.value))}
                  className="px-3.5 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white"
                >
                  <option value="ALL">ทุกหมวดหมู่</option>
                  {allCategoryOptions.map((cat) => (
                    <option key={cat.name} value={cat.name}>
                      {cat.emoji} {cat.name}
                    </option>
                  ))}
                </select>

                {/* CSV Export / Import */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs border border-emerald-200/70 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ส่งออก CSV</span>
                  </button>

                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleImportCsv}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>นำเข้า CSV</span>
                  </button>
                </div>
              </div>

              {/* Table Card */}
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                {loading && transactions.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 text-sm">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                    กำลังโหลดรายการธุรกรรม...
                  </div>
                ) : transactions.length === 0 ? (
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
                            <th className="py-3.5 px-4">เจ้าของ</th>
                            <th className="py-3.5 px-4">หมวดหมู่</th>
                            <th className="py-3.5 px-4">รายละเอียด / ข้อความ</th>
                            <th className="py-3.5 px-4">แหล่งที่มา</th>
                            <th className="py-3.5 px-5 text-right">จำนวนเงิน</th>
                            <th className="py-3.5 px-4 text-center w-24">จัดการ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {transactions.map((tx) => {
                            const isIncome = tx.type === 'INCOME';
                            const isTransfer = tx.type === 'TRANSFER';
                            const meta = getCategoryMeta(tx.category, customCategories);
                            const ownerMeta = getOwnerMeta(tx.owner_name);
                            const dateFormatted = new Date(tx.transaction_date).toLocaleString('th-TH', {
                              day: 'numeric',
                              month: 'short',
                              year: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            });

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
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${ownerMeta.badgeClass}`}
                                  >
                                    <span
                                      className={`w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center ${ownerMeta.avatarClass}`}
                                    >
                                      {ownerMeta.initial}
                                    </span>
                                    <span>{ownerMeta.name}</span>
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
                                    isIncome
                                      ? 'text-emerald-600'
                                      : isTransfer
                                        ? 'text-indigo-600'
                                        : 'text-rose-600'
                                  }`}
                                >
                                  {isIncome ? '+' : isTransfer ? '⇄ ' : '-'}฿
                                  {Number(tx.amount).toLocaleString('th-TH', {
                                    minimumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(tx)}
                                      className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors"
                                      title="แก้ไขรายการ"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(tx.id)}
                                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                      title="ลบรายการ"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {transactions.map((tx) => {
                        const isIncome = tx.type === 'INCOME';
                        const isTransfer = tx.type === 'TRANSFER';
                        const meta = getCategoryMeta(tx.category, customCategories);
                        const ownerMeta = getOwnerMeta(tx.owner_name);
                        const dateFormatted = new Date(tx.transaction_date).toLocaleString('th-TH', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                        return (
                          <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                            <div
                              className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                              onClick={() => openEditModal(tx)}
                            >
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
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${ownerMeta.badgeClass}`}
                                  >
                                    {ownerMeta.name}
                                  </span>
                                  <span>{tx.category}</span>
                                  <span>·</span>
                                  <span>{tx.bank_source}</span>
                                  <span>·</span>
                                  <span>{dateFormatted}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-sm font-bold mr-1 ${
                                  isIncome
                                    ? 'text-emerald-600'
                                    : isTransfer
                                      ? 'text-indigo-600'
                                      : 'text-rose-600'
                                }`}
                              >
                                {isIncome ? '+' : isTransfer ? '⇄' : '-'}฿
                                {Number(tx.amount).toLocaleString('th-TH', {
                                  minimumFractionDigits: 2,
                                })}
                              </span>
                              <button
                                type="button"
                                onClick={() => openEditModal(tx)}
                                className="p-1.5 text-slate-400 hover:text-emerald-600"
                                aria-label="แก้ไข"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600"
                                aria-label="ลบ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Pagination Footer */}
                <div className="py-3.5 px-5 bg-slate-50/80 border-t border-slate-200/80 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3">
                  <span>
                    พบ <strong>{pagination.totalFiltered.toLocaleString()}</strong> รายการ (หน้า{' '}
                    <strong>{pagination.page}</strong> / {pagination.totalPages})
                  </span>

                  {pagination.totalPages > 1 && (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pagination.page <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
                      </button>
                      <button
                        type="button"
                        disabled={pagination.page >= pagination.totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        ถัดไป <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 3: BUDGETS & CUSTOM CATEGORIES                         */}
          {/* ========================================================== */}
          {activeTab === 'budgets' && (
            <BudgetAndCategoryPanel
              budgets={budgets}
              customCategories={customCategories}
              currentMonthExpenseByCategory={currentMonthExpenseByCategory}
              needsMigration={needsMigration}
              onRefresh={fetchMetaConfigs}
              onToast={showToast}
            />
          )}

          {/* ========================================================== */}
          {/* TAB 4: SYNC & TOOLS                                        */}
          {/* ========================================================== */}
          {activeTab === 'sync' && (
            <SyncToolsPanel onSuccess={fetchTransactions} onToast={showToast} />
          )}
        </main>
      </div>

      {/* Mobile Floating Add Button */}
      <button
        type="button"
        onClick={openAddModal}
        className="lg:hidden fixed right-5 bottom-20 z-40 w-14 h-14 rounded-2xl bg-[#0A1F1C] text-emerald-400 shadow-xl shadow-slate-900/30 flex items-center justify-center active:scale-95 transition-transform"
        aria-label="เพิ่มรายการใหม่"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-2 grid grid-cols-4 gap-1">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
                active ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Add / Edit Transaction Modal */}
      <AddTransactionModal
        isOpen={isModalOpen}
        editingTransaction={editingTx}
        defaultOwner={ownerFilter}
        customCategories={customCategories}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTx(null);
        }}
        onSuccess={() => {
          fetchTransactions();
          fetchMetaConfigs();
        }}
        onToast={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-5 z-50">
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

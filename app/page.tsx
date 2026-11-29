'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PlusCircle,
  Trash2,
  RefreshCw,
  Search,
  MessageSquare,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Transaction, TransactionType } from '@/lib/types';

const CATEGORIES = [
  'อาหารและเครื่องดื่ม',
  'การเดินทาง',
  'ช้อปปิ้ง',
  'บิลและสาธารณูปโภค',
  'สุขภาพและความงาม',
  'ความบันเทิง',
  'เงินเดือนและรายได้',
  'อื่นๆ',
];

const BANK_SOURCES = [
  'Web Manual',
  'LINE Sync',
  'KBank',
  'SCB',
  'Krungthai',
  'PromptPay',
  'เงินสด',
];

export default function Dashboard() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [realtimeActive, setRealtimeActive] = useState(false);

  // Form states
  const [formType, setFormType] = useState<TransactionType>('EXPENSE');
  const [formAmount, setFormAmount] = useState('');
  const [formCategory, setFormCategory] = useState(CATEGORIES[0]);
  const [formBankSource, setFormBankSource] = useState(BANK_SOURCES[0]);
  const [formRawMessage, setFormRawMessage] = useState('');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 16));

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | TransactionType>('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');

  // LINE Simulator state
  const [simText, setSimText] = useState('จ่ายค่ากาแฟ 65 บาท');
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<string | null>(null);

  // Fetch transactions from API
  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/transactions?limit=200');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setTransactions(data.data);
      }
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialize and Setup Supabase Realtime Subscription
  useEffect(() => {
    fetchTransactions();

    // Check if Supabase keys exist to establish Realtime channel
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
        if (status === 'SUBSCRIBED') {
          setRealtimeActive(true);
        } else {
          setRealtimeActive(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTransactions]);

  // Handle Add Transaction from Web Form
  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(formAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('กรุณาระบุจำนวนเงินที่ถูกต้อง (มากกว่า 0)');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: formType,
          amount: amountNum,
          category: formCategory,
          bank_source: formBankSource,
          raw_message: formRawMessage || `${formType === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}: ${formCategory}`,
          transaction_date: new Date(formDate).toISOString(),
        }),
      });

      const json = await res.json();
      if (json.success) {
        // Reset form
        setFormAmount('');
        setFormRawMessage('');
        // Re-fetch to ensure sync
        fetchTransactions();
      } else {
        alert(`เกิดข้อผิดพลาด: ${json.error}`);
      }
    } catch (err) {
      console.error('Insert error:', err);
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Delete Transaction
  const handleDelete = async (id: number) => {
    if (!confirm('คุณแน่ใจว่าต้องการลบรายการนี้?')) return;

    try {
      const res = await fetch(`/api/transactions?id=${id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (json.success) {
        setTransactions((prev) => prev.filter((item) => item.id !== id));
      } else {
        alert(`ลบไม่สำเร็จ: ${json.error}`);
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  // Simulate LINE Webhook Message
  const handleSimulateLine = async () => {
    if (!simText.trim()) return;
    try {
      setSimLoading(true);
      setSimResult(null);

      // สร้าง mock payload ตามโครงสร้างของ LINE Messaging API Webhook
      const mockPayload = {
        destination: 'U1234567890abcdef',
        events: [
          {
            type: 'message',
            message: {
              type: 'text',
              id: `msg_${Date.now()}`,
              text: simText,
            },
            timestamp: Date.now(),
            source: {
              type: 'user',
              userId: 'UsimulatedUser123',
            },
            replyToken: `reply_${Date.now()}`,
          },
        ],
      };

      const res = await fetch('/api/line-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-is-simulator': 'true',
        },
        body: JSON.stringify(mockPayload),
      });

      const json = await res.json();
      if (res.ok) {
        setSimResult(`ประมวลผลสำเร็จ: บันทึกรายการเข้าฐานข้อมูลแล้ว`);
        fetchTransactions();
      } else {
        setSimResult(`เกิดข้อผิดพลาด: ${json.error || 'Webhook failed'}`);
      }
    } catch (err) {
      setSimResult('การเชื่อมต่อล้มเหลว');
    } finally {
      setSimLoading(false);
    }
  };

  // Financial Summary Calculation
  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    transactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'INCOME') income += amt;
      else if (tx.type === 'EXPENSE') expense += amt;
    });
    return {
      income,
      expense,
      balance: income - expense,
      count: transactions.length,
    };
  }, [transactions]);

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      // Type filter
      if (filterType !== 'ALL' && tx.type !== filterType) return false;
      // Category filter
      if (filterCategory !== 'ALL' && tx.category !== filterCategory) return false;
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const cat = (tx.category || '').toLowerCase();
        const raw = (tx.raw_message || '').toLowerCase();
        const src = (tx.bank_source || '').toLowerCase();
        return cat.includes(q) || raw.includes(q) || src.includes(q);
      }
      return true;
    });
  }, [transactions, filterType, filterCategory, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">ระบบบัญชีรายรับ-รายจ่าย</h1>
              <p className="text-xs text-slate-500 hidden sm:block">Supabase Database & LINE Webhook Realtime</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <div className="flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className={`w-2 h-2 rounded-full mr-1.5 ${realtimeActive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
              {realtimeActive ? 'Realtime Connected' : 'Auto Sync'}
            </div>

            <button
              onClick={fetchTransactions}
              disabled={loading}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {/* Section 1: Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Net Balance Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-slate-500">ยอดเงินคงเหลือสุทธิ</span>
              <div className={`p-2.5 rounded-xl ${summary.balance >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                <Wallet className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1">
              <div className={`text-3xl font-extrabold tracking-tight ${summary.balance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                ฿{summary.balance.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
              </div>
              <p className="text-xs text-slate-400">จากทั้งหมด {summary.count} ธุรกรรม</p>
            </div>
          </div>

          {/* Total Income Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-slate-500">รายรับรวม (Income)</span>
              <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600">
                <ArrowDownLeft className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900">
                ฿{summary.income.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
              </div>
              <p className="text-xs text-emerald-600 font-medium flex items-center">
                <TrendingUp className="w-3.5 h-3.5 mr-1" />
                รับเข้ากระเป๋า
              </p>
            </div>
          </div>

          {/* Total Expense Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-slate-500">รายจ่ายรวม (Expense)</span>
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
                <ArrowUpRight className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900">
                ฿{summary.expense.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
              </div>
              <p className="text-xs text-rose-500 font-medium flex items-center">
                <TrendingDown className="w-3.5 h-3.5 mr-1" />
                ยอดการใช้จ่าย
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Main Grid (Form on Left, Table on Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Form & Simulator (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Quick Add Form Card */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center space-x-2 mb-5">
                <PlusCircle className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">บันทึกรายการด้วยตนเอง</h2>
              </div>

              <form onSubmit={handleAddTransaction} className="space-y-4">
                {/* Type Selector (Income vs Expense) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                    ประเภทรายการ
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setFormType('EXPENSE')}
                      className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center space-x-1.5 ${
                        formType === 'EXPENSE'
                          ? 'bg-rose-500 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🔴 รายจ่าย (Expense)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormType('INCOME')}
                      className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center space-x-1.5 ${
                        formType === 'INCOME'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>🟢 รายรับ (Income)</span>
                    </button>
                  </div>
                </div>

                {/* Amount */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                    จำนวนเงิน (บาท) *
                  </label>
                  <div className="relative rounded-xl shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold">
                      ฿
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="block w-full pl-9 pr-4 py-2.5 text-base font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                {/* Category */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                    หมวดหมู่
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="block w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bank Source */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                    แหล่งที่มาของเงิน / บัญชี
                  </label>
                  <select
                    value={formBankSource}
                    onChange={(e) => setFormBankSource(e.target.value)}
                    className="block w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {BANK_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date and Time */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                    วันและเวลา
                  </label>
                  <input
                    type="datetime-local"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="block w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Note / Raw message */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                    บันทึกเพิ่มเติม (Note)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น ค่าอาหารเที่ยง, เติมน้ำมัน"
                    value={formRawMessage}
                    onChange={(e) => setFormRawMessage(e.target.value)}
                    className="block w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full mt-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center space-x-2 transition-all disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกรายการ'}</span>
                </button>
              </form>
            </div>

            {/* LINE Webhook Simulator Box */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 rounded-2xl shadow-sm border border-slate-700">
              <div className="flex items-center space-x-2 mb-3">
                <MessageSquare className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold tracking-tight">ทดสอบจำลอง LINE Webhook</h3>
              </div>
              <p className="text-xs text-slate-300 mb-3">
                ทดลองพิมพ์ข้อความภาษาไทยเพื่อทดสอบ Regex Parser และบันทึกลง Supabase แบบเสมือนส่งผ่าน LINE OA:
              </p>

              <div className="space-y-2">
                <input
                  type="text"
                  value={simText}
                  onChange={(e) => setSimText(e.target.value)}
                  placeholder="เช่น ข้าว 50, โอนเงิน 120.00 บ."
                  className="w-full px-3 py-2 text-sm bg-slate-950/80 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />

                {/* Preset Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    'โอนเงิน 150 บ. กสิกร',
                    'เงินเข้า 1500 บ.',
                    'ข้าวเที่ยง 65',
                    '+เงินเดือน 45000',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSimText(preset)}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleSimulateLine}
                  disabled={simLoading}
                  className="w-full mt-2 py-2 px-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs rounded-lg flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{simLoading ? 'กำลังประมวลผล...' : 'ส่งจำลองข้อความ LINE'}</span>
                </button>

                {simResult && (
                  <div className="mt-2 text-xs p-2 rounded-lg bg-slate-800/80 border border-emerald-500/30 text-emerald-300">
                    {simResult}
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Right Column: Transaction History Table (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            
            {/* Table Header & Filters */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                
                {/* Search Box */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ค้นหาหมวดหมู่, บันทึก, หรือแหล่งที่มา..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Filter Type Tabs */}
                <div className="flex items-center bg-slate-100 p-1 rounded-xl">
                  <button
                    onClick={() => setFilterType('ALL')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      filterType === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ทั้งหมด
                  </button>
                  <button
                    onClick={() => setFilterType('INCOME')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      filterType === 'INCOME' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    รายรับ
                  </button>
                  <button
                    onClick={() => setFilterType('EXPENSE')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      filterType === 'EXPENSE' ? 'bg-rose-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    รายจ่าย
                  </button>
                </div>

                {/* Category Filter Dropdown */}
                <div className="flex items-center">
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="ALL">ทุกหมวดหมู่</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

              </div>
            </div>

            {/* Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/75 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">วันที่ & เวลา</th>
                      <th className="py-3.5 px-4">หมวดหมู่</th>
                      <th className="py-3.5 px-4">รายละเอียด / ข้อความ</th>
                      <th className="py-3.5 px-4">แหล่งที่มา</th>
                      <th className="py-3.5 px-4 text-right">จำนวนเงิน</th>
                      <th className="py-3.5 px-3 text-center w-12">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {loading && transactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                          กำลังโหลดข้อมูลธุรกรรม...
                        </td>
                      </tr>
                    ) : filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <SlidersHorizontal className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                          ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map((tx) => {
                        const isIncome = tx.type === 'INCOME';
                        const dateFormatted = new Date(tx.transaction_date).toLocaleString('th-TH', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                            {/* Date */}
                            <td className="py-3.5 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                              <span className="flex items-center space-x-1.5">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>{dateFormatted}</span>
                              </span>
                            </td>

                            {/* Category */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  isIncome
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                                }`}
                              >
                                {tx.category}
                              </span>
                            </td>

                            {/* Note / Raw Message */}
                            <td className="py-3.5 px-4 max-w-xs truncate text-xs text-slate-700" title={tx.raw_message || ''}>
                              {tx.raw_message || '-'}
                            </td>

                            {/* Bank Source */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                                {tx.bank_source}
                              </span>
                            </td>

                            {/* Amount */}
                            <td className={`py-3.5 px-4 text-right font-bold text-sm whitespace-nowrap ${
                              isIncome ? 'text-emerald-600' : 'text-rose-600'
                            }`}>
                              {isIncome ? '+' : '-'}฿{Number(tx.amount).toLocaleString('th-TH', {
                                minimumFractionDigits: 2,
                              })}
                            </td>

                            {/* Actions */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <button
                                onClick={() => handleDelete(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="ลบรายการ"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Table Footer info */}
              <div className="py-3 px-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
                <span>แสดง {filteredTransactions.length} จากทั้งหมด {transactions.length} รายการ</span>
                <span className="text-[11px] text-slate-400">อัปเดตแบบเรียลไทม์ผ่าน Supabase</span>
              </div>
            </div>

          </div>

        </div>
      </main>
    </div>
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { DEFAULT_OWNERS, PRIMARY_OWNER } from '@/lib/constants';
import {
  AccountBalanceItem,
  CategoryBreakdownItem,
  MonthlyTrendPoint,
  OwnerSummaryItem,
  Transaction,
  TransactionSummary,
} from '@/lib/types';

const THAI_MONTH_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

function toBangkokMonthKey(isoString: string): string {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const year = bkk.getUTCFullYear();
  const month = String(bkk.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatThaiMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) return monthKey;
  const buddhistShort = String(y + 543).slice(-2);
  return `${THAI_MONTH_SHORT[m - 1]} ${buddhistShort}`;
}

function isMissingOwnerColumnError(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes('owner_name') && (lower.includes('does not exist') || lower.includes('schema cache'));
}

async function fetchAllTransactions(): Promise<{ data: Transaction[]; error: string | null }> {
  const allRows: Transaction[] = [];
  const batchSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabaseServer
      .from('transactions')
      .select('*')
      .order('transaction_date', { ascending: false })
      .range(from, from + batchSize - 1);

    if (error) {
      return { data: [], error: error.message };
    }
    if (!data || data.length === 0) break;

    allRows.push(...(data as Transaction[]));
    if (data.length < batchSize) break;
    from += batchSize;
    if (from >= 20000) break;
  }

  return { data: allRows, error: null };
}

// GET /api/transactions
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get('period') || 'ALL';
    const monthParam = searchParams.get('month') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const ownerFilter = searchParams.get('owner') || 'ALL';
    const typeFilter = searchParams.get('type') || 'ALL';
    const categoryFilter = searchParams.get('category') || 'ALL';
    const search = (searchParams.get('search') || '').trim().toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('pageSize') || '25', 10)));

    const { data: rawTransactions, error } = await fetchAllTransactions();
    if (error) {
      return NextResponse.json({ success: false, error }, { status: 500 });
    }

    // ตรวจสอบว่าตารางมีคอลัมน์ owner_name แล้วหรือยัง
    const hasOwnerColumn =
      rawTransactions.length === 0 || Object.prototype.hasOwnProperty.call(rawTransactions[0], 'owner_name');

    // Normalize owner_name ให้ทุกแถวมีค่า (ค่าเดิมก่อน migration จะเป็น 'ณัฐวุฒิ')
    const allTransactions: Transaction[] = rawTransactions.map((tx) => ({
      ...tx,
      owner_name: (tx.owner_name || PRIMARY_OWNER).trim(),
    }));

    const nowBkk = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const currentYear = nowBkk.getUTCFullYear();
    const currentMonth = nowBkk.getUTCMonth();
    const currentMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

    // รวมรายชื่อเจ้าของทั้งหมดที่มีในระบบ (มี ณัฐวุฒิ และ ธัญญานุช เสมอ)
    const ownerSet = new Set<string>([...DEFAULT_OWNERS]);
    allTransactions.forEach((tx) => {
      if (tx.owner_name) ownerSet.add(tx.owner_name);
    });
    const availableOwners = Array.from(ownerSet);

    // 1. กรองตามช่วงเวลาก่อน (เพื่อคำนวณ Owner Comparison Cards ของทุกๆ คนในช่วงเวลานี้)
    let periodAllOwners = allTransactions;
    if (period === 'THIS_MONTH') {
      periodAllOwners = allTransactions.filter((tx) => toBangkokMonthKey(tx.transaction_date) === currentMonthKey);
    } else if (period === 'MONTH' && monthParam) {
      periodAllOwners = allTransactions.filter((tx) => toBangkokMonthKey(tx.transaction_date) === monthParam);
    } else if (period === 'LAST_7_DAYS') {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      periodAllOwners = allTransactions.filter((tx) => new Date(tx.transaction_date).getTime() >= cutoff);
    } else if (period === 'RANGE') {
      const startMs = startDate ? new Date(`${startDate}T00:00:00+07:00`).getTime() : -Infinity;
      const endMs = endDate ? new Date(`${endDate}T23:59:59+07:00`).getTime() : Infinity;
      periodAllOwners = allTransactions.filter((tx) => {
        const ms = new Date(tx.transaction_date).getTime();
        return ms >= startMs && ms <= endMs;
      });
    }

    // 2. คำนวณ Owner Summaries (ณัฐวุฒิ vs ธัญญานุช)
    const ownerSummaryMap = new Map<string, OwnerSummaryItem>();
    availableOwners.forEach((owner) => {
      ownerSummaryMap.set(owner, {
        owner,
        income: 0,
        expense: 0,
        transfer: 0,
        balance: 0,
        count: 0,
      });
    });

    periodAllOwners.forEach((tx) => {
      const owner = tx.owner_name || PRIMARY_OWNER;
      if (!ownerSummaryMap.has(owner)) {
        ownerSummaryMap.set(owner, { owner, income: 0, expense: 0, transfer: 0, balance: 0, count: 0 });
      }
      const stat = ownerSummaryMap.get(owner)!;
      const amt = Number(tx.amount) || 0;
      stat.count += 1;
      if (tx.type === 'INCOME') {
        stat.income += amt;
        stat.balance += amt;
      } else if (tx.type === 'EXPENSE') {
        stat.expense += amt;
        stat.balance -= amt;
      } else if (tx.type === 'TRANSFER') {
        stat.transfer += amt;
      }
    });

    const ownerSummaries = Array.from(ownerSummaryMap.values());

    // 3. กรองตาม ownerFilter สำหรับกราฟ 6 เดือน, KPI, ยอดตามบัญชี, หมวดหมู่ และตาราง
    const ownerScopedAll =
      ownerFilter !== 'ALL'
        ? allTransactions.filter((tx) => (tx.owner_name || PRIMARY_OWNER) === ownerFilter)
        : allTransactions;

    const periodRows =
      ownerFilter !== 'ALL'
        ? periodAllOwners.filter((tx) => (tx.owner_name || PRIMARY_OWNER) === ownerFilter)
        : periodAllOwners;

    // 4. กราฟแนวโน้ม 6 เดือนล่าสุด (ตาม owner ที่เลือก)
    const trendMap = new Map<string, MonthlyTrendPoint>();
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(Date.UTC(currentYear, currentMonth - i, 1));
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      trendMap.set(key, {
        monthKey: key,
        label: formatThaiMonthLabel(key),
        income: 0,
        expense: 0,
      });
    }

    const availableMonthsSet = new Set<string>([currentMonthKey]);
    allTransactions.forEach((tx) => {
      const mk = toBangkokMonthKey(tx.transaction_date);
      if (mk) availableMonthsSet.add(mk);
    });

    ownerScopedAll.forEach((tx) => {
      const mk = toBangkokMonthKey(tx.transaction_date);
      const bucket = trendMap.get(mk);
      if (bucket) {
        const amt = Number(tx.amount) || 0;
        if (tx.type === 'INCOME') bucket.income += amt;
        else if (tx.type === 'EXPENSE') bucket.expense += amt;
      }
    });

    const monthlyTrend = Array.from(trendMap.values());
    const availableMonths = Array.from(availableMonthsSet).sort((a, b) => b.localeCompare(a));

    // 5. คำนวณ Summary + Category Breakdown + Account Balances จาก periodRows
    let totalIncome = 0;
    let totalExpense = 0;
    let totalTransfer = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    let transferCount = 0;

    const categoryMap = new Map<string, { amount: number; count: number }>();
    const accountMap = new Map<string, AccountBalanceItem>();

    periodRows.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      const src = tx.bank_source || 'อื่นๆ';

      if (!accountMap.has(src)) {
        accountMap.set(src, { source: src, income: 0, expense: 0, balance: 0, count: 0 });
      }
      const acc = accountMap.get(src)!;
      acc.count += 1;

      if (tx.type === 'INCOME') {
        totalIncome += amt;
        incomeCount += 1;
        acc.income += amt;
        acc.balance += amt;
      } else if (tx.type === 'EXPENSE') {
        totalExpense += amt;
        expenseCount += 1;
        acc.expense += amt;
        acc.balance -= amt;

        const prev = categoryMap.get(tx.category) || { amount: 0, count: 0 };
        categoryMap.set(tx.category, { amount: prev.amount + amt, count: prev.count + 1 });
      } else if (tx.type === 'TRANSFER') {
        totalTransfer += amt;
        transferCount += 1;
      }
    });

    const summary: TransactionSummary = {
      totalIncome,
      totalExpense,
      totalTransfer,
      netBalance: totalIncome - totalExpense,
      incomeCount,
      expenseCount,
      transferCount,
      totalCount: periodRows.length,
    };

    const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryMap.entries())
      .map(([category, info]) => ({ category, amount: info.amount, count: info.count }))
      .sort((a, b) => b.amount - a.amount);

    const accountBalances: AccountBalanceItem[] = Array.from(accountMap.values())
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));

    // ยอดใช้จ่ายเดือนปัจจุบันแยกตามหมวด (สำหรับหน้า Budgets)
    const currentMonthExpenseByCategory: Record<string, number> = {};
    ownerScopedAll.forEach((tx) => {
      if (tx.type === 'EXPENSE' && toBangkokMonthKey(tx.transaction_date) === currentMonthKey) {
        currentMonthExpenseByCategory[tx.category] =
          (currentMonthExpenseByCategory[tx.category] || 0) + (Number(tx.amount) || 0);
      }
    });

    // 6. กรองเพิ่มเติมสำหรับหน้าตาราง + Pagination
    const filteredRows = periodRows.filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
      if (search) {
        const hay = `${tx.category} ${tx.bank_source} ${tx.owner_name || ''} ${tx.raw_message || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const totalFiltered = filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    const pagedData = filteredRows.slice(startIdx, startIdx + pageSize);

    return NextResponse.json({
      success: true,
      data: pagedData,
      recent: periodRows.slice(0, 6),
      summary,
      ownerSummaries,
      availableOwners,
      hasOwnerColumn,
      monthlyTrend,
      accountBalances,
      categoryBreakdown,
      currentMonthExpenseByCategory,
      availableMonths,
      pagination: {
        page: safePage,
        pageSize,
        totalFiltered,
        totalPages,
        totalAllRecords: allTransactions.length,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// POST /api/transactions
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Bulk import mode
    if (Array.isArray(body.items)) {
      const validRows = body.items
        .filter(
          (item: Record<string, unknown>) =>
            item &&
            !isNaN(Number(item.amount)) &&
            Number(item.amount) > 0 &&
            ['INCOME', 'EXPENSE', 'TRANSFER'].includes(String(item.type))
        )
        .map((item: Record<string, unknown>) => ({
          amount: Number(item.amount),
          type: String(item.type),
          category: String(item.category || 'อื่นๆ'),
          bank_source: String(item.bank_source || 'CSV Import'),
          owner_name: String(item.owner_name || PRIMARY_OWNER).trim(),
          raw_message: String(item.raw_message || 'นำเข้าจากไฟล์ CSV'),
          transaction_date: item.transaction_date
            ? new Date(String(item.transaction_date)).toISOString()
            : new Date().toISOString(),
        }));

      if (validRows.length === 0) {
        return NextResponse.json(
          { success: false, error: 'ไม่พบรายการที่ถูกต้องสำหรับนำเข้า' },
          { status: 400 }
        );
      }

      let { data, error } = await supabaseServer.from('transactions').insert(validRows).select();

      // Fallback กรณียังไม่ได้รัน migration_v2.sql เพิ่มคอลัมน์ owner_name
      if (error && isMissingOwnerColumnError(error.message)) {
        const stripped = validRows.map(({ owner_name: _o, ...rest }: Record<string, unknown>) => rest);
        const retry = await supabaseServer.from('transactions').insert(stripped).select();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json(
        { success: true, importedCount: data?.length || validRows.length },
        { status: 201 }
      );
    }

    // Single insert mode
    const { amount, type, category, bank_source, owner_name, raw_message, transaction_date } = body;

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return NextResponse.json(
        { success: false, error: 'จำนวนเงินต้องเป็นตัวเลขที่มากกว่า 0' },
        { status: 400 }
      );
    }

    if (!type || !['INCOME', 'EXPENSE', 'TRANSFER'].includes(type)) {
      return NextResponse.json(
        { success: false, error: 'ประเภทต้องเป็น INCOME, EXPENSE หรือ TRANSFER เท่านั้น' },
        { status: 400 }
      );
    }

    const newTransaction = {
      amount: Number(amount),
      type,
      category:
        category ||
        (type === 'TRANSFER'
          ? 'โอนย้ายบัญชี'
          : type === 'INCOME'
            ? 'เงินเดือนและรายได้'
            : 'อื่นๆ'),
      bank_source: bank_source || 'Web Manual',
      owner_name: (typeof owner_name === 'string' && owner_name.trim()) || PRIMARY_OWNER,
      raw_message: raw_message || `บันทึกผ่านเว็บ: ${type} ${amount}`,
      transaction_date: transaction_date || new Date().toISOString(),
    };

    let { data, error } = await supabaseServer
      .from('transactions')
      .insert([newTransaction])
      .select()
      .single();

    if (error && isMissingOwnerColumnError(error.message)) {
      const { owner_name: _o, ...withoutOwner } = newTransaction;
      const retry = await supabaseServer.from('transactions').insert([withoutOwner]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (type === 'TRANSFER' && error.message.toLowerCase().includes('check constraint')) {
        return NextResponse.json(
          {
            success: false,
            error: 'กรุณารันไฟล์ supabase/migration_v2.sql ใน Supabase SQL Editor ก่อนใช้งานประเภท "โอนย้ายบัญชี"',
          },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// PATCH /api/transactions
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, amount, type, category, bank_source, owner_name, raw_message, transaction_date } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'ต้องระบุ ID ของรายการ' }, { status: 400 });
    }

    if (amount !== undefined && (isNaN(Number(amount)) || Number(amount) <= 0)) {
      return NextResponse.json(
        { success: false, error: 'จำนวนเงินต้องเป็นตัวเลขที่มากกว่า 0' },
        { status: 400 }
      );
    }

    if (type !== undefined && !['INCOME', 'EXPENSE', 'TRANSFER'].includes(type)) {
      return NextResponse.json({ success: false, error: 'ประเภทไม่ถูกต้อง' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (amount !== undefined) updates.amount = Number(amount);
    if (type !== undefined) updates.type = type;
    if (category !== undefined) updates.category = category;
    if (bank_source !== undefined) updates.bank_source = bank_source;
    if (owner_name !== undefined && String(owner_name).trim()) {
      updates.owner_name = String(owner_name).trim();
    }
    if (raw_message !== undefined) updates.raw_message = raw_message;
    if (transaction_date !== undefined) updates.transaction_date = transaction_date;

    let { data, error } = await supabaseServer
      .from('transactions')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error && isMissingOwnerColumnError(error.message)) {
      const { owner_name: _o, ...withoutOwner } = updates;
      const retry = await supabaseServer
        .from('transactions')
        .update(withoutOwner)
        .eq('id', id)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (type === 'TRANSFER' && error.message.toLowerCase().includes('check constraint')) {
        return NextResponse.json(
          {
            success: false,
            error: 'กรุณารันไฟล์ supabase/migration_v2.sql ใน Supabase SQL Editor ก่อนเปลี่ยนเป็นประเภท "โอนย้ายบัญชี"',
          },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// DELETE /api/transactions?id=123
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }

    const { error } = await supabaseServer.from('transactions').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Deleted successfully' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

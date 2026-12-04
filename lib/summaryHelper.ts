import { supabaseServer } from './supabaseServer';
import { Transaction } from './types';
import { PRIMARY_OWNER } from './constants';

// คืนค่า YYYY-MM และ YYYY-MM-DD ตามเวลาประเทศไทย (UTC+7)
export function getBangkokDateParts(date = new Date()) {
  const bkk = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const year = bkk.getUTCFullYear();
  const month = String(bkk.getUTCMonth() + 1).padStart(2, '0');
  const day = String(bkk.getUTCDate()).padStart(2, '0');
  return {
    year,
    month,
    day,
    monthKey: `${year}-${month}`,
    dateKey: `${year}-${month}-${day}`,
    startOfTodayIso: new Date(`${year}-${month}-${day}T00:00:00+07:00`).toISOString(),
    startOfMonthIso: new Date(`${year}-${month}-01T00:00:00+07:00`).toISOString(),
  };
}

// แปลง LINE User ID เป็นชื่อเจ้าของรายการ (ณัฐวุฒิ / ธัญญานุช)
export function resolveOwnerFromLineUserId(userId?: string | null): string {
  if (!userId) return PRIMARY_OWNER;
  const uid = userId.trim();

  // 1. ตรวจจาก LINE_OWNER_MAP เช่น "U1111:ณัฐวุฒิ,U2222:ธัญญานุช"
  const rawMap = (process.env.LINE_OWNER_MAP || '').trim();
  if (rawMap) {
    if (rawMap.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawMap) as Record<string, string>;
        if (parsed[uid]) return parsed[uid].trim();
      } catch {
        // ignore invalid JSON
      }
    } else {
      const pairs = rawMap.split(',');
      for (const pair of pairs) {
        const [k, v] = pair.split(':').map((s) => s.trim());
        if (k === uid && v) return v;
      }
    }
  }

  // 2. ตรวจจาก LINE_PARTNER_USER_ID (คุณธัญญานุช) และ LINE_USER_ID (คุณณัฐวุฒิ)
  const partnerId = (process.env.LINE_PARTNER_USER_ID || '').trim();
  if (partnerId && uid === partnerId) {
    return 'ธัญญานุช';
  }

  const primaryId = (process.env.LINE_USER_ID || '').trim();
  if (primaryId && uid === primaryId) {
    return 'ณัฐวุฒิ';
  }

  return PRIMARY_OWNER;
}

// เช็คว่าหมวดหมู่นี้ใช้จ่ายเดือนนี้ใกล้เกินหรือเกินงบที่ตั้งไว้หรือไม่
export async function checkBudgetWarning(category: string): Promise<string | null> {
  try {
    const { data: budget, error: budgetErr } = await supabaseServer
      .from('budgets')
      .select('monthly_limit')
      .eq('category', category)
      .maybeSingle();

    if (budgetErr || !budget) return null;

    const limit = Number(budget.monthly_limit);
    if (!limit || limit <= 0) return null;

    const { startOfMonthIso } = getBangkokDateParts();
    const { data: txs, error: txErr } = await supabaseServer
      .from('transactions')
      .select('amount')
      .eq('type', 'EXPENSE')
      .eq('category', category)
      .gte('transaction_date', startOfMonthIso);

    if (txErr || !txs) return null;

    const spent = txs.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const pct = (spent / limit) * 100;

    if (pct >= 100) {
      return `🚨 แจ้งเตือนงบประมาณ: หมวด "${category}" เดือนนี้ใช้ไปแล้ว ฿${spent.toLocaleString('th-TH', { minimumFractionDigits: 2 })} / ฿${limit.toLocaleString('th-TH', { minimumFractionDigits: 2 })} (${pct.toFixed(0)}% - เกินงบแล้ว!)`;
    }
    if (pct >= 80) {
      return `⚠️ ใกล้เต็มงบ: หมวด "${category}" เดือนนี้ใช้ไปแล้ว ฿${spent.toLocaleString('th-TH', { minimumFractionDigits: 2 })} / ฿${limit.toLocaleString('th-TH', { minimumFractionDigits: 2 })} (${pct.toFixed(0)}%)`;
    }
    return null;
  } catch {
    return null;
  }
}

// สร้างข้อความสรุปยอด (today | month | all) และรองรับกรองเฉพาะรายคน (ownerFilter)
export async function buildSummaryText(
  scope: 'today' | 'month' | 'all',
  ownerFilter?: string
): Promise<string> {
  const { startOfTodayIso, startOfMonthIso, dateKey, monthKey } = getBangkokDateParts();

  let query = supabaseServer.from('transactions').select('*');

  let title = ownerFilter ? `📊 สรุปยอดทั้งหมด (${ownerFilter})` : '📊 สรุปยอดเงินรวมทั้งหมด';
  if (scope === 'today') {
    query = query.gte('transaction_date', startOfTodayIso);
    title = ownerFilter
      ? `📅 สรุปยอดวันนี้ — ${ownerFilter} (${dateKey})`
      : `📅 สรุปยอดวันนี้ (${dateKey})`;
  } else if (scope === 'month') {
    query = query.gte('transaction_date', startOfMonthIso);
    title = ownerFilter
      ? `📆 สรุปยอดเดือนนี้ — ${ownerFilter} (${monthKey})`
      : `📆 สรุปยอดเดือนนี้ (${monthKey})`;
  }

  const { data, error } = await query;
  if (error || !data) {
    return '❌ เกิดข้อผิดพลาดในการดึงข้อมูลสรุป';
  }

  let rows = data as Transaction[];
  if (ownerFilter) {
    rows = rows.filter((r) => (r.owner_name || PRIMARY_OWNER) === ownerFilter);
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let totalTransfer = 0;
  const catExpense = new Map<string, number>();
  const ownerMap = new Map<string, { income: number; expense: number }>();

  for (const item of rows) {
    const amt = Number(item.amount) || 0;
    const owner = item.owner_name || PRIMARY_OWNER;
    if (!ownerMap.has(owner)) ownerMap.set(owner, { income: 0, expense: 0 });
    const oStat = ownerMap.get(owner)!;

    if (item.type === 'INCOME') {
      totalIncome += amt;
      oStat.income += amt;
    } else if (item.type === 'EXPENSE') {
      totalExpense += amt;
      oStat.expense += amt;
      catExpense.set(item.category, (catExpense.get(item.category) || 0) + amt);
    } else if (item.type === 'TRANSFER') {
      totalTransfer += amt;
    }
  }

  const balance = totalIncome - totalExpense;
  const topCats = Array.from(catExpense.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  let text =
    `${title}\n` +
    `--------------------------\n` +
    `🟢 รายรับ: ฿${totalIncome.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
    `🔴 รายจ่าย: ฿${totalExpense.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n` +
    `💰 สุทธิ: ฿${balance.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n`;

  if (totalTransfer > 0) {
    text += `🔄 โอนย้ายบัญชี: ฿${totalTransfer.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n`;
  }

  // แสดงยอดแยกรายคนเมื่อดูแบบรวม
  if (!ownerFilter && ownerMap.size > 1) {
    text += `--------------------------\n👥 แยกตามเจ้าของ:\n`;
    for (const [owner, stat] of ownerMap.entries()) {
      const net = stat.income - stat.expense;
      text += `• ${owner}: สุทธิ ฿${net.toLocaleString('th-TH', { minimumFractionDigits: 2 })} (รับ ${stat.income.toLocaleString('th-TH')} / จ่าย ${stat.expense.toLocaleString('th-TH')})\n`;
    }
  }

  if (topCats.length > 0) {
    text += `--------------------------\n🔥 หมวดจ่ายสูงสุด:\n`;
    topCats.forEach(([cat, amt], idx) => {
      text += `${idx + 1}. ${cat}: ฿${amt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}\n`;
    });
  }

  text += `--------------------------\n📈 ทั้งหมด ${rows.length} รายการ`;
  return text;
}

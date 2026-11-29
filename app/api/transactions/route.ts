import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { Transaction, TransactionSummary } from '@/lib/types';

// GET /api/transactions
// ดึงรายการธุรกรรมทั้งหมด พร้อมคำนวณยอดสรุป (Income, Expense, Balance)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const typeFilter = searchParams.get('type');
    const categoryFilter = searchParams.get('category');
    const limit = parseInt(searchParams.get('limit') || '100', 10);

    let query = supabaseServer
      .from('transactions')
      .select('*')
      .order('transaction_date', { ascending: false })
      .limit(limit);

    if (typeFilter && (typeFilter === 'INCOME' || typeFilter === 'EXPENSE')) {
      query = query.eq('type', typeFilter);
    }

    if (categoryFilter && categoryFilter !== 'all') {
      query = query.eq('category', categoryFilter);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase query error:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const transactions = (data || []) as Transaction[];

    // คำนวณสรุปยอดรวม
    let totalIncome = 0;
    let totalExpense = 0;

    transactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'INCOME') {
        totalIncome += amt;
      } else if (tx.type === 'EXPENSE') {
        totalExpense += amt;
      }
    });

    const summary: TransactionSummary = {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      totalCount: transactions.length,
    };

    return NextResponse.json({
      success: true,
      data: transactions,
      summary,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// POST /api/transactions
// เพิ่มรายการใหม่จากหน้าเว็บ (Web Manual)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { amount, type, category, bank_source, raw_message, transaction_date } = body;

    // ตรวจสอบความถูกต้องของข้อมูล (Validation)
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return NextResponse.json(
        { success: false, error: 'จำนวนเงินต้องเป็นตัวเลขที่มากกว่า 0' },
        { status: 400 }
      );
    }

    if (!type || !['INCOME', 'EXPENSE'].includes(type)) {
      return NextResponse.json(
        { success: false, error: 'ประเภทต้องเป็น INCOME หรือ EXPENSE เท่านั้น' },
        { status: 400 }
      );
    }

    const newTransaction = {
      amount: Number(amount),
      type,
      category: category || (type === 'INCOME' ? 'เงินเดือนและรายได้' : 'อื่นๆ'),
      bank_source: bank_source || 'Web Manual',
      raw_message: raw_message || `บันทึกผ่านเว็บ: ${type} ${amount}`,
      transaction_date: transaction_date || new Date().toISOString(),
    };

    const { data, error } = await supabaseServer
      .from('transactions')
      .insert([newTransaction])
      .select()
      .single();

    if (error) {
      console.error('Supabase insert error:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// DELETE /api/transactions?id=123
// ลบรายการธุรกรรม
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }

    const { error } = await supabaseServer
      .from('transactions')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Deleted successfully' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

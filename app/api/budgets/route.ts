import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (error.message || '').toLowerCase().includes('budgets') &&
      ((error.message || '').toLowerCase().includes('does not exist') ||
        (error.message || '').toLowerCase().includes('could not find the table'))
  );
}

// GET /api/budgets
export async function GET() {
  try {
    const { data, error } = await supabaseServer
      .from('budgets')
      .select('*')
      .order('category', { ascending: true });

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({
          success: true,
          data: [],
          needsMigration: true,
        });
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [], needsMigration: false });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// POST /api/budgets (Upsert monthly limit for a category)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const monthlyLimit = Number(body.monthly_limit);

    if (!category) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุหมวดหมู่' }, { status: 400 });
    }

    if (isNaN(monthlyLimit) || monthlyLimit <= 0) {
      return NextResponse.json(
        { success: false, error: 'งบประมาณต้องเป็นตัวเลขที่มากกว่า 0' },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseServer
      .from('budgets')
      .upsert(
        {
          category,
          monthly_limit: monthlyLimit,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'category' }
      )
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          {
            success: false,
            needsMigration: true,
            error: 'ยังไม่มีตาราง budgets กรุณารันไฟล์ supabase/migration_v2.sql ใน Supabase SQL Editor ก่อนครับ',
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

// DELETE /api/budgets?category=...
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const id = searchParams.get('id');

    if (!category && !id) {
      return NextResponse.json({ success: false, error: 'ต้องระบุ category หรือ id' }, { status: 400 });
    }

    let query = supabaseServer.from('budgets').delete();
    if (id) query = query.eq('id', id);
    else if (category) query = query.eq('category', category);

    const { error } = await query;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

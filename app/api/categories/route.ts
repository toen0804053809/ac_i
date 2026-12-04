import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    ((error.message || '').toLowerCase().includes('categories') &&
      ((error.message || '').toLowerCase().includes('does not exist') ||
        (error.message || '').toLowerCase().includes('could not find the table')))
  );
}

// GET /api/categories
export async function GET() {
  try {
    const { data, error } = await supabaseServer
      .from('categories')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ success: true, data: [], needsMigration: true });
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [], needsMigration: false });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// POST /api/categories
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const emoji = typeof body.emoji === 'string' && body.emoji.trim() ? body.emoji.trim() : '📌';
    const type = ['INCOME', 'EXPENSE', 'BOTH'].includes(body.type) ? body.type : 'EXPENSE';
    const color = typeof body.color === 'string' && body.color.trim() ? body.color.trim() : '#10b981';

    if (!name) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุชื่อหมวดหมู่' }, { status: 400 });
    }

    const { data, error } = await supabaseServer
      .from('categories')
      .insert([{ name, emoji, type, color }])
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          {
            success: false,
            needsMigration: true,
            error: 'ยังไม่มีตาราง categories กรุณารันไฟล์ supabase/migration_v2.sql ใน Supabase SQL Editor ก่อนครับ',
          },
          { status: 400 }
        );
      }
      if (error.code === '23505') {
        return NextResponse.json(
          { success: false, error: 'มีชื่อหมวดหมู่นี้อยู่แล้ว' },
          { status: 409 }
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

// DELETE /api/categories?id=123
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'ต้องระบุ id ของหมวดหมู่' }, { status: 400 });
    }

    const { error } = await supabaseServer.from('categories').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

import { CustomCategory } from './types';

export interface CategoryMeta {
  name: string;
  emoji: string;
  color: string;
  bgClass: string;
  textClass: string;
  barClass: string;
}

export const CATEGORY_LIST: CategoryMeta[] = [
  {
    name: 'อาหารและเครื่องดื่ม',
    emoji: '🍜',
    color: '#f97316',
    bgClass: 'bg-orange-50 border-orange-200/80',
    textClass: 'text-orange-700',
    barClass: 'bg-orange-500',
  },
  {
    name: 'การเดินทาง',
    emoji: '🚆',
    color: '#3b82f6',
    bgClass: 'bg-blue-50 border-blue-200/80',
    textClass: 'text-blue-700',
    barClass: 'bg-blue-500',
  },
  {
    name: 'ช้อปปิ้ง',
    emoji: '🛍️',
    color: '#ec4899',
    bgClass: 'bg-pink-50 border-pink-200/80',
    textClass: 'text-pink-700',
    barClass: 'bg-pink-500',
  },
  {
    name: 'บิลและสาธารณูปโภค',
    emoji: '⚡',
    color: '#eab308',
    bgClass: 'bg-amber-50 border-amber-200/80',
    textClass: 'text-amber-700',
    barClass: 'bg-amber-500',
  },
  {
    name: 'สุขภาพและความงาม',
    emoji: '💊',
    color: '#14b8a6',
    bgClass: 'bg-teal-50 border-teal-200/80',
    textClass: 'text-teal-700',
    barClass: 'bg-teal-500',
  },
  {
    name: 'ความบันเทิง',
    emoji: '🎬',
    color: '#8b5cf6',
    bgClass: 'bg-violet-50 border-violet-200/80',
    textClass: 'text-violet-700',
    barClass: 'bg-violet-500',
  },
  {
    name: 'เงินเดือนและรายได้',
    emoji: '💰',
    color: '#10b981',
    bgClass: 'bg-emerald-50 border-emerald-200/80',
    textClass: 'text-emerald-700',
    barClass: 'bg-emerald-500',
  },
  {
    name: 'โอนย้ายบัญชี',
    emoji: '🔄',
    color: '#6366f1',
    bgClass: 'bg-indigo-50 border-indigo-200/80',
    textClass: 'text-indigo-700',
    barClass: 'bg-indigo-500',
  },
  {
    name: 'อื่นๆ',
    emoji: '📦',
    color: '#64748b',
    bgClass: 'bg-slate-100 border-slate-200/80',
    textClass: 'text-slate-700',
    barClass: 'bg-slate-500',
  },
];

export const DEFAULT_OWNERS = ['ณัฐวุฒิ', 'ธัญญานุช'] as const;
export const PRIMARY_OWNER = 'ณัฐวุฒิ';

export interface OwnerMeta {
  name: string;
  initial: string;
  badgeClass: string;
  avatarClass: string;
  accentGradient: string;
}

export function getOwnerMeta(ownerName?: string | null): OwnerMeta {
  const name = (ownerName || PRIMARY_OWNER).trim();

  if (name === 'ณัฐวุฒิ') {
    return {
      name,
      initial: 'ณ',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      avatarClass: 'bg-sky-600 text-white',
      accentGradient: 'from-sky-500 to-blue-600',
    };
  }

  if (name === 'ธัญญานุช') {
    return {
      name,
      initial: 'ธ',
      badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
      avatarClass: 'bg-pink-500 text-white',
      accentGradient: 'from-pink-500 to-rose-500',
    };
  }

  if (name === 'ส่วนกลาง') {
    return {
      name,
      initial: 'ก',
      badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
      avatarClass: 'bg-violet-600 text-white',
      accentGradient: 'from-violet-500 to-purple-600',
    };
  }

  return {
    name,
    initial: name.slice(0, 1) || '?',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    avatarClass: 'bg-slate-600 text-white',
    accentGradient: 'from-slate-500 to-slate-600',
  };
}

export const BANK_SOURCES = [
  'Web Manual',
  'LINE Sync',
  'LINE Slip AI',
  'Bank Email',
  'Mobile Auto Sync',
  'KBank',
  'SCB',
  'Krungthai',
  'TTB',
  'Bangkok Bank',
  'Krungsri',
  'GSB',
  'TrueMoney',
  'PromptPay',
  'เงินสด',
];

export function getCategoryMeta(
  categoryName: string,
  customCategories?: CustomCategory[]
): CategoryMeta {
  const exact = CATEGORY_LIST.find((c) => c.name === categoryName);
  if (exact) return exact;

  if (customCategories && customCategories.length > 0) {
    const custom = customCategories.find((c) => c.name === categoryName);
    if (custom) {
      return {
        name: custom.name,
        emoji: custom.emoji || '📌',
        color: custom.color || '#64748b',
        bgClass: 'bg-slate-50 border-slate-200/80',
        textClass: 'text-slate-700',
        barClass: 'bg-emerald-500',
      };
    }
  }

  const lower = (categoryName || '').toLowerCase();
  if (lower.includes('อาหาร')) return CATEGORY_LIST[0];
  if (lower.includes('เดินทาง')) return CATEGORY_LIST[1];
  if (lower.includes('ช้อป')) return CATEGORY_LIST[2];
  if (lower.includes('บิล') || lower.includes('ไฟ') || lower.includes('น้ำ')) return CATEGORY_LIST[3];
  if (lower.includes('สุขภาพ')) return CATEGORY_LIST[4];
  if (lower.includes('บันเทิง')) return CATEGORY_LIST[5];
  if (lower.includes('เงินเดือน') || lower.includes('รายได้')) return CATEGORY_LIST[6];
  if (lower.includes('โอนย้าย') || lower.includes('ย้ายเงิน')) return CATEGORY_LIST[7];

  return CATEGORY_LIST[8];
}

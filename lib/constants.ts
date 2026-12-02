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
    name: 'อื่นๆ',
    emoji: '📦',
    color: '#64748b',
    bgClass: 'bg-slate-100 border-slate-200/80',
    textClass: 'text-slate-700',
    barClass: 'bg-slate-500',
  },
];

export const BANK_SOURCES = [
  'Web Manual',
  'LINE Sync',
  'Mobile Auto Sync',
  'KBank',
  'SCB',
  'Krungthai',
  'TTB',
  'Bangkok Bank',
  'Krungsri',
  'TrueMoney',
  'PromptPay',
  'เงินสด',
];

export function getCategoryMeta(categoryName: string): CategoryMeta {
  const exact = CATEGORY_LIST.find((c) => c.name === categoryName);
  if (exact) return exact;

  // รองรับชื่อหมวดหมู่เดิมจาก mock data เก่า (เช่น 'อาหาร', 'เดินทาง', 'เงินเดือน')
  const lower = (categoryName || '').toLowerCase();
  if (lower.includes('อาหาร')) return CATEGORY_LIST[0];
  if (lower.includes('เดินทาง')) return CATEGORY_LIST[1];
  if (lower.includes('ช้อป')) return CATEGORY_LIST[2];
  if (lower.includes('บิล') || lower.includes('ไฟ') || lower.includes('น้ำ')) return CATEGORY_LIST[3];
  if (lower.includes('สุขภาพ')) return CATEGORY_LIST[4];
  if (lower.includes('บันเทิง')) return CATEGORY_LIST[5];
  if (lower.includes('เงินเดือน') || lower.includes('รายได้')) return CATEGORY_LIST[6];

  return CATEGORY_LIST[7];
}

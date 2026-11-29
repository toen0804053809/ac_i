export interface ParsedTransaction {
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  bankSource: string;
  rawMessage: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}

const CATEGORY_RULES: { category: string; keywords: string[] }[] = [
  {
    category: 'อาหารและเครื่องดื่ม',
    keywords: [
      'ข้าว', 'อาหาร', 'ก๋วยเตี๋ยว', 'กาแฟ', 'coffee', 'cafe', 'คาเฟ่',
      'ชาบู', 'หมูกระทะ', 'เซเว่น', '7-eleven', '7-11', 'ขนม', 'ชานม', 'ชาเขียว',
      'lineman', 'grabfood', 'foodpanda', 'food', 'มื้อเที่ยง', 'มื้อเย็น',
      'มื้อเช้า', 'กินข้าว', 'บุฟเฟต์', 'starbucks', 'kfc', 'mcdonald', 'ร้านสะดวกซื้อ'
    ],
  },
  {
    category: 'การเดินทาง',
    keywords: [
      'bts', 'mrt', 'ค่ารถ', 'น้ำมัน', 'ทางด่วน', 'taxi', 'แท็กซี่',
      'bolt', 'grab', 'รถไฟ', 'เครื่องบิน', 'เดินทาง', 'เติมน้ำมัน',
      'ptt', 'bcp', 'shell', 'caltex', 'วินมอไซ', 'รถเมล์'
    ],
  },
  {
    category: 'ช้อปปิ้ง',
    keywords: [
      'ซื้อของ', 'shopee', 'lazada', 'tiktok shop', 'tiktok', 'เสื้อ', 'กางเกง', 'รองเท้า',
      'กระเป๋า', 'shopping', 'ห้าง', 'uniqlo', 'zara', 'ของใช้'
    ],
  },
  {
    category: 'บิลและสาธารณูปโภค',
    keywords: [
      'ค่าไฟ', 'ค่าน้ำ', 'ค่าเน็ต', 'ค่าห้อง', 'ค่าบ้าน', 'ค่าคอนโด',
      'เน็ตบ้าน', 'ค่าโทรศัพท์', 'ais', 'true', 'dtac', 'ค่าเช่า', 'ค่าธรรมเนียม'
    ],
  },
  {
    category: 'สุขภาพและความงาม',
    keywords: [
      'ยา', 'หมอ', 'คลินิก', 'โรงพยาบาล', 'รพ.', 'ฟิตเนส', 'สกินแคร์',
      'ครีม', 'ตัดผม', 'นวด', 'ทำฟัน'
    ],
  },
  {
    category: 'ความบันเทิง',
    keywords: [
      'netflix', 'spotify', 'youtube', 'ดูหนัง', 'โรงหนัง', 'เมเจอร์',
      'sf', 'ตั๋วหนัง', 'เกม', 'game', 'steam', 'playstation'
    ],
  },
  {
    category: 'เงินเดือนและรายได้',
    keywords: [
      'เงินเดือน', 'salary', 'โบนัส', 'bonus', 'ปันผล', 'ขายของ', 'ยอดขาย',
      'ค่าจ้าง', 'ฟรีแลนซ์', 'freelance', 'เงินเข้าบัญชีเงินเดือน'
    ],
  },
];

const INCOME_KEYWORDS = [
  'รับโอน', 'เงินเข้า', 'ได้รับเงิน', 'รับเงิน', 'โอนเข้า', 'เงินเดือน',
  'โบนัส', 'รายรับ', 'รายได้', 'เงินคืน', 'cashback', 'deposit',
  'received', 'ได้เงิน', 'เงินโอนเข้า', 'ยอดเงินเข้า'
];

const EXPENSE_KEYWORDS = [
  'โอนเงิน', 'จ่าย', 'ชำระ', 'หักบัญชี', 'โอนออก', 'ถอนเงิน', 'ซื้อ',
  'ค่า', 'expense', 'payment', 'paid', 'withdraw', 'spent', 'หักเงิน',
  'ชำระเงิน', 'โอนสำเร็จ', 'รายการใช้จ่าย'
];

// Helper to extract amount numbers correctly (handling commas and decimals)
function extractAmount(text: string): number | null {
  // 1. Look for explicit pattern: (จำนวน/ยอดเงิน/เงิน) [number] (บาท/บ./baht/thb)
  const patternWithContext = /(?:จำนวน|ยอดเงิน|เงิน)?\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)\s*(?:บาท|บ\.|baht|thb)/i;
  const matchContext = text.match(patternWithContext);
  if (matchContext && matchContext[1]) {
    const val = parseFloat(matchContext[1].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  // 2. Look for sign prefixed number: +500, -250.50
  const patternSign = /(?:^|\s)([+-])\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/;
  const matchSign = text.match(patternSign);
  if (matchSign && matchSign[2]) {
    const val = parseFloat(matchSign[2].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  // 3. Fallback: match any number with optional commas and decimals
  // Note: [0-9]{1,3}(?:,[0-9]{3})+ must be tested FIRST, then plain [0-9]+
  const patternGeneral = /(?:^|[^\d,])([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)(?:[^\d,]|$)/;
  const matchGeneral = text.match(patternGeneral);
  if (matchGeneral && matchGeneral[1]) {
    const val = parseFloat(matchGeneral[1].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  return null;
}

export function parseTransactionMessage(text: string, defaultSource = 'LINE Sync'): ParsedTransaction | null {
  if (!text || typeof text !== 'string') return null;

  const cleanText = text.trim();
  const lowerText = cleanText.toLowerCase();

  // 1. Detect Bank Source
  let bankSource = defaultSource;
  if (/kbank|กสิกร|k plus/i.test(cleanText)) bankSource = 'KBank';
  else if (/scb|ไทยพาณิชย์|แม่มณี/i.test(cleanText)) bankSource = 'SCB';
  else if (/ktb|กรุงไทย|next/i.test(cleanText)) bankSource = 'Krungthai';
  else if (/ttb|ทีทีบี/i.test(cleanText)) bankSource = 'TTB';
  else if (/gsb|ออมสิน/i.test(cleanText)) bankSource = 'GSB';
  else if (/promptpay|พร้อมเพย์/i.test(cleanText)) bankSource = 'PromptPay';

  // 2. Extract Amount
  const amount = extractAmount(cleanText);
  if (amount === null || isNaN(amount) || amount <= 0) {
    return null;
  }

  // 3. Determine Type (INCOME or EXPENSE)
  let type: 'INCOME' | 'EXPENSE' = 'EXPENSE';
  let confidence: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';

  if (cleanText.startsWith('+')) {
    type = 'INCOME';
    confidence = 'HIGH';
  } else if (cleanText.startsWith('-')) {
    type = 'EXPENSE';
    confidence = 'HIGH';
  } else {
    const hasIncome = INCOME_KEYWORDS.some(kw => lowerText.includes(kw));
    const hasExpense = EXPENSE_KEYWORDS.some(kw => lowerText.includes(kw));

    if (hasIncome && !hasExpense) {
      type = 'INCOME';
      confidence = 'HIGH';
    } else if (hasExpense && !hasIncome) {
      type = 'EXPENSE';
      confidence = 'HIGH';
    } else if (hasIncome && hasExpense) {
      // Find earliest keyword index
      const firstIncomePos = Math.min(
        ...INCOME_KEYWORDS.map(kw => {
          const idx = lowerText.indexOf(kw);
          return idx === -1 ? Infinity : idx;
        })
      );
      const firstExpensePos = Math.min(
        ...EXPENSE_KEYWORDS.map(kw => {
          const idx = lowerText.indexOf(kw);
          return idx === -1 ? Infinity : idx;
        })
      );
      type = firstIncomePos < firstExpensePos ? 'INCOME' : 'EXPENSE';
      confidence = 'MEDIUM';
    } else {
      type = 'EXPENSE';
      confidence = 'MEDIUM';
    }
  }

  // 4. Determine Category
  let category = type === 'INCOME' ? 'เงินเดือนและรายได้' : 'อื่นๆ';
  for (const rule of CATEGORY_RULES) {
    const matched = rule.keywords.some(kw => lowerText.includes(kw));
    if (matched) {
      category = rule.category;
      break;
    }
  }

  return {
    amount,
    type,
    category,
    bankSource,
    rawMessage: cleanText,
    confidence,
  };
}

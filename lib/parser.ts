export interface ParsedTransaction {
  amount: number;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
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

// กรองเฉพาะข้อความรหัส OTP จริงๆ (ห้ามกรองคำว่า Ref: หรือ รหัสผ่าน เพราะอีเมลโอนเงินธนาคารมีคำเหล่านี้ในเลขอ้างอิง/หมายเหตุด้านล่างเสมอ)
const OTP_REGEX =
  /(?:รหัส\s*otp|\botp\b|รหัสผ่านใช้ครั้งเดียว|one-time\s*password|รหัสยืนยันตัวตน|รหัสยืนยันการทำรายการ)/i;

const TRANSFER_KEYWORDS = [
  'โอนย้าย', 'ย้ายเงิน', 'ย้ายบัญชี', 'โอนเข้าบัญชีตัวเอง', 'โอนระหว่างบัญชี', 'self transfer'
];

const INCOME_KEYWORDS = [
  'รับโอน', 'เงินเข้า', 'ได้รับเงิน', 'รับเงิน', 'โอนเข้า', 'เงินเดือน',
  'โบนัส', 'รายรับ', 'รายได้', 'เงินคืน', 'คืนเงิน', 'cashback', 'deposit',
  'received', 'ได้เงิน', 'เงินโอนเข้า', 'ยอดเงินเข้า', 'ยอดเข้า', 'ฝากเงิน', 'เงินฝาก'
];

const EXPENSE_KEYWORDS = [
  'เงินออก', 'โอนเงินออก', 'โอนเงิน', 'จ่าย', 'ชำระ', 'หักบัญชี', 'โอนออก',
  'ถอนเงิน', 'ถอน', 'ซื้อ', 'ค่า', 'expense', 'payment', 'paid', 'withdraw',
  'spent', 'หักเงิน', 'หักยอด', 'ตัดบัตร', 'รูดบัตร', 'ชำระเงิน', 'โอนสำเร็จ',
  'รายการใช้จ่าย', 'จ่ายบิล', 'ใช้จ่าย', 'โอน/จ่าย'
];

// Helper to extract amount numbers correctly (handling commas, decimals, and ignoring balance/dates/accounts)
function extractAmount(text: string, requireCurrency = false): number | null {
  // ตัดข้อความส่วน "ยอดคงเหลือ" / "ยอดเงินที่ใช้ได้" / "ใช้ได้" ออกก่อน เพื่อไม่ให้เผลอดึงยอดคงเหลือมาเป็นยอดธุรกรรม
  const textWithoutBalance =
    text
      .replace(/(?:ยอดเงินคงเหลือ|ยอดคงเหลือ|คงเหลือ|ยอดเงินที่ใช้ได้|ยอดที่ใช้ได้|ใช้ได้|available\s*balance|balance)[\s\S]*$/i, '')
      .trim() || text;

  // ลบวันที่ (dd/mm/yyyy), เวลา (hh:mm), และเลขบัญชีที่ปิดบัง (xxx-x-x1234-x, X0713, XX6878)
  const sanitized = textWithoutBalance
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/[xX*]{1,5}[-xX*\d]*\d{2,4}[-xX*]*/g, ' ');

  // 1. Explicit pattern with currency suffix: 1,250.00 บาท / 100.00บ / 1.00฿ / 500 THB
  const patternWithContext =
    /(?:จำนวนเงิน|จำนวน|ยอดเงิน|ยอด|เงิน)?\s*:?\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)\s*(?:บาท|บ\.|บ(?=\s|$)|baht|thb|฿)/i;
  const matchContext = sanitized.match(patternWithContext);
  if (matchContext && matchContext[1]) {
    const val = parseFloat(matchContext[1].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  // 1.5 Currency prefix pattern: THB 1,250.00 or ฿150.00
  const patternPrefixCurrency =
    /(?:THB|฿)\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i;
  const matchPrefixCurrency = sanitized.match(patternPrefixCurrency);
  if (matchPrefixCurrency && matchPrefixCurrency[1]) {
    const val = parseFloat(matchPrefixCurrency[1].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  // ถ้าอยู่ในโหมด requireCurrency (เช่น Auto-Sync อีเมล/แจ้งเตือนธนาคาร)
  // ห้ามดึงตัวเลขลอยๆ อย่าง "8 หลัก" หรือ "วันที่ 4 ธันวาคม" มาเป็นยอดเงินเด็ดขาด
  if (requireCurrency) {
    // อนุญาตเฉพาะกรณีที่มีป้ายกำกับยอดเงินชัดเจน เช่น "จำนวนเงิน: 350.00" หรือ "Amount: 500.00"
    const labeledAmount = sanitized.match(
      /(?:จำนวนเงิน|ยอดเงิน|amount)\s*:?\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
    );
    if (labeledAmount && labeledAmount[1]) {
      const val = parseFloat(labeledAmount[1].replace(/,/g, ''));
      if (!isNaN(val) && val > 0) return val;
    }
    return null;
  }

  // 2. Sign prefixed number: +500, -250.50 (สำหรับแชท LINE)
  const patternSign =
    /(?:^|\s)([+-])\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/;
  const matchSign = sanitized.match(patternSign);
  if (matchSign && matchSign[2]) {
    const val = parseFloat(matchSign[2].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  // 3. Fallback: match any number with optional commas and decimals (สำหรับแชท LINE เช่น "ข้าว 50")
  const patternGeneral =
    /(?:^|[^\d,])([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)(?:[^\d,]|$)/;
  const matchGeneral = sanitized.match(patternGeneral);
  if (matchGeneral && matchGeneral[1]) {
    const val = parseFloat(matchGeneral[1].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return val;
  }

  return null;
}

export function parseTransactionMessage(
  text: string,
  defaultSource = 'LINE Sync',
  options?: { requireCurrency?: boolean }
): ParsedTransaction | null {
  if (!text || typeof text !== 'string') return null;

  const cleanText = text.trim();
  const lowerText = cleanText.toLowerCase();

  // 0. ข้ามเฉพาะข้อความรหัส OTP จริงๆ
  if (OTP_REGEX.test(cleanText)) {
    return null;
  }

  // 1. Detect Bank Source
  let bankSource = defaultSource;
  if (/kbank|kasikorn|กสิกร|k\s*plus/i.test(cleanText)) bankSource = 'KBank';
  else if (/scb|ไทยพาณิชย์|แม่มณี/i.test(cleanText)) bankSource = 'SCB';
  else if (/ktb|krungthai|กรุงไทย|next|connext/i.test(cleanText)) bankSource = 'Krungthai';
  else if (/ttb|tmb|ทีทีบี|ทหารไทยธนชาต/i.test(cleanText)) bankSource = 'TTB';
  else if (/bbl|bangkok\s*bank|bualuang|กรุงเทพ|บัวหลวง/i.test(cleanText)) bankSource = 'Bangkok Bank';
  else if (/bay|krungsri|กรุงศรี|kma/i.test(cleanText)) bankSource = 'Krungsri';
  else if (/gsb|ออมสิน|mymo/i.test(cleanText)) bankSource = 'GSB';
  else if (/baac|ธ\.?ก\.?ส/i.test(cleanText)) bankSource = 'BAAC';
  else if (/uob|ยูโอบี/i.test(cleanText)) bankSource = 'UOB';
  else if (/cimb|ซีไอเอ็มบี/i.test(cleanText)) bankSource = 'CIMB';
  else if (/truemoney|ทรูมันนี่/i.test(cleanText)) bankSource = 'TrueMoney';
  else if (/promptpay|พร้อมเพย์/i.test(cleanText)) bankSource = 'PromptPay';

  // 2. Extract Amount
  const amount = extractAmount(cleanText, Boolean(options?.requireCurrency));
  if (amount === null || isNaN(amount) || amount <= 0) {
    return null;
  }

  // 3. Determine Type (INCOME, EXPENSE, or TRANSFER)
  let type: 'INCOME' | 'EXPENSE' | 'TRANSFER' = 'EXPENSE';
  let confidence: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';

  if (TRANSFER_KEYWORDS.some((kw) => lowerText.includes(kw))) {
    type = 'TRANSFER';
    confidence = 'HIGH';
  } else if (cleanText.startsWith('+')) {
    type = 'INCOME';
    confidence = 'HIGH';
  } else if (cleanText.startsWith('-')) {
    type = 'EXPENSE';
    confidence = 'HIGH';
  } else {
    const hasIncome = INCOME_KEYWORDS.some((kw) => lowerText.includes(kw));
    const hasExpense = EXPENSE_KEYWORDS.some((kw) => lowerText.includes(kw));

    if (hasIncome && !hasExpense) {
      type = 'INCOME';
      confidence = 'HIGH';
    } else if (hasExpense && !hasIncome) {
      type = 'EXPENSE';
      confidence = 'HIGH';
    } else if (hasIncome && hasExpense) {
      const firstIncomePos = Math.min(
        ...INCOME_KEYWORDS.map((kw) => {
          const idx = lowerText.indexOf(kw);
          return idx === -1 ? Infinity : idx;
        })
      );
      const firstExpensePos = Math.min(
        ...EXPENSE_KEYWORDS.map((kw) => {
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
  let category =
    type === 'TRANSFER'
      ? 'โอนย้ายบัญชี'
      : type === 'INCOME'
        ? 'เงินเดือนและรายได้'
        : 'อื่นๆ';
  if (type !== 'TRANSFER') {
    for (const rule of CATEGORY_RULES) {
      const matched = rule.keywords.some((kw) => lowerText.includes(kw));
      if (matched) {
        category = rule.category;
        break;
      }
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

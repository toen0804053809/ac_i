// =========================================================================
// SmartLedger - Gmail Bank Notification Auto-Sync (Google Apps Script)
// วางโค้ดนี้ที่ https://script.google.com แล้วตั้ง Trigger รันทุก 1 หรือ 5 นาที
// =========================================================================

const API_URL = 'https://acl-snowy.vercel.app/api/auto-sync';

// 👇 ตั้งชื่อเจ้าของบัญชี Gmail นี้:
// - ใน Gmail ของคุณณัฐวุฒิ ใส่: 'ณัฐวุฒิ'
// - ใน Gmail ของคุณธัญญานุช ใส่: 'ธัญญานุช'
const OWNER_NAME = 'ณัฐวุฒิ';

// ถ้าคุณตั้งค่า AUTO_SYNC_SECRET บน Vercel ไว้ ให้กรอกรหัสเดียวกันที่นี่ (ถ้าไม่ได้ตั้ง ปล่อยว่าง '' ได้เลย)
const AUTO_SYNC_SECRET = '';

// ชื่อป้ายกำกับ (Label) ใน Gmail สำหรับอีเมลที่ซิงค์แล้ว (กันบันทึกซ้ำ)
const LABEL_NAME = 'AutoSynced';

// รายชื่อธนาคารและโดเมนอีเมลที่ต้องการดึงข้อมูล (เพิ่มได้ตามต้องการ)
const BANK_DOMAINS = [
  { domain: 'kasikornbank.com', name: 'KBank (Email)' },
  { domain: 'scb.co.th', name: 'SCB (Email)' },
  { domain: 'krungthai.com', name: 'Krungthai (Email)' },
  { domain: 'ttbbank.com', name: 'TTB (Email)' },
  { domain: 'bangkokbank.com', name: 'Bangkok Bank (Email)' },
  { domain: 'krungsri.com', name: 'Krungsri (Email)' },
  { domain: 'gsb.or.th', name: 'GSB (Email)' },
  { domain: 'truemoney.com', name: 'TrueMoney (Email)' },
];

// ช่วยดึงข้อความสะอาดๆ จากอีเมล (รองรับทั้ง Plain Text และ HTML)
function extractCleanEmailText(msg) {
  let text = msg.getPlainBody() || '';
  if (text.trim().length < 20) {
    const html = msg.getBody() || '';
    text = html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&');
  }
  return text
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1500);
}

// ตรวจจับชื่อธนาคารจากอีเมลผู้ส่ง
function detectBankFromSender(fromStr) {
  const lower = (fromStr || '').toLowerCase();
  for (const bank of BANK_DOMAINS) {
    if (lower.includes(bank.domain)) {
      return bank.name;
    }
  }
  return 'Bank Email';
}

// =========================================================================
// ฟังก์ชันหลัก: ตั้ง Trigger ให้รันฟังก์ชันนี้ทุก 1 หรือ 5 นาที
// =========================================================================
function syncBankEmails() {
  let label = GmailApp.getUserLabelByName(LABEL_NAME);
  if (!label) {
    label = GmailApp.createLabel(LABEL_NAME);
  }

  const fromQuery = BANK_DOMAINS.map((b) => `from:${b.domain}`).join(' OR ');
  const query = `in:inbox -label:${LABEL_NAME} newer_than:2d (${fromQuery})`;
  const threads = GmailApp.search(query, 0, 20);

  if (threads.length === 0) {
    Logger.log('ไม่พบอีเมลธนาคารใหม่');
    return;
  }

  Logger.log(`พบอีเมลธนาคารใหม่จำนวน ${threads.length} รายการ`);

  for (const thread of threads) {
    const messages = thread.getMessages();
    let threadOk = true;

    for (const msg of messages) {
      const from = msg.getFrom() || '';
      const subject = msg.getSubject() || '';
      const body = extractCleanEmailText(msg);
      const source = detectBankFromSender(from);

      const payload = {
        owner: OWNER_NAME,
        title: `${source} ${subject}`,
        message: body,
        source: source,
      };

      const headers = {};
      if (AUTO_SYNC_SECRET) {
        headers['x-api-key'] = AUTO_SYNC_SECRET;
      }

      try {
        const res = UrlFetchApp.fetch(API_URL, {
          method: 'post',
          contentType: 'application/json',
          headers: headers,
          payload: JSON.stringify(payload),
          muteHttpExceptions: true,
        });

        const code = res.getResponseCode();
        Logger.log(`[${code}] ${subject} => ${res.getContentText()}`);

        if (code >= 400) {
          threadOk = false;
        }
      } catch (err) {
        Logger.log(`ส่งข้อมูลล้มเหลว (${subject}): ${err}`);
        threadOk = false;
      }
    }

    // ติดป้าย AutoSynced เพื่อป้องกันไม่ให้ดึงอีเมลเดิมซ้ำ
    if (threadOk) {
      thread.addLabel(label);
    }
  }
}

// =========================================================================
// ฟังก์ชันช่วยตรวจสอบ (กดรันเองได้): ดูตัวอย่างอีเมลธนาคารล่าสุดใน Gmail
// =========================================================================
function previewBankEmails() {
  const fromQuery = BANK_DOMAINS.map((b) => `from:${b.domain}`).join(' OR ');
  const query = `in:inbox newer_than:7d (${fromQuery})`;
  const threads = GmailApp.search(query, 0, 5);

  if (threads.length === 0) {
    Logger.log('ยังไม่พบอีเมลจากธนาคารใน 7 วันที่ผ่านมา');
    return;
  }

  for (const thread of threads) {
    const msg = thread.getMessages()[0];
    Logger.log('----------------------------------------');
    Logger.log('From: ' + msg.getFrom());
    Logger.log('Subject: ' + msg.getSubject());
    Logger.log('Body: ' + extractCleanEmailText(msg).slice(0, 300));
  }
}

// =========================================================================
// ฟังก์ชันเสริม: ตั้ง Trigger เวลา 21:00 ทุกวัน เพื่อส่งสรุปยอดประจำวันเข้า LINE
// (ต้องตั้งตัวแปร LINE_USER_ID และ CRON_SECRET หรือ AUTO_SYNC_SECRET บน Vercel ก่อน)
// =========================================================================
function sendDailyLineSummary() {
  const summaryUrl = 'https://acl-snowy.vercel.app/api/cron/daily-summary?scope=today';
  const headers = {};
  if (AUTO_SYNC_SECRET) {
    headers['x-api-key'] = AUTO_SYNC_SECRET;
  }

  const res = UrlFetchApp.fetch(summaryUrl, {
    method: 'post',
    headers: headers,
    muteHttpExceptions: true,
  });
  Logger.log(`[${res.getResponseCode()}] Daily Summary => ${res.getContentText()}`);
}

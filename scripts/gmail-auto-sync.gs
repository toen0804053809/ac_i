// =========================================================================
// SmartLedger - Gmail Bank Notification Auto-Sync (Google Apps Script v2)
// วางโค้ดนี้ที่ https://script.google.com แล้วตั้ง Trigger รันทุก 1 หรือ 5 นาที
// =========================================================================

const API_URL = 'https://acl-snowy.vercel.app/api/auto-sync';

// 👇 ตั้งชื่อเจ้าของบัญชี Gmail นี้:
// - ใน Gmail ของคุณณัฐวุฒิ ใส่: 'ณัฐวุฒิ'
// - ใน Gmail ของคุณธัญญานุช ใส่: 'ธัญญานุช'
const OWNER_NAME = 'ธัญญานุช';

// ถ้าคุณตั้งค่า AUTO_SYNC_SECRET บน Vercel ไว้ ให้กรอกรหัสเดียวกันที่นี่ (ถ้าไม่ได้ตั้ง ปล่อยว่าง '' ได้เลย)
const AUTO_SYNC_SECRET = '';

// ชื่อป้ายกำกับ (Label) ใน Gmail สำหรับอีเมลที่ซิงค์แล้ว (กันบันทึกซ้ำ)
const LABEL_NAME = 'AutoSynced';

// รายชื่อธนาคารและโดเมนอีเมลที่รองรับ (ครบทุกธนาคารไทย)
const BANK_DOMAINS = [
  { domain: 'kasikornbank.com', name: 'KBank' },
  { domain: 'kbank.co.th', name: 'KBank' },
  { domain: 'scb.co.th', name: 'SCB' },
  { domain: 'scbeasy.com', name: 'SCB' },
  { domain: 'krungthai.com', name: 'Krungthai' },
  { domain: 'ktb.co.th', name: 'Krungthai' },
  { domain: 'bangkokbank.com', name: 'Bangkok Bank' },
  { domain: 'bualuang.co.th', name: 'Bangkok Bank' },
  { domain: 'bbl.co.th', name: 'Bangkok Bank' },
  { domain: 'ttbbank.com', name: 'TTB' },
  { domain: 'tmbbank.com', name: 'TTB' },
  { domain: 'krungsri.com', name: 'Krungsri' },
  { domain: 'bay.co.th', name: 'Krungsri' },
  { domain: 'gsb.or.th', name: 'GSB' },
  { domain: 'baac.or.th', name: 'BAAC' },
  { domain: 'uob.co.th', name: 'UOB' },
  { domain: 'cimbt.com', name: 'CIMB' },
  { domain: 'truemoney.com', name: 'TrueMoney' },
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
  const query = `-in:trash -in:spam -label:${LABEL_NAME} newer_than:2d (${fromQuery})`;
  const threads = GmailApp.search(query, 0, 20);

  if (threads.length === 0) {
    Logger.log(`[${OWNER_NAME}] ไม่พบอีเมลธนาคารใหม่`);
    return;
  }

  Logger.log(`[${OWNER_NAME}] พบอีเมลธนาคารใหม่จำนวน ${threads.length} รายการ`);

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
        Logger.log(`[${code}] (${OWNER_NAME}) ${subject} => ${res.getContentText()}`);

        if (code >= 400) {
          threadOk = false;
        }
      } catch (err) {
        Logger.log(`ส่งข้อมูลล้มเหลว (${subject}): ${err}`);
        threadOk = false;
      }
    }

    if (threadOk) {
      thread.addLabel(label);
    }
  }
}

// =========================================================================
// ฟังก์ชันล้างป้ายแล้วลองส่งอีเมลธนาคาร 2 วันล่าสุดใหม่ (กดรันเองเมื่อแก้บั๊กเสร็จ)
// =========================================================================
function retryRecentEmails() {
  const label = GmailApp.getUserLabelByName(LABEL_NAME);
  if (label) {
    const labeledThreads = GmailApp.search(`label:${LABEL_NAME} newer_than:2d`, 0, 20);
    for (const t of labeledThreads) {
      t.removeLabel(label);
    }
    Logger.log(`ล้างป้าย ${LABEL_NAME} ออก ${labeledThreads.length} รายการ`);
  }
  syncBankEmails();
}

// =========================================================================
// ฟังก์ชันช่วยตรวจสอบ: ดูอีเมลทั้งหมด 5 ฉบับล่าสุดใน Gmail (เพื่อเช็คชื่อผู้ส่ง)
// =========================================================================
function previewRecentInbox() {
  const threads = GmailApp.search('-in:trash -in:spam newer_than:3d', 0, 5);
  for (const thread of threads) {
    const msg = thread.getMessages()[0];
    Logger.log('----------------------------------------');
    Logger.log('From: ' + msg.getFrom());
    Logger.log('Subject: ' + msg.getSubject());
    Logger.log('Body: ' + extractCleanEmailText(msg).slice(0, 250));
  }
}

// =========================================================================
// ฟังก์ชันเสริม: ตั้ง Trigger เวลา 21:00 ทุกวัน เพื่อส่งสรุปยอดประจำวันเข้า LINE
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

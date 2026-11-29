# 💰 ระบบบัญชีรายรับ-รายจ่าย Full-Stack (LINE Webhook & Web Sync)

ระบบบันทึกและจัดการบัญชีรายรับ-รายจ่ายส่วนบุคคลแบบ Full-Stack เชื่อมต่อฐานข้อมูล **Supabase (PostgreSQL)** พร้อมรองรับการบันทึกรายการผ่าน **LINE Messaging API Webhook** (แกะยอดเงินอัตโนมัติจากข้อความแจ้งเตือนธนาคารหรือพิมพ์แชท) และหน้าเว็บ **Dashboard (React + Tailwind CSS)** แบบเรียลไทม์ พร้อมโฮสต์ใช้งานได้ **ฟรี 100%**

---

## 🚀 จุดเด่นของระบบ (Key Features)

1. **Database (Supabase / PostgreSQL)**:
   - ตาราง `transactions` พร้อมฟิลด์ครบถ้วน (`id`, `transaction_date`, `type`, `amount`, `category`, `bank_source`, `raw_message`)
   - ตั้งค่า Check Constraint (`INCOME` หรือ `EXPENSE` เท่านั้น, `amount > 0`)
   - เปิดใช้งาน **Supabase Realtime** หน้าเว็บอัปเดตยอดและตารางทันทีที่มีข้อความเข้าผ่าน LINE โดยไม่ต้องกดรีเฟรช

2. **Backend & Regex Parser (Serverless / Edge Functions)**:
   - รองรับ Webhook จาก LINE Messaging API พร้อมระบบตรวจสอบลายเซ็น `x-line-signature` (HMAC-SHA256)
   - ระบบ **Regex Parser อัจฉริยะ**:
     - สกัดตัวเลขจำนวนเงิน (รองรับทศนิยม, เครื่องหมายจุลภาค เช่น `1,250.00`, `150.50`, `50`)
     - แยกประเภท **รายรับ (INCOME)** หรือ **รายจ่าย (EXPENSE)** อัตโนมัติจากคีย์เวิร์ดธนาคาร (เช่น โอนเงิน, เงินเข้า, ชำระ, รับโอน) หรือเครื่องหมาย `+`, `-`
     - จัดหมวดหมู่อัตโนมัติ (อาหาร, เดินทาง, ช้อปปิ้ง, บิล, เงินเดือน ฯลฯ)
     - ระบุชื่อธนาคารต้นทาง (KBank, SCB, Krungthai, PromptPay ฯลฯ)
   - ตอบกลับแชท LINE (LINE Reply API) สรุปยอดรายการ หรือพิมพ์ `"สรุป"` เพื่อดูยอดคงเหลือปัจจุบัน

3. **Frontend Dashboard (React + Tailwind CSS)**:
   - การ์ดสรุปยอดการเงิน: **ยอดเงินคงเหลือสุทธิ**, **รายรับรวม**, **รายจ่ายรวม**
   - ฟอร์มสำหรับเพิ่มรายการด้วยตนเองผ่านหน้าเว็บ
   - ตารางแสดงประวัติรายการธุรกรรมทั้งหมด แยกสีและเครื่องหมาย `+฿` (เขียว) และ `-฿` (แดง)
   - ระบบค้นหาและตัวกรองตามประเภท (รายรับ/รายจ่าย) และหมวดหมู่
   - มี **LINE Webhook Simulator** ในตัวสำหรับทดสอบส่งข้อความโดยตรง

---

## 📁 โครงสร้างโปรเจกต์ (Project Structure)

```text
Accounting_OA/
├── app/
│   ├── api/
│   │   ├── line-webhook/
│   │   │   └── route.ts          # Serverless Function รับ LINE Webhook + Auto-reply
│   │   └── transactions/
│   │       └── route.ts          # REST API สำหรับ GET, POST, DELETE รายการ
│   ├── globals.css               # สไตล์ Tailwind CSS
│   ├── layout.tsx                # โครงสร้างหน้าเว็บหลัก
│   └── page.tsx                  # หน้าเว็บ Dashboard (Realtime, Cards, Form, Table)
├── lib/
│   ├── parser.ts                 # ฟังก์ชัน Regex Parser สำหรับข้อความแจ้งเตือนภาษาไทย
│   ├── supabase.ts               # Supabase Client สำหรับฝั่งหน้าเว็บ (Realtime)
│   ├── supabaseServer.ts         # Supabase Client สำหรับฝั่งเซิร์ฟเวอร์ (API / Webhook)
│   └── types.ts                  # TypeScript Interfaces
├── supabase/
│   ├── schema.sql                # SQL Script สร้างตาราง, Indexes, RLS, และ Realtime
│   └── functions/
│       └── line-webhook/
│           └── index.ts          # Supabase Edge Function (Deno) สำหรับทางเลือก deploy ตรง
├── .env.example                  # ตัวอย่างการตั้งค่า Environment Variables
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

---

## 🛠️ ขั้นตอนการติดตั้งและ Deploy ใช้งานจริง (ฟรี 100%)

### ขั้นตอนที่ 1: ติดตั้งฐานข้อมูล Supabase (ฟรี)

1. สมัครใช้งานฟรีที่ [supabase.com](https://supabase.com) แล้วกด **New Project**
2. ไปที่เมนู **SQL Editor** ทางแถบซ้าย
3. คัดลอกโค้ดจากไฟล์ `supabase/schema.sql` ทั้งหมด วางลงในช่องแล้วกด **Run**
4. ไปที่ **Project Settings** (ไอคอนฟันเฟือง) > **API**:
   - คัดลอก **Project URL** -> นำไปใส่ใน `NEXT_PUBLIC_SUPABASE_URL`
   - คัดลอก **Project API keys (anon / public)** -> นำไปใส่ใน `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - คัดลอก **Project API keys (service_role / secret)** -> นำไปใส่ใน `SUPABASE_SERVICE_ROLE_KEY`

---

### ขั้นตอนที่ 2: ตั้งค่า LINE Official Account & Messaging API (ฟรี)

1. เข้าไปที่ [LINE Developers Console](https://developers.line.biz) ล็อกอินด้วยบัญชี LINE
2. สร้าง **Provider** และสร้าง **Channel** ชนิด **Messaging API**
3. ที่แท็บ **Basic settings**:
   - เลื่อนลงมาด้านล่างสุด คัดลอก **Channel secret** -> ใส่ใน `LINE_CHANNEL_SECRET`
4. ที่แท็บ **Messaging API**:
   - เลื่อนลงมาที่หัวข้อ **Channel access token** กดปุ่ม **Issue** แล้วคัดลอก Token -> ใส่ใน `LINE_CHANNEL_ACCESS_TOKEN`
   - ปิดการตอบกลับอัตโนมัติของ LINE Official Account Manager (เพื่อไม่ให้ข้อความบอทชนกัน):
     - ไปที่แท็บ Messaging API > กดลิงก์ **LINE Official Account Manager**
     - ไปที่ **ตั้งค่าการตอบกลับ (Response settings)**
     - ปิด **ข้อความตอบกลับอัตโนมัติ (Auto-response messages)**
     - เปิดใช้งาน **Webhook**

---

### ขั้นตอนที่ 3: Deploy ขึ้น Vercel (ฟรี)

ทางเลือกที่ง่ายและเร็วที่สุด คือ Deploy โปรเจกต์ Next.js ขึ้นบน [Vercel](https://vercel.com):

1. อัปโหลดโปรเจกต์นี้ขึ้น GitHub Repo ของคุณ
2. เข้าสู่ระบบ [vercel.com](https://vercel.com) แล้วกด **Add New...** > **Project**
3. เลือกคลัง GitHub ของคุณ
4. ในส่วน **Environment Variables** เพิ่มตัวแปรต่อไปนี้:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `LINE_CHANNEL_SECRET`
   - `LINE_CHANNEL_ACCESS_TOKEN`
5. กด **Deploy** เมื่อเสร็จสิ้นคุณจะได้ URL ของเว็บ เช่น: `https://my-accounting.vercel.app`

---

### ขั้นตอนที่ 4: นำ Webhook URL ไปผูกกับ LINE Developers

1. กลับไปที่ [LINE Developers Console](https://developers.line.biz) ใน Channel Messaging API ของคุณ
2. ที่แท็บ **Messaging API** ในหัวข้อ **Webhook settings**:
   - กรอก Webhook URL:
     ```text
     https://<your-vercel-domain>.vercel.app/api/line-webhook
     ```
   - กดปุ่ม **Update**
   - เปิดสวิตช์ **Use webhook** ให้เป็นสีเขียว
   - กดปุ่ม **Verify** (ต้องขึ้นข้อความ Success)

---

## 💬 ตัวอย่างการใช้งานผ่าน LINE

เมื่อเพิ่มเพื่อนกับ LINE Official Account ของคุณแล้ว สามารถส่งข้อความได้หลากหลายรูปแบบ:

| ตัวอย่างข้อความ | การตีความของระบบ | หมวดหมู่ |
|---|---|---|
| `ข้าวเที่ยง 65 บาท` | รายจ่าย ฿65.00 | อาหารและเครื่องดื่ม |
| `ค่ากาแฟ 80` | รายจ่าย ฿80.00 | อาหารและเครื่องดื่ม |
| `ค่ารถ bts 47` | รายจ่าย ฿47.00 | การเดินทาง |
| `+เงินเดือน 45,000` | รายรับ ฿45,000.00 | เงินเดือนและรายได้ |
| `-350 ซื้อเสื้อผ้า` | รายจ่าย ฿350.00 | ช้อปปิ้ง |
| `โอนเงิน 250.00 บ. ไปยัง xxx` | รายจ่าย ฿250.00 | บัญชีตามธนาคาร |
| `เงินเข้า 1,500.00 บ. จากบัญชี SCB` | รายรับ ฿1,500.00 | เงินเดือนและรายได้ |
| `สรุป` หรือ `ยอดเงิน` | บอทจะส่งข้อความสรุปยอดเงินคงเหลือปัจจุบันกลับมาทันที |

---

## 💻 การทดสอบและรันในเครื่อง Local (Development)

```bash
# 1. ติดตั้ง Dependencies
npm install

# 2. คัดลอกและตั้งค่า .env
cp .env.example .env.local

# 3. เริ่มรันเซิร์ฟเวอร์สำหรับทดสอบ
npm run dev
```

เปิดบราวเซอร์ไปที่ [http://localhost:3000](http://localhost:3000)
- สามารถใช้กล่อง **"ทดสอบจำลอง LINE Webhook"** ที่มุมซ้ายล่าง เพื่อทดลองส่งข้อความและตรวจสอบผลได้ทันที

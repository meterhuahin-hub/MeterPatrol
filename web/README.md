# MeterPatrol บน Vercel (ขั้นที่ 1)

หน้าแอปเดิมเปิดจาก Vercel (กล้องสดบน iPhone ใช้ได้) ข้อมูลและตรรกะยังอยู่ที่ Apps Script เดิม ทุกคำขอต้องผ่าน 2 ชั้น: บัญชี Google ที่อยู่ใน `ALLOWED_EMAILS` แล้วจึง DI + รหัสผ่าน

```
มือถือ → Vercel (หน้าแอป + /api/rpc) → Apps Script doPost (ตรวจลายเซ็น) → Sheets / Drive เดิม
```

## ตั้งค่าครั้งแรก (ทำตามลำดับ)

### 1. กุญแจลับสะพาน (BRIDGE_SECRET)
- สร้างข้อความสุ่มยาวอย่างน้อย 32 ตัว เช่น เปิด https://www.random.org/strings/ หรือใช้ตัวจัดการรหัสผ่าน
- Apps Script → การตั้งค่าโครงการ (ไอคอนเฟือง) → พร็อพเพอร์ตีของสคริปต์ → เพิ่ม `BRIDGE_SECRET` = ข้อความนั้น
- เก็บค่าเดียวกันไว้ใส่ใน Vercel ข้อ 4 **อย่าส่งค่านี้ในแชทหรือใส่ใน GitHub**

### 2. Deploy สะพานใน Apps Script (แยกจากของเดิม)
- การทำให้ใช้งานได้ → **การทำให้ใช้งานได้รายการใหม่** → ประเภท: เว็บแอป
- ดำเนินการในฐานะ: **ฉัน** / ผู้ที่มีสิทธิ์เข้าถึง: **ทุกคน**
- คัดลอก URL ที่ลงท้าย `/exec` ไว้ (= `APPS_SCRIPT_BRIDGE_URL`)
- การ Deploy เดิมไม่ต้องแตะ ลิงก์เดิมใช้งานได้ตามปกติ
- ครั้งต่อไปที่แก้ Code.gs ต้องอัปเดตทั้ง 2 deployment (แก้ไข → เวอร์ชันใหม่)

### 3. Google OAuth Client
- https://console.cloud.google.com/apis/credentials → สร้างข้อมูลเข้าสู่ระบบ → รหัสไคลเอ็นต์ OAuth → ประเภท **เว็บแอปพลิเคชัน**
- ต้นทาง JavaScript ที่ได้รับอนุญาต: ลิงก์ Vercel เช่น `https://meterpatrol.vercel.app` (ใส่หลังได้ลิงก์จากข้อ 4 แล้วกลับมาเพิ่มก็ได้)
- ถ้าถามเรื่องหน้าจอขอความยินยอม: เลือก **ภายนอก** ใส่ชื่อแอปและอีเมลติดต่อ ไม่ต้องขอสิทธิ์เพิ่ม (ใช้แค่อีเมล)
- คัดลอก **Client ID** (ลงท้าย `.apps.googleusercontent.com`)

### 4. Vercel
- New Project → นำเข้า repo `meterhuahin-hub/MeterPatrol` → **Root Directory: `web`** (Framework: Other)
- Environment Variables:

| ชื่อ | ค่า |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID จากข้อ 3 |
| `APPS_SCRIPT_BRIDGE_URL` | URL `/exec` จากข้อ 2 |
| `BRIDGE_SECRET` | ค่าเดียวกับข้อ 1 |
| `SESSION_SECRET` | ข้อความสุ่มอีกชุด ยาวอย่างน้อย 32 ตัว (ไม่ซ้ำข้อ 1) |

- Deploy แล้วนำลิงก์ไปใส่ใน "ต้นทาง JavaScript ที่ได้รับอนุญาต" ของข้อ 3

### 5. ลองใช้
1. เปิดลิงก์ Vercel บน iPhone (Safari) → ขึ้นหน้า "เข้าสู่ระบบด้วย Google" → เลือกบัญชีที่อยู่ใน `ALLOWED_EMAILS`
2. ล็อกอิน DI + รหัสผ่านตามปกติ
3. เปิดรายการงาน, บันทึกงานทดสอบ, สแกน PEA ด้วยกล้องสด
4. ตั้ง iPhone ไม่ให้ถามกล้องทุกครั้ง: การตั้งค่า > แอป > Safari > กล้อง > อนุญาต

## แก้ปัญหา
- **"บัญชีนี้ไม่ได้รับอนุญาต"**: อีเมล Google ไม่อยู่ใน `ALLOWED_EMAILS` (Script Properties)
- **"ลายเซ็นคำขอไม่ถูกต้อง"**: `BRIDGE_SECRET` ใน Vercel กับ Apps Script ไม่ตรงกัน หรือยังไม่ Deploy ใหม่หลังแก้
- **"เซิร์ฟเวอร์ Apps Script ตอบผิดรูปแบบ"**: URL สะพานผิด หรือ deployment ไม่ได้ตั้ง "ทุกคน"
- **ปุ่ม Google ไม่ขึ้น**: ยังไม่ได้เพิ่มลิงก์ Vercel ในต้นทาง JavaScript ของ OAuth Client

## สำหรับนักพัฒนา
- `npm install && npm test` (ใน `web/`) ทดสอบ API
- `node build.mjs` สร้าง `public/` จาก `../patrol-google` (Vercel รันให้ตอน deploy)
- `node ../patrol-google/test-bridge.cjs` และ `check-web-bridge.cjs` ทดสอบสะพานและหน้าแอป

## มิเตอร์หลายเครื่องที่เสา WBS เดียวกัน

รองรับเลือกเครื่อง 1–8 บันทึกต่อเครื่องและกลับแผนที่ รวมกลุ่มตามจุดเสาในภาพ ดู [วิธีใช้ การจัดเก็บ และขั้นตอนอัปเดตทั้ง Vercel/Apps Script bridge](../docs/features/wbs-same-pole-meters.md)

### วินิจฉัย “Apps Script ตอบผิดรูปแบบ”

Vercel แสดงรหัสแยกสาเหตุ โดยไม่ส่งเนื้อหาหน้าข้อผิดพลาดหรือกุญแจออกมา:

| รหัส | สิ่งที่ต้องตรวจ |
|---|---|
| `BRIDGE_CONFIG_URL` | APPS_SCRIPT_BRIDGE_URL ต้องเป็น HTTPS ของ script.google.com ลงท้าย /exec แล้ว Redeploy |
| `BRIDGE_CONFIG_SECRET` | ตั้ง BRIDGE_SECRET ใน Vercel แล้ว Redeploy ไม่เปิดเผยค่าในแชท |
| `BRIDGE_URL` | URL ของ Deployment ที่ใช้งานจริง (HTTP 404/410) |
| `BRIDGE_ACCESS` / `BRIDGE_GOOGLE_LOGIN` | สะพานต้องตั้ง “ฉัน” และ “ทุกคน” และไม่ส่งต่อไปหน้าเข้าสู่ระบบ Google |
| `BRIDGE_NO_DOPOST` | ตรวจ Bridge.gs/doPost และเวอร์ชันใหม่ของ Deployment สะพาน |
| `BRIDGE_AUTHORIZATION` | เจ้าของโปรเจกต์ตรวจการอนุญาตและหน้า Executions |
| `BRIDGE_BUSY` | HTTP 429: รอแล้วลองใหม่ |
| `BRIDGE_UPSTREAM` | HTTP 5xx: ตรวจหน้า Executions และบริการ Google |
| `BRIDGE_HTML` | Google ส่งหน้าข้อผิดพลาด: ตรวจ Executions ณ เวลาที่ลองเปิด และไฟล์ GS ครบถ้วน |
| `BRIDGE_JSON` / `BRIDGE_FORMAT` | ตรวจว่าเป็นสะพาน MeterPatrol และคำตอบ JSON ไม่ขาด/ผิด schema |
| `BRIDGE_NETWORK` | Vercel ติดต่อ Apps Script ไม่สำเร็จหรือการเชื่อมต่อขาด |

ช่องว่าง/บรรทัดใหม่หัวท้าย URL ถูกตัดออก และยอมรับ JSON ที่ถูกต้องแม้เป็น text/plain ไม่ส่ง raw HTML, ข้อยกเว้นภายใน, เนื้อหาคำขอ หรือกุญแจออกมากับข้อความวินิจฉัย และไม่ retry การเขียนอัตโนมัติ รอบนี้ Deploy เฉพาะ **Vercel** ไม่ต้องวาง api/lib/bridge.js ลง Apps Script

## สีแสดงความครบถ้วนและแก้ไขงานจากเสา

WBS มีกรอบเขียว/✓, ข้อผิดพลาดใต้ช่องเมื่อบันทึกไม่ครบ และตัวนับช่องจำเป็น ไม่มีปุ่มตรวจพัสดุเพิ่ม แตะเสาที่มีงานเพื่อเปิดแก้รายการเดิม หรือเปิดเมนูหุบในแบบฟอร์มแก้ไขเพื่อย้ายไปเสาอื่น ดู [วิธีใช้ สิทธิ์ audit และการอัปเดตเซิร์ฟเวอร์](../docs/features/wbs-validation-and-edits.md)

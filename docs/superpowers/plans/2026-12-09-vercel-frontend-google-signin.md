# ขั้นที่ 1: หน้าแอปบน Vercel + เข้าสู่ระบบด้วย Google — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เปิดแอป MeterPatrol จากลิงก์ Vercel (ไม่มีกรอบของ Google จึงใช้กล้องสดบน iPhone ได้) โดยข้อมูลและตรรกะทั้งหมดยังอยู่ที่ Apps Script เดิม และยังต้องผ่านบัญชี Google ที่อยู่ใน `ALLOWED_EMAILS` (ก1)

**Architecture:** Vercel เสิร์ฟ Index.html เดิม (สร้างจาก `appHtml_()`), ผู้ใช้เข้าสู่ระบบด้วย Google ผ่าน Google Identity Services แล้ว Vercel เก็บอีเมลที่ยืนยันแล้วในคุกกี้ลงลายเซ็น; `/api/rpc` ลงลายเซ็น HMAC แล้วส่งต่อไป `doPost` ของ Apps Script (deployment ใหม่ Execute as: เจ้าของ) ซึ่งตรวจลายเซ็น ตั้งอีเมลผู้ใช้ แล้วเรียกฟังก์ชันชื่อเดิม Deployment เก่ายังทำงานเหมือนเดิมระหว่างทดลอง

**Tech Stack:** Apps Script (V8), Vercel Functions (Node 20, ESM), `google-auth-library` สำหรับตรวจ ID token, `node:test`, Playwright (check เดิม)

**Spec:** `docs/superpowers/specs/2026-12-08-supabase-vercel-migration-design.md` (ขั้นที่ 1 + การตัดสินใจ ก1)

## Global Constraints
- หน้าแอปบน Vercel ต้องเป็น Index.html เดิมทุกไบต์ ยกเว้นส่วนที่ build แทรก (สคริปต์ตั้งค่า + ด่าน Google) และฟังก์ชัน `rpc` ที่เลือกช่องทางเอง
- ชื่อและอาร์กิวเมนต์ของ RPC เหมือน Code.gs ทุกตัว ไม่แก้ตรรกะใน Code.gs นอกจาก `googleUser_()`
- ความลับอยู่ใน env เท่านั้น: Vercel `GOOGLE_CLIENT_ID`, `SESSION_SECRET`, `BRIDGE_SECRET`, `APPS_SCRIPT_BRIDGE_URL`; Apps Script Script Property `BRIDGE_SECRET` ห้ามอยู่ใน repo หรือหน้าเว็บ
- รายชื่ออีเมลที่อนุญาตตรวจที่เดียว คือ `ALLOWED_EMAILS` ใน Apps Script
- คุกกี้ `mp_google`: HttpOnly, Secure, SameSite=Lax, อายุ 30 วันแบบต่ออายุทุกครั้งที่เรียก RPC
- ลายเซ็นสะพาน: HMAC-SHA256 hex ของ `ts + "\n" + email + "\n" + method + "\n" + JSON.stringify(args)`, รับได้เมื่อ |now−ts| ≤ 120 วินาที
- Deployment ใหม่ของ Apps Script: Execute as **Me**, Who has access **Anyone**; deployment เดิมไม่แตะ
- ข้อความที่ผู้ใช้เห็นเป็นภาษาไทย

## Review Focus
1. คุกกี้ Google หมดอายุระหว่างกรอกฟอร์ม → ต้องขึ้นปุ่ม Google ทับหน้าเดิม ไม่โหลดหน้าใหม่ ข้อมูลที่กรอกไม่หาย (Task 3 test)
2. คำขอใหญ่เกินขีด Vercel 4.5 MB (บันทึกงานพร้อมรูปหลายรูป) → ตอบ 413 พร้อมข้อความไทยให้ลดรูป ไม่ใช่ error ว่างเปล่า (Task 2 test)
3. ลายเซ็นถูกนำมาใช้ซ้ำหรือแก้ args → Apps Script ปฏิเสธ (Task 1 test)
4. เรียกฟังก์ชันที่ไม่ใช่ RPC ผ่านสะพาน (`doGet`, `boot*`, ฟังก์ชันลงท้าย `_`) → ปฏิเสธ (Task 1 test)
5. Apps Script ตอบ HTML (error page/ไม่ได้ deploy) แทน JSON → ผู้ใช้เห็นข้อความไทย "เซิร์ฟเวอร์ Apps Script ตอบผิดรูปแบบ" (Task 2 test)

---

### Task 1: สะพานใน Apps Script (`doPost`)

**Files:**
- Create: `patrol-google/Bridge.gs`
- Modify: `patrol-google/Code.gs` (`googleUser_`)
- Test: `patrol-google/test-bridge.cjs`

**Interfaces:**
- Produces: HTTP POST body JSON `{method:string,args:any[],email:string,ts:number,sig:string}` → response JSON `{ok:true,result}` หรือ `{ok:false,error:string}`
- Produces: `bridgeSignature_(ts,email,method,args):string` (hex), global `BRIDGE_EMAIL_` (null นอกคำขอสะพาน)

- [ ] **Step 1: เขียน test ที่ล้ม** — โหลด Code.gs+Auth.gs+Bridge.gs ใน vm พร้อม mock `ContentService`, `PropertiesService` (`BRIDGE_SECRET='s'`, `ALLOWED_EMAILS='a@x.com'`), `Utilities.computeHmacSha256Signature` (ใช้ `crypto`). ยืนยัน:
  - คำขอลายเซ็นถูกต้อง `method:'getLoginInfo'` → `ok:true`, `result.email==='a@x.com'`
  - แก้ args หลังลงลายเซ็น → `ok:false`, error มี `ลายเซ็น`
  - `ts` เก่า 121 วินาที → `ok:false`, error มี `หมดอายุ`
  - `method:'doGet'`, `'bootStore'`, `'googleUser_'`, `'constructor'` → `ok:false`, error มี `ไม่อนุญาต`
  - อีเมลไม่อยู่ใน ALLOWED_EMAILS → `ok:false`, error มี `ไม่ได้รับอนุญาต`
  - ฟังก์ชันโยน `Error('AUTH_REQUIRED: x')` → `ok:false`, `error==='AUTH_REQUIRED: x'`
  - หลังคำขอ `BRIDGE_EMAIL_===null`
- [ ] **Step 2:** `node patrol-google/test-bridge.cjs` → FAIL (`doPost is not defined`)
- [ ] **Step 3: Implement** `doPost(e)` ใน Bridge.gs: allowlist = ฟังก์ชัน global ที่ชื่อไม่ลงท้าย `_` และไม่อยู่ใน `['doGet','doPost','bootOpenApp','bootReadDocument','bootSaveDocument','bootStore','getAppDocument']`; เทียบลายเซ็นแบบเวลาคงที่; ตั้ง `BRIDGE_EMAIL_` ใน try/finally. แก้ `googleUser_()` ให้ใช้ `BRIDGE_EMAIL_` เมื่อไม่ null แทน `Session.getActiveUser()` (ยังตรวจ ALLOWED_EMAILS เหมือนเดิม)
- [ ] **Step 4:** test ผ่าน + `test-*.cjs` เดิมทั้งหมดผ่าน
- [ ] **Step 5:** commit

### Task 2: Vercel API (`/api/auth/google`, `/api/rpc`, `/api/config`)

**Files:**
- Create: `web/package.json`, `web/vercel.json`, `web/api/lib/session.mjs`, `web/api/lib/bridge.mjs`, `web/api/auth/google.mjs`, `web/api/rpc.mjs`, `web/api/config.mjs`
- Test: `web/test/api.test.mjs`

**Interfaces:**
- Consumes: Task 1 body/response
- Produces: `POST /api/auth/google {credential}` → 200 `{email}` + Set-Cookie `mp_google`, 401 `{error}`; `POST /api/rpc {method,args}` → 200 `{ok,result}|{ok:false,error}`, 401 `{ok:false,error:'GOOGLE_SIGNIN_REQUIRED'}`, 413 `{ok:false,error:'ข้อมูลที่ส่งใหญ่เกิน 4 MB กรุณาลดจำนวนรูปแล้วลองใหม่'}`; `GET /api/config` → `{googleClientId}`
- Produces (lib): `signSession(email,now):string`, `readSession(cookie,now):{email}|null`, `signBridge({ts,email,method,args}):string` — algorithm ตรงกับ Task 1

- [ ] **Step 1: เขียน test ที่ล้ม** (`node --test web/test`), แทน `verifyIdToken` และ `fetch` ด้วย mock:
  - credential ถูกต้อง → cookie มี `HttpOnly`, `Secure`, `SameSite=Lax`, `Max-Age=2592000`
  - `/api/rpc` ไม่มีคุกกี้ → 401 `GOOGLE_SIGNIN_REQUIRED`; คุกกี้ถูกแก้ → 401
  - มีคุกกี้ → fetch ไป `APPS_SCRIPT_BRIDGE_URL` ด้วย body ที่ `sig` ตรวจผ่านกับ `signBridge`, และตอบ Set-Cookie ใหม่ (ต่ออายุ)
  - body เกิน 4,000,000 ไบต์ → 413 ข้อความตามข้างบน
  - Apps Script ตอบ `text/html` → 200 `{ok:false,error:'เซิร์ฟเวอร์ Apps Script ตอบผิดรูปแบบ กรุณาลองใหม่'}`
  - `signBridge` ของ Node ให้ค่าเดียวกับ `bridgeSignature_` ของ Task 1 สำหรับ fixture เดียวกัน (ใส่ค่า hex ที่ได้จาก Task 1 ลงใน test)
- [ ] **Step 2:** รัน → FAIL
- [ ] **Step 3: Implement** ตาม Interfaces; ใช้ `OAuth2Client.verifyIdToken({idToken,audience:GOOGLE_CLIENT_ID})` และต้อง `email_verified===true`
- [ ] **Step 4:** test ผ่าน
- [ ] **Step 5:** commit

### Task 3: หน้าแอปบน Vercel (build + rpc + ด่าน Google)

**Files:**
- Create: `web/build.mjs`, `web/src/google-gate.js`, `web/public/` (ผลลัพธ์ build, ไม่ commit — ใส่ `.gitignore`)
- Modify: `patrol-google/Index.html` (`function rpc`)
- Test: `patrol-google/check-web-bridge.cjs`

**Interfaces:**
- Consumes: Task 2 endpoints
- Produces: `node web/build.mjs` → `web/public/index.html` = `appHtml_()` + `<script>window.MP_WEB=true</script>` + `google-gate.js` แทรกก่อน `</head>`; `vercel.json` `buildCommand: node build.mjs`, `outputDirectory: public`
- Produces: `window.showGoogleGate():Promise<void>` — แสดงปุ่ม Google ทับหน้าเดิม resolve เมื่อ `/api/auth/google` สำเร็จ

- [ ] **Step 1: เขียน test ที่ล้ม** (Playwright, iPhone 13, route `/api/*` ด้วย mock):
  - ไม่มี `google.script.run` + `MP_WEB` → `rpc('getLoginInfo')` เรียก `POST /api/rpc` body `{"method":"getLoginInfo","args":[]}`
  - เมธอดที่ต้องมี token ส่ง token เป็น arg สุดท้ายเหมือนเดิม
  - `/api/rpc` ตอบ 401 ครั้งแรก → ด่าน Google แสดง, ค่าที่พิมพ์ไว้ในช่อง `#pea` ยังอยู่, mock sign-in สำเร็จ → คำขอเดิมถูกส่งซ้ำและ resolve ด้วยผลครั้งที่สอง, ไม่มีการโหลดหน้าใหม่ (ตัวแปร `window.marker` ยังอยู่)
  - ตอบ `{ok:false,error:'AUTH_REQUIRED: x'}` → `showLogin` ถูกเรียกเหมือน google.script.run
  - ตอบ 413 → reject ด้วยข้อความไทยของ Task 2
  - ใน Apps Script (มี `google.script.run`) ยังใช้ `google.script.run` (check เดิมทั้งหมดผ่าน)
- [ ] **Step 2:** รัน → FAIL
- [ ] **Step 3: Implement** — `rpc` เลือกช่องทาง: ถ้า `window.MP_WEB` ใช้ `fetch` (`credentials:'same-origin'`), 401 → `await showGoogleGate()` แล้วส่งซ้ำ 1 ครั้ง; ส่วน beginOperation/AUTH_REQUIRED/finally ใช้ร่วมกับทางเดิม. `google-gate.js` โหลด `https://accounts.google.com/gsi/client` เมื่อจำเป็นเท่านั้น, ขอ client id จาก `/api/config`
- [ ] **Step 4:** test ผ่าน + `node web/build.mjs` สร้างไฟล์ได้ + check เดิมทั้งหมด
- [ ] **Step 5:** commit

### Task 4: คู่มือตั้งค่า + ลองจริง

**Files:**
- Create: `web/README.md`

- [ ] **Step 1:** เขียนขั้นตอนที่ผู้ใช้ทำเอง: สร้าง OAuth Client (Web, Authorized JavaScript origin = โดเมน Vercel), ตั้ง Script Property `BRIDGE_SECRET`, deployment ใหม่ (Execute as Me / Anyone), สร้างโปรเจกต์ Vercel (root `web`), ใส่ env 4 ตัว
- [ ] **Step 2:** วาง `Bridge.gs` และ `googleUser_` ลง Apps Script ที่ใช้งานจริงแล้วบันทึก (ผู้ใช้กด deploy เอง)
- [ ] **Step 3:** ผู้ใช้เปิดลิงก์ Vercel บน iPhone: เข้า Google → ล็อกอิน DI → เปิดรายการงาน → สแกน PEA ด้วยกล้องสด
- [ ] **Step 4:** commit README

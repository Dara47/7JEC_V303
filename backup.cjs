/**
 * 7J English Center — Firestore Auto Backup
 * รันเอง:  node backup.js
 * Auto:    Windows Task Scheduler ทุกวัน 02:00 น.
 * เก็บที่: C:\7JBackups\  (เก็บ 30 วันล่าสุด ลบเก่าอัตโนมัติ)
 */

const admin = require("firebase-admin");
const fs    = require("fs");
const path  = require("path");

// ── config ──────────────────────────────────────────────────────────
const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const BACKUP_ROOT          = "C:\\7JBackups";
const KEEP_DAYS            = 30;
const COLLECTIONS = [
  "students",
  "teachers",
  "class_completions",
  "leave_requests",
  "leave_notifications",
  "login_logs",
  "attendance_records",
  "session_adjustments",
  "renewal_records",
  "balloon_messages",
  "teacher_weekly_schedules",
  "teacher_weekly_history",
  "settings",
];
// ────────────────────────────────────────────────────────────────────

// ── helpers ──────────────────────────────────────────────────────────
function log(msg) {
  const ts = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
  const line = `[${ts}] ${msg}`;
  console.log(line);
  // append to log file
  try {
    fs.appendFileSync(path.join(BACKUP_ROOT, "backup_log.txt"), line + "\n");
  } catch (_) {}
}

function padZ(n) { return String(n).padStart(2, "0"); }

function todayStr() {
  const d = new Date();
  // Thailand UTC+7
  const th = new Date(d.getTime() + 7 * 3600 * 1000);
  return `${th.getUTCFullYear()}-${padZ(th.getUTCMonth()+1)}-${padZ(th.getUTCDate())}`;
}

function cleanOldBackups() {
  if (!fs.existsSync(BACKUP_ROOT)) return;
  const cutoff = Date.now() - KEEP_DAYS * 86400 * 1000;
  const entries = fs.readdirSync(BACKUP_ROOT);
  let removed = 0;
  for (const name of entries) {
    if (!/^backup_\d{4}-\d{2}-\d{2}$/.test(name)) continue;
    const full = path.join(BACKUP_ROOT, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory() && stat.mtimeMs < cutoff) {
      fs.rmSync(full, { recursive: true, force: true });
      removed++;
    }
  }
  if (removed > 0) log(`🗑️   ลบ backup เก่า ${removed} วัน (เก็บ ${KEEP_DAYS} วันล่าสุด)`);
}
// ────────────────────────────────────────────────────────────────────

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error("❌  ไม่พบ serviceAccountKey.json");
  console.error("   ดาวน์โหลดจาก Firebase Console:");
  console.error("   Project Settings → Service Accounts → Generate new private key");
  console.error("   วางไฟล์ที่: " + SERVICE_ACCOUNT_PATH);
  process.exit(1);
}

// สร้างโฟลเดอร์ root ถ้ายังไม่มี
if (!fs.existsSync(BACKUP_ROOT)) fs.mkdirSync(BACKUP_ROOT, { recursive: true });

const serviceAccount = require(SERVICE_ACCOUNT_PATH);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

async function backupCollection(name, dir) {
  process.stdout.write(`  📦  ${name} ... `);
  try {
    const snap = await db.collection(name).get();
    const docs = {};
    snap.forEach(d => { docs[d.id] = d.data(); });
    fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(docs, null, 2), "utf8");
    console.log(`${snap.size} records ✓`);
    return snap.size;
  } catch (err) {
    console.log(`⚠️   ข้าม (${err.code || err.message})`);
    return 0;
  }
}

async function main() {
  const today     = todayStr();
  const backupDir = path.join(BACKUP_ROOT, `backup_${today}`);

  log("─────────────────────────────────────────");
  log(`🔥  7J English Center Backup เริ่มต้น`);
  log(`📅  วันที่: ${today}`);
  log(`📁  บันทึกที่: ${backupDir}`);

  // ถ้า backup วันนี้ทำไปแล้วให้ข้าม (ป้องกันรันซ้ำ)
  if (fs.existsSync(backupDir)) {
    log("ℹ️   Backup วันนี้มีอยู่แล้ว — ข้าม");
    process.exit(0);
  }

  fs.mkdirSync(backupDir);

  let total = 0;
  for (const col of COLLECTIONS) {
    total += await backupCollection(col, backupDir);
  }

  // meta
  const meta = {
    backupDate  : new Date().toISOString(),
    collections : COLLECTIONS,
    totalDocs   : total,
    projectId   : serviceAccount.project_id,
  };
  fs.writeFileSync(path.join(backupDir, "_meta.json"), JSON.stringify(meta, null, 2));

  log(`✅  สำเร็จ! รวม ${total} records → ${backupDir}`);

  // ลบ backup เก่าเกิน 30 วัน
  cleanOldBackups();

  log("─────────────────────────────────────────");
  process.exit(0);
}

main().catch(err => {
  log(`❌  ERROR: ${err.message}`);
  process.exit(1);
});

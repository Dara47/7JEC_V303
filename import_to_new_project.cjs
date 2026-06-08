/**
 * 7J English Center — Import Backup to New Firebase Project
 * ใช้สำหรับสร้างระบบสำรอง (Staging) จากไฟล์ backup
 *
 * รัน: node import_to_new_project.cjs <backup_folder>
 * ตัวอย่าง: node import_to_new_project.cjs C:\7JBackups\backup_2026-05-30
 *
 * ต้องการ: serviceAccountKey_NEW.json (Service Account ของ project ใหม่)
 */

const admin = require("firebase-admin");
const fs    = require("fs");
const path  = require("path");
const readline = require("readline");

// ── config ──────────────────────────────────────────────────────────────────
// วางไฟล์ Service Account ของ project ใหม่ที่นี่
const NEW_SERVICE_ACCOUNT = path.join(__dirname, "serviceAccountKey_NEW.json");

// collections ที่จะ import (เรียงตามลำดับ dependency)
const COLLECTIONS = [
  "settings",
  "teachers",
  "students",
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
];

// จำนวน documents ต่อ batch (Firestore จำกัด 500)
const BATCH_SIZE = 400;
// ────────────────────────────────────────────────────────────────────────────

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(r => rl.question(q, a => { rl.close(); r(a); }));
}

async function importCollection(db, name, filePath) {
  if (!fs.existsSync(filePath)) {
    console.log(`  ⚠️   ไม่พบไฟล์ ${name}.json — ข้าม`);
    return 0;
  }

  const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const docIds = Object.keys(data);

  if (docIds.length === 0) {
    console.log(`  ℹ️   ${name}: ว่าง — ข้าม`);
    return 0;
  }

  process.stdout.write(`  📦  ${name} (${docIds.length} docs) ... `);

  let imported = 0;
  // แบ่งเป็น batch
  for (let i = 0; i < docIds.length; i += BATCH_SIZE) {
    const batch = db.batch();
    const chunk = docIds.slice(i, i + BATCH_SIZE);
    chunk.forEach(docId => {
      const ref = db.collection(name).doc(docId);
      batch.set(ref, data[docId]);
    });
    await batch.commit();
    imported += chunk.length;
  }

  console.log(`✓ ${imported} docs`);
  return imported;
}

async function main() {
  const backupFolder = process.argv[2];
  if (!backupFolder) {
    console.error("❌  ระบุโฟลเดอร์ backup: node import_to_new_project.cjs <backup_folder>");
    console.error("   ตัวอย่าง: node import_to_new_project.cjs C:\\7JBackups\\backup_2026-05-30");
    process.exit(1);
  }

  if (!fs.existsSync(backupFolder)) {
    console.error("❌  ไม่พบโฟลเดอร์:", backupFolder);
    process.exit(1);
  }

  if (!fs.existsSync(NEW_SERVICE_ACCOUNT)) {
    console.error("❌  ไม่พบ serviceAccountKey_NEW.json");
    console.error("   ดาวน์โหลดจาก Firebase Console ของ project ใหม่:");
    console.error("   Project Settings → Service Accounts → Generate new private key");
    console.error("   เปลี่ยนชื่อเป็น: serviceAccountKey_NEW.json");
    console.error("   วางไว้ที่: " + NEW_SERVICE_ACCOUNT);
    process.exit(1);
  }

  const serviceAccount = require(NEW_SERVICE_ACCOUNT);
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  const db = admin.firestore();

  // อ่าน meta
  const metaPath = path.join(backupFolder, "_meta.json");
  let meta = {};
  if (fs.existsSync(metaPath)) {
    meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  }

  console.log("\n🔥  7J English Center — Import to New Firebase Project");
  console.log(`📁  Backup: ${backupFolder}`);
  console.log(`🆕  Project: ${serviceAccount.project_id}`);
  if (meta.backupDate) console.log(`📅  Backup date: ${meta.backupDate}`);
  if (meta.totalDocuments) console.log(`📊  Total docs in backup: ${meta.totalDocuments}`);
  console.log();

  // ตรวจว่า project ใหม่ยังว่างอยู่ไหม
  const testSnap = await db.collection("students").limit(1).get();
  if (!testSnap.empty) {
    console.log("⚠️   Project นี้มีข้อมูลอยู่แล้ว!");
    const answer = await ask("ต้องการ import ทับข้อมูลเดิมหรือไม่? (yes/no): ");
    if (answer.trim().toLowerCase() !== "yes") {
      console.log("ยกเลิก\n"); process.exit(0);
    }
  }

  console.log("กำลัง import...\n");
  let total = 0;
  for (const col of COLLECTIONS) {
    const filePath = path.join(backupFolder, `${col}.json`);
    total += await importCollection(db, col, filePath);
  }

  console.log(`\n✅  Import เสร็จ! รวม ${total} documents`);
  console.log(`🆕  Project: ${serviceAccount.project_id}`);
  console.log(`\n📋  ขั้นตอนถัดไป:`);
  console.log(`   1. Export Auth users จาก project เก่า:`);
  console.log(`      firebase auth:export users.json --project <old-project-id>`);
  console.log(`   2. Import Auth users เข้า project ใหม่:`);
  console.log(`      firebase auth:import users.json --project ${serviceAccount.project_id}`);
  console.log(`   3. สร้างไฟล์ .env.staging ด้วย credentials ของ project ใหม่`);
  console.log(`   4. รัน: VITE_FIREBASE_PROJECT_ID=${serviceAccount.project_id} npm run dev\n`);

  process.exit(0);
}

main().catch(err => {
  console.error("❌  ERROR:", err.message);
  process.exit(1);
});

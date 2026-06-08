/**
 * 7J English Center — Cleanup Old One-Time Schedule Entries
 * ลบ scheduleEntries ชนิด one_time ที่มี specificDate ก่อน CUTOFF_DATE
 *
 * รัน: node cleanup_old_entries.cjs
 * ต้องการ: serviceAccountKey.json
 */

const admin = require("firebase-admin");
const fs    = require("fs");
const path  = require("path");
const readline = require("readline");

const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const CUTOFF_DATE = "2026-05-01"; // ลบ one_time entries ที่ก่อนวันนี้

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error("❌  ไม่พบ serviceAccountKey.json"); process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(SERVICE_ACCOUNT_PATH)) });
const db = admin.firestore();

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(q, a => { rl.close(); resolve(a); }));
}

async function main() {
  console.log("\n🧹  7J Cleanup Old One-Time Schedule Entries");
  console.log(`📅  ลบ one_time entries ที่มี specificDate < ${CUTOFF_DATE}`);
  console.log("──────────────────────────────────────────\n");

  console.log("📥  ดึงข้อมูลนักเรียน...");
  const snap = await db.collection("students").get();
  const students = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  console.log(`   พบ ${students.length} คน\n`);

  const fixes = [];

  for (const student of students) {
    const entries = student.scheduleEntries || [];
    if (entries.length === 0) continue;

    // แยก: entries ที่ต้องลบ vs ที่เก็บไว้
    const toRemove = entries.filter(e =>
      e.type === "one_time" && e.specificDate && e.specificDate < CUTOFF_DATE
    );
    if (toRemove.length === 0) continue;

    const remaining = entries.filter(e =>
      !(e.type === "one_time" && e.specificDate && e.specificDate < CUTOFF_DATE)
    );

    // อัปเดต legacy fields จาก remaining entries[0] (ถ้ามี)
    const first = remaining[0];
    const newLegacyDay  = first?.day || first?.specificDate || student.scheduleDay || null;
    const newLegacyTime = first?.time || student.scheduleTime || null;
    const newTeacherId  = first?.teacherId || student.teacherId || null;

    fixes.push({
      student,
      toRemove,
      remaining,
      newData: {
        scheduleEntries: remaining,
        scheduleDay:  newLegacyDay,
        scheduleTime: newLegacyTime,
        teacherId:    newTeacherId,
      },
    });
  }

  if (fixes.length === 0) {
    console.log("✅  ไม่พบ one_time entries เก่าที่ต้องลบ\n");
    process.exit(0);
  }

  console.log(`🔍  พบ ${fixes.length} คนที่มี entries เก่าต้องลบ:\n`);
  fixes.forEach((f, i) => {
    const s = f.student;
    console.log(`  ${i + 1}. ${s.displayName || s.studentCode || s.id}`);
    f.toRemove.forEach(e => {
      console.log(`     ❌  ลบ: ${e.specificDate || e.day} ${e.time}`);
    });
    if (f.remaining.length > 0) {
      f.remaining.forEach(e => {
        const d = e.specificDate || e.day || "(weekly)";
        console.log(`     ✅  เก็บ: ${d} ${e.time}`);
      });
    } else {
      console.log(`     ⚠️   ไม่มี entries เหลือ (schedule ว่าง)`);
    }
  });

  // บันทึก report
  const reportPath = path.join(__dirname, `cleanup_report_${new Date().toISOString().slice(0,10)}.json`);
  fs.writeFileSync(reportPath, JSON.stringify({ cutoff: CUTOFF_DATE, fixes, timestamp: new Date().toISOString() }, null, 2));
  console.log(`\n📄  Report: ${reportPath}`);

  const answer = await ask(`\n⚡  ยืนยันลบ entries เก่าจาก ${fixes.length} คน? (yes/no): `);
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("ยกเลิก\n"); process.exit(0);
  }

  console.log("\n🧹  กำลังลบ...");
  let ok = 0, fail = 0;
  for (const f of fixes) {
    try {
      await db.collection("students").doc(f.student.id).update(f.newData);
      console.log(`  ✓  ${f.student.displayName || f.student.studentCode} (ลบ ${f.toRemove.length}, เหลือ ${f.remaining.length})`);
      ok++;
    } catch (err) {
      console.log(`  ✗  ${f.student.displayName || f.student.studentCode} — ${err.message}`);
      fail++;
    }
  }

  console.log(`\n✅  สำเร็จ ${ok} คน, ล้มเหลว ${fail} คน`);
  console.log(`📄  ดู report ที่: ${reportPath}\n`);
  process.exit(0);
}

main().catch(err => { console.error("❌  ERROR:", err.message); process.exit(1); });

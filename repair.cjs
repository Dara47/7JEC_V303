/**
 * 7J English Center — Repair Script
 * แก้ความเสียหายจาก V.2.0.3 bug ที่ล้าง scheduleDay/scheduleTime/teacherId
 *
 * รัน: node repair.cjs
 * ต้องการ: serviceAccountKey.json ในโฟลเดอร์เดียวกัน
 *
 * สิ่งที่ script ทำ:
 *  1. วิเคราะห์นักเรียนทุกคนที่ scheduleDay/scheduleTime/teacherId = null
 *     แต่ยังมี scheduleEntries อยู่ → restore จาก scheduleEntries[0]
 *  2. วิเคราะห์นักเรียนที่ scheduleEntries = [] หรือ null
 *     แต่มี class_completions → restore จาก completion ล่าสุด
 *  3. แสดงรายงานก่อน apply — กด Enter เพื่อยืนยัน
 */

const admin = require("firebase-admin");
const fs    = require("fs");
const path  = require("path");
const readline = require("readline");

const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error("❌  ไม่พบ serviceAccountKey.json");
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(SERVICE_ACCOUNT_PATH)) });
const db = admin.firestore();

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question, ans => { rl.close(); resolve(ans); }));
}

async function main() {
  console.log("\n🔧  7J English Center — Repair Tool");
  console.log("──────────────────────────────────────────\n");

  // ── ดึงข้อมูลทั้งหมด ──────────────────────────────
  console.log("📥  กำลังดึงข้อมูลนักเรียน...");
  const studentsSnap = await db.collection("students").get();
  const students = studentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  console.log(`   พบนักเรียน ${students.length} คน`);

  console.log("📥  กำลังดึง class_completions...");
  const completionsSnap = await db.collection("class_completions").get();
  const completions = completionsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  console.log(`   พบ completion ${completions.length} รายการ\n`);

  // จัดกลุ่ม completion ตาม studentId เรียงล่าสุดก่อน
  const completionsByStudent = new Map();
  completions.forEach(c => {
    if (!completionsByStudent.has(c.studentId)) completionsByStudent.set(c.studentId, []);
    completionsByStudent.get(c.studentId).push(c);
  });
  completionsByStudent.forEach(list =>
    list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.completedAt || "").localeCompare(a.completedAt || ""))
  );

  // ── วิเคราะห์ความเสียหาย ──────────────────────────
  const fixes = [];    // รายการที่แก้ได้
  const manual = [];   // รายการที่ต้องแก้มือ
  const ok = [];       // ปกติ

  for (const student of students) {
    const entries       = student.scheduleEntries || [];
    const hasEntries    = entries.length > 0;
    const legacyOk      = student.scheduleDay && student.scheduleTime;
    const recentComps   = completionsByStudent.get(student.id) || [];
    const latestComp    = recentComps[0];

    if (!hasEntries && !legacyOk) {
      // ไม่มี scheduleEntries และไม่มี legacy fields
      if (latestComp && latestComp.time && latestComp.teacherId) {
        // กู้คืนจาก class_completion ล่าสุด
        fixes.push({
          type: "restore_from_completion",
          student,
          latestComp,
          newData: {
            scheduleDay:  latestComp.day  || null,
            scheduleTime: latestComp.time || null,
            teacherId:    latestComp.teacherId || null,
            scheduleEntries: [{
              id: `repaired-${Date.now()}-${student.id.slice(0,6)}`,
              type: latestComp.day && /^\d{4}-/.test(latestComp.day) ? "one_time" : "weekly",
              day: latestComp.day || undefined,
              specificDate: (latestComp.day && /^\d{4}-/.test(latestComp.day)) ? latestComp.day : undefined,
              time: latestComp.time,
              teacherId: latestComp.teacherId,
            }].map(e => {
              // clean undefined
              const clean = {};
              Object.entries(e).forEach(([k,v]) => { if (v !== undefined) clean[k] = v; });
              return clean;
            }),
          },
        });
      } else {
        manual.push({ student, reason: "ไม่มี scheduleEntries และไม่มี completion → ต้องกำหนดตารางใหม่มือ" });
      }
    } else if (hasEntries && !legacyOk) {
      // มี scheduleEntries แต่ legacy fields ว่าง → restore จาก entries[0]
      const first = entries[0];
      fixes.push({
        type: "restore_legacy_from_entries",
        student,
        newData: {
          scheduleDay:  first.day || first.specificDate || null,
          scheduleTime: first.time || null,
          teacherId:    first.teacherId || null,
        },
      });
    } else {
      ok.push(student);
    }
  }

  // ── แสดงรายงาน ────────────────────────────────────
  console.log("══════════════════════════════════════════");
  console.log(`✅  ปกติ: ${ok.length} คน`);
  console.log(`🔧  แก้ได้อัตโนมัติ: ${fixes.length} คน`);
  console.log(`⚠️   ต้องแก้มือ: ${manual.length} คน`);
  console.log("══════════════════════════════════════════\n");

  if (fixes.length > 0) {
    console.log("📋  รายการที่จะแก้อัตโนมัติ:");
    fixes.forEach((f, i) => {
      const s = f.student;
      const src = f.type === "restore_from_completion" ? "จาก completion ล่าสุด" : "จาก scheduleEntries";
      console.log(`  ${i+1}. ${s.displayName || s.studentCode || s.id}`);
      console.log(`     scheduleDay: "${s.scheduleDay}" → "${f.newData.scheduleDay}"`);
      console.log(`     scheduleTime: "${s.scheduleTime}" → "${f.newData.scheduleTime}"`);
      console.log(`     teacherId: "${s.teacherId}" → "${f.newData.teacherId}"`);
      console.log(`     (${src})`);
    });
    console.log();
  }

  if (manual.length > 0) {
    console.log("⚠️   รายการที่ต้องแก้มือ (ไม่มีข้อมูลเพียงพอ):");
    manual.forEach((m, i) => {
      const s = m.student;
      console.log(`  ${i+1}. ${s.displayName || s.studentCode || s.id} — ${m.reason}`);
    });
    console.log();
  }

  if (fixes.length === 0) {
    console.log("🎉  ไม่พบข้อมูลที่เสียหาย หรือแก้ไขไม่ได้อัตโนมัติ\n");
    process.exit(0);
  }

  // ── บันทึก report ────────────────────────────────
  const reportPath = path.join(__dirname, `repair_report_${new Date().toISOString().slice(0,10)}.json`);
  fs.writeFileSync(reportPath, JSON.stringify({ fixes, manual, timestamp: new Date().toISOString() }, null, 2));
  console.log(`📄  บันทึก report ที่: ${reportPath}\n`);

  // ── ถามก่อน apply ────────────────────────────────
  const answer = await ask(`⚡  ต้องการแก้ไขข้อมูล ${fixes.length} คนเดี๋ยวนี้? (yes/no): `);
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("ยกเลิก — ข้อมูลไม่ถูกเปลี่ยน\n");
    process.exit(0);
  }

  // ── Apply fixes ──────────────────────────────────
  console.log("\n🔧  กำลังแก้ไข...");
  let success = 0, failed = 0;
  for (const f of fixes) {
    try {
      await db.collection("students").doc(f.student.id).update(f.newData);
      console.log(`  ✓  ${f.student.displayName || f.student.studentCode}`);
      success++;
    } catch (err) {
      console.log(`  ✗  ${f.student.displayName || f.student.studentCode} — ${err.message}`);
      failed++;
    }
  }

  console.log(`\n✅  แก้ไขสำเร็จ ${success} คน, ล้มเหลว ${failed} คน`);
  if (manual.length > 0) {
    console.log(`⚠️   ยังเหลือ ${manual.length} คนที่ต้องแก้มือใน ManualSystem`);
  }
  console.log(`📄  ดู report ที่: ${reportPath}\n`);

  process.exit(0);
}

main().catch(err => {
  console.error("❌  ERROR:", err.message);
  process.exit(1);
});

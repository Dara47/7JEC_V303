import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, runTransaction, addDoc, writeBatch, orderBy, limit, deleteDoc, increment } from "firebase/firestore";
import { db } from "./firebase";
import type { Student, Teacher, SystemConfig, LoginLog, AttendanceRecord, ScheduleEntry, ClassCompletion, BalloonMessage, InsertBalloonMessage, AvailableSlot, InsertAvailableSlot, LeaveNotification, InsertLeaveNotification, FinancialParty, InsertFinancialParty, FinancialManualEntry, InsertFinancialManualEntry, Message, InsertMessage, TeacherWeeklySchedule, InsertTeacherWeeklySchedule, TeacherWeeklyHistory, InsertTeacherWeeklyHistory } from "@shared/schema";

interface AdminConfig {
  adminEmails: string[];
  financialAccessCode: string;
}

const FALLBACK_ADMIN_CONFIG: AdminConfig = {
  adminEmails: ["admin@7j.com", "kook@7j.com", "aum26qc@7j.com", "klu29qc@7j.com", "test0621@7j.com"],
  financialAccessCode: "XLC123",
};

let cachedAdminConfig: AdminConfig | null = null;

export async function getAdminConfig(): Promise<AdminConfig> {
  if (cachedAdminConfig) return cachedAdminConfig;

  try {
    const configRef = doc(db, "settings", "admin_config");
    const configDoc = await getDoc(configRef);

    if (configDoc.exists()) {
      const data = configDoc.data();
      const storedEmails: string[] = Array.isArray(data.adminEmails) ? data.adminEmails : [];
      const mergedEmails = Array.from(new Set([...storedEmails, ...FALLBACK_ADMIN_CONFIG.adminEmails]));

      cachedAdminConfig = {
        adminEmails: mergedEmails,
        financialAccessCode: data.financialAccessCode || FALLBACK_ADMIN_CONFIG.financialAccessCode,
      };

      if (mergedEmails.length > storedEmails.length) {
        setDoc(configRef, cachedAdminConfig, { merge: true }).catch(() => {});
      }
    } else {
      await setDoc(configRef, FALLBACK_ADMIN_CONFIG);
      cachedAdminConfig = FALLBACK_ADMIN_CONFIG;
    }

    return cachedAdminConfig;
  } catch {
    return FALLBACK_ADMIN_CONFIG;
  }
}

// Helper to remove undefined values from object (Firestore doesn't accept undefined)
export function removeUndefined<T extends Record<string, unknown>>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const key in obj) {
    if (obj[key] !== undefined) {
      result[key] = obj[key];
    }
  }
  return result as T;
}

export async function generateStudentCode(): Promise<string> {
  const configRef = doc(db, "settings", "system_config");
  
  return await runTransaction(db, async (transaction) => {
    const configDoc = await transaction.get(configRef);
    const existingData = configDoc.exists() ? configDoc.data() : {};
    const counter = existingData.studentIdCounter || 0;
    
    const newCounter = counter + 1;
    const studentCode = `S26${String(newCounter).padStart(4, '0')}`;
    
    transaction.set(configRef, { 
      ...existingData,
      studentIdCounter: newCounter 
    }, { merge: true });
    
    return studentCode;
  });
}

export async function generateTeacherCode(): Promise<string> {
  const configRef = doc(db, "settings", "system_config");
  
  return await runTransaction(db, async (transaction) => {
    const configDoc = await transaction.get(configRef);
    const existingData = configDoc.exists() ? configDoc.data() : {};
    const counter = existingData.teacherIdCounter || 0;
    
    const newCounter = counter + 1;
    const teacherCode = `T26${String(newCounter).padStart(4, '0')}`;
    
    transaction.set(configRef, { 
      ...existingData,
      teacherIdCounter: newCounter 
    }, { merge: true });
    
    return teacherCode;
  });
}

export async function logLoginAttendance(
  userId: string, 
  userName: string, 
  userCode: string | undefined,
  role: "admin" | "student" | "teacher"
): Promise<void> {
  // Use Thailand timezone (UTC+7)
  const now = new Date();
  const thailandOffset = 7 * 60; // Thailand is UTC+7
  const localOffset = now.getTimezoneOffset();
  const thailandTime = new Date(now.getTime() + (thailandOffset + localOffset) * 60 * 1000);
  
  // Format date and time in Thailand timezone
  const year = thailandTime.getFullYear();
  const month = String(thailandTime.getMonth() + 1).padStart(2, '0');
  const day = String(thailandTime.getDate()).padStart(2, '0');
  const hours = String(thailandTime.getHours()).padStart(2, '0');
  const minutes = String(thailandTime.getMinutes()).padStart(2, '0');
  const seconds = String(thailandTime.getSeconds()).padStart(2, '0');
  
  const dateStr = `${year}-${month}-${day}`;
  const timeStr = `${hours}:${minutes}:${seconds}`;
  const timestampStr = `${dateStr}T${timeStr}+07:00`;
  
  const logsRef = collection(db, "login_logs");
  
  // Log every login (no duplicate check - record all logins)
  const logData: Omit<LoginLog, 'id'> = {
    userId,
    userName,
    userCode,
    role,
    timestamp: timestampStr,
    date: dateStr,
  };
  
  await addDoc(logsRef, logData);
}

export async function getSystemConfig(): Promise<SystemConfig | null> {
  const configDoc = await getDoc(doc(db, "settings", "system_config"));
  if (configDoc.exists()) {
    return configDoc.data() as SystemConfig;
  }
  return null;
}

export async function updateSystemConfig(config: Partial<SystemConfig>): Promise<void> {
  const configRef = doc(db, "settings", "system_config");
  await setDoc(configRef, config, { merge: true });
}

export async function getStudentByUid(uid: string): Promise<Student | null> {
  const studentDoc = await getDoc(doc(db, "students", uid));
  if (studentDoc.exists()) {
    return { id: studentDoc.id, ...studentDoc.data() } as Student;
  }
  return null;
}

export async function getStudentByCode(code: string): Promise<Student | null> {
  const studentsRef = collection(db, "students");
  const q = query(studentsRef, where("studentCode", "==", code.toUpperCase()));
  const snapshot = await getDocs(q);
  if (!snapshot.empty) {
    const docSnap = snapshot.docs[0];
    const data = docSnap.data();
    // Normalize missing fields with sensible defaults
    return {
      id: docSnap.id,
      uid: data.uid || docSnap.id,
      studentCode: data.studentCode,
      displayName: data.displayName,
      nickname: data.nickname,
      age: data.age,
      teacherId: data.teacherId,
      totalClasses: data.totalClasses ?? 20,
      completedClasses: data.completedClasses ?? 0,
      scheduleDay: data.scheduleDay,
      scheduleTime: data.scheduleTime,
      scheduleEntries: data.scheduleEntries || [],
      googleMeetLink: data.googleMeetLink,
      course: data.course,
      note: data.note,
      renewalHistory: data.renewalHistory || [],
      status: data.status || "active",
      createdAt: data.createdAt || new Date().toISOString(),
    } as Student;
  }
  return null;
}

export async function getTeacherByCode(code: string): Promise<Teacher | null> {
  const teachersRef = collection(db, "teachers");
  const q = query(teachersRef, where("teacherCode", "==", code.toUpperCase()));
  const snapshot = await getDocs(q);
  if (!snapshot.empty) {
    const docSnap = snapshot.docs[0];
    const data = docSnap.data();
    // Normalize missing fields with sensible defaults
    return {
      id: docSnap.id,
      uid: data.uid || docSnap.id,
      teacherCode: data.teacherCode,
      displayName: data.displayName,
      nickname: data.nickname,
      age: data.age,
      location: data.location,
      googleMeetLink: data.googleMeetLink,
      status: data.status || "active",
      createdAt: data.createdAt || new Date().toISOString(),
    } as Teacher;
  }
  return null;
}

export async function getTeacherByUid(uid: string): Promise<Teacher | null> {
  const teacherDoc = await getDoc(doc(db, "teachers", uid));
  if (teacherDoc.exists()) {
    return { id: teacherDoc.id, ...teacherDoc.data() } as Teacher;
  }
  return null;
}

export async function createStudent(uid: string, displayName: string, nickname?: string, age?: number): Promise<Student> {
  const studentCode = await generateStudentCode();
  
  const studentData: Student = {
    id: uid,
    uid,
    studentCode,
    displayName,
    nickname,
    age,
    totalClasses: 20,
    completedClasses: 0,
    status: "active",
    createdAt: new Date().toISOString(),
  };
  
  await setDoc(doc(db, "students", uid), studentData);
  return studentData;
}

export async function createTeacher(uid: string, displayName: string, nickname?: string, age?: number, location?: string): Promise<Teacher> {
  const teacherCode = await generateTeacherCode();
  
  const teacherData: Teacher = {
    id: uid,
    uid,
    teacherCode,
    displayName,
    nickname,
    age,
    location,
    status: "active",
    createdAt: new Date().toISOString(),
  };
  
  await setDoc(doc(db, "teachers", uid), teacherData);
  return teacherData;
}

export async function getAllStudents(): Promise<Student[]> {
  const studentsRef = collection(db, "students");
  const snapshot = await getDocs(studentsRef);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
}

export async function getAllTeachers(): Promise<Teacher[]> {
  const teachersRef = collection(db, "teachers");
  const snapshot = await getDocs(teachersRef);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Teacher));
}

// Get students assigned to a specific teacher (via teacherId, scheduleEntries, or class_completions)
export async function getStudentsForTeacher(teacherId: string): Promise<Student[]> {
  // Use targeted WHERE queries instead of full collection scan to avoid Firestore security rule issues
  const [directSnap, completionsSnap] = await Promise.all([
    getDocs(query(collection(db, "students"), where("teacherId", "==", teacherId))),
    getDocs(query(collection(db, "class_completions"), where("teacherId", "==", teacherId))),
  ]);

  const results: Student[] = [];
  const seen = new Set<string>();
  const seenCodes = new Set<string>();

  const mapAndAdd = (docSnap: import("firebase/firestore").QueryDocumentSnapshot) => {
    if (seen.has(docSnap.id)) return;
    seen.add(docSnap.id);
    const data = docSnap.data();
    if (data.studentCode) seenCodes.add(data.studentCode as string);
    results.push({
      id: docSnap.id,
      uid: data.uid || docSnap.id,
      studentCode: data.studentCode,
      displayName: data.displayName,
      nickname: data.nickname,
      age: data.age,
      teacherId: data.teacherId,
      totalClasses: data.totalClasses ?? 20,
      completedClasses: data.completedClasses ?? 0,
      scheduleDay: data.scheduleDay,
      scheduleTime: data.scheduleTime,
      scheduleEntries: data.scheduleEntries || [],
      googleMeetLink: data.googleMeetLink,
      course: data.course,
      note: data.note,
      renewalHistory: data.renewalHistory || [],
      status: data.status || "active",
      createdAt: data.createdAt || new Date().toISOString(),
    } as Student);
  };

  // Add directly-assigned students
  directSnap.docs.forEach(mapAndAdd);

  // Collect studentCodes from completions that we haven't fetched yet
  const codesToFetch = new Set<string>();
  completionsSnap.docs.forEach(d => {
    const code = d.data().studentCode as string | undefined;
    if (code && !seenCodes.has(code)) codesToFetch.add(code);
  });

  // Fetch students by studentCode from completions, chunked to respect Firestore "in" limit of 30
  const codeChunks: string[][] = [];
  const codeArr = Array.from(codesToFetch);
  for (let i = 0; i < codeArr.length; i += 30) {
    codeChunks.push(codeArr.slice(i, i + 30));
  }

  await Promise.all(
    codeChunks.map(async chunk => {
      const snap = await getDocs(
        query(collection(db, "students"), where("studentCode", "in", chunk))
      );
      snap.docs.forEach(mapAndAdd);
    })
  );

  return results;
}

export async function updateStudent(uid: string, data: Partial<Student>): Promise<void> {
  await updateDoc(doc(db, "students", uid), data);
}

export async function updateTeacher(uid: string, data: Partial<Teacher>): Promise<void> {
  await updateDoc(doc(db, "teachers", uid), data);
}

export async function updateTeacherNote(teacherId: string, note: string): Promise<void> {
  const teacherRef = doc(db, "teachers", teacherId);
  await updateDoc(teacherRef, { note });
}

export async function deleteStudentWithCascade(studentId: string): Promise<void> {
  await Promise.all([
    deleteDoc(doc(db, "students", studentId)),
    deleteDoc(doc(db, "users", studentId)),
  ]);
}

export async function deleteTeacherWithCascade(teacherId: string): Promise<void> {
  const teacherRef = doc(db, "teachers", teacherId);
  const teacherDoc = await getDoc(teacherRef);

  if (!teacherDoc.exists()) {
    throw new Error("Teacher not found");
  }

  // Find all students referencing this teacher — both primary teacherId and scheduleEntries
  const allStudentsSnapshot = await getDocs(collection(db, "students"));
  const affectedStudents = allStudentsSnapshot.docs.filter(d => {
    const data = d.data();
    if (data.teacherId === teacherId) return true;
    return (data.scheduleEntries || []).some((e: ScheduleEntry) => e.teacherId === teacherId);
  });

  const updatePromises = affectedStudents.map(studentDoc => {
    const studentData = studentDoc.data();
    const updatedEntries = (studentData.scheduleEntries || []).filter(
      (entry: ScheduleEntry) => entry.teacherId !== teacherId
    );
    const isNewPrimary = updatedEntries[0]?.teacherId;
    return updateDoc(doc(db, "students", studentDoc.id), {
      teacherId: isNewPrimary || null,
      scheduleEntries: updatedEntries,
    });
  });

  await Promise.all(updatePromises);
  await deleteDoc(teacherRef);
}

export async function renewStudentCourse(
  studentId: string,
  newTotalClasses: number,
  effectiveDate: string,
  note?: string
): Promise<void> {
  if (!newTotalClasses || newTotalClasses <= 0) {
    throw new Error("New session count must be greater than 0");
  }
  
  const studentRef = doc(db, "students", studentId);

  await runTransaction(db, async (transaction) => {
    const studentDoc = await transaction.get(studentRef);
    if (!studentDoc.exists()) {
      throw new Error("Student not found");
    }

    const studentData = studentDoc.data();
    const previousTotalClasses = studentData.totalClasses || 0;
    const previousCompletedClasses = studentData.completedClasses || 0;

    const renewalRecord = {
      id: crypto.randomUUID(),
      effectiveDate,
      previousTotalClasses,
      previousCompletedClasses,
      newTotalClasses,
      note: note || "",
      createdAt: new Date().toISOString(),
    };

    const existingHistory = studentData.renewalHistory || [];

    transaction.update(studentRef, {
      totalClasses: newTotalClasses,
      completedClasses: 0,
      renewalHistory: [...existingHistory, renewalRecord],
    });
  });
}

export async function deleteRenewalRecord(
  studentId: string,
  recordId: string
): Promise<void> {
  const studentRef = doc(db, "students", studentId);
  const studentDoc = await getDoc(studentRef);
  
  if (!studentDoc.exists()) {
    throw new Error("Student not found");
  }
  
  const studentData = studentDoc.data();
  const existingHistory = studentData.renewalHistory || [];
  const updatedHistory = existingHistory.filter((record: { id: string }) => record.id !== recordId);
  
  await updateDoc(studentRef, {
    renewalHistory: updatedHistory,
  });
}

export async function getLoginLogs(limitCount = 200): Promise<LoginLog[]> {
  const logsRef = collection(db, "login_logs");
  const q = query(logsRef, orderBy("timestamp", "desc"), limit(limitCount));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as LoginLog));
}

export async function deleteLoginLog(logId: string): Promise<void> {
  const { deleteDoc, doc } = await import("firebase/firestore");
  await deleteDoc(doc(db, "login_logs", logId));
}

export async function deleteLoginLogsByDateRange(startDate: string, endDate: string): Promise<number> {
  const logsRef = collection(db, "login_logs");
  const q = query(
    logsRef,
    where("date", ">=", startDate),
    where("date", "<=", endDate)
  );
  const snapshot = await getDocs(q);
  
  if (snapshot.empty) {
    return 0;
  }
  
  // Firestore batch limit is 500 operations - chunk the deletions
  const BATCH_SIZE = 500;
  const docs = snapshot.docs;
  let totalDeleted = 0;
  
  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const chunk = docs.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    chunk.forEach(docSnap => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
    totalDeleted += chunk.length;
  }
  
  return totalDeleted;
}

// Delete a single leave request
export async function deleteLeaveRequest(leaveId: string): Promise<void> {
  await deleteDoc(doc(db, "leave_requests", leaveId));
}

// Delete a single class completion record and sync student's completedClasses
export async function deleteClassCompletion(completionId: string): Promise<void> {
  const completionRef = doc(db, "class_completions", completionId);
  const completionDoc = await getDoc(completionRef);
  const studentId = completionDoc.exists() ? completionDoc.data().studentId : null;

  await deleteDoc(completionRef);

  if (studentId) {
    await updateDoc(doc(db, "students", studentId), {
      completedClasses: increment(-1),
    });
  }
}

// Get current time in Thailand UTC+7
function getThailandNow(): Date {
  const now = new Date();
  return new Date(now.getTime() + (7 * 60 + now.getTimezoneOffset()) * 60000);
}

// Check if current time is within class schedule window (-15 min to +75 min)
export function isWithinClassWindow(scheduleDay: string, scheduleTime: string): boolean {
  const thNow = getThailandNow();
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const thaiDays: Record<string, string> = {
    "จันทร์": "monday", "อังคาร": "tuesday", "พุธ": "wednesday",
    "พฤหัสบดี": "thursday", "ศุกร์": "friday", "เสาร์": "saturday", "อาทิตย์": "sunday"
  };

  const todayName = days[thNow.getDay()];
  const normalizedScheduleDay = (thaiDays[scheduleDay] || scheduleDay).toLowerCase();
  if (todayName !== normalizedScheduleDay) return false;

  const timeParts = scheduleTime.split(":");
  if (timeParts.length < 2) return false;
  const hours = parseInt(timeParts[0], 10);
  const minutes = parseInt(timeParts[1], 10);
  if (isNaN(hours) || isNaN(minutes)) return false;

  // Compare using Thailand time's hours/minutes directly
  const nowMinutes = thNow.getHours() * 60 + thNow.getMinutes();
  const classMinutes = hours * 60 + minutes;
  const diff = nowMinutes - classMinutes;

  return diff >= -15 && diff <= 75;
}

// Check if a specific date entry is within class window
export function isWithinSpecificDateWindow(specificDate: string, scheduleTime: string): boolean {
  const thNow = getThailandNow();
  const [year, month, day] = specificDate.split('-').map(Number);

  // Compare Thailand timezone date components with specificDate
  if (thNow.getFullYear() !== year ||
      thNow.getMonth() + 1 !== month ||
      thNow.getDate() !== day) {
    return false;
  }

  const timeParts = scheduleTime.split(":");
  if (timeParts.length < 2) return false;
  const hours = parseInt(timeParts[0], 10);
  const minutes = parseInt(timeParts[1], 10);
  if (isNaN(hours) || isNaN(minutes)) return false;

  const nowMinutes = thNow.getHours() * 60 + thNow.getMinutes();
  const classMinutes = hours * 60 + minutes;
  const diff = nowMinutes - classMinutes;

  return diff >= -15 && diff <= 75;
}

// Check if any schedule entry is within class window (for multiple schedules)
export function isAnyScheduleWithinWindow(student: Student): { isWithin: boolean; matchingEntry?: ScheduleEntry } {
  // Check scheduleEntries array first
  if (student.scheduleEntries && student.scheduleEntries.length > 0) {
    for (const entry of student.scheduleEntries) {
      // Handle specific date entries
      if (entry.type === "one_time" && entry.specificDate && entry.time) {
        if (isWithinSpecificDateWindow(entry.specificDate, entry.time)) {
          return { isWithin: true, matchingEntry: entry };
        }
      }
      // Handle weekly entries
      else if ((entry.type === "weekly" || !entry.type) && entry.day && entry.time) {
        if (isWithinClassWindow(entry.day, entry.time)) {
          return { isWithin: true, matchingEntry: entry };
        }
      }
    }
  }
  
  // Fallback to legacy scheduleDay/scheduleTime
  if (student.scheduleDay && student.scheduleTime) {
    if (isWithinClassWindow(student.scheduleDay, student.scheduleTime)) {
      return { 
        isWithin: true, 
        matchingEntry: { 
          id: "legacy",
          type: "weekly" as const,
          day: student.scheduleDay, 
          time: student.scheduleTime, 
          teacherId: student.teacherId 
        } 
      };
    }
  }
  
  return { isWithin: false };
}

// Record class attendance when student enters classroom
export async function recordClassAttendance(student: Student): Promise<{ success: boolean; message: string; sessionNumber?: number }> {
  // Check if student has any schedule
  const hasSchedule = (student.scheduleEntries && student.scheduleEntries.length > 0) || 
                      (student.scheduleDay && student.scheduleTime);
  if (!hasSchedule) {
    return { success: false, message: "noScheduleSet" };
  }
  
  // Check if any schedule entry is within class window
  const { isWithin, matchingEntry } = isAnyScheduleWithinWindow(student);
  if (!isWithin) {
    return { success: false, message: "outsideClassWindow" };
  }
  
  // Check if all classes are completed (fast path)
  if (student.completedClasses >= student.totalClasses) {
    return { success: false, message: "allClassesCompleted" };
  }
  
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  
  // Use deterministic doc ID to prevent duplicate attendance records (studentId_date)
  const attendanceDocId = `${student.id}_${dateStr}`;
  const attendanceDocRef = doc(db, "attendance_records", attendanceDocId);
  const studentRef = doc(db, "students", student.id);
  
  let sessionNumber = 0;
  
  try {
    await runTransaction(db, async (transaction) => {
      // Check if attendance already exists for today (deterministic doc)
      const existingAttendance = await transaction.get(attendanceDocRef);
      if (existingAttendance.exists()) {
        const existingData = existingAttendance.data() as AttendanceRecord;
        throw { type: "alreadyRecordedToday", sessionNumber: existingData.sessionNumber };
      }
      
      const studentDoc = await transaction.get(studentRef);
      if (!studentDoc.exists()) {
        throw { type: "studentNotFound" };
      }
      
      const currentData = studentDoc.data() as Student;
      
      // Check inside transaction if all classes completed
      if (currentData.completedClasses >= currentData.totalClasses) {
        throw { type: "allClassesCompleted" };
      }
      
      const newCompletedClasses = currentData.completedClasses + 1;
      sessionNumber = newCompletedClasses;
      
      // Update student's completed classes
      transaction.update(studentRef, { completedClasses: newCompletedClasses });
      
      // Add attendance record atomically with deterministic ID
      const recordData: Omit<AttendanceRecord, 'id'> = {
        studentId: student.id,
        studentCode: currentData.studentCode,
        studentName: currentData.displayName,
        teacherId: currentData.teacherId,
        sessionNumber: newCompletedClasses,
        scheduledDay: currentData.scheduleDay!,
        scheduledTime: currentData.scheduleTime!,
        attendedAt: now.toISOString(),
        date: dateStr,
      };
      
      transaction.set(attendanceDocRef, recordData);
    });
    
    return { success: true, message: "attendanceRecorded", sessionNumber };
  } catch (error: unknown) {
    // Handle typed errors from transaction
    if (error && typeof error === 'object' && 'type' in error) {
      const typedError = error as { type: string; sessionNumber?: number };
      if (typedError.type === "alreadyRecordedToday") {
        return { success: false, message: "alreadyRecordedToday", sessionNumber: typedError.sessionNumber };
      }
      if (typedError.type === "allClassesCompleted") {
        return { success: false, message: "allClassesCompleted" };
      }
    }
    // Re-throw unexpected errors
    throw error;
  }
}

// Get attendance records for a student
export async function getStudentAttendanceRecords(studentId: string): Promise<AttendanceRecord[]> {
  const attendanceRef = collection(db, "attendance_records");
  const q = query(attendanceRef, where("studentId", "==", studentId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(doc => ({ id: doc.id, ...doc.data() } as AttendanceRecord))
    .sort((a, b) => new Date(b.attendedAt).getTime() - new Date(a.attendedAt).getTime());
}

// Batch update schedule entries for multiple students
export interface ScheduleSlotUpdate {
  studentId: string;
  updatedEntries: ScheduleEntry[];
  legacyDay?: string;
  legacyTime?: string;
  legacyTeacherId?: string;
}

export async function batchUpdateScheduleEntries(updates: ScheduleSlotUpdate[]): Promise<void> {
  if (updates.length === 0) return;
  
  const batch = writeBatch(db);
  
  for (const update of updates) {
    const studentRef = doc(db, "students", update.studentId);
    
    // Clean entries to remove undefined values (Firestore doesn't accept undefined)
    const cleanedEntries = update.updatedEntries.map(e => {
      const cleanEntry: Record<string, string> = {
        id: e.id,
        type: e.type || "weekly",
        time: e.time,
      };
      if (e.endTime) {
        cleanEntry.endTime = e.endTime;
      }
      if (e.type === "weekly" && e.day) {
        cleanEntry.day = e.day;
      }
      if (e.type === "one_time" && e.specificDate) {
        cleanEntry.specificDate = e.specificDate;
      }
      if (e.teacherId) {
        cleanEntry.teacherId = e.teacherId;
      }
      return cleanEntry;
    });
    
    const updateData: {
      scheduleEntries: Record<string, string>[];
      scheduleDay?: string | null;
      scheduleTime?: string | null;
      teacherId?: string | null;
    } = {
      scheduleEntries: cleanedEntries,
    };

    // Only update legacy fields when explicitly provided to avoid clearing valid data
    if (update.legacyDay !== undefined) {
      updateData.scheduleDay = update.legacyDay || null;
    }
    if (update.legacyTime !== undefined) {
      updateData.scheduleTime = update.legacyTime || null;
    }
    if (update.legacyTeacherId !== undefined) {
      updateData.teacherId = update.legacyTeacherId || null;
    }

    batch.update(studentRef, updateData);
  }
  
  await batch.commit();
}

// Complete a class session: removes schedule entry and logs completion
export interface CompleteClassParams {
  studentId: string;
  scheduleEntryId: string; // Use "legacy" for students with only scheduleDay/scheduleTime
  day: string;
  time: string;
  teacherId: string;
  teacherCode: string;
  teacherName: string;
  confirmedBy: string;
  confirmedByRole: "admin" | "teacher";
  note?: string;
}

// Helper: Check if a scheduled class time has started (for validating completion)
// STRICT RULE: Only allows completion on the scheduled day itself, after the time has passed.
// This ensures we can only mark a class complete when it has actually occurred.
// Handles both weekly day names (e.g., "Monday") and ISO dates for one_time entries (e.g., "2026-01-09")
function hasClassTimeStarted(scheduledDayOrDate: string, scheduledTime: string): boolean {
  // Get Thailand time
  const now = new Date();
  const thailandOffset = 7 * 60;
  const localOffset = now.getTimezoneOffset();
  const thailandTime = new Date(now.getTime() + (thailandOffset + localOffset) * 60 * 1000);
  
  // Check if scheduledDayOrDate is an ISO date (YYYY-MM-DD format)
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
  const isIsoDate = isoDatePattern.test(scheduledDayOrDate);
  
  let isCorrectDay = false;
  
  if (isIsoDate) {
    // For specific-date (one_time) entries: compare full date
    const year = thailandTime.getFullYear();
    const month = String(thailandTime.getMonth() + 1).padStart(2, '0');
    const day = String(thailandTime.getDate()).padStart(2, '0');
    const todayIso = `${year}-${month}-${day}`;
    
    isCorrectDay = scheduledDayOrDate === todayIso;
  } else {
    // For weekly entries: compare day of week
    const dayMap: Record<string, number> = {
      "Sunday": 0, "Monday": 1, "Tuesday": 2, "Wednesday": 3, "Thursday": 4, "Friday": 5, "Saturday": 6,
      "อาทิตย์": 0, "จันทร์": 1, "อังคาร": 2, "พุธ": 3, "พฤหัสบดี": 4, "ศุกร์": 5, "เสาร์": 6,
    };
    
    const scheduledDayNum = dayMap[scheduledDayOrDate];
    if (scheduledDayNum === undefined) {
      // If day not recognized, allow completion (fail-safe)
      return true;
    }
    
    const currentDayNum = thailandTime.getDay();
    isCorrectDay = currentDayNum === scheduledDayNum;
  }
  
  // STRICT: Only allow completion on the scheduled day itself
  if (!isCorrectDay) {
    return false;
  }
  
  // Today IS the scheduled day - check if the scheduled time has passed
  // Parse scheduled time (format: "HH:MM" or "H:MM")
  const timeParts = scheduledTime.split(":");
  if (timeParts.length < 2) {
    return true; // Fail-safe
  }
  
  const scheduledHour = parseInt(timeParts[0], 10);
  const scheduledMinute = parseInt(timeParts[1], 10);
  
  if (isNaN(scheduledHour) || isNaN(scheduledMinute)) {
    return true; // Fail-safe
  }
  
  const currentHour = thailandTime.getHours();
  const currentMinute = thailandTime.getMinutes();
  
  // Class has started if current time >= scheduled time
  if (currentHour > scheduledHour) {
    return true;
  }
  if (currentHour === scheduledHour && currentMinute >= scheduledMinute) {
    return true;
  }
  
  // Today is the scheduled day but time hasn't arrived yet - BLOCK
  return false;
}

export async function completeClassSession(params: CompleteClassParams): Promise<{ success: boolean; message: string; completion?: ClassCompletion }> {
  // Validate that class time has started before allowing completion
  if (!hasClassTimeStarted(params.day, params.time)) {
    return { success: false, message: "classNotStarted" };
  }
  
  const studentRef = doc(db, "students", params.studentId);
  
  // Use Thailand timezone
  const now = new Date();
  const thailandOffset = 7 * 60;
  const localOffset = now.getTimezoneOffset();
  const thailandTime = new Date(now.getTime() + (thailandOffset + localOffset) * 60 * 1000);
  
  const year = thailandTime.getFullYear();
  const month = String(thailandTime.getMonth() + 1).padStart(2, '0');
  const dayNum = String(thailandTime.getDate()).padStart(2, '0');
  const hours = String(thailandTime.getHours()).padStart(2, '0');
  const minutes = String(thailandTime.getMinutes()).padStart(2, '0');
  const seconds = String(thailandTime.getSeconds()).padStart(2, '0');
  
  const dateStr = `${year}-${month}-${dayNum}`;
  const completedAtStr = `${dateStr}T${hours}:${minutes}:${seconds}+07:00`;
  
  let completionData: ClassCompletion | undefined;
  
  try {
    await runTransaction(db, async (transaction) => {
      const studentDoc = await transaction.get(studentRef);
      if (!studentDoc.exists()) {
        throw { type: "studentNotFound" };
      }
      
      const studentData = studentDoc.data() as Student;
      const entries = studentData.scheduleEntries || [];
      const isLegacy = params.scheduleEntryId === "legacy";

      // Duplicate check for weekly entries (inside transaction via deterministic doc)
      if (!isLegacy) {
        const entry = entries.find(e => e.id === params.scheduleEntryId);
        if (entry && (entry.type === "weekly" || !entry.type)) {
          const dupDocRef = doc(db, "class_completions", `${params.studentId}_${params.scheduleEntryId}_${dateStr}`);
          const dupDoc = await transaction.get(dupDocRef);
          if (dupDoc.exists()) {
            throw { type: "alreadyCompletedToday" };
          }
        }
      }

      // Increment completed classes
      const newCompletedClasses = (studentData.completedClasses || 0) + 1;

      // Prepare update data
      const updateData: Record<string, unknown> = {
        completedClasses: newCompletedClasses,
      };

      if (isLegacy) {
        // Legacy weekly schedule — keep fields unless all classes done
        if (!studentData.scheduleDay || !studentData.scheduleTime) {
          throw { type: "entryNotFound" };
        }
        if (newCompletedClasses >= (studentData.totalClasses || 0)) {
          updateData.scheduleDay = null;
          updateData.scheduleTime = null;
          updateData.teacherId = null;
        }
      } else {
        // Find the schedule entry
        const entryIndex = entries.findIndex(e => e.id === params.scheduleEntryId);
        if (entryIndex === -1) {
          throw { type: "entryNotFound" };
        }

        const completedEntry = entries[entryIndex];
        const isOneTime = completedEntry.type === "one_time";

        if (isOneTime) {
          // One-time entries: remove after completion
          const updatedEntries = entries.filter(e => e.id !== params.scheduleEntryId);
          updateData.scheduleEntries = updatedEntries;
          if (updatedEntries.length > 0) {
            updateData.scheduleDay = updatedEntries[0].day;
            updateData.scheduleTime = updatedEntries[0].time;
            updateData.teacherId = updatedEntries[0].teacherId;
          } else {
            updateData.scheduleDay = null;
            updateData.scheduleTime = null;
            updateData.teacherId = null;
          }
        } else {
          // Weekly entries: keep for next week, only remove if all classes done
          if (newCompletedClasses >= (studentData.totalClasses || 0)) {
            const updatedEntries = entries.filter(e => e.id !== params.scheduleEntryId);
            updateData.scheduleEntries = updatedEntries;
            if (updatedEntries.length > 0) {
              updateData.scheduleDay = updatedEntries[0].day;
              updateData.scheduleTime = updatedEntries[0].time;
              updateData.teacherId = updatedEntries[0].teacherId;
            } else {
              updateData.scheduleDay = null;
              updateData.scheduleTime = null;
              updateData.teacherId = null;
            }
          }
        }
      }
      
      // Update student document
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      transaction.update(studentRef, updateData as any);
      
      // Create completion record — use deterministic ID for weekly entries to prevent duplicates
      const isWeeklyEntry = !isLegacy && (() => {
        const entry = entries.find(e => e.id === params.scheduleEntryId);
        return entry && (entry.type === "weekly" || !entry.type);
      })();
      const completionRef = isWeeklyEntry
        ? doc(db, "class_completions", `${params.studentId}_${params.scheduleEntryId}_${dateStr}`)
        : doc(collection(db, "class_completions"));
      completionData = {
        id: completionRef.id,
        studentId: params.studentId || studentData.id || "",
        studentCode: studentData.studentCode || "",
        studentName: studentData.displayName || "",
        teacherId: params.teacherId || "",
        teacherCode: params.teacherCode || "",
        teacherName: params.teacherName || "",
        scheduleEntryId: params.scheduleEntryId || "",
        day: params.day || "",
        time: params.time || "",
        sessionNumber: newCompletedClasses,
        confirmedBy: params.confirmedBy || "",
        confirmedByRole: params.confirmedByRole || "admin",
        completedAt: completedAtStr,
        date: dateStr,
      };
      
      // Only add note if it exists (avoid undefined)
      if (params.note) {
        completionData.note = params.note;
      }
      
      transaction.set(completionRef, completionData);
    });
    
    return { success: true, message: "classCompleted", completion: completionData };
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'type' in error) {
      const typedError = error as { type: string };
      if (typedError.type === "studentNotFound") {
        return { success: false, message: "studentNotFound" };
      }
      if (typedError.type === "entryNotFound") {
        return { success: false, message: "entryNotFound" };
      }
      if (typedError.type === "alreadyCompletedToday") {
        return { success: false, message: "alreadyCompletedToday" };
      }
    }
    throw error;
  }
}

// Get all class completions (for admin)
export async function getClassCompletions(limitCount?: number): Promise<ClassCompletion[]> {
  const completionsRef = collection(db, "class_completions");
  const q = limitCount 
    ? query(completionsRef, orderBy("completedAt", "desc"), limit(limitCount))
    : query(completionsRef, orderBy("completedAt", "desc"));
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ClassCompletion));
}

// Get class completions by teacher
export async function getClassCompletionsByTeacher(teacherId: string): Promise<ClassCompletion[]> {
  try {
    console.log("[getClassCompletionsByTeacher] Fetching for teacherId:", teacherId);
    const completionsRef = collection(db, "class_completions");
    const q = query(completionsRef, where("teacherId", "==", teacherId), orderBy("completedAt", "desc"));
    
    const snapshot = await getDocs(q);
    console.log("[getClassCompletionsByTeacher] Found", snapshot.docs.length, "completions");
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ClassCompletion));
  } catch (error: unknown) {
    console.error("[getClassCompletionsByTeacher] Error fetching completions:", error);
    // Check if it's a Firestore index error
    if (error instanceof Error && error.message.includes("index")) {
      console.error("[getClassCompletionsByTeacher] Missing Firestore composite index. Please create index in Firebase Console.");
    }
    // Return empty array on error to prevent UI crash
    return [];
  }
}

// Get class completions by date
export async function getClassCompletionsByDate(date: string): Promise<ClassCompletion[]> {
  const completionsRef = collection(db, "class_completions");
  const q = query(completionsRef, where("date", "==", date), orderBy("completedAt", "desc"));
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ClassCompletion));
}

// Get class completions by date range (for teacher performance view)
export async function getClassCompletionsByDateRange(startDate: string, endDate: string): Promise<ClassCompletion[]> {
  const completionsRef = collection(db, "class_completions");
  const q = query(
    completionsRef, 
    where("date", ">=", startDate),
    where("date", "<=", endDate),
    orderBy("date", "desc")
  );
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ClassCompletion));
}

// ==================== BALLOON MESSAGES ====================

// Send a targeted balloon message
export async function sendBalloonMessage(data: InsertBalloonMessage): Promise<BalloonMessage> {
  const now = new Date();
  const thailandOffset = 7 * 60;
  const localOffset = now.getTimezoneOffset();
  const thailandTime = new Date(now.getTime() + (thailandOffset + localOffset) * 60 * 1000);
  
  const sentAt = thailandTime.toISOString();
  
  const messagesRef = collection(db, "balloon_messages");
  const docRef = await addDoc(messagesRef, {
    ...data,
    sentAt,
    isRead: false,
  });
  
  return {
    id: docRef.id,
    ...data,
    sentAt,
    isRead: false,
  };
}

// Get unread balloon messages for a user
export async function getUnreadBalloonMessages(recipientId: string): Promise<BalloonMessage[]> {
  const messagesRef = collection(db, "balloon_messages");
  const q = query(
    messagesRef, 
    where("recipientId", "==", recipientId),
    where("isRead", "==", false),
    orderBy("sentAt", "desc")
  );
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BalloonMessage));
}

// Mark balloon message as read
export async function markBalloonMessageRead(messageId: string): Promise<void> {
  const now = new Date();
  const thailandOffset = 7 * 60;
  const localOffset = now.getTimezoneOffset();
  const thailandTime = new Date(now.getTime() + (thailandOffset + localOffset) * 60 * 1000);
  
  const messageRef = doc(db, "balloon_messages", messageId);
  await updateDoc(messageRef, {
    isRead: true,
    readAt: thailandTime.toISOString(),
  });
}

// Get all balloon messages (admin view with pagination)
export async function getAllBalloonMessages(limitCount: number = 50): Promise<BalloonMessage[]> {
  const messagesRef = collection(db, "balloon_messages");
  const q = query(messagesRef, orderBy("sentAt", "desc"), limit(limitCount));
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BalloonMessage));
}

// Get balloon messages for a specific recipient (history)
export async function getBalloonMessagesForRecipient(recipientId: string): Promise<BalloonMessage[]> {
  const messagesRef = collection(db, "balloon_messages");
  const q = query(
    messagesRef,
    where("recipientId", "==", recipientId),
    orderBy("sentAt", "desc"),
    limit(50)
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BalloonMessage));
}

// ==================== AUTO SCHEDULE EXPIRY ====================

// Helper: Get current Thailand time
function getThailandTime(): Date {
  const now = new Date();
  const thailandOffset = 7 * 60;
  const localOffset = now.getTimezoneOffset();
  return new Date(now.getTime() + (thailandOffset + localOffset) * 60 * 1000);
}

// Helper: Check if a one-time schedule entry has completely passed (endTime or time + 1 hour)
// Checks both date AND time to properly handle same-day entries
export function hasScheduleEntryPassed(specificDate: string, time: string, endTime?: string): boolean {
  if (!specificDate || !time) return false;
  
  // Get Thailand time
  const thailandTime = getThailandTime();
  
  // Parse the specific date (handles both YYYY-MM-DD and YYYY-M-D formats)
  const dateParts = specificDate.split('-').map(Number);
  if (dateParts.length !== 3) return false;
  const [specYear, specMonth, specDay] = dateParts;
  
  // Create date objects for comparison (using date-only, no time component for date comparison)
  const specDate = new Date(specYear, specMonth - 1, specDay);
  const todayDate = new Date(thailandTime.getFullYear(), thailandTime.getMonth(), thailandTime.getDate());
  
  // Compare dates
  const specTime = specDate.getTime();
  const todayTime = todayDate.getTime();
  
  // If the date is strictly in the past (before today), it has passed
  if (specTime < todayTime) {
    return true;
  }
  
  // If the date is in the future, not passed
  if (specTime > todayTime) {
    return false;
  }
  
  // Date is TODAY - check if the class has ended using endTime or startTime + 1 hour
  const checkTime = endTime || time;
  const timeParts = checkTime.split(":");
  if (timeParts.length < 2) return false;
  
  let checkHour = parseInt(timeParts[0], 10);
  let checkMinute = parseInt(timeParts[1], 10);
  
  // If no endTime, add 1 hour buffer to startTime
  if (!endTime) {
    checkHour += 1;
    // If hour goes past 24, it means the class would end tomorrow - not passed today
    if (checkHour >= 24) {
      return false;
    }
  }
  
  const currentHour = thailandTime.getHours();
  const currentMinute = thailandTime.getMinutes();
  
  // Convert to minutes since midnight for easy comparison
  const checkMinutes = checkHour * 60 + checkMinute;
  const currentMinutes = currentHour * 60 + currentMinute;
  
  // Entry has passed if current time >= check time (end time) — triggers exactly at end time
  return currentMinutes >= checkMinutes;
}

// Process expired one-time schedule entries: remove from schedule and create pending completion
export interface ProcessExpiredEntryParams {
  studentId: string;
  studentCode: string;
  studentName: string;
  scheduleEntryId: string;
  specificDate: string;
  time: string;
  teacherId: string;
  teacherCode: string;
  teacherName: string;
}

export async function processExpiredScheduleEntry(params: ProcessExpiredEntryParams): Promise<{ success: boolean; message: string }> {
  const studentRef = doc(db, "students", params.studentId);
  
  const thailandTime = getThailandTime();
  const year = thailandTime.getFullYear();
  const month = String(thailandTime.getMonth() + 1).padStart(2, '0');
  const dayNum = String(thailandTime.getDate()).padStart(2, '0');
  const hours = String(thailandTime.getHours()).padStart(2, '0');
  const minutes = String(thailandTime.getMinutes()).padStart(2, '0');
  const seconds = String(thailandTime.getSeconds()).padStart(2, '0');
  
  const completedAtStr = `${year}-${month}-${dayNum}T${hours}:${minutes}:${seconds}+07:00`;
  
  try {
    await runTransaction(db, async (transaction) => {
      const studentDoc = await transaction.get(studentRef);
      if (!studentDoc.exists()) {
        throw { type: "studentNotFound" };
      }
      
      const studentData = studentDoc.data() as Student;
      const entries = studentData.scheduleEntries || [];
      
      // Find and remove the expired entry
      const entryIndex = entries.findIndex((e: ScheduleEntry) => e.id === params.scheduleEntryId);
      if (entryIndex === -1) {
        throw { type: "entryNotFound" };
      }
      
      const updatedEntries = entries.filter((e: ScheduleEntry) => e.id !== params.scheduleEntryId);
      
      // Increment completed classes
      const newCompletedClasses = (studentData.completedClasses || 0) + 1;
      
      // Update student
      transaction.update(studentRef, {
        scheduleEntries: updatedEntries,
        completedClasses: newCompletedClasses,
      });
      
      // Create completion record — deterministic ID prevents duplicates on concurrent calls
      const completionDocId = `${params.studentId}_${params.scheduleEntryId}_${params.specificDate}`;
      const completionRef = doc(db, "class_completions", completionDocId);
      const existingCompletion = await transaction.get(completionRef);
      if (existingCompletion.exists()) {
        throw { type: "alreadyCompletedToday" };
      }
      const completionData: ClassCompletion = {
        id: completionDocId,
        studentId: params.studentId,
        studentCode: params.studentCode,
        studentName: params.studentName,
        teacherId: params.teacherId,
        teacherCode: params.teacherCode,
        teacherName: params.teacherName,
        scheduleEntryId: params.scheduleEntryId,
        day: params.specificDate,
        time: params.time,
        sessionNumber: newCompletedClasses,
        confirmedBy: "system",
        confirmedByRole: "admin",
        note: "Auto-completed: Class time passed",
        completedAt: completedAtStr,
        date: params.specificDate,
      };
      transaction.set(completionRef, completionData);
    });
    
    return { success: true, message: "entryProcessed" };
  } catch (error: unknown) {
    if (error && typeof error === "object" && "type" in error) {
      const e = error as { type: string };
      if (e.type === "alreadyCompletedToday" || e.type === "entryNotFound") {
        return { success: false, message: e.type };
      }
    }
    console.error("Error processing expired entry:", error);
    return { success: false, message: "processingFailed" };
  }
}

// Check if a weekly entry's day+time has passed today (Thailand time)
function hasWeeklyEntryPassedToday(day: string, time: string, endTime?: string): boolean {
  const thaiTime = getThailandTime();
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const thaiDays: Record<string, string> = {
    "จันทร์": "monday", "อังคาร": "tuesday", "พุธ": "wednesday",
    "พฤหัสบดี": "thursday", "ศุกร์": "friday", "เสาร์": "saturday", "อาทิตย์": "sunday",
  };
  const todayName = days[thaiTime.getDay()];
  const normalizedDay = (thaiDays[day] || day).toLowerCase();
  if (todayName !== normalizedDay) return false;

  const checkTime = endTime || time;
  const timeParts = checkTime.split(":");
  if (timeParts.length < 2) return false;
  let checkHour = parseInt(timeParts[0], 10);
  let checkMinute = parseInt(timeParts[1], 10);
  if (!endTime) {
    checkHour += 1;
    if (checkHour >= 24) return false;
  }
  const currentMinutes = thaiTime.getHours() * 60 + thaiTime.getMinutes();
  // Triggers exactly at end time (>=), not one minute late
  return currentMinutes >= checkHour * 60 + checkMinute;
}

// Prevent duplicate: check if completion already exists for student+entry+date
async function hasCompletionTodayForEntry(studentId: string, scheduleEntryId: string, date: string): Promise<boolean> {
  const snap = await getDocs(query(
    collection(db, "class_completions"),
    where("studentId", "==", studentId),
    where("scheduleEntryId", "==", scheduleEntryId),
    where("date", "==", date)
  ));
  return !snap.empty;
}

// Process expired weekly entry: increment completedClasses and record — does NOT remove entry
async function processExpiredWeeklyEntry(params: ProcessExpiredEntryParams & { date: string; dayName: string }): Promise<{ success: boolean; message: string }> {
  const studentRef = doc(db, "students", params.studentId);
  const thaiTime = getThailandTime();
  const pad = (n: number) => String(n).padStart(2, '0');
  const completedAtStr = `${thaiTime.getFullYear()}-${pad(thaiTime.getMonth() + 1)}-${pad(thaiTime.getDate())}T${pad(thaiTime.getHours())}:${pad(thaiTime.getMinutes())}:${pad(thaiTime.getSeconds())}+07:00`;

  try {
    await runTransaction(db, async (transaction) => {
      const studentDoc = await transaction.get(studentRef);
      if (!studentDoc.exists()) throw { type: "studentNotFound" };

      const studentData = studentDoc.data() as Student;
      const newCompletedClasses = (studentData.completedClasses || 0) + 1;
      const totalClasses = studentData.totalClasses || 0;

      // Remove entry if all classes completed, otherwise keep for next week
      const updateData: Record<string, unknown> = { completedClasses: newCompletedClasses };
      if (totalClasses > 0 && newCompletedClasses >= totalClasses) {
        const updatedEntries = (studentData.scheduleEntries || []).filter(
          (e: ScheduleEntry) => e.id !== params.scheduleEntryId
        );
        updateData.scheduleEntries = updatedEntries;
      }

      transaction.update(studentRef, updateData);

      const completionRef = doc(collection(db, "class_completions"));
      const completionData: ClassCompletion = {
        id: completionRef.id,
        studentId: params.studentId,
        studentCode: params.studentCode,
        studentName: params.studentName,
        teacherId: params.teacherId,
        teacherCode: params.teacherCode,
        teacherName: params.teacherName,
        scheduleEntryId: params.scheduleEntryId,
        day: params.dayName,
        time: params.time,
        sessionNumber: newCompletedClasses,
        confirmedBy: "system",
        confirmedByRole: "admin",
        note: "Auto-completed: Weekly class time passed",
        completedAt: completedAtStr,
        date: params.date,
      };
      transaction.set(completionRef, completionData);
    });
    return { success: true, message: "entryProcessed" };
  } catch (error) {
    console.error("Error processing weekly entry:", error);
    return { success: false, message: "processingFailed" };
  }
}

// Check and process all expired entries for a student (both one_time and weekly)
export async function processExpiredEntriesForStudent(
  student: Student,
  getTeacher: (teacherId: string) => Teacher | undefined
): Promise<string[]> {
  const processedEntryIds: string[] = [];
  if (!student.scheduleEntries) return processedEntryIds;

  const thaiTime = getThailandTime();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayStr = `${thaiTime.getFullYear()}-${pad(thaiTime.getMonth() + 1)}-${pad(thaiTime.getDate())}`;

  for (const entry of student.scheduleEntries) {
    const teacher = entry.teacherId ? getTeacher(entry.teacherId) : undefined;
    if (!teacher) continue;

    if (entry.type === "one_time" && entry.specificDate) {
      if (!hasScheduleEntryPassed(entry.specificDate, entry.time, entry.endTime)) continue;
      const result = await processExpiredScheduleEntry({
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.displayName,
        scheduleEntryId: entry.id,
        specificDate: entry.specificDate,
        time: entry.time,
        teacherId: teacher.id,
        teacherCode: teacher.teacherCode,
        teacherName: teacher.displayName,
      });
      if (result.success) processedEntryIds.push(entry.id);

    } else if ((entry.type === "weekly" || !entry.type) && entry.day) {
      if (!hasWeeklyEntryPassedToday(entry.day, entry.time, entry.endTime)) continue;
      // Prevent duplicate completion on the same date
      const alreadyDone = await hasCompletionTodayForEntry(student.id, entry.id, todayStr);
      if (alreadyDone) continue;
      const result = await processExpiredWeeklyEntry({
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.displayName,
        scheduleEntryId: entry.id,
        specificDate: todayStr,
        time: entry.time,
        teacherId: teacher.id,
        teacherCode: teacher.teacherCode,
        teacherName: teacher.displayName,
        date: todayStr,
        dayName: entry.day,
      });
      if (result.success) processedEntryIds.push(entry.id);
    }
  }

  return processedEntryIds;
}

// ============================================
// Teacher Available Slots CRUD
// ============================================

// Get available slots for a teacher
export async function getTeacherAvailableSlots(teacherId: string): Promise<AvailableSlot[]> {
  const teacherDoc = await getDoc(doc(db, "teachers", teacherId));
  if (!teacherDoc.exists()) return [];
  
  const data = teacherDoc.data();
  return (data.availableSlots || []) as AvailableSlot[];
}

// Add available slot to a teacher
export async function addTeacherAvailableSlot(
  teacherId: string,
  slot: InsertAvailableSlot
): Promise<AvailableSlot> {
  const teacherRef = doc(db, "teachers", teacherId);
  const teacherDoc = await getDoc(teacherRef);
  
  if (!teacherDoc.exists()) {
    throw new Error("Teacher not found");
  }
  
  const existingSlots = (teacherDoc.data().availableSlots || []) as AvailableSlot[];
  
  // Remove undefined values to avoid Firestore error
  const cleanSlot = removeUndefined({
    id: crypto.randomUUID(),
    type: slot.type,
    day: slot.day,
    specificDate: slot.specificDate,
    startTime: slot.startTime,
    endTime: slot.endTime,
    note: slot.note,
    createdAt: new Date().toISOString(),
  }) as AvailableSlot;
  
  await updateDoc(teacherRef, {
    availableSlots: [...existingSlots, cleanSlot],
  });
  
  return cleanSlot;
}

// Update available slot for a teacher
export async function updateTeacherAvailableSlot(
  teacherId: string,
  slotId: string,
  updates: Partial<InsertAvailableSlot>
): Promise<void> {
  const teacherRef = doc(db, "teachers", teacherId);
  const teacherDoc = await getDoc(teacherRef);
  
  if (!teacherDoc.exists()) {
    throw new Error("Teacher not found");
  }
  
  const existingSlots = (teacherDoc.data().availableSlots || []) as AvailableSlot[];
  const updatedSlots = existingSlots.map(slot => {
    if (slot.id === slotId) {
      // Build updated slot, removing undefined values and clearing fields when switching types
      const updatedSlot: Record<string, unknown> = {
        id: slot.id,
        type: updates.type ?? slot.type,
        startTime: updates.startTime ?? slot.startTime,
        endTime: updates.endTime ?? slot.endTime,
        createdAt: slot.createdAt,
      };
      
      // Only include day for weekly type
      if (updatedSlot.type === "weekly") {
        updatedSlot.day = updates.day ?? slot.day;
      }
      
      // Only include specificDate for specific_date type
      if (updatedSlot.type === "specific_date") {
        updatedSlot.specificDate = updates.specificDate ?? slot.specificDate;
      }
      
      // Include note if provided
      if (updates.note !== undefined) {
        if (updates.note) {
          updatedSlot.note = updates.note;
        }
      } else if (slot.note) {
        updatedSlot.note = slot.note;
      }
      
      return removeUndefined(updatedSlot) as AvailableSlot;
    }
    return slot;
  });
  
  await updateDoc(teacherRef, {
    availableSlots: updatedSlots,
  });
}

// Delete available slot from a teacher
export async function deleteTeacherAvailableSlot(
  teacherId: string,
  slotId: string
): Promise<void> {
  const teacherRef = doc(db, "teachers", teacherId);
  const teacherDoc = await getDoc(teacherRef);
  
  if (!teacherDoc.exists()) {
    throw new Error("Teacher not found");
  }
  
  const existingSlots = (teacherDoc.data().availableSlots || []) as AvailableSlot[];
  const filteredSlots = existingSlots.filter(slot => slot.id !== slotId);
  
  await updateDoc(teacherRef, {
    availableSlots: filteredSlots,
  });
}

// Get all teachers with their available slots
export async function getAllTeachersWithAvailability(): Promise<Array<{teacher: Teacher, availableSlots: AvailableSlot[]}>> {
  const teachersRef = collection(db, "teachers");
  const snapshot = await getDocs(teachersRef);
  
  return snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      teacher: { id: doc.id, ...data } as Teacher,
      availableSlots: (data.availableSlots || []) as AvailableSlot[],
    };
  });
}

// ============================================
// Leave Notification CRUD
// ============================================

// Create a leave notification
export async function createLeaveNotification(
  notification: InsertLeaveNotification
): Promise<string> {
  const notificationsRef = collection(db, "leave_notifications");
  const now = new Date().toISOString();
  
  const notificationData = removeUndefined({
    ...notification,
    isRead: false,
    createdAt: now,
  });
  
  const docRef = await addDoc(notificationsRef, notificationData);
  return docRef.id;
}

// Create multiple leave notifications (batch)
export async function createLeaveNotificationsBatch(
  notifications: InsertLeaveNotification[]
): Promise<void> {
  if (notifications.length === 0) return;
  
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  const notificationsRef = collection(db, "leave_notifications");
  
  for (const notification of notifications) {
    const docRef = doc(notificationsRef);
    const notificationData = removeUndefined({
      ...notification,
      isRead: false,
      createdAt: now,
    });
    batch.set(docRef, notificationData);
  }
  
  await batch.commit();
}

// Get leave notifications for a user
export async function getLeaveNotificationsForUser(
  userId: string,
  onlyUnread: boolean = false
): Promise<LeaveNotification[]> {
  const notificationsRef = collection(db, "leave_notifications");
  let q;
  
  if (onlyUnread) {
    q = query(
      notificationsRef,
      where("recipientId", "==", userId),
      where("isRead", "==", false),
      orderBy("createdAt", "desc")
    );
  } else {
    q = query(
      notificationsRef,
      where("recipientId", "==", userId),
      orderBy("createdAt", "desc"),
      limit(20)
    );
  }
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  })) as LeaveNotification[];
}

// Mark a notification as read
export async function markLeaveNotificationAsRead(notificationId: string): Promise<void> {
  const notificationRef = doc(db, "leave_notifications", notificationId);
  await updateDoc(notificationRef, {
    isRead: true,
    readAt: new Date().toISOString(),
  });
}

// Mark all notifications as read for a user
export async function markAllLeaveNotificationsAsRead(userId: string): Promise<void> {
  const notificationsRef = collection(db, "leave_notifications");
  const q = query(
    notificationsRef,
    where("recipientId", "==", userId),
    where("isRead", "==", false)
  );
  
  const snapshot = await getDocs(q);
  if (snapshot.empty) return;
  
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  
  snapshot.docs.forEach(docSnap => {
    batch.update(docSnap.ref, {
      isRead: true,
      readAt: now,
    });
  });
  
  await batch.commit();
}

// Get unread notification count for a user
export async function getUnreadLeaveNotificationCount(userId: string): Promise<number> {
  const notificationsRef = collection(db, "leave_notifications");
  const q = query(
    notificationsRef,
    where("recipientId", "==", userId),
    where("isRead", "==", false)
  );
  
  const snapshot = await getDocs(q);
  return snapshot.size;
}

// Delete a notification
export async function deleteLeaveNotification(notificationId: string): Promise<void> {
  const notificationRef = doc(db, "leave_notifications", notificationId);
  await deleteDoc(notificationRef);
}

// Helper: Find students affected by a teacher's leave on a specific date
export async function findStudentsAffectedByTeacherLeave(
  teacherId: string,
  leaveDate: string
): Promise<Student[]> {
  const students = await getAllStudents();
  const affectedStudents: Student[] = [];
  
  // Parse the leave date to get day of week
  const [year, month, day] = leaveDate.split('-').map(Number);
  const leaveDateObj = new Date(year, month - 1, day);
  const dayOfWeek = leaveDateObj.getDay(); // 0 = Sunday
  
  // Map JS day index to Thai/English day names
  const dayNames: Record<number, string[]> = {
    0: ["Sunday", "อาทิตย์"],
    1: ["Monday", "จันทร์"],
    2: ["Tuesday", "อังคาร"],
    3: ["Wednesday", "พุธ"],
    4: ["Thursday", "พฤหัสบดี"],
    5: ["Friday", "ศุกร์"],
    6: ["Saturday", "เสาร์"],
  };
  
  for (const student of students) {
    if (!student.scheduleEntries || student.scheduleEntries.length === 0) continue;
    
    for (const entry of student.scheduleEntries) {
      // Check if this entry is for the teacher
      if (entry.teacherId !== teacherId) continue;
      
      // Check if the entry matches the leave date
      if (entry.type === "one_time" && entry.specificDate === leaveDate) {
        // One-time class on the exact leave date
        affectedStudents.push(student);
        break;
      } else if (entry.type === "weekly" && entry.day) {
        // Weekly class - check if the day matches
        const matchingDays = dayNames[dayOfWeek] || [];
        if (matchingDays.includes(entry.day)) {
          affectedStudents.push(student);
          break;
        }
      }
    }
  }
  
  return affectedStudents;
}

// Helper: Find teacher assigned to a student
export async function findTeacherForStudent(studentId: string): Promise<Teacher | null> {
  const student = await getStudentByUid(studentId);
  if (!student || !student.teacherId) return null;
  
  return await getTeacherByUid(student.teacherId);
}

// ============== Financial Party CRUD ==============

export async function getAllFinancialParties(): Promise<FinancialParty[]> {
  const partiesRef = collection(db, "financial_parties");
  const snapshot = await getDocs(partiesRef);
  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  } as FinancialParty));
}

export async function getFinancialPartiesByRole(role: "admin" | "teacher"): Promise<FinancialParty[]> {
  const partiesRef = collection(db, "financial_parties");
  const q = query(partiesRef, where("role", "==", role));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  } as FinancialParty));
}

export async function getFinancialPartyById(id: string): Promise<FinancialParty | null> {
  const docSnap = await getDoc(doc(db, "financial_parties", id));
  if (docSnap.exists()) {
    return { id: docSnap.id, ...docSnap.data() } as FinancialParty;
  }
  return null;
}

export async function createFinancialParty(data: InsertFinancialParty): Promise<string> {
  const now = new Date().toISOString();
  const partiesRef = collection(db, "financial_parties");
  const docRef = await addDoc(partiesRef, removeUndefined({
    ...data,
    createdAt: now,
    updatedAt: now,
  }));
  return docRef.id;
}

export async function updateFinancialParty(id: string, data: Partial<InsertFinancialParty>): Promise<void> {
  const now = new Date().toISOString();
  const partyRef = doc(db, "financial_parties", id);
  await updateDoc(partyRef, removeUndefined({
    ...data,
    updatedAt: now,
  }));
}

export async function deleteFinancialParty(id: string): Promise<void> {
  await deleteDoc(doc(db, "financial_parties", id));
}

// ============== Financial Manual Entry CRUD ==============

export async function getFinancialManualEntriesByParty(partyId: string): Promise<FinancialManualEntry[]> {
  const entriesRef = collection(db, "financial_manual_entries");
  const q = query(entriesRef, where("partyId", "==", partyId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  } as FinancialManualEntry));
}

export async function getAllFinancialManualEntries(): Promise<FinancialManualEntry[]> {
  const entriesRef = collection(db, "financial_manual_entries");
  const snapshot = await getDocs(entriesRef);
  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  } as FinancialManualEntry));
}

export async function createFinancialManualEntry(data: InsertFinancialManualEntry): Promise<string> {
  const now = new Date().toISOString();
  const entriesRef = collection(db, "financial_manual_entries");
  const docRef = await addDoc(entriesRef, removeUndefined({
    ...data,
    createdAt: now,
    updatedAt: now,
  }));
  return docRef.id;
}

export async function updateFinancialManualEntry(id: string, data: Partial<InsertFinancialManualEntry>): Promise<void> {
  const now = new Date().toISOString();
  const entryRef = doc(db, "financial_manual_entries", id);
  await updateDoc(entryRef, removeUndefined({
    ...data,
    updatedAt: now,
  }));
}

export async function deleteFinancialManualEntry(id: string): Promise<void> {
  await deleteDoc(doc(db, "financial_manual_entries", id));
}

// ============== Contact Messages CRUD ==============

export async function sendMessageToAdmin(data: InsertMessage): Promise<string> {
  const now = new Date().toISOString();
  const messagesRef = collection(db, "contact_messages");
  const docRef = await addDoc(messagesRef, removeUndefined({
    ...data,
    isRead: false,
    createdAt: now,
  }));
  return docRef.id;
}

export async function getMessagesForAdmin(): Promise<Message[]> {
  const messagesRef = collection(db, "contact_messages");
  const q = query(messagesRef, orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  } as Message));
}

export async function getMessagesBySender(senderId: string, fallbackDocId?: string): Promise<Message[]> {
  // Query by both uid and legacy docId using two separate queries, then merge
  const messagesRef = collection(db, "contact_messages");
  
  // Query by primary senderId (uid)
  const q1 = query(messagesRef, where("senderId", "==", senderId));
  const snapshot1 = await getDocs(q1);
  const messages1 = snapshot1.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  } as Message));
  
  // Query by fallback docId if different from senderId
  let messages2: Message[] = [];
  if (fallbackDocId && fallbackDocId !== senderId) {
    const q2 = query(messagesRef, where("senderId", "==", fallbackDocId));
    const snapshot2 = await getDocs(q2);
    messages2 = snapshot2.docs.map(docSnap => ({
      id: docSnap.id,
      ...docSnap.data()
    } as Message));
  }
  
  // Merge and deduplicate
  const allMessages = [...messages1, ...messages2];
  const uniqueMessages = Array.from(new Map(allMessages.map(m => [m.id, m])).values());
  
  return uniqueMessages.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function markMessageAsRead(id: string): Promise<void> {
  const msgRef = doc(db, "contact_messages", id);
  await updateDoc(msgRef, { isRead: true });
}

export async function getUnreadMessageCount(): Promise<number> {
  const messagesRef = collection(db, "contact_messages");
  const q = query(messagesRef, where("isRead", "==", false));
  const snapshot = await getDocs(q);
  return snapshot.size;
}

export async function deleteContactMessage(id: string): Promise<void> {
  await deleteDoc(doc(db, "contact_messages", id));
}

// ============== Admin Outbound Messages ==============

export interface AdminOutboundMessage {
  id: string;
  recipientId: string;
  recipientName: string;
  recipientRole: "student" | "teacher";
  recipientCode?: string;
  subject?: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface InsertAdminOutboundMessage {
  recipientId: string;
  recipientName: string;
  recipientRole: "student" | "teacher";
  recipientCode?: string;
  subject?: string;
  message: string;
}

export async function sendAdminMessageToUser(data: InsertAdminOutboundMessage): Promise<string> {
  const now = new Date().toISOString();
  const messagesRef = collection(db, "admin_outbound_messages");
  const docRef = await addDoc(messagesRef, removeUndefined({
    ...data,
    isRead: false,
    createdAt: now,
  }));
  return docRef.id;
}

function convertTimestampToISO(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return value as string;
}

export async function getAdminMessagesForUser(userId: string, fallbackDocId?: string): Promise<AdminOutboundMessage[]> {
  // Query by both uid and legacy docId using two separate queries, then merge
  const messagesRef = collection(db, "admin_outbound_messages");
  
  // Query by primary recipientId (uid)
  const q1 = query(messagesRef, where("recipientId", "==", userId));
  const snapshot1 = await getDocs(q1);
  const messages1 = snapshot1.docs.map(docSnap => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      ...data,
      createdAt: convertTimestampToISO(data.createdAt),
    } as AdminOutboundMessage;
  });
  
  // Query by fallback docId if different from userId
  let messages2: AdminOutboundMessage[] = [];
  if (fallbackDocId && fallbackDocId !== userId) {
    const q2 = query(messagesRef, where("recipientId", "==", fallbackDocId));
    const snapshot2 = await getDocs(q2);
    messages2 = snapshot2.docs.map(docSnap => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        createdAt: convertTimestampToISO(data.createdAt),
      } as AdminOutboundMessage;
    });
  }
  
  // Merge and deduplicate
  const allMessages = [...messages1, ...messages2];
  const uniqueMessages = Array.from(new Map(allMessages.map(m => [m.id, m])).values());
  
  return uniqueMessages.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function markAdminMessageAsRead(id: string): Promise<void> {
  const msgRef = doc(db, "admin_outbound_messages", id);
  await updateDoc(msgRef, { isRead: true });
}

export async function getAllAdminSentMessages(): Promise<AdminOutboundMessage[]> {
  const messagesRef = collection(db, "admin_outbound_messages");
  const q = query(messagesRef, orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      ...data,
      createdAt: convertTimestampToISO(data.createdAt),
    } as AdminOutboundMessage;
  });
}

export async function deleteAdminSentMessage(id: string): Promise<void> {
  await deleteDoc(doc(db, "admin_outbound_messages", id));
}

// ============== Financial Reports (In-app Spreadsheet) ==============

export interface FinancialReportRow {
  id: string;
  teacherName: string;
  level?: string;
  ratePerClass: number;
  period1Classes: number;
  period1Amount: number;
  period2Classes: number;
  period2Amount: number;
  period3Classes: number;
  period3Amount: number;
  totalAmount: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InsertFinancialReportRow {
  teacherName: string;
  level?: string;
  ratePerClass: number;
  period1Classes?: number;
  period1Amount?: number;
  period2Classes?: number;
  period2Amount?: number;
  period3Classes?: number;
  period3Amount?: number;
  totalAmount?: number;
  note?: string;
}

export async function getAllFinancialReportRows(): Promise<FinancialReportRow[]> {
  const reportsRef = collection(db, "financial_reports");
  const q = query(reportsRef, orderBy("createdAt", "asc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      ...data,
      level: data.level || "Basic"
    } as FinancialReportRow;
  });
}

export async function createFinancialReportRow(data: InsertFinancialReportRow): Promise<string> {
  const now = new Date().toISOString();
  const reportsRef = collection(db, "financial_reports");
  const docRef = await addDoc(reportsRef, removeUndefined({
    teacherName: data.teacherName,
    level: data.level || "Basic",
    ratePerClass: data.ratePerClass || 0,
    period1Classes: data.period1Classes || 0,
    period1Amount: data.period1Amount || 0,
    period2Classes: data.period2Classes || 0,
    period2Amount: data.period2Amount || 0,
    period3Classes: data.period3Classes || 0,
    period3Amount: data.period3Amount || 0,
    totalAmount: data.totalAmount || 0,
    note: data.note,
    createdAt: now,
    updatedAt: now,
  }));
  return docRef.id;
}

export async function updateFinancialReportRow(id: string, data: Partial<InsertFinancialReportRow>): Promise<void> {
  const now = new Date().toISOString();
  const rowRef = doc(db, "financial_reports", id);
  const updateData = { 
    ...data, 
    updatedAt: now,
    level: data.level || "Basic"
  };
  await updateDoc(rowRef, removeUndefined(updateData));
}

export async function deleteFinancialReportRow(id: string): Promise<void> {
  await deleteDoc(doc(db, "financial_reports", id));
}

export async function deleteAllFinancialReportRows(): Promise<void> {
  const reportsRef = collection(db, "financial_reports");
  const snapshot = await getDocs(reportsRef);
  const batch = writeBatch(db);
  snapshot.docs.forEach(docSnap => {
    batch.delete(docSnap.ref);
  });
  await batch.commit();
}

// Teacher Weekly Schedule CRUD functions
export async function getTeacherWeeklySchedule(teacherId: string): Promise<TeacherWeeklySchedule | null> {
  const schedulesRef = collection(db, "teacher_weekly_schedules");
  const q = query(schedulesRef, where("teacherId", "==", teacherId));
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const docSnap = snapshot.docs[0];
  return { id: docSnap.id, ...docSnap.data() } as TeacherWeeklySchedule;
}

export async function getAllTeacherWeeklySchedules(): Promise<TeacherWeeklySchedule[]> {
  const schedulesRef = collection(db, "teacher_weekly_schedules");
  const snapshot = await getDocs(schedulesRef);
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as TeacherWeeklySchedule));
}

export async function createTeacherWeeklySchedule(data: InsertTeacherWeeklySchedule): Promise<string> {
  const now = new Date().toISOString();
  const schedulesRef = collection(db, "teacher_weekly_schedules");
  const docRef = await addDoc(schedulesRef, {
    ...data,
    createdAt: now,
    updatedAt: now,
  });
  return docRef.id;
}

export async function updateTeacherWeeklySchedule(id: string, data: Partial<InsertTeacherWeeklySchedule>): Promise<void> {
  const now = new Date().toISOString();
  const scheduleRef = doc(db, "teacher_weekly_schedules", id);
  await updateDoc(scheduleRef, removeUndefined({ ...data, updatedAt: now }));
}

export async function deleteTeacherWeeklySchedule(id: string): Promise<void> {
  await deleteDoc(doc(db, "teacher_weekly_schedules", id));
}

// Upsert: create or update teacher weekly schedule
export async function upsertTeacherWeeklySchedule(teacherId: string, data: InsertTeacherWeeklySchedule): Promise<string> {
  const existing = await getTeacherWeeklySchedule(teacherId);
  if (existing) {
    await updateTeacherWeeklySchedule(existing.id, data);
    return existing.id;
  } else {
    return await createTeacherWeeklySchedule(data);
  }
}

// Teacher Weekly History CRUD functions
export async function getTeacherWeeklyHistory(teacherId: string): Promise<TeacherWeeklyHistory[]> {
  const historyRef = collection(db, "teacher_weekly_history");
  const q = query(historyRef, where("teacherId", "==", teacherId), orderBy("archivedAt", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as TeacherWeeklyHistory));
}

export async function getAllTeacherWeeklyHistory(): Promise<TeacherWeeklyHistory[]> {
  const historyRef = collection(db, "teacher_weekly_history");
  const q = query(historyRef, orderBy("archivedAt", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as TeacherWeeklyHistory));
}

export async function createTeacherWeeklyHistory(data: InsertTeacherWeeklyHistory): Promise<string> {
  const now = new Date().toISOString();
  const historyRef = collection(db, "teacher_weekly_history");
  const docRef = await addDoc(historyRef, {
    ...data,
    archivedAt: now,
  });
  return docRef.id;
}

export async function deleteTeacherWeeklyHistory(id: string): Promise<void> {
  await deleteDoc(doc(db, "teacher_weekly_history", id));
}

// Archive a week: save current schedule to history and optionally reset for new week
export async function archiveTeacherWeek(
  teacherId: string, 
  classesCompleted: number,
  newWeekStartDate?: string,
  newWeekEndDate?: string
): Promise<{ historyId: string; newScheduleId?: string }> {
  const schedule = await getTeacherWeeklySchedule(teacherId);
  if (!schedule) {
    throw new Error("No active schedule found for teacher");
  }

  // Create history record
  const historyData: InsertTeacherWeeklyHistory = {
    teacherId: schedule.teacherId,
    teacherCode: schedule.teacherCode,
    teacherName: schedule.teacherName,
    weekStartDate: schedule.weekStartDate,
    weekEndDate: schedule.weekEndDate,
    teachingDays: schedule.teachingDays,
    classesScheduled: schedule.teachingDays.length,
    classesCompleted: classesCompleted,
    note: schedule.note,
  };

  const historyId = await createTeacherWeeklyHistory(historyData);

  // Delete old schedule
  await deleteTeacherWeeklySchedule(schedule.id);

  // Optionally create new week schedule with preserved day-of-week pattern
  let newScheduleId: string | undefined;
  if (newWeekStartDate && newWeekEndDate) {
    // Calculate new teaching days based on previous week's day-of-week pattern
    let newTeachingDays: string[] = [];
    
    if (schedule.teachingDays.length > 0) {
      // Get day-of-week indices from old teaching days
      const dayOfWeekPattern = schedule.teachingDays.map(dateStr => {
        const d = new Date(dateStr);
        return d.getDay(); // 0=Sunday, 1=Monday, etc.
      });
      
      // Generate corresponding dates in the new week
      const newStart = new Date(newWeekStartDate);
      const newEnd = new Date(newWeekEndDate);
      let current = new Date(newStart);
      
      while (current <= newEnd) {
        const currentDayOfWeek = current.getDay();
        if (dayOfWeekPattern.includes(currentDayOfWeek)) {
          const year = current.getFullYear();
          const month = String(current.getMonth() + 1).padStart(2, '0');
          const day = String(current.getDate()).padStart(2, '0');
          newTeachingDays.push(`${year}-${month}-${day}`);
        }
        current.setDate(current.getDate() + 1);
      }
    }
    
    const newScheduleData: InsertTeacherWeeklySchedule = {
      teacherId: schedule.teacherId,
      teacherCode: schedule.teacherCode,
      teacherName: schedule.teacherName,
      weekStartDate: newWeekStartDate,
      weekEndDate: newWeekEndDate,
      teachingDays: newTeachingDays,
      note: "",
    };
    newScheduleId = await createTeacherWeeklySchedule(newScheduleData);
  }

  return { historyId, newScheduleId };
}

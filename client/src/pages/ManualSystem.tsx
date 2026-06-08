import { useState, useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { 
  Users, FileText, Download, BarChart3,
  ClipboardCheck, UserCog, BookOpen, Plus, Minus,
  Edit2, Save, X, Search, Filter, Trash2, RefreshCw, History, StickyNote,
  Calendar, CalendarCheck, Archive, Clock, Pencil, AlertTriangle, ExternalLink
} from "lucide-react";
import { collection, getDocs, getDoc, doc, updateDoc, addDoc, query, where, orderBy, deleteDoc, runTransaction, increment } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO, isWithinInterval } from "date-fns";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { deleteLoginLog, renewStudentCourse, deleteRenewalRecord, updateTeacherNote, deleteTeacherWithCascade, getAllTeacherWeeklySchedules, upsertTeacherWeeklySchedule, archiveTeacherWeek, getTeacherWeeklyHistory, createLeaveNotificationsBatch, findStudentsAffectedByTeacherLeave } from "@/lib/firestore";
import type { TeacherWeeklySchedule, TeacherWeeklyHistory } from "@shared/schema";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import type { Student, Teacher, LeaveRequest, LoginLog, ClassCompletion, InsertLeaveNotification } from "@shared/schema";

export default function ManualSystem() {
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [classCompletions, setClassCompletions] = useState<ClassCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [completionDateFilter, setCompletionDateFilter] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("tab") || "sessions";
  });
  const [filterTeacher, setFilterTeacher] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [leaveSearchTerm, setLeaveSearchTerm] = useState<string>("");
  const [studentCompletionSearch, setStudentCompletionSearch] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("student") || "";
  });

  // ค้นหาความสัมพันธ์ครู-นักเรียน
  const [relationSearch, setRelationSearch] = useState("");

  // รายงานการสอน state
  const [teacherReportSearch, setTeacherReportSearch] = useState("");
  const [teacherReportDateFrom, setTeacherReportDateFrom] = useState("");
  const [teacherReportDateTo, setTeacherReportDateTo] = useState("");

  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [sessionAdjustment, setSessionAdjustment] = useState<{ student: Student; type: "add" | "deduct" } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState(1);
  const [adjustReason, setAdjustReason] = useState("");
  const [savingTotalClasses, setSavingTotalClasses] = useState<string | null>(null);

  const [manualCheckinDialog, setManualCheckinDialog] = useState(false);
  const [checkinType, setCheckinType] = useState<"student" | "teacher">("student");
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [checkinDate, setCheckinDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [checkinTime, setCheckinTime] = useState(format(new Date(), "HH:mm"));
  
  const [deleteCheckinDialogOpen, setDeleteCheckinDialogOpen] = useState(false);
  const [deletingCheckinId, setDeletingCheckinId] = useState<string>("");
  const [deletingCheckin, setDeletingCheckin] = useState(false);

  const [renewalDialog, setRenewalDialog] = useState<Student | null>(null);
  const [renewalDate, setRenewalDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [renewalSessions, setRenewalSessions] = useState(20);
  const [renewalNote, setRenewalNote] = useState("");
  const [savingRenewal, setSavingRenewal] = useState(false);
  
  const [historyDialog, setHistoryDialog] = useState<Student | null>(null);
  const [deleteHistoryConfirm, setDeleteHistoryConfirm] = useState<{ studentId: string; recordId: string } | null>(null);
  const [deletingHistory, setDeletingHistory] = useState(false);

  const [editingTeacherNote, setEditingTeacherNote] = useState<{ teacherId: string; note: string } | null>(null);
  const [savingTeacherNote, setSavingTeacherNote] = useState(false);
  const [deleteTeacherConfirm, setDeleteTeacherConfirm] = useState<Teacher | null>(null);
  const [deletingTeacher, setDeletingTeacher] = useState(false);

  const [studentNoteDialog, setStudentNoteDialog] = useState<{ student: Student; note: string } | null>(null);
  const [savingStudentNote, setSavingStudentNote] = useState(false);

  // Leave date editing states
  const [editingLeaveDate, setEditingLeaveDate] = useState<{
    completionId: string;
    studentId: string;
    studentName: string;
    studentCode: string;
    sessionNumber: number;
    currentLeaveDate: string;
  } | null>(null);
  const [newLeaveDate, setNewLeaveDate] = useState("");
  const [savingLeaveDate, setSavingLeaveDate] = useState(false);

  // Session number editing states
  const [editingSessionNumber, setEditingSessionNumber] = useState<{
    completionId: string;
    studentName: string;
    studentCode: string;
    currentSessionNumber: number;
  } | null>(null);
  const [newSessionNumber, setNewSessionNumber] = useState(1);
  const [savingSessionNumber, setSavingSessionNumber] = useState(false);

  // Delete completion states
  const [deletingCompletion, setDeletingCompletion] = useState<{
    completionId: string;
    studentId: string;
    studentName: string;
    studentCode: string;
    sessionNumber: number;
    completedDate: string;
  } | null>(null);
  const [deletingCompletionLoading, setDeletingCompletionLoading] = useState(false);

  // Bulk delete states
  const [selectedCompletions, setSelectedCompletions] = useState<Set<string>>(new Set());
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);
  const [syncingCompletedClasses, setSyncingCompletedClasses] = useState(false);

  // Weekly schedule states
  const [teacherWeeklySchedules, setTeacherWeeklySchedules] = useState<TeacherWeeklySchedule[]>([]);
  const [weeklyScheduleDialog, setWeeklyScheduleDialog] = useState<{
    teacherId: string;
    teacherCode: string;
    teacherName: string;
  } | null>(null);
  const [weeklyScheduleData, setWeeklyScheduleData] = useState<{
    weekStartDate: string;
    weekEndDate: string;
    teachingDays: string[];
    note: string;
  }>({ weekStartDate: "", weekEndDate: "", teachingDays: [], note: "" });
  const [savingWeeklySchedule, setSavingWeeklySchedule] = useState(false);
  const [weeklyHistoryDialog, setWeeklyHistoryDialog] = useState<{
    teacherId: string;
    teacherName: string;
    history: TeacherWeeklyHistory[];
  } | null>(null);
  const [archiveWeekDialog, setArchiveWeekDialog] = useState<{
    teacherId: string;
    teacherName: string;
    schedule: TeacherWeeklySchedule;
  } | null>(null);
  const [archivingWeek, setArchivingWeek] = useState(false);

  useEffect(() => {
    fetchAllData();
  }, []);

  async function fetchAllData() {
    setLoading(true);
    try {
      const [studentsSnap, teachersSnap, leavesSnap, logsSnap, completionsSnap, weeklySchedules] = await Promise.all([
        getDocs(collection(db, "students")),
        getDocs(collection(db, "teachers")),
        getDocs(collection(db, "leave_requests")),
        getDocs(collection(db, "login_logs")),
        getDocs(collection(db, "class_completions")),
        getAllTeacherWeeklySchedules()
      ]);

      setStudents(studentsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Student)));
      setTeachers(teachersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Teacher)));
      setLeaveRequests(leavesSnap.docs.map(d => ({ id: d.id, ...d.data() } as LeaveRequest)));
      setLoginLogs(logsSnap.docs.map(d => ({ id: d.id, ...d.data() } as LoginLog))
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
      setClassCompletions(completionsSnap.docs.map(d => ({ id: d.id, ...d.data() } as ClassCompletion))
        .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()));
      setTeacherWeeklySchedules(weeklySchedules);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  const getTeacherName = (teacherId?: string) => {
    if (!teacherId) return "-";
    const teacher = teachers.find(t => t.id === teacherId);
    return teacher?.displayName || "-";
  };

  const getStudentsByTeacher = (teacherId: string) => {
    return students.filter(s => s.teacherId === teacherId);
  };

  const filteredStudents = students.filter(s => {
    const name = s.displayName || "";
    const code = s.studentCode || "";
    const matchesSearch = name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      code.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTeacher = filterTeacher === "all" || s.teacherId === filterTeacher;
    return matchesSearch && matchesTeacher;
  });

  const filteredLeaveRequests = leaveRequests.filter(lr => {
    const matchesStatus = filterStatus === "all" || lr.status === filterStatus;
    const matchesDate = !dateFilter || lr.date === dateFilter;
    const searchLower = leaveSearchTerm.toLowerCase();
    const matchesSearch = !leaveSearchTerm || 
      lr.requesterName?.toLowerCase().includes(searchLower) ||
      lr.reason?.toLowerCase().includes(searchLower) ||
      lr.date?.includes(leaveSearchTerm);
    return matchesStatus && matchesDate && matchesSearch;
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const filteredLoginLogs = loginLogs.filter(log => {
    const matchesDate = !dateFilter || log.date === dateFilter;
    return matchesDate;
  });

  // Filter class completions - require search term to avoid rendering all records at once
  const filteredStudentCompletions = useMemo(() => {
    if (!studentCompletionSearch.trim()) return [] as Array<ClassCompletion & { displaySeq: number }>;
    const searchLower = studentCompletionSearch.toLowerCase();

    const filtered = classCompletions.filter(completion =>
      completion.studentName?.toLowerCase().includes(searchLower) ||
      completion.studentCode?.toLowerCase().includes(searchLower) ||
      completion.teacherName?.toLowerCase().includes(searchLower) ||
      completion.date?.includes(studentCompletionSearch)
    );

    // Group by studentId, sort each student's records by date asc → assign 1,2,3... per student
    const byStudent = new Map<string, ClassCompletion[]>();
    filtered.forEach(c => {
      if (!byStudent.has(c.studentId)) byStudent.set(c.studentId, []);
      byStudent.get(c.studentId)!.push(c);
    });
    byStudent.forEach(records =>
      records.sort((a, b) =>
        (a.date ?? "").localeCompare(b.date ?? "") ||
        (a.time ?? "").localeCompare(b.time ?? "")
      )
    );

    // Build result with displaySeq number per student, then sort DESC (newest first) for display
    return filtered
      .map(c => ({
        ...c,
        displaySeq: byStudent.get(c.studentId)!.findIndex(r => r.id === c.id) + 1,
      }))
      .sort((a, b) =>
        (b.date ?? "").localeCompare(a.date ?? "") ||
        (a.time ?? "").localeCompare(b.time ?? "")
      )
      .slice(0, 300);
  }, [classCompletions, studentCompletionSearch]);

  // รายงานการสอน: filter completions by teacher search + date range, group by teacher
  const teacherReportData = useMemo(() => {
    if (!teacherReportSearch.trim() && !teacherReportDateFrom && !teacherReportDateTo) return [];
    const searchLower = teacherReportSearch.toLowerCase().trim();

    return classCompletions
      .filter(c => {
        const matchTeacher = !searchLower ||
          c.teacherName?.toLowerCase().includes(searchLower) ||
          c.teacherCode?.toLowerCase().includes(searchLower);
        const matchFrom = !teacherReportDateFrom || c.date >= teacherReportDateFrom;
        const matchTo = !teacherReportDateTo || c.date <= teacherReportDateTo;
        return matchTeacher && matchFrom && matchTo;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  }, [classCompletions, teacherReportSearch, teacherReportDateFrom, teacherReportDateTo]);

  // Group teacherReportData by teacherId
  const teacherReportGrouped = useMemo(() => {
    const map = new Map<string, { teacherName: string; teacherCode: string; sessions: typeof teacherReportData }>();
    teacherReportData.forEach(c => {
      if (!map.has(c.teacherId)) {
        map.set(c.teacherId, { teacherName: c.teacherName, teacherCode: c.teacherCode, sessions: [] });
      }
      map.get(c.teacherId)!.sessions.push(c);
    });
    return Array.from(map.values()).sort((a, b) => (a.teacherName ?? "").localeCompare(b.teacherName ?? "", "th"));
  }, [teacherReportData]);

  // Date labels for Teacher Class Count headers (week starts Sunday, ends Saturday)
  const dateLabels = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 0 }); // Sunday
    const weekEnd = endOfWeek(now, { weekStartsOn: 0 }); // Saturday
    
    const thaiMonths = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    const thaiMonthsFull = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
    const engMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const engMonthsFull = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    
    const day = now.getDate();
    const month = now.getMonth();
    const year = now.getFullYear();
    const weekStartDay = weekStart.getDate();
    const weekEndDay = weekEnd.getDate();
    const weekStartMonth = weekStart.getMonth();
    const weekEndMonth = weekEnd.getMonth();
    const weekStartYear = weekStart.getFullYear();
    const weekEndYear = weekEnd.getFullYear();
    
    if (language === "th") {
      const todayLabel = `${day} ${thaiMonths[month]} ${year}`;
      let weekLabel: string;
      // Format: "วันอาทิตย์ที่ 11-17 มกราคม 2026"
      if (weekStartYear === weekEndYear && weekStartMonth === weekEndMonth) {
        weekLabel = `วันอาทิตย์ที่ ${weekStartDay}-${weekEndDay} ${thaiMonthsFull[weekStartMonth]} ${weekStartYear}`;
      } else if (weekStartYear === weekEndYear) {
        weekLabel = `วันอาทิตย์ที่ ${weekStartDay} ${thaiMonthsFull[weekStartMonth]} - ${weekEndDay} ${thaiMonthsFull[weekEndMonth]} ${weekEndYear}`;
      } else {
        weekLabel = `วันอาทิตย์ที่ ${weekStartDay} ${thaiMonthsFull[weekStartMonth]} ${weekStartYear} - ${weekEndDay} ${thaiMonthsFull[weekEndMonth]} ${weekEndYear}`;
      }
      const monthLabel = `${thaiMonthsFull[month]} ${year}`;
      return { todayLabel, weekLabel, monthLabel };
    } else {
      const todayLabel = `${day} ${engMonths[month]} ${year}`;
      let weekLabel: string;
      if (weekStartYear === weekEndYear && weekStartMonth === weekEndMonth) {
        weekLabel = `Sun ${weekStartDay}-${weekEndDay} ${engMonths[weekStartMonth]} ${weekStartYear}`;
      } else if (weekStartYear === weekEndYear) {
        weekLabel = `Sun ${weekStartDay} ${engMonths[weekStartMonth]} - ${weekEndDay} ${engMonths[weekEndMonth]} ${weekEndYear}`;
      } else {
        weekLabel = `Sun ${weekStartDay} ${engMonths[weekStartMonth]} ${weekStartYear} - ${weekEndDay} ${engMonths[weekEndMonth]} ${weekEndYear}`;
      }
      const monthLabel = `${engMonthsFull[month]} ${year}`;
      return { todayLabel, weekLabel, monthLabel };
    }
  }, [language]);

  // Teacher class count aggregation
  const teacherClassCounts = useMemo(() => {
    const now = new Date();
    const todayStr = format(now, "yyyy-MM-dd");
    const weekStart = startOfWeek(now, { weekStartsOn: 0 }); // Sunday
    const weekEnd = endOfWeek(now, { weekStartsOn: 0 }); // Saturday
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    const counts: Record<string, { 
      teacherId: string;
      teacherName: string;
      teacherCode: string;
      today: number; 
      thisWeek: number; 
      thisMonth: number; 
      total: number;
      note: string;
    }> = {};

    // Initialize counts for all teachers
    teachers.forEach(teacher => {
      counts[teacher.id] = {
        teacherId: teacher.id,
        teacherName: teacher.displayName,
        teacherCode: teacher.teacherCode,
        today: 0,
        thisWeek: 0,
        thisMonth: 0,
        total: 0,
        note: teacher.note || ""
      };
    });

    // Helper to extract date string from various formats
    const extractDateStr = (completion: ClassCompletion): string | null => {
      // Priority: date field, then completedAt
      if (completion.date && typeof completion.date === "string") {
        return completion.date;
      }
      
      if (completion.completedAt) {
        // Handle Firestore Timestamp object
        if (typeof completion.completedAt === "object" && "toDate" in completion.completedAt) {
          return format((completion.completedAt as any).toDate(), "yyyy-MM-dd");
        }
        // Handle ISO string
        if (typeof completion.completedAt === "string") {
          return completion.completedAt.split("T")[0];
        }
      }
      
      return null;
    };

    // Aggregate class completions
    classCompletions.forEach(completion => {
      const teacherId = completion.teacherId;
      if (!teacherId || !counts[teacherId]) return;

      counts[teacherId].total++;

      // Check date
      const completionDateStr = extractDateStr(completion);
      if (!completionDateStr) return;

      try {
        const cDate = parseISO(completionDateStr);
        
        // Today
        if (completionDateStr === todayStr) {
          counts[teacherId].today++;
        }
        
        // This week
        if (isWithinInterval(cDate, { start: weekStart, end: weekEnd })) {
          counts[teacherId].thisWeek++;
        }
        
        // This month
        if (isWithinInterval(cDate, { start: monthStart, end: monthEnd })) {
          counts[teacherId].thisMonth++;
        }
      } catch (e) {
        // Skip invalid dates
      }
    });

    return Object.values(counts).sort((a, b) => b.total - a.total);
  }, [teachers, classCompletions]);

  async function handleSessionAdjustment() {
    if (!sessionAdjustment) return;

    const { student, type } = sessionAdjustment;
    const studentRef = doc(db, "students", student.id);

    try {
      let previousValue = 0;
      let newCompleted = 0;

      await runTransaction(db, async (transaction) => {
        const studentDoc = await transaction.get(studentRef);
        if (!studentDoc.exists()) throw new Error("Student not found");
        const currentData = studentDoc.data();
        previousValue = currentData.completedClasses || 0;
        newCompleted = type === "add"
          ? previousValue + adjustAmount
          : Math.max(previousValue - adjustAmount, 0);
        transaction.update(studentRef, { completedClasses: newCompleted });
      });

      await addDoc(collection(db, "session_adjustments"), {
        studentId: student.id,
        studentName: student.displayName,
        type,
        amount: adjustAmount,
        previousValue,
        newValue: newCompleted,
        reason: adjustReason,
        timestamp: new Date().toISOString(),
        adjustedBy: "admin"
      });

      toast({ title: t.savedSuccessfully });
      setSessionAdjustment(null);
      setAdjustAmount(1);
      setAdjustReason("");
      fetchAllData();
    } catch (error) {
      console.error("Error adjusting session:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  }

  async function handleSaveLeaveDate() {
    if (!editingLeaveDate) return;
    
    setSavingLeaveDate(true);
    try {
      await updateDoc(doc(db, "class_completions", editingLeaveDate.completionId), {
        leaveDate: newLeaveDate || null
      });
      
      toast({ 
        title: language === "th" ? "บันทึกสำเร็จ" : "Saved successfully" 
      });
      setEditingLeaveDate(null);
      setNewLeaveDate("");
      fetchAllData();
    } catch (error) {
      console.error("Error saving leave date:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSavingLeaveDate(false);
    }
  }

  async function handleSaveSessionNumber() {
    if (!editingSessionNumber || newSessionNumber < 1) return;
    
    setSavingSessionNumber(true);
    try {
      await updateDoc(doc(db, "class_completions", editingSessionNumber.completionId), {
        sessionNumber: newSessionNumber
      });
      
      toast({ 
        title: language === "th" ? "บันทึกสำเร็จ" : "Saved successfully" 
      });
      setEditingSessionNumber(null);
      setNewSessionNumber(1);
      fetchAllData();
    } catch (error) {
      console.error("Error saving session number:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSavingSessionNumber(false);
    }
  }

  async function handleDeleteCompletion() {
    if (!deletingCompletion) return;

    setDeletingCompletionLoading(true);
    try {
      await Promise.all([
        deleteDoc(doc(db, "class_completions", deletingCompletion.completionId)),
        updateDoc(doc(db, "students", deletingCompletion.studentId), {
          completedClasses: increment(-1),
        }),
      ]);

      toast({
        title: language === "th" ? "ลบสำเร็จ" : "Deleted successfully"
      });
      setDeletingCompletion(null);
      fetchAllData();
    } catch (error) {
      console.error("Error deleting completion:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeletingCompletionLoading(false);
    }
  }

  async function handleBulkDeleteCompletions() {
    if (selectedCompletions.size === 0) return;
    setBulkDeleteLoading(true);
    try {
      // Count deletions per student to decrement completedClasses correctly
      const deleteCountByStudent = new Map<string, number>();
      for (const id of selectedCompletions) {
        const record = classCompletions.find(c => c.id === id);
        if (record?.studentId) {
          deleteCountByStudent.set(record.studentId, (deleteCountByStudent.get(record.studentId) || 0) + 1);
        }
      }

      await Promise.all([
        ...Array.from(selectedCompletions).map(id => deleteDoc(doc(db, "class_completions", id))),
        ...Array.from(deleteCountByStudent.entries()).map(([studentId, count]) =>
          updateDoc(doc(db, "students", studentId), { completedClasses: increment(-count) })
        ),
      ]);
      toast({ title: language === "th" ? `ลบ ${selectedCompletions.size} รายการสำเร็จ` : `Deleted ${selectedCompletions.size} records` });
      setSelectedCompletions(new Set());
      setBulkDeleteDialogOpen(false);
      fetchAllData();
    } catch (error) {
      console.error("Error bulk deleting completions:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setBulkDeleteLoading(false);
    }
  }

  async function handleSyncCompletedClasses() {
    const studentIds = [...new Set(filteredStudentCompletions.map(c => c.studentId))];
    if (studentIds.length === 0) return;

    setSyncingCompletedClasses(true);
    try {
      await Promise.all(studentIds.map(async studentId => {
        // Query Firestore directly for accurate count — do not rely on in-memory state
        const snap = await getDocs(
          query(collection(db, "class_completions"), where("studentId", "==", studentId))
        );
        return updateDoc(doc(db, "students", studentId), { completedClasses: snap.size });
      }));
      toast({ title: language === "th" ? `ซิงค์ข้อมูลสำเร็จ (${studentIds.length} คน)` : `Synced ${studentIds.length} student(s)` });
      fetchAllData();
    } catch (error) {
      console.error("Error syncing completedClasses:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSyncingCompletedClasses(false);
    }
  }

  const openDeleteCheckinDialog = (logId: string) => {
    setDeletingCheckinId(logId);
    setDeleteCheckinDialogOpen(true);
  };

  const handleDeleteCheckin = async () => {
    if (!deletingCheckinId) return;
    setDeletingCheckin(true);
    try {
      await deleteLoginLog(deletingCheckinId);
      toast({ title: t.deletedSuccessfully });
      setDeleteCheckinDialogOpen(false);
      fetchAllData();
    } catch (error) {
      console.error("Error deleting check-in:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeletingCheckin(false);
    }
  };

  const handleRenewal = async () => {
    if (!renewalDialog || !renewalDate || renewalSessions <= 0) return;
    
    setSavingRenewal(true);
    try {
      await renewStudentCourse(
        renewalDialog.id,
        renewalSessions,
        renewalDate,
        renewalNote
      );
      
      toast({ 
        title: language === "th" ? "ต่อคอร์สสำเร็จ" : "Course renewed successfully"
      });
      
      setRenewalDialog(null);
      setRenewalDate(format(new Date(), "yyyy-MM-dd"));
      setRenewalSessions(20);
      setRenewalNote("");
      fetchAllData();
    } catch (error) {
      console.error("Error renewing course:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSavingRenewal(false);
    }
  };

  const handleDeleteHistory = async () => {
    if (!deleteHistoryConfirm) return;
    
    setDeletingHistory(true);
    try {
      await deleteRenewalRecord(deleteHistoryConfirm.studentId, deleteHistoryConfirm.recordId);
      
      toast({ 
        title: language === "th" ? "ลบประวัติสำเร็จ" : "History deleted successfully"
      });
      
      setDeleteHistoryConfirm(null);
      
      if (historyDialog) {
        const updatedHistory = historyDialog.renewalHistory?.filter(r => r.id !== deleteHistoryConfirm.recordId) || [];
        if (updatedHistory.length === 0) {
          setHistoryDialog(null);
        } else {
          setHistoryDialog({
            ...historyDialog,
            renewalHistory: updatedHistory
          });
        }
      }
      
      fetchAllData();
    } catch (error) {
      console.error("Error deleting history:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeletingHistory(false);
    }
  };

  const handleSaveTeacherNote = async () => {
    if (!editingTeacherNote) return;
    
    setSavingTeacherNote(true);
    try {
      await updateTeacherNote(editingTeacherNote.teacherId, editingTeacherNote.note);
      
      setTeachers(prev => prev.map(t => 
        t.id === editingTeacherNote.teacherId 
          ? { ...t, note: editingTeacherNote.note } 
          : t
      ));
      
      toast({ 
        title: language === "th" ? "บันทึกหมายเหตุสำเร็จ" : "Note saved successfully"
      });
      
      setEditingTeacherNote(null);
    } catch (error) {
      console.error("Error saving teacher note:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSavingTeacherNote(false);
    }
  };

  const handleSaveStudentNote = async () => {
    if (!studentNoteDialog) return;
    
    setSavingStudentNote(true);
    try {
      await updateDoc(doc(db, "students", studentNoteDialog.student.id), {
        note: studentNoteDialog.note
      });
      
      setStudents(prev => prev.map(s => 
        s.id === studentNoteDialog.student.id 
          ? { ...s, note: studentNoteDialog.note } 
          : s
      ));
      
      toast({ 
        title: language === "th" ? "บันทึกสำเร็จ" : "Note saved successfully"
      });
      
      setStudentNoteDialog(null);
    } catch (error) {
      console.error("Error saving student note:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSavingStudentNote(false);
    }
  };

  const handleDeleteTeacher = async () => {
    if (!deleteTeacherConfirm) return;
    
    setDeletingTeacher(true);
    try {
      await deleteTeacherWithCascade(deleteTeacherConfirm.id);
      
      toast({ 
        title: language === "th" ? "ลบครูสำเร็จ" : "Teacher deleted successfully"
      });
      
      setDeleteTeacherConfirm(null);
      fetchAllData();
    } catch (error) {
      console.error("Error deleting teacher:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeletingTeacher(false);
    }
  };

  // Get teacher's active weekly schedule
  const getTeacherSchedule = (teacherId: string): TeacherWeeklySchedule | undefined => {
    return teacherWeeklySchedules.find(s => s.teacherId === teacherId);
  };

  // Open weekly schedule dialog
  const openWeeklyScheduleDialog = (teacher: { teacherId: string; teacherCode: string; teacherName: string }) => {
    const existingSchedule = getTeacherSchedule(teacher.teacherId);
    
    if (existingSchedule) {
      setWeeklyScheduleData({
        weekStartDate: existingSchedule.weekStartDate,
        weekEndDate: existingSchedule.weekEndDate,
        teachingDays: existingSchedule.teachingDays || [],
        note: existingSchedule.note || ""
      });
    } else {
      const now = new Date();
      const weekStart = startOfWeek(now, { weekStartsOn: 0 }); // Sunday
      const weekEnd = endOfWeek(now, { weekStartsOn: 0 }); // Saturday
      setWeeklyScheduleData({
        weekStartDate: format(weekStart, "yyyy-MM-dd"),
        weekEndDate: format(weekEnd, "yyyy-MM-dd"),
        teachingDays: [],
        note: ""
      });
    }
    
    setWeeklyScheduleDialog({
      teacherId: teacher.teacherId,
      teacherCode: teacher.teacherCode,
      teacherName: teacher.teacherName
    });
  };

  // Generate dates between start and end for day selection
  const getWeekDates = (startDate: string, endDate: string): { date: string; dayName: string }[] => {
    if (!startDate || !endDate) return [];
    try {
      const dates: { date: string; dayName: string }[] = [];
      const start = parseISO(startDate);
      const end = parseISO(endDate);
      const thaiDays = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
      const engDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      
      let current = start;
      while (current <= end) {
        const dayIndex = current.getDay();
        dates.push({
          date: format(current, "yyyy-MM-dd"),
          dayName: language === "th" ? thaiDays[dayIndex] : engDays[dayIndex]
        });
        current = new Date(current);
        current.setDate(current.getDate() + 1);
      }
      return dates;
    } catch {
      return [];
    }
  };

  // Toggle teaching day
  const toggleTeachingDay = (date: string) => {
    setWeeklyScheduleData(prev => ({
      ...prev,
      teachingDays: prev.teachingDays.includes(date)
        ? prev.teachingDays.filter(d => d !== date)
        : [...prev.teachingDays, date].sort()
    }));
  };

  // Save weekly schedule
  const handleSaveWeeklySchedule = async () => {
    if (!weeklyScheduleDialog) return;
    
    setSavingWeeklySchedule(true);
    try {
      await upsertTeacherWeeklySchedule(weeklyScheduleDialog.teacherId, {
        teacherId: weeklyScheduleDialog.teacherId,
        teacherCode: weeklyScheduleDialog.teacherCode,
        teacherName: weeklyScheduleDialog.teacherName,
        weekStartDate: weeklyScheduleData.weekStartDate,
        weekEndDate: weeklyScheduleData.weekEndDate,
        teachingDays: weeklyScheduleData.teachingDays,
        note: weeklyScheduleData.note
      });
      
      toast({ 
        title: language === "th" ? "บันทึกตารางสัปดาห์สำเร็จ" : "Weekly schedule saved"
      });
      
      setWeeklyScheduleDialog(null);
      const updatedSchedules = await getAllTeacherWeeklySchedules();
      setTeacherWeeklySchedules(updatedSchedules);
    } catch (error) {
      console.error("Error saving weekly schedule:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSavingWeeklySchedule(false);
    }
  };

  // Open history dialog
  const openWeeklyHistoryDialog = async (teacherId: string, teacherName: string) => {
    try {
      const history = await getTeacherWeeklyHistory(teacherId);
      setWeeklyHistoryDialog({ teacherId, teacherName, history });
    } catch (error) {
      console.error("Error fetching weekly history:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  };

  // Archive week (close current week and start new one)
  const handleArchiveWeek = async () => {
    if (!archiveWeekDialog) return;
    
    setArchivingWeek(true);
    try {
      const schedule = archiveWeekDialog.schedule;
      const classesCompleted = teacherClassCounts.find(tc => tc.teacherId === archiveWeekDialog.teacherId)?.thisWeek || 0;
      
      // Calculate next week dates
      const currentEnd = parseISO(schedule.weekEndDate);
      const nextStart = new Date(currentEnd);
      nextStart.setDate(nextStart.getDate() + 1);
      const nextEnd = new Date(nextStart);
      nextEnd.setDate(nextEnd.getDate() + 6);
      
      await archiveTeacherWeek(
        archiveWeekDialog.teacherId,
        classesCompleted,
        format(nextStart, "yyyy-MM-dd"),
        format(nextEnd, "yyyy-MM-dd")
      );
      
      toast({ 
        title: language === "th" ? "จบสัปดาห์และเริ่มสัปดาห์ใหม่สำเร็จ" : "Week archived and new week started"
      });
      
      setArchiveWeekDialog(null);
      const updatedSchedules = await getAllTeacherWeeklySchedules();
      setTeacherWeeklySchedules(updatedSchedules);
    } catch (error) {
      console.error("Error archiving week:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setArchivingWeek(false);
    }
  };

  async function handleTotalClassesChange(studentId: string, delta: number) {
    const student = students.find(s => s.id === studentId);
    if (!student) return;
    if (savingTotalClasses) return;

    const newTotal = student.totalClasses + delta;
    
    if (newTotal < student.completedClasses) {
      toast({ 
        title: t.error, 
        description: language === "th" 
          ? "ไม่สามารถลดจำนวนคาบทั้งหมดให้ต่ำกว่าคาบที่เรียนไปแล้ว" 
          : "Cannot reduce total classes below completed classes",
        variant: "destructive" 
      });
      return;
    }

    if (newTotal < 1) return;

    const previousTotal = student.totalClasses;
    
    setStudents(prev => prev.map(s => 
      s.id === studentId ? { ...s, totalClasses: newTotal } : s
    ));
    
    setSavingTotalClasses(studentId);
    
    try {
      await updateDoc(doc(db, "students", studentId), {
        totalClasses: newTotal
      });

      await addDoc(collection(db, "session_adjustments"), {
        studentId: studentId,
        studentName: student.displayName,
        type: delta > 0 ? "add_total" : "deduct_total",
        amount: Math.abs(delta),
        previousValue: previousTotal,
        newValue: newTotal,
        reason: delta > 0 ? "เพิ่มจำนวนคาบเรียน" : "ลดจำนวนคาบเรียน",
        timestamp: new Date().toISOString(),
        adjustedBy: "admin"
      });
      
      toast({ title: t.savedSuccessfully });
    } catch (error) {
      console.error("Error adjusting total classes:", error);
      toast({ title: t.error, variant: "destructive" });
      setStudents(prev => prev.map(s => 
        s.id === studentId ? { ...s, totalClasses: previousTotal } : s
      ));
    } finally {
      setSavingTotalClasses(null);
    }
  }

  async function handleSaveStudentEdit() {
    if (!editingStudent) return;
    
    try {
      await updateDoc(doc(db, "students", editingStudent.id), {
        displayName: editingStudent.displayName,
        nickname: editingStudent.nickname,
        age: editingStudent.age,
        scheduleDay: editingStudent.scheduleDay,
        scheduleTime: editingStudent.scheduleTime,
        totalClasses: editingStudent.totalClasses,
        completedClasses: editingStudent.completedClasses,
        teacherId: editingStudent.teacherId,
      });
      toast({ title: t.savedSuccessfully });
      setEditingStudent(null);
      fetchAllData();
    } catch (error) {
      console.error("Error saving student:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  }

  async function handleManualCheckin() {
    if (!selectedPersonId) return;

    const person = checkinType === "student" 
      ? students.find(s => s.id === selectedPersonId)
      : teachers.find(t => t.id === selectedPersonId);

    if (!person) return;

    try {
      const logData: Omit<LoginLog, 'id'> = {
        userId: selectedPersonId,
        userName: person.displayName,
        userCode: checkinType === "student" 
          ? (person as Student).studentCode 
          : (person as Teacher).teacherCode,
        role: checkinType as "student" | "teacher",
        timestamp: new Date(`${checkinDate}T${checkinTime}:00`).toISOString(),
        date: checkinDate,
      };

      await addDoc(collection(db, "login_logs"), logData);
      toast({ title: t.savedSuccessfully });
      setManualCheckinDialog(false);
      setSelectedPersonId("");
      fetchAllData();
    } catch (error) {
      console.error("Error recording checkin:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  }

  async function handleLeaveStatusUpdate(leaveId: string, newStatus: "approved" | "rejected") {
    try {
      // Step 1: fetch data needed for notifications (no side effects yet)
      const requestSnap = await getDoc(doc(db, "leave_requests", leaveId));
      if (!requestSnap.exists()) throw new Error("leave not found");
      const requestData = requestSnap.data() as LeaveRequest;

      const notifications: InsertLeaveNotification[] = [];
      const statusText = newStatus === "approved" ? t.approved : t.rejected;

      if (requestData.requesterRole === "teacher") {
        const affected = await findStudentsAffectedByTeacherLeave(requestData.requesterId, requestData.date);
        for (const s of affected) {
          if (!s.uid) continue;
          notifications.push({
            type: "leave_notification",
            recipientId: s.uid,
            recipientRole: "student",
            leaveRequestId: leaveId,
            requesterName: requestData.requesterName,
            requesterRole: "teacher",
            leaveDate: requestData.date,
            leaveStatus: newStatus,
            message: `${requestData.requesterName} (${t.teacher}) ${t.leaveRequestOn} ${requestData.date} - ${statusText}`,
          });
        }
      } else {
        const studentSnap = await getDoc(doc(db, "students", requestData.requesterId));
        if (studentSnap.exists()) {
          const sd = studentSnap.data();
          const teacherIds = new Set<string>();
          if (sd.teacherId) teacherIds.add(sd.teacherId);
          if (Array.isArray(sd.scheduleEntries)) {
            for (const e of sd.scheduleEntries) if (e.teacherId) teacherIds.add(e.teacherId);
          }
          // Fetch all teacher docs in parallel
          const teacherSnaps = await Promise.all(
            Array.from(teacherIds).map(tid => getDoc(doc(db, "teachers", tid)))
          );
          for (const teacherSnap of teacherSnaps) {
            if (!teacherSnap.exists()) continue;
            const td = teacherSnap.data();
            if (!td.uid) continue;
            notifications.push({
              type: "leave_notification",
              recipientId: td.uid,
              recipientRole: "teacher",
              leaveRequestId: leaveId,
              requesterName: requestData.requesterName,
              requesterRole: "student",
              leaveDate: requestData.date,
              leaveStatus: newStatus,
              message: `${requestData.requesterName} (${t.student}) ${t.leaveRequestOn} ${requestData.date} - ${statusText}`,
            });
          }
        }
      }

      // Step 2: commit status update then notifications
      await updateDoc(doc(db, "leave_requests", leaveId), {
        status: newStatus,
        reviewedAt: new Date().toISOString(),
        reviewedBy: user?.uid ?? "admin",
      });
      if (notifications.length > 0) await createLeaveNotificationsBatch(notifications);

      toast({ title: t.savedSuccessfully });
      fetchAllData();
    } catch (error) {
      console.error("Error updating leave:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  }

  function exportToPDF(type: "students" | "teachers" | "attendance" | "leaves" | "summary") {
    const pdf = new jsPDF();
    const now = format(new Date(), "yyyy-MM-dd hh:mm a");

    pdf.setFontSize(16);
    pdf.text("7J English Center", 14, 15);
    pdf.setFontSize(10);
    pdf.text(`Generated: ${now}`, 14, 22);

    if (type === "students") {
      pdf.setFontSize(14);
      pdf.text("Student Report", 14, 32);
      
      autoTable(pdf, {
        startY: 38,
        head: [["Code", "Name", "Teacher", "Schedule", "Progress"]],
        body: students.map(s => [
          s.studentCode,
          s.displayName,
          getTeacherName(s.teacherId),
          `${s.scheduleDay || "-"} ${s.scheduleTime || ""}`,
          `${s.completedClasses}/${s.totalClasses}`
        ])
      });
    } else if (type === "teachers") {
      pdf.setFontSize(14);
      pdf.text("Teacher Report", 14, 32);
      
      autoTable(pdf, {
        startY: 38,
        head: [["Code", "Name", "Location", "Students"]],
        body: teachers.map(t => [
          t.teacherCode,
          t.displayName,
          t.location || "-",
          getStudentsByTeacher(t.id).length.toString()
        ])
      });
    } else if (type === "attendance") {
      pdf.setFontSize(14);
      pdf.text("Attendance Report", 14, 32);
      
      const logsToExport = dateFilter 
        ? loginLogs.filter(l => l.date === dateFilter)
        : loginLogs.slice(0, 100);

      autoTable(pdf, {
        startY: 38,
        head: [["Date", "Time", "Name", "Code", "Role"]],
        body: logsToExport.map(l => [
          l.date,
          format(new Date(l.timestamp), "hh:mm a"),
          l.userName,
          l.userCode || "-",
          l.role
        ])
      });
    } else if (type === "leaves") {
      pdf.setFontSize(14);
      pdf.text("Leave Requests Report", 14, 32);
      
      autoTable(pdf, {
        startY: 38,
        head: [["Date", "Name", "Role", "Reason", "Status"]],
        body: leaveRequests.map(l => [
          l.date,
          l.requesterName,
          l.requesterRole,
          l.reason.substring(0, 30) + (l.reason.length > 30 ? "..." : ""),
          l.status
        ])
      });
    } else if (type === "summary") {
      pdf.setFontSize(14);
      pdf.text("Summary Report", 14, 32);
      
      const totalSessions = students.reduce((sum, s) => sum + s.totalClasses, 0);
      const completedSessions = students.reduce((sum, s) => sum + s.completedClasses, 0);
      const pendingLeaves = leaveRequests.filter(l => l.status === "pending").length;

      pdf.setFontSize(12);
      pdf.text(`Total Students: ${students.length}`, 14, 45);
      pdf.text(`Total Teachers: ${teachers.length}`, 14, 52);
      pdf.text(`Total Sessions Scheduled: ${totalSessions}`, 14, 59);
      pdf.text(`Sessions Completed: ${completedSessions}`, 14, 66);
      pdf.text(`Completion Rate: ${totalSessions > 0 ? Math.round((completedSessions/totalSessions)*100) : 0}%`, 14, 73);
      pdf.text(`Pending Leave Requests: ${pendingLeaves}`, 14, 80);

      pdf.text("Sessions by Teacher:", 14, 94);
      autoTable(pdf, {
        startY: 100,
        head: [["Teacher", "Students", "Total Sessions", "Completed", "Rate"]],
        body: teachers.map(t => {
          const tStudents = getStudentsByTeacher(t.id);
          const tTotal = tStudents.reduce((sum, s) => sum + s.totalClasses, 0);
          const tCompleted = tStudents.reduce((sum, s) => sum + s.completedClasses, 0);
          return [
            t.displayName,
            tStudents.length.toString(),
            tTotal.toString(),
            tCompleted.toString(),
            tTotal > 0 ? `${Math.round((tCompleted/tTotal)*100)}%` : "0%"
          ];
        })
      });
    }

    pdf.save(`7j_${type}_${format(new Date(), "yyyyMMdd")}.pdf`);
    toast({ title: t.savedSuccessfully });
  }

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold">{t.manualSystem}</h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="sessions" className="gap-1" data-testid="tab-sessions">
            <BookOpen className="h-4 w-4" />
            <span className="hidden sm:inline">{t.sessionManagement}</span>
          </TabsTrigger>
          <TabsTrigger value="relationships" className="gap-1" data-testid="tab-relationships">
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">{t.teacherStudentRelation}</span>
          </TabsTrigger>
          <TabsTrigger value="studentCompletions" className="gap-1" data-testid="tab-student-completions">
            <BookOpen className="h-4 w-4" />
            <span className="hidden sm:inline">{t.studentClassCompletions}</span>
          </TabsTrigger>
          <TabsTrigger value="teacherReport" className="gap-1" data-testid="tab-teacher-report">
            <CalendarCheck className="h-4 w-4" />
            <span className="hidden sm:inline">{language === "th" ? "รายงานการสอน" : "Teaching Report"}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sessions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t.sessionManagement}</CardTitle>
              <CardDescription>{t.sessionManagementDesc}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t.search}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9"
                    data-testid="input-search-student"
                  />
                </div>
                <Select value={filterTeacher} onValueChange={setFilterTeacher}>
                  <SelectTrigger className="w-[180px]" data-testid="select-filter-teacher">
                    <SelectValue placeholder={t.selectTeacher} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t.all}</SelectItem>
                    {teachers.map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.displayName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                {filteredStudents.map(student => {
                  const fieldRemaining = student.totalClasses - student.completedClasses;
                  const oneTimeEntries = student.scheduleEntries?.filter(e => e.type === "one_time") || [];
                  const hasWeekly = student.scheduleEntries?.some(e => e.type === "weekly" || !e.type) || false;
                  const entrySum = student.completedClasses + oneTimeEntries.length;
                  const isInconsistent = !hasWeekly && oneTimeEntries.length > 0 && entrySum !== student.totalClasses;
                  return (
                  <div key={student.id} className="border rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="font-medium">{student.displayName}</p>
                        <p className="text-sm text-muted-foreground">{student.studentCode}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-sm font-medium" data-testid={`badge-sessions-${student.id}`}>
                          {language === "th"
                            ? `เรียนแล้ว: ${student.completedClasses} | เหลือ: ${fieldRemaining} | รวม: ${student.totalClasses}`
                            : `Done: ${student.completedClasses} | Left: ${fieldRemaining} | Total: ${student.totalClasses}`}
                        </span>
                        {isInconsistent && (
                          <button
                            type="button"
                            onClick={() => { setActiveTab("studentCompletions"); setStudentCompletionSearch(student.studentCode || student.id); }}
                            className="flex items-center gap-1 text-xs text-orange-500 hover:text-orange-600 hover:underline text-left"
                            data-testid={`badge-inconsistent-${student.id}`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {language === "th"
                              ? `ข้อมูลไม่ตรงกัน: ${student.completedClasses} + ${oneTimeEntries.length} = ${entrySum} ≠ ${student.totalClasses}`
                              : `Mismatch: ${student.completedClasses} + ${oneTimeEntries.length} = ${entrySum} ≠ ${student.totalClasses}`}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => handleTotalClassesChange(student.id, 1)}
                          disabled={savingTotalClasses === student.id}
                          data-testid={`button-add-total-${student.id}`}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => handleTotalClassesChange(student.id, -1)}
                          disabled={savingTotalClasses === student.id || student.totalClasses <= 0}
                          data-testid={`button-deduct-total-${student.id}`}
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setEditingStudent(student)}
                          data-testid={`button-edit-student-${student.id}`}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant={student.note ? "default" : "outline"}
                          onClick={() => setStudentNoteDialog({ student, note: student.note || "" })}
                          data-testid={`button-note-student-${student.id}`}
                          title={language === "th" ? "บันทึก" : "Notes"}
                        >
                          <StickyNote className="h-4 w-4" />
                        </Button>
                        {student.completedClasses >= student.totalClasses && student.totalClasses > 0 && (
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => {
                              setRenewalDialog(student);
                              setRenewalSessions(student.totalClasses);
                              setRenewalDate(format(new Date(), "yyyy-MM-dd"));
                              setRenewalNote("");
                            }}
                            className="gap-1"
                            data-testid={`button-renew-${student.id}`}
                          >
                            <RefreshCw className="h-4 w-4" />
                            <span className="hidden sm:inline">{language === "th" ? "ต่อคอร์ส" : "Renew"}</span>
                          </Button>
                        )}
                        {student.renewalHistory && student.renewalHistory.length > 0 && (
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => setHistoryDialog(student)}
                            data-testid={`button-history-${student.id}`}
                            title={language === "th" ? "ดูประวัติต่อคอร์ส" : "View Renewal History"}
                          >
                            <History className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <Progress 
                      value={student.totalClasses > 0 ? (student.completedClasses / student.totalClasses) * 100 : 0} 
                      className="h-1.5" 
                      indicatorClassName={student.totalClasses > 0 && (student.completedClasses / student.totalClasses) >= 0.85 ? "bg-destructive" : "bg-sky-500"}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t.assignedTeacher}: {getTeacherName(student.teacherId)} | 
                      {t.schedule}: {student.scheduleDay || "-"} {student.scheduleTime || ""}
                    </p>
                    {student.note && (
                      <p className="text-xs text-muted-foreground mt-1 p-2 bg-muted/50 pl-3 border-l-2 border-primary">
                        <StickyNote className="h-3 w-3 inline-block mr-1" />
                        {student.note}
                      </p>
                    )}
                  </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="relationships" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t.teacherStudentRelation}</CardTitle>
              <CardDescription>{t.teacherStudentRelationDesc}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={language === "th" ? "ค้นหาครู หรือ นักเรียน..." : "Search teacher or student..."}
                  value={relationSearch}
                  onChange={(e) => setRelationSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              {teachers
                .map(teacher => {
                  const allStudents = getStudentsByTeacher(teacher.id);
                  const q = relationSearch.trim().toLowerCase();
                  if (!q) return { teacher, teacherStudents: allStudents, show: true };
                  const teacherMatch =
                    teacher.displayName.toLowerCase().includes(q) ||
                    teacher.teacherCode.toLowerCase().includes(q);
                  const filteredStudents = allStudents.filter(
                    s => s.displayName.toLowerCase().includes(q) || s.studentCode.toLowerCase().includes(q)
                  );
                  return { teacher, teacherStudents: teacherMatch ? allStudents : filteredStudents, show: teacherMatch || filteredStudents.length > 0 };
                })
                .filter(item => item.show)
                .map(({ teacher, teacherStudents }) => (
                  <div key={teacher.id} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div>
                        <p className="font-semibold">{teacher.displayName}</p>
                        <p className="text-sm text-muted-foreground">{teacher.teacherCode}</p>
                        {teacher.googleMeetLink && (
                          <a
                            href={teacher.googleMeetLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 hover:underline mt-1 break-all"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            {teacher.googleMeetLink}
                          </a>
                        )}
                      </div>
                      <Badge>{teacherStudents.length} {t.students}</Badge>
                    </div>
                    {teacherStudents.length > 0 ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {teacherStudents.map(s => (
                          <div key={s.id} className="flex items-center justify-between gap-2 p-2 bg-muted/50 rounded text-sm">
                            <span>{s.displayName}</span>
                            <span className="text-muted-foreground">{s.studentCode}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">{t.noStudentsAssigned}</p>
                    )}
                  </div>
                ))}
            </CardContent>
          </Card>
        </TabsContent>





        <TabsContent value="teacherReport" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{language === "th" ? "รายงานการสอน" : "Teaching Report"}</CardTitle>
              <CardDescription>{language === "th" ? "ค้นหาประวัติการสอนของครูตามช่วงวันที่" : "Search teacher class history by date range"}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Search & filter row */}
              <div className="flex flex-wrap gap-2 items-end">
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={language === "th" ? "ชื่อครู หรือ รหัสครู" : "Teacher name or code"}
                    value={teacherReportSearch}
                    onChange={(e) => setTeacherReportSearch(e.target.value)}
                    className="pl-9"
                    data-testid="input-teacher-report-search"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">{language === "th" ? "ตั้งแต่" : "From"}</span>
                  <Input
                    type="date"
                    value={teacherReportDateFrom}
                    onChange={(e) => setTeacherReportDateFrom(e.target.value)}
                    className="w-auto"
                    data-testid="input-teacher-report-from"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">{language === "th" ? "ถึง" : "To"}</span>
                  <Input
                    type="date"
                    value={teacherReportDateTo}
                    onChange={(e) => setTeacherReportDateTo(e.target.value)}
                    className="w-auto"
                    data-testid="input-teacher-report-to"
                  />
                </div>
                {(teacherReportSearch || teacherReportDateFrom || teacherReportDateTo) && (
                  <Button variant="ghost" size="sm" onClick={() => { setTeacherReportSearch(""); setTeacherReportDateFrom(""); setTeacherReportDateTo(""); }}>
                    {language === "th" ? "ล้าง" : "Clear"}
                  </Button>
                )}
              </div>

              {/* Empty states */}
              {!teacherReportSearch.trim() && !teacherReportDateFrom && !teacherReportDateTo && (
                <p className="text-center text-muted-foreground py-8">
                  {language === "th" ? "กรุณากรอกชื่อครู หรือเลือกช่วงวันที่เพื่อค้นหา" : "Enter a teacher name or select a date range to search"}
                </p>
              )}
              {(teacherReportSearch.trim() || teacherReportDateFrom || teacherReportDateTo) && teacherReportGrouped.length === 0 && (
                <p className="text-center text-muted-foreground py-8">
                  {language === "th" ? "ไม่พบข้อมูล" : "No results found"}
                </p>
              )}

              {/* Results grouped by teacher */}
              <div className="space-y-6">
                {teacherReportGrouped.map(group => (
                  <div key={group.teacherCode} className="border rounded-lg overflow-hidden">
                    {/* Teacher header */}
                    <div className="bg-primary/10 px-4 py-3 flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="font-semibold">{group.teacherName}</p>
                        <p className="text-xs text-muted-foreground">{group.teacherCode}</p>
                      </div>
                      <Badge variant="default" className="text-sm">
                        {language === "th" ? `รวม ${group.sessions.length} คาบ` : `${group.sessions.length} sessions`}
                      </Badge>
                    </div>
                    {/* Sessions table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/30">
                            <th className="text-left py-2 px-3">{language === "th" ? "วันที่" : "Date"}</th>
                            <th className="text-left py-2 px-3">{language === "th" ? "วัน" : "Day"}</th>
                            <th className="text-center py-2 px-3">{language === "th" ? "เวลา" : "Time"}</th>
                            <th className="text-left py-2 px-3">{language === "th" ? "นักเรียน" : "Student"}</th>
                            <th className="text-left py-2 px-3">{language === "th" ? "รหัสนักเรียน" : "Code"}</th>
                            <th className="text-center py-2 px-3">{language === "th" ? "คาบที่" : "Session#"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.sessions.map((s, i) => (
                            <tr key={s.id} className={`border-b hover:bg-muted/40 ${i % 2 === 0 ? "" : "bg-muted/10"}`}>
                              <td className="py-2 px-3 whitespace-nowrap">{s.date}</td>
                              <td className="py-2 px-3 whitespace-nowrap">{s.day}</td>
                              <td className="text-center py-2 px-3 whitespace-nowrap">{s.time}</td>
                              <td className="py-2 px-3">{s.studentName}</td>
                              <td className="py-2 px-3 text-muted-foreground">{s.studentCode}</td>
                              <td className="text-center py-2 px-3">
                                <Badge variant="outline">{s.sessionNumber}</Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="studentCompletions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t.studentClassCompletions}</CardTitle>
              <CardDescription>{t.studentClassCompletionsDesc}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t.search}
                    value={studentCompletionSearch}
                    onChange={(e) => { setStudentCompletionSearch(e.target.value); setSelectedCompletions(new Set()); }}
                    className="pl-9"
                    data-testid="input-search-student-completions"
                  />
                </div>
                {studentCompletionSearch && (
                  <Button variant="ghost" size="sm" onClick={() => { setStudentCompletionSearch(""); setSelectedCompletions(new Set()); }} data-testid="button-clear-student-completions">
                    {t.clearFilter}
                  </Button>
                )}
                {filteredStudentCompletions.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1"
                    onClick={handleSyncCompletedClasses}
                    disabled={syncingCompletedClasses}
                    title={language === "th" ? "คำนวณจำนวนคาบเรียนใหม่จาก record จริง" : "Recalculate completedClasses from actual records"}
                  >
                    <RefreshCw className={`h-4 w-4 ${syncingCompletedClasses ? "animate-spin" : ""}`} />
                    {language === "th" ? "ซิงค์คาบเรียน" : "Sync count"}
                  </Button>
                )}
                {selectedCompletions.size > 0 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    className="gap-1"
                    onClick={() => setBulkDeleteDialogOpen(true)}
                  >
                    <Trash2 className="h-4 w-4" />
                    {language === "th" ? `ลบที่เลือก (${selectedCompletions.size})` : `Delete selected (${selectedCompletions.size})`}
                  </Button>
                )}
              </div>

              {filteredStudentCompletions.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  {studentCompletionSearch.trim() ? t.noResults : (language === "th" ? "กรุณาพิมพ์ชื่อหรือรหัสนักเรียนเพื่อค้นหา" : "Enter a student name or code to search")}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="py-3 px-2 w-8">
                          <Checkbox
                            checked={filteredStudentCompletions.length > 0 && filteredStudentCompletions.every(c => selectedCompletions.has(c.id))}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedCompletions(new Set(filteredStudentCompletions.map(c => c.id)));
                              } else {
                                setSelectedCompletions(new Set());
                              }
                            }}
                            aria-label="select all"
                          />
                        </th>
                        <th className="text-left py-3 px-2">{t.student}</th>
                        <th className="text-left py-3 px-2">{t.teacher}</th>
                        <th className="text-center py-3 px-2">{t.scheduleDay}</th>
                        <th className="text-center py-3 px-2">{t.scheduleTime}</th>
                        <th className="text-center py-3 px-2">{t.session}</th>
                        <th className="text-center py-3 px-2">{t.leaveDate}</th>
                        <th className="text-center py-3 px-2">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudentCompletions.map(completion => (
                        <tr key={completion.id} className={`border-b hover:bg-muted/50 ${selectedCompletions.has(completion.id) ? "bg-muted/30" : ""}`} data-testid={`row-student-completion-${completion.id}`}>
                          <td className="py-3 px-2">
                            <Checkbox
                              checked={selectedCompletions.has(completion.id)}
                              onCheckedChange={(checked) => {
                                const next = new Set(selectedCompletions);
                                if (checked) next.add(completion.id); else next.delete(completion.id);
                                setSelectedCompletions(next);
                              }}
                              aria-label="select row"
                            />
                          </td>
                          <td className="py-3 px-2">
                            <div>
                              <p className="font-medium">{completion.studentName}</p>
                              <p className="text-xs text-muted-foreground">{completion.studentCode}</p>
                            </div>
                          </td>
                          <td className="py-3 px-2">
                            <div>
                              <p className="font-medium">{completion.teacherName}</p>
                              <p className="text-xs text-muted-foreground">{completion.teacherCode}</p>
                            </div>
                          </td>
                          <td className="text-center py-3 px-2">{completion.date || completion.day}</td>
                          <td className="text-center py-3 px-2">{completion.time}</td>
                          <td className="text-center py-3 px-2">
                            <div className="flex items-center justify-center gap-1">
                              <Badge variant="outline">{completion.displaySeq}</Badge>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => {
                                  setEditingSessionNumber({
                                    completionId: completion.id,
                                    studentName: completion.studentName,
                                    studentCode: completion.studentCode,
                                    currentSessionNumber: completion.sessionNumber
                                  });
                                  setNewSessionNumber(completion.sessionNumber);
                                }}
                                data-testid={`button-edit-session-${completion.id}`}
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                            </div>
                          </td>
                          <td className="text-center py-3 px-2" data-testid={`text-leave-date-${completion.id}`}>
                            {completion.leaveDate ? new Date(completion.leaveDate).toLocaleDateString('th-TH-u-ca-gregory', { 
                              year: 'numeric', 
                              month: 'short', 
                              day: 'numeric' 
                            }) : '(-)'}
                          </td>
                          <td className="text-center py-3 px-2">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => {
                                const currentDate = completion.leaveDate || '';
                                setEditingLeaveDate({
                                  completionId: completion.id,
                                  studentId: completion.studentId,
                                  studentName: completion.studentName,
                                  studentCode: completion.studentCode,
                                  sessionNumber: completion.sessionNumber,
                                  currentLeaveDate: currentDate
                                });
                                setNewLeaveDate(currentDate);
                              }}
                              data-testid={`button-edit-leave-date-${completion.id}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setDeletingCompletion({
                                  completionId: completion.id,
                                  studentId: completion.studentId,
                                  studentName: completion.studentName,
                                  studentCode: completion.studentCode,
                                  sessionNumber: completion.sessionNumber,
                                  completedDate: completion.completedAt
                                });
                              }}
                              data-testid={`button-delete-completion-${completion.id}`}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!sessionAdjustment} onOpenChange={() => setSessionAdjustment(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {sessionAdjustment?.type === "add" ? t.addSessions : t.deductSessions}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t.student}: {sessionAdjustment?.student.displayName} ({sessionAdjustment?.student.studentCode})
            </p>
            <p className="text-sm">
              {t.currentSessions}: {sessionAdjustment?.student.completedClasses}/{sessionAdjustment?.student.totalClasses}
            </p>
            <div className="space-y-2">
              <Label>{t.amount}</Label>
              <Input
                type="number"
                min={1}
                max={sessionAdjustment?.type === "deduct" ? sessionAdjustment.student.completedClasses : 99}
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(parseInt(e.target.value) || 1)}
                data-testid="input-adjust-amount"
              />
            </div>
            <div className="space-y-2">
              <Label>{t.reason}</Label>
              <Textarea
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder={t.enterReason}
                data-testid="input-adjust-reason"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSessionAdjustment(null)}>
              {t.cancel}
            </Button>
            <Button onClick={handleSessionAdjustment} data-testid="button-confirm-adjust">
              {t.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!renewalDialog} onOpenChange={() => setRenewalDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {language === "th" ? "ต่อคอร์สเรียน" : "Renew Course"}
            </DialogTitle>
          </DialogHeader>
          {renewalDialog && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{renewalDialog.displayName}</p>
                <p className="text-sm text-muted-foreground">{renewalDialog.studentCode}</p>
                <p className="text-sm mt-1">
                  {language === "th" ? "เรียนจบแล้ว" : "Completed"}: {renewalDialog.completedClasses}/{renewalDialog.totalClasses} {t.session}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{language === "th" ? "วันที่เริ่มคอร์สใหม่" : "New Course Start Date"}</Label>
                <Input
                  type="date"
                  value={renewalDate}
                  onChange={(e) => setRenewalDate(e.target.value)}
                  data-testid="input-renewal-date"
                />
              </div>
              <div className="space-y-2">
                <Label>{language === "th" ? "จำนวน Session ใหม่" : "New Session Count"}</Label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={renewalSessions}
                  onChange={(e) => setRenewalSessions(Math.max(1, parseInt(e.target.value) || 1))}
                  data-testid="input-renewal-sessions"
                />
              </div>
              <div className="space-y-2">
                <Label>{language === "th" ? "หมายเหตุ (ไม่บังคับ)" : "Note (optional)"}</Label>
                <Textarea
                  value={renewalNote}
                  onChange={(e) => setRenewalNote(e.target.value)}
                  placeholder={language === "th" ? "เช่น ต่อคอร์สครั้งที่ 2" : "e.g. Renewal #2"}
                  data-testid="input-renewal-note"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenewalDialog(null)} disabled={savingRenewal}>
              {t.cancel}
            </Button>
            <Button 
              onClick={handleRenewal} 
              disabled={savingRenewal || !renewalDate || renewalSessions <= 0}
              data-testid="button-confirm-renewal"
            >
              {savingRenewal ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                language === "th" ? "ยืนยันต่อคอร์ส" : "Confirm Renewal"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyDialog} onOpenChange={() => setHistoryDialog(null)}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {language === "th" ? "ประวัติต่อคอร์ส" : "Renewal History"}
            </DialogTitle>
          </DialogHeader>
          {historyDialog && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{historyDialog.displayName}</p>
                <p className="text-sm text-muted-foreground">{historyDialog.studentCode}</p>
                <p className="text-sm mt-1">
                  {language === "th" ? "คอร์สปัจจุบัน" : "Current"}: {historyDialog.completedClasses}/{historyDialog.totalClasses} {t.session}
                </p>
              </div>
              
              <div className="space-y-3">
                {historyDialog.renewalHistory && historyDialog.renewalHistory.length > 0 ? (
                  [...historyDialog.renewalHistory]
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                    .map((record, index) => (
                      <div key={record.id} className="p-3 border rounded-md space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline">
                            {language === "th" ? `ครั้งที่ ${historyDialog.renewalHistory!.length - index}` : `#${historyDialog.renewalHistory!.length - index}`}
                          </Badge>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(record.createdAt), "dd/MM/yyyy hh:mm a")}
                            </span>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-destructive hover:text-destructive"
                              onClick={() => setDeleteHistoryConfirm({ studentId: historyDialog.id, recordId: record.id })}
                              data-testid={`button-delete-history-${record.id}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        <div className="text-sm">
                          <p>
                            <span className="text-muted-foreground">{language === "th" ? "Session เดิม:" : "Previous:"}</span>{" "}
                            {record.previousCompletedClasses}/{record.previousTotalClasses}
                          </p>
                          <p>
                            <span className="text-muted-foreground">{language === "th" ? "Session ใหม่:" : "New:"}</span>{" "}
                            0/{record.newTotalClasses}
                          </p>
                          <p>
                            <span className="text-muted-foreground">{language === "th" ? "วันที่เริ่ม:" : "Effective:"}</span>{" "}
                            {format(new Date(record.effectiveDate), "dd/MM/yyyy")}
                          </p>
                          {record.note && (
                            <p className="mt-1 text-muted-foreground italic">
                              {record.note}
                            </p>
                          )}
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="text-center text-muted-foreground py-4">
                    {language === "th" ? "ไม่มีประวัติ" : "No history"}
                  </p>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryDialog(null)} data-testid="button-close-history">
              {t.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!studentNoteDialog} onOpenChange={() => setStudentNoteDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {language === "th" ? "บันทึก" : "Notes"} - {studentNoteDialog?.student.displayName}
            </DialogTitle>
          </DialogHeader>
          {studentNoteDialog && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{studentNoteDialog.student.displayName}</p>
                <p className="text-sm text-muted-foreground">{studentNoteDialog.student.studentCode}</p>
              </div>
              <div className="space-y-2">
                <Label>{language === "th" ? "บันทึก" : "Notes"}</Label>
                <Textarea
                  value={studentNoteDialog.note}
                  onChange={(e) => setStudentNoteDialog({ ...studentNoteDialog, note: e.target.value })}
                  placeholder={language === "th" ? "เพิ่มบันทึกสำหรับนักเรียนคนนี้..." : "Add notes for this student..."}
                  rows={4}
                  data-testid="input-student-note"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setStudentNoteDialog(null)} disabled={savingStudentNote}>
              {t.cancel}
            </Button>
            <Button 
              onClick={handleSaveStudentNote} 
              disabled={savingStudentNote}
              data-testid="button-save-student-note"
            >
              {savingStudentNote ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <>{language === "th" ? "บันทึก" : "Save"}</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingStudent} onOpenChange={() => setEditingStudent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t.editStudent}</DialogTitle>
          </DialogHeader>
          {editingStudent && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t.fullName}</Label>
                <Input
                  value={editingStudent.displayName}
                  onChange={(e) => setEditingStudent({...editingStudent, displayName: e.target.value})}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                  <Label>{t.nickname}</Label>
                  <Input
                    value={editingStudent.nickname || ""}
                    onChange={(e) => setEditingStudent({...editingStudent, nickname: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t.age}</Label>
                  <Input
                    type="number"
                    value={editingStudent.age || ""}
                    onChange={(e) => setEditingStudent({...editingStudent, age: parseInt(e.target.value) || undefined})}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.selectTeacher}</Label>
                <Select 
                  value={editingStudent.teacherId || "none"} 
                  onValueChange={(v) => setEditingStudent({...editingStudent, teacherId: v === "none" ? undefined : v})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t.selectTeacher} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t.none}</SelectItem>
                    {teachers.map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.displayName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                  <Label>{t.scheduleDay}</Label>
                  <Select 
                    value={editingStudent.scheduleDay || ""} 
                    onValueChange={(v) => setEditingStudent({...editingStudent, scheduleDay: v})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t.selectDay} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="จันทร์">{t.monday}</SelectItem>
                      <SelectItem value="อังคาร">{t.tuesday}</SelectItem>
                      <SelectItem value="พุธ">{t.wednesday}</SelectItem>
                      <SelectItem value="พฤหัสบดี">{t.thursday}</SelectItem>
                      <SelectItem value="ศุกร์">{t.friday}</SelectItem>
                      <SelectItem value="เสาร์">{t.saturday}</SelectItem>
                      <SelectItem value="อาทิตย์">{t.sunday}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t.scheduleTime}</Label>
                  <Input
                    type="time"
                    value={editingStudent.scheduleTime || ""}
                    onChange={(e) => setEditingStudent({...editingStudent, scheduleTime: e.target.value})}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                  <Label>{t.totalClasses}</Label>
                  <Input
                    type="number"
                    value={editingStudent.totalClasses}
                    onChange={(e) => setEditingStudent({...editingStudent, totalClasses: parseInt(e.target.value) || 0})}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t.completedClasses}</Label>
                  <Input
                    type="number"
                    value={editingStudent.completedClasses}
                    onChange={(e) => setEditingStudent({...editingStudent, completedClasses: parseInt(e.target.value) || 0})}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingStudent(null)}>
              {t.cancel}
            </Button>
            <Button onClick={handleSaveStudentEdit} data-testid="button-save-student-edit">
              {t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manualCheckinDialog} onOpenChange={setManualCheckinDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.addCheckin}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t.userType}</Label>
              <Select value={checkinType} onValueChange={(v: "student" | "teacher") => { setCheckinType(v); setSelectedPersonId(""); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">{t.student}</SelectItem>
                  <SelectItem value="teacher">{t.teacher}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{checkinType === "student" ? t.student : t.teacher}</Label>
              <Select value={selectedPersonId} onValueChange={setSelectedPersonId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.selectType} />
                </SelectTrigger>
                <SelectContent>
                  {checkinType === "student" 
                    ? students.map(s => (
                        <SelectItem key={s.id} value={s.id}>{s.displayName} ({s.studentCode})</SelectItem>
                      ))
                    : teachers.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.displayName} ({t.teacherCode})</SelectItem>
                      ))
                  }
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label>{t.leaveDate}</Label>
                <Input
                  type="date"
                  value={checkinDate}
                  onChange={(e) => setCheckinDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{t.scheduleTime}</Label>
                <Input
                  type="time"
                  value={checkinTime}
                  onChange={(e) => setCheckinTime(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualCheckinDialog(false)}>
              {t.cancel}
            </Button>
            <Button onClick={handleManualCheckin} disabled={!selectedPersonId} data-testid="button-save-checkin">
              {t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteCheckinDialogOpen} onOpenChange={setDeleteCheckinDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteConfirmCheckin}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCheckin}
              disabled={deletingCheckin}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-checkin"
            >
              {deletingCheckin ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteHistoryConfirm} onOpenChange={(open) => !open && setDeleteHistoryConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === "th" ? "ยืนยันการลบประวัติ" : "Confirm Delete History"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {language === "th" 
                ? "คุณต้องการลบประวัติการต่อคอร์สนี้หรือไม่? การลบจะไม่กระทบ Session ปัจจุบันของนักเรียน"
                : "Are you sure you want to delete this renewal history? This will not affect the student's current sessions."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-history">
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteHistory}
              disabled={deletingHistory}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-history"
            >
              {deletingHistory ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTeacherConfirm} onOpenChange={(open) => !open && setDeleteTeacherConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === "th" ? "ยืนยันการลบครู" : "Confirm Delete Teacher"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {language === "th" 
                ? `คุณต้องการลบครู "${deleteTeacherConfirm?.displayName}" (${deleteTeacherConfirm?.teacherCode}) หรือไม่? การลบจะยกเลิกการผูกครูกับนักเรียนทั้งหมดที่เกี่ยวข้อง`
                : `Are you sure you want to delete teacher "${deleteTeacherConfirm?.displayName}" (${deleteTeacherConfirm?.teacherCode})? This will unassign all related students from this teacher.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-teacher">
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteTeacher}
              disabled={deletingTeacher}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-teacher"
            >
              {deletingTeacher ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!weeklyScheduleDialog} onOpenChange={(open) => !open && setWeeklyScheduleDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              {language === "th" ? "ตั้งค่าสัปดาห์" : "Week Settings"} - {weeklyScheduleDialog?.teacherName}
            </DialogTitle>
          </DialogHeader>
          {weeklyScheduleDialog && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{weeklyScheduleDialog.teacherName}</p>
                <p className="text-sm text-muted-foreground">{weeklyScheduleDialog.teacherCode}</p>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{language === "th" ? "วันเริ่มต้น" : "Start Date"}</Label>
                  <Input
                    type="date"
                    value={weeklyScheduleData.weekStartDate}
                    onChange={(e) => setWeeklyScheduleData(prev => ({ 
                      ...prev, 
                      weekStartDate: e.target.value,
                      teachingDays: []
                    }))}
                    data-testid="input-week-start-date"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{language === "th" ? "วันสิ้นสุด" : "End Date"}</Label>
                  <Input
                    type="date"
                    value={weeklyScheduleData.weekEndDate}
                    onChange={(e) => setWeeklyScheduleData(prev => ({ 
                      ...prev, 
                      weekEndDate: e.target.value,
                      teachingDays: []
                    }))}
                    data-testid="input-week-end-date"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{language === "th" ? "วันที่สอน (เลือกวันที่ครูสอน)" : "Teaching Days (select days teacher teaches)"}</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 border rounded-md">
                  {getWeekDates(weeklyScheduleData.weekStartDate, weeklyScheduleData.weekEndDate).map(({ date, dayName }) => (
                    <div key={date} className="flex items-center space-x-2">
                      <Checkbox
                        id={`day-${date}`}
                        checked={weeklyScheduleData.teachingDays.includes(date)}
                        onCheckedChange={() => toggleTeachingDay(date)}
                        data-testid={`checkbox-day-${date}`}
                      />
                      <label 
                        htmlFor={`day-${date}`} 
                        className="text-sm cursor-pointer"
                      >
                        {dayName} ({date.slice(8)})
                      </label>
                    </div>
                  ))}
                  {getWeekDates(weeklyScheduleData.weekStartDate, weeklyScheduleData.weekEndDate).length === 0 && (
                    <p className="text-sm text-muted-foreground col-span-full text-center py-2">
                      {language === "th" ? "กรุณาเลือกวันเริ่มต้นและวันสิ้นสุด" : "Please select start and end dates"}
                    </p>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {language === "th" 
                    ? `เลือกไว้ ${weeklyScheduleData.teachingDays.length} วัน` 
                    : `${weeklyScheduleData.teachingDays.length} day(s) selected`}
                </p>
              </div>

              <div className="space-y-2">
                <Label>{language === "th" ? "หมายเหตุ" : "Note"}</Label>
                <Textarea
                  value={weeklyScheduleData.note}
                  onChange={(e) => setWeeklyScheduleData(prev => ({ ...prev, note: e.target.value }))}
                  placeholder={language === "th" ? "หมายเหตุเพิ่มเติม..." : "Additional notes..."}
                  rows={2}
                  data-testid="input-week-note"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setWeeklyScheduleDialog(null)} disabled={savingWeeklySchedule}>
              {t.cancel}
            </Button>
            <Button 
              onClick={handleSaveWeeklySchedule} 
              disabled={savingWeeklySchedule || !weeklyScheduleData.weekStartDate || !weeklyScheduleData.weekEndDate}
              data-testid="button-save-week-settings"
            >
              {savingWeeklySchedule ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <>{language === "th" ? "บันทึก" : "Save"}</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!weeklyHistoryDialog} onOpenChange={(open) => !open && setWeeklyHistoryDialog(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              {language === "th" ? "ประวัติสัปดาห์" : "Week History"} - {weeklyHistoryDialog?.teacherName}
            </DialogTitle>
          </DialogHeader>
          {weeklyHistoryDialog && (
            <div className="space-y-4">
              {weeklyHistoryDialog.history.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  {language === "th" ? "ยังไม่มีประวัติ" : "No history yet"}
                </p>
              ) : (
                <div className="space-y-3">
                  {weeklyHistoryDialog.history.map((record, index) => (
                    <div key={record.id} className="p-3 border rounded-md">
                      <div className="flex items-center justify-between mb-2">
                        <Badge variant="outline">
                          {language === "th" ? `สัปดาห์ที่ ${weeklyHistoryDialog.history.length - index}` : `Week ${weeklyHistoryDialog.history.length - index}`}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(record.archivedAt), "dd/MM/yyyy hh:mm a")}
                        </span>
                      </div>
                      <p className="text-sm">
                        <span className="text-muted-foreground">{language === "th" ? "ช่วงเวลา:" : "Period:"}</span>{" "}
                        {record.weekStartDate} - {record.weekEndDate}
                      </p>
                      <p className="text-sm">
                        <span className="text-muted-foreground">{language === "th" ? "วันที่กำหนด:" : "Scheduled:"}</span>{" "}
                        {record.classesScheduled} {language === "th" ? "วัน" : "days"}
                      </p>
                      <p className="text-sm">
                        <span className="text-muted-foreground">{language === "th" ? "สอนจริง:" : "Completed:"}</span>{" "}
                        <Badge variant={record.classesCompleted >= record.classesScheduled ? "default" : "secondary"} className="ml-1">
                          {record.classesCompleted} {language === "th" ? "คาบ" : "classes"}
                        </Badge>
                      </p>
                      {record.teachingDays && record.teachingDays.length > 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {language === "th" ? "วันสอน:" : "Days:"} {record.teachingDays.join(", ")}
                        </p>
                      )}
                      {record.note && (
                        <p className="text-xs text-muted-foreground mt-1 italic">
                          {record.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setWeeklyHistoryDialog(null)}>
              {t.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!archiveWeekDialog} onOpenChange={(open) => !open && setArchiveWeekDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Archive className="h-5 w-5" />
              {language === "th" ? "จบสัปดาห์และเริ่มสัปดาห์ใหม่" : "End Week and Start New Week"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {archiveWeekDialog && (
                <div className="space-y-2 text-left">
                  <p>{archiveWeekDialog.teacherName}</p>
                  <p>
                    {language === "th" ? "สัปดาห์:" : "Week:"} {archiveWeekDialog.schedule.weekStartDate} - {archiveWeekDialog.schedule.weekEndDate}
                  </p>
                  <p>
                    {language === "th" ? "วันที่กำหนดสอน:" : "Scheduled days:"} {archiveWeekDialog.schedule.teachingDays?.length || 0}
                  </p>
                  <p>
                    {language === "th" 
                      ? "การกดยืนยันจะบันทึกข้อมูลสัปดาห์นี้และเริ่มสัปดาห์ใหม่โดยอัตโนมัติ" 
                      : "Confirming will save this week's data and automatically start a new week."}
                  </p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-archive-week">
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleArchiveWeek}
              disabled={archivingWeek}
              data-testid="button-confirm-archive-week"
            >
              {archivingWeek ? t.loading : (language === "th" ? "ยืนยัน" : "Confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!editingLeaveDate} onOpenChange={(open) => {
        if (!open) {
          setEditingLeaveDate(null);
          setNewLeaveDate("");
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {language === "th" ? "แก้ไขวันที่ลา" : "Edit Leave Date"}
            </DialogTitle>
          </DialogHeader>
          {editingLeaveDate && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{editingLeaveDate.studentName}</p>
                <p className="text-sm text-muted-foreground">{editingLeaveDate.studentCode}</p>
                <p className="text-sm mt-1">
                  {language === "th" ? "คาบที่" : "Session"}: {editingLeaveDate.sessionNumber}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{language === "th" ? "วันที่ลา" : "Leave Date"}</Label>
                <Input
                  type="date"
                  value={newLeaveDate}
                  onChange={(e) => setNewLeaveDate(e.target.value)}
                  data-testid="input-edit-leave-date"
                />
                <p className="text-xs text-muted-foreground">
                  {language === "th" ? "ปล่อยว่างเพื่อลบวันที่ลา" : "Leave empty to remove leave date"}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setEditingLeaveDate(null);
                setNewLeaveDate("");
              }} 
              disabled={savingLeaveDate}
              data-testid="button-cancel-edit-leave-date"
            >
              {t.cancel}
            </Button>
            <Button 
              onClick={handleSaveLeaveDate} 
              disabled={savingLeaveDate}
              data-testid="button-save-leave-date"
            >
              {savingLeaveDate ? t.loading : t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingSessionNumber} onOpenChange={(open) => {
        if (!open) {
          setEditingSessionNumber(null);
          setNewSessionNumber(1);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {language === "th" ? "แก้ไขหมายเลขคาบ" : "Edit Session Number"}
            </DialogTitle>
          </DialogHeader>
          {editingSessionNumber && (
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{editingSessionNumber.studentName}</p>
                <p className="text-sm text-muted-foreground">{editingSessionNumber.studentCode}</p>
                <p className="text-sm mt-1">
                  {language === "th" ? "คาบปัจจุบัน:" : "Current session:"} {editingSessionNumber.currentSessionNumber}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{language === "th" ? "หมายเลขคาบใหม่" : "New Session Number"}</Label>
                <Input
                  type="number"
                  min={1}
                  value={newSessionNumber}
                  onChange={(e) => setNewSessionNumber(parseInt(e.target.value) || 1)}
                  data-testid="input-edit-session-number"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setEditingSessionNumber(null);
                setNewSessionNumber(1);
              }} 
              disabled={savingSessionNumber}
              data-testid="button-cancel-edit-session"
            >
              {t.cancel}
            </Button>
            <Button 
              onClick={handleSaveSessionNumber} 
              disabled={savingSessionNumber || newSessionNumber < 1}
              data-testid="button-save-session-number"
            >
              {savingSessionNumber ? t.loading : t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={bulkDeleteDialogOpen} onOpenChange={(open) => {
        if (!open) setBulkDeleteDialogOpen(false);
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === "th" ? "ยืนยันการลบหลายรายการ" : "Confirm Bulk Delete"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {language === "th"
                ? `ต้องการลบ ${selectedCompletions.size} รายการที่เลือกหรือไม่? ไม่สามารถกู้คืนได้`
                : `Delete ${selectedCompletions.size} selected records? This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleteLoading}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDeleteCompletions}
              disabled={bulkDeleteLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {bulkDeleteLoading ? t.loading : (language === "th" ? `ลบ ${selectedCompletions.size} รายการ` : `Delete ${selectedCompletions.size}`)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingCompletion} onOpenChange={(open) => {
        if (!open) setDeletingCompletion(null);
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === "th" ? "ยืนยันการลบ" : "Confirm Delete"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deletingCompletion && (
                <div className="space-y-2">
                  <p>{language === "th" ? "ต้องการลบรายการเรียนนี้หรือไม่?" : "Are you sure you want to delete this class record?"}</p>
                  <div className="p-3 bg-muted rounded-md mt-2">
                    <p className="font-medium">{deletingCompletion.studentName}</p>
                    <p className="text-sm">{deletingCompletion.studentCode}</p>
                    <p className="text-sm">{language === "th" ? "คาบที่" : "Session"}: {deletingCompletion.sessionNumber}</p>
                    <p className="text-sm">{language === "th" ? "วันที่" : "Date"}: {new Date(deletingCompletion.completedDate).toLocaleDateString('th-TH-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' })}</p>
                  </div>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingCompletionLoading} data-testid="button-cancel-delete-completion">
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteCompletion} 
              disabled={deletingCompletionLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-completion"
            >
              {deletingCompletionLoading ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

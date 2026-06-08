import { useState, useEffect, useMemo } from "react";
import { Calendar as CalendarIcon, Clock, User, Users, ChevronDown, ChevronUp, List, CalendarDays, Edit2, X, Plus, CheckCircle2, Loader2, Search } from "lucide-react";
import { getAllStudents, getAllTeachers, getStudentsForTeacher, batchUpdateScheduleEntries, completeClassSession, hasScheduleEntryPassed, processExpiredEntriesForStudent, type ScheduleSlotUpdate } from "@/lib/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Student, Teacher, ScheduleEntry } from "@shared/schema";

type ViewMode = "list" | "calendar";

interface EditSlotData {
  originalType: "weekly" | "one_time";
  originalDay?: string;
  originalSpecificDate?: string;
  originalTime: string;
  originalEndTime?: string;
  teacher: Teacher;
  students: Array<{ id: string; studentCode: string; displayName: string; nickname?: string }>;
}

interface CompleteClassData {
  student: { id: string; studentCode: string; displayName: string; nickname?: string };
  teacher: Teacher;
  day: string;
  time: string;
  scheduleEntryId: string;
}

interface TeacherScheduleSlot {
  type: "weekly" | "one_time";
  day?: string;
  specificDate?: string;
  time: string;
  endTime?: string;
  students: Array<{
    id: string;
    studentCode: string;
    displayName: string;
    nickname?: string;
  }>;
}

interface TeacherWithSchedule {
  teacher: Teacher;
  slots: TeacherScheduleSlot[];
  totalStudents: number;
}

function getInitials(name: string | undefined | null): string {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .filter(word => word.length > 0)
    .map(word => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';
}

export default function TeacherSchedule() {
  const { user, teacher: currentTeacher } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>("all");
  const [expandedTeachers, setExpandedTeachers] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>("calendar");
  const [searchQuery, setSearchQuery] = useState<string>("");
  
  // Edit slot state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editSlotData, setEditSlotData] = useState<EditSlotData | null>(null);
  const [editScheduleType, setEditScheduleType] = useState<"weekly" | "one_time">("weekly");
  const [editDay, setEditDay] = useState("");
  const [editSpecificDate, setEditSpecificDate] = useState<Date | undefined>(undefined);
  const [editTime, setEditTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editTeacherId, setEditTeacherId] = useState("");
  const [editStudentIds, setEditStudentIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [addStudentSearch, setAddStudentSearch] = useState("");
  const [newStudentIds, setNewStudentIds] = useState<string[]>([]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  
  // Complete class state
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [completeClassData, setCompleteClassData] = useState<CompleteClassData | null>(null);
  const [completionNote, setCompletionNote] = useState("");
  const [isCompleting, setIsCompleting] = useState(false);

  const isAdmin = user?.role === "admin";
  const isTeacher = user?.role === "teacher";
  const canEdit = isAdmin; // Only admin can edit
  const canView = isAdmin || isTeacher; // Both can view
  const canComplete = isAdmin || isTeacher; // Both can mark classes complete

  // Week starts Sunday (0) and ends Saturday (6) - for internal logic
  const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAYS_TH = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  // Display order: Monday-first (Mon, Tue, Wed, Thu, Fri, Sat, Sun)
  const DAYS_EN_DISPLAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const DAYS_TH_DISPLAY = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"];
  const DAY_ORDER: Record<string, number> = {
    "Sunday": 0, "Monday": 1, "Tuesday": 2, "Wednesday": 3, "Thursday": 4, "Friday": 5, "Saturday": 6,
    "อาทิตย์": 0, "จันทร์": 1, "อังคาร": 2, "พุธ": 3, "พฤหัสบดี": 4, "ศุกร์": 5, "เสาร์": 6,
  };

  // Helper: Get current time in Thailand UTC+7
  const getThailandNow = (): Date => {
    const now = new Date();
    return new Date(now.getTime() + (7 * 60 + now.getTimezoneOffset()) * 60000);
  };

  // Helper: Check if a slot's time has arrived (ready to be marked as complete)
  const isSlotTimeReady = (slot: TeacherScheduleSlot): boolean => {
    const thNow = getThailandNow();
    const thToEn: Record<string, string> = {
      "จันทร์": "Monday", "อังคาร": "Tuesday", "พุธ": "Wednesday",
      "พฤหัสบดี": "Thursday", "ศุกร์": "Friday", "เสาร์": "Saturday", "อาทิตย์": "Sunday",
    };

    if (slot.type === "one_time" && slot.specificDate) {
      const [year, month, day] = slot.specificDate.split('-').map(Number);
      const slotDate = new Date(year, month - 1, day);
      const todayTh = new Date(thNow.getFullYear(), thNow.getMonth(), thNow.getDate());

      if (slotDate.getTime() > todayTh.getTime()) return false; // Future date
      if (slotDate.getTime() < todayTh.getTime()) return true;  // Past date - ready

      // Same day — check time using Thailand hours/minutes
      const [slotHours, slotMinutes] = slot.time.split(':').map(Number);
      return thNow.getHours() * 60 + thNow.getMinutes() >= slotHours * 60 + slotMinutes;
    } else if (slot.day) {
      const dayName = thToEn[slot.day] || slot.day;
      const dayOrderValue = DAY_ORDER[dayName];
      if (dayOrderValue === undefined) return false;
      if (thNow.getDay() !== dayOrderValue) return false; // Not today (Thailand timezone)

      const [slotHours, slotMinutes] = slot.time.split(':').map(Number);
      return thNow.getHours() * 60 + thNow.getMinutes() >= slotHours * 60 + slotMinutes;
    }
    return false;
  };

  // Helper for calendar view cells
  const isCalendarSlotTimeReady = (dayKey: string, time: string, isOneTime?: boolean, specificDate?: string): boolean => {
    const tempSlot: TeacherScheduleSlot = {
      type: isOneTime ? "one_time" : "weekly",
      day: isOneTime ? undefined : dayKey,
      specificDate,
      time,
      students: [],
    };
    return isSlotTimeReady(tempSlot);
  };

  useEffect(() => {
    fetchData();
  }, [isAdmin, isTeacher, currentTeacher?.id]);

  // Process expired entries automatically on load
  useEffect(() => {
    let isMounted = true;
    
    async function processExpiredEntries() {
      if (!students.length || !teachers.length) return;
      
      const getTeacher = (teacherId: string) => teachers.find(t => t.id === teacherId);
      
      let anyProcessed = false;
      
      for (const student of students) {
        if (!isMounted) return;
        const processedIds = await processExpiredEntriesForStudent(student, getTeacher);
        if (processedIds.length > 0) {
          console.log(`Auto-processed ${processedIds.length} expired entries for student ${student.studentCode}`);
          anyProcessed = true;
        }
      }
      
      // Refresh data after processing all students
      if (anyProcessed && isMounted) {
        fetchData();
      }
    }
    
    processExpiredEntries();
    
    return () => { isMounted = false; };
  }, [students, teachers]);

  async function fetchData() {
    setLoading(true);
    try {
      if (isAdmin) {
        // Admin sees all students and all teachers
        const [studentsData, teachersData] = await Promise.all([
          getAllStudents(),
          getAllTeachers(),
        ]);
        setStudents(studentsData.filter(s => s.status === "active"));
        setTeachers(teachersData.filter(t => t.status === "active"));
      } else if (isTeacher && currentTeacher?.id) {
        // Teacher sees only their own students
        const studentsData = await getStudentsForTeacher(currentTeacher.id);
        setStudents(studentsData.filter(s => s.status === "active"));
        // Only set the current teacher (for filtering)
        setTeachers([currentTeacher]);
        // Auto-select their own teacher ID
        setSelectedTeacherId(currentTeacher.id);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }

  const teachersWithSchedule = useMemo<TeacherWithSchedule[]>(() => {
    const result: TeacherWithSchedule[] = [];

    for (const teacher of teachers) {
      const slotMap = new Map<string, TeacherScheduleSlot>();
      const uniqueStudents = new Set<string>();

      for (const student of students) {
        const entries: ScheduleEntry[] = [];

        if (student.scheduleEntries && student.scheduleEntries.length > 0) {
          entries.push(...student.scheduleEntries.filter(e => e.teacherId === teacher.id));
        } else if (student.teacherId === teacher.id && student.scheduleDay && student.scheduleTime) {
          entries.push({
            id: 'legacy',
            type: 'weekly' as const,
            day: student.scheduleDay,
            time: student.scheduleTime,
            teacherId: teacher.id,
          });
        }

        for (const entry of entries) {
          const entryType = entry.type || "weekly";
          
          // For weekly entries, require day and time
          // For one_time entries, require specificDate and time
          if (entryType === "weekly" && (!entry.day || !entry.time)) continue;
          if (entryType === "one_time" && (!entry.specificDate || !entry.time)) continue;
          
          // Filter out expired one-time entries
          if (entryType === "one_time" && entry.specificDate && 
              hasScheduleEntryPassed(entry.specificDate, entry.time, entry.endTime)) {
            continue;
          }
          
          const slotKey = entryType === "weekly" 
            ? `weekly-${entry.day}-${entry.time}`
            : `one_time-${entry.specificDate}-${entry.time}`;
            
          if (!slotMap.has(slotKey)) {
            slotMap.set(slotKey, {
              type: entryType,
              day: entry.day,
              specificDate: entry.specificDate,
              time: entry.time,
              endTime: entry.endTime,
              students: [],
            });
          }
          
          const slot = slotMap.get(slotKey)!;
          if (!slot.students.find(s => s.id === student.id)) {
            slot.students.push({
              id: student.id,
              studentCode: student.studentCode,
              displayName: student.displayName,
              nickname: student.nickname,
            });
            uniqueStudents.add(student.id);
          }
        }
      }

      const slots = Array.from(slotMap.values()).sort((a, b) => {
        // Sort one_time entries first by date, then weekly by day
        if (a.type === "one_time" && b.type === "weekly") return -1;
        if (a.type === "weekly" && b.type === "one_time") return 1;
        
        if (a.type === "one_time" && b.type === "one_time") {
          // Sort by specific date
          const dateCompare = (a.specificDate || "").localeCompare(b.specificDate || "");
          if (dateCompare !== 0) return dateCompare;
          return a.time.localeCompare(b.time);
        }
        
        // Both are weekly - sort by day of week
        const dayDiff = (DAY_ORDER[a.day || ""] ?? 7) - (DAY_ORDER[b.day || ""] ?? 7);
        if (dayDiff !== 0) return dayDiff;
        return a.time.localeCompare(b.time);
      });

      if (slots.length > 0 || uniqueStudents.size > 0) {
        result.push({
          teacher,
          slots,
          totalStudents: uniqueStudents.size,
        });
      }
    }

    return result.sort((a, b) => b.totalStudents - a.totalStudents);
  }, [students, teachers]);

  const filteredTeachers = useMemo(() => {
    if (selectedTeacherId === "all") return teachersWithSchedule;
    return teachersWithSchedule.filter(t => t.teacher.id === selectedTeacherId);
  }, [teachersWithSchedule, selectedTeacherId]);

  // Normalize any day string to English canonical key
  const normalizeDay = (day: string): string => {
    const thToEn: Record<string, string> = {
      "จันทร์": "Monday", "อังคาร": "Tuesday", "พุธ": "Wednesday",
      "พฤหัสบดี": "Thursday", "ศุกร์": "Friday", "เสาร์": "Saturday", "อาทิตย์": "Sunday",
    };
    return thToEn[day] || day;
  };

  // Helper to get weekday name from ISO date string (timezone-safe)
  const getWeekdayFromDate = (dateStr: string): string => {
    // Parse as local date to avoid timezone shift issues
    // "YYYY-MM-DD" parsed with new Date() is treated as UTC, which can shift the day
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day); // month is 0-indexed
    const dayIndex = date.getDay(); // 0 = Sunday, 1 = Monday, etc.
    return DAYS_EN[dayIndex]; // Use correct index: 0=Sunday, 1=Monday, ..., 6=Saturday
  };

  // Build calendar grid data - all unique time slots and day/time mapping (weekly + one_time)
  const calendarData = useMemo(() => {
    const timeSet = new Set<string>();
    const gridMap = new Map<string, Array<{ teacher: Teacher; students: TeacherScheduleSlot['students']; isOneTime?: boolean; specificDate?: string; endTime?: string }>>();

    for (const { teacher, slots } of filteredTeachers) {
      for (const slot of slots) {
        let canonicalDay: string | undefined;
        
        if (slot.type === "weekly" && slot.day) {
          // Weekly entry - use day directly
          canonicalDay = normalizeDay(slot.day);
        } else if (slot.type === "one_time" && slot.specificDate) {
          // One-time entry - derive weekday from specificDate
          canonicalDay = getWeekdayFromDate(slot.specificDate);
        } else {
          continue; // Skip invalid entries
        }
        
        timeSet.add(slot.time);
        const key = `${canonicalDay}-${slot.time}`;
        if (!gridMap.has(key)) {
          gridMap.set(key, []);
        }
        gridMap.get(key)!.push({ 
          teacher, 
          students: slot.students,
          isOneTime: slot.type === "one_time",
          specificDate: slot.specificDate,
          endTime: slot.endTime,
        });
      }
    }

    const sortedTimes = Array.from(timeSet).sort((a, b) => a.localeCompare(b));
    // Use Monday-first display order for headers, keep English keys for lookup
    const dayLabels = language === "th" ? DAYS_TH_DISPLAY : DAYS_EN_DISPLAY;

    return { times: sortedTimes, dayKeys: DAYS_EN_DISPLAY, dayLabels, gridMap };
  }, [filteredTeachers, language]);
  
  // Get one-time (specific date) entries for display
  const oneTimeEntries = useMemo(() => {
    const entries: Array<{ teacher: Teacher; slot: TeacherScheduleSlot }> = [];
    
    for (const { teacher, slots } of filteredTeachers) {
      for (const slot of slots) {
        if (slot.type === "one_time" && slot.specificDate) {
          entries.push({ teacher, slot });
        }
      }
    }
    
    // Sort by date
    return entries.sort((a, b) => 
      (a.slot.specificDate || "").localeCompare(b.slot.specificDate || "")
    );
  }, [filteredTeachers]);
  
  // Format date for display (CE calendar)
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const toggleExpand = (teacherId: string) => {
    setExpandedTeachers(prev => {
      const next = new Set(prev);
      if (next.has(teacherId)) {
        next.delete(teacherId);
      } else {
        next.add(teacherId);
      }
      return next;
    });
  };

  const openEditDialog = (
    teacher: Teacher, 
    day: string | undefined, 
    time: string, 
    slotStudents: EditSlotData['students'],
    scheduleType: "weekly" | "one_time" = "weekly",
    specificDate?: string,
    endTime?: string
  ) => {
    const canonicalDay = day ? normalizeDay(day) : undefined;
    setEditSlotData({
      originalType: scheduleType,
      originalDay: canonicalDay,
      originalSpecificDate: specificDate,
      originalTime: time,
      originalEndTime: endTime,
      teacher,
      students: slotStudents,
    });
    setEditScheduleType(scheduleType);
    setEditDay(canonicalDay || "Monday");
    setEditSpecificDate(specificDate ? new Date(specificDate) : undefined);
    setEditTime(time);
    setEditEndTime(endTime || "");
    setEditTeacherId(teacher.id);
    setEditStudentIds(slotStudents.map(s => s.id));
    setNewStudentIds([]);
    setAddStudentSearch("");
    setCalendarOpen(false);
    setEditDialogOpen(true);
  };

  const closeEditDialog = () => {
    setEditDialogOpen(false);
    setEditSlotData(null);
    setEditScheduleType("weekly");
    setEditSpecificDate(undefined);
    setNewStudentIds([]);
    setAddStudentSearch("");
    setCalendarOpen(false);
  };

  // Get available students for adding (not already in slot)
  const availableStudentsToAdd = useMemo(() => {
    if (!editSlotData) return [];
    const existingIds = new Set([...editStudentIds, ...newStudentIds]);
    return students.filter(s => 
      !existingIds.has(s.id) &&
      (addStudentSearch === "" || 
       s.displayName.toLowerCase().includes(addStudentSearch.toLowerCase()) ||
       s.nickname?.toLowerCase().includes(addStudentSearch.toLowerCase()) ||
       s.studentCode.toLowerCase().includes(addStudentSearch.toLowerCase()))
    ).slice(0, 5);
  }, [students, editStudentIds, newStudentIds, addStudentSearch, editSlotData]);

  const addNewStudent = (studentId: string) => {
    setNewStudentIds(prev => [...prev, studentId]);
    setAddStudentSearch("");
  };

  const removeStudentFromEdit = (studentId: string) => {
    setEditStudentIds(prev => prev.filter(id => id !== studentId));
  };

  // Format date as ISO string (YYYY-MM-DD)
  const formatDateToISO = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleSaveSlot = async () => {
    if (!editSlotData) return;
    
    // Validate for one_time type
    if (editScheduleType === "one_time" && !editSpecificDate) {
      toast({ title: language === "th" ? "กรุณาเลือกวันที่" : "Please select a date", variant: "destructive" });
      return;
    }

    if (editEndTime && editEndTime <= editTime) {
      toast({ title: language === "th" ? "เวลาจบต้องมากกว่าเวลาเริ่ม" : "End time must be after start time", variant: "destructive" });
      return;
    }

    const newSpecificDateStr = editSpecificDate ? formatDateToISO(editSpecificDate) : undefined;
    
    setIsSaving(true);
    try {
      const updates: ScheduleSlotUpdate[] = [];
      
      // Process each originally assigned student
      for (const originalStudent of editSlotData.students) {
        const student = students.find(s => s.id === originalStudent.id);
        if (!student) continue;
        
        const currentEntries = student.scheduleEntries || [];
        const isStillInSlot = editStudentIds.includes(student.id);
        
        let updatedEntries = [...currentEntries];
        
        // Find the matching entry for this slot based on original type
        let entryIndex = -1;
        if (editSlotData.originalType === "one_time" && editSlotData.originalSpecificDate) {
          entryIndex = updatedEntries.findIndex(e => 
            e.type === "one_time" &&
            e.specificDate === editSlotData.originalSpecificDate && 
            e.time === editSlotData.originalTime &&
            e.teacherId === editSlotData.teacher.id
          );
        } else {
          entryIndex = updatedEntries.findIndex(e => 
            (e.type === "weekly" || !e.type) &&
            e.day && normalizeDay(e.day) === editSlotData.originalDay && 
            e.time === editSlotData.originalTime &&
            e.teacherId === editSlotData.teacher.id
          );
        }
        
        if (isStillInSlot) {
          // Update the entry with new values
          if (entryIndex >= 0) {
            if (editScheduleType === "one_time") {
              updatedEntries[entryIndex] = {
                ...updatedEntries[entryIndex],
                type: "one_time",
                day: undefined,
                specificDate: newSpecificDateStr,
                time: editTime,
                endTime: editEndTime || undefined,
                teacherId: editTeacherId,
              };
            } else {
              updatedEntries[entryIndex] = {
                ...updatedEntries[entryIndex],
                type: "weekly",
                day: editDay,
                specificDate: undefined,
                time: editTime,
                endTime: editEndTime || undefined,
                teacherId: editTeacherId,
              };
            }
          }
        } else {
          // Remove the entry (student removed from slot)
          if (entryIndex >= 0) {
            updatedEntries.splice(entryIndex, 1);
          }
        }
        
        // Check if legacy fields need updating
        const firstEntry = updatedEntries[0];
        updates.push({
          studentId: student.id,
          updatedEntries,
          legacyDay: firstEntry?.day,
          legacyTime: firstEntry?.time,
          legacyTeacherId: firstEntry?.teacherId,
        });
      }
      
      // Process newly added students
      for (const newStudentId of newStudentIds) {
        const student = students.find(s => s.id === newStudentId);
        if (!student) continue;
        
        const currentEntries = student.scheduleEntries || [];
        
        // Check for duplicate - skip if student already has this exact slot
        let alreadyHasSlot = false;
        if (editScheduleType === "one_time") {
          alreadyHasSlot = currentEntries.some(e => 
            e.type === "one_time" &&
            e.specificDate === newSpecificDateStr && 
            e.time === editTime &&
            e.teacherId === editTeacherId
          );
        } else {
          alreadyHasSlot = currentEntries.some(e => 
            (e.type === "weekly" || !e.type) &&
            e.day && normalizeDay(e.day) === normalizeDay(editDay) && 
            e.time === editTime &&
            e.teacherId === editTeacherId
          );
        }
        
        if (alreadyHasSlot) {
          console.log(`Student ${student.studentCode} already has this slot, skipping`);
          continue;
        }
        
        const newEntry: ScheduleEntry = editScheduleType === "one_time" 
          ? {
              id: `${Date.now()}-${newStudentId.slice(0, 8)}`,
              type: 'one_time' as const,
              specificDate: newSpecificDateStr,
              time: editTime,
              endTime: editEndTime || undefined,
              teacherId: editTeacherId,
            }
          : {
              id: `${Date.now()}-${newStudentId.slice(0, 8)}`,
              type: 'weekly' as const,
              day: editDay,
              time: editTime,
              endTime: editEndTime || undefined,
              teacherId: editTeacherId,
            };
        
        const updatedEntries = [...currentEntries, newEntry];
        const firstEntry = updatedEntries[0];
        
        updates.push({
          studentId: student.id,
          updatedEntries,
          legacyDay: firstEntry?.day,
          legacyTime: firstEntry?.time,
          legacyTeacherId: firstEntry?.teacherId,
        });
      }
      
      await batchUpdateScheduleEntries(updates);
      await fetchData();
      toast({ title: t.savedSuccessfully });
      closeEditDialog();
    } catch (error) {
      console.error("Error saving slot:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  // Find scheduleEntryId for a student in a specific slot (weekly)
  const findScheduleEntryIdWeekly = (studentId: string, day: string, time: string, teacherId: string): string => {
    const student = students.find(s => s.id === studentId);
    if (!student) return "legacy";
    
    const entries = student.scheduleEntries || [];
    const entry = entries.find(e => 
      (e.type === "weekly" || !e.type) &&
      e.day && normalizeDay(e.day) === normalizeDay(day) && 
      e.time === time && 
      e.teacherId === teacherId
    );
    
    return entry?.id || "legacy";
  };
  
  // Find scheduleEntryId for a student in a specific slot (one_time)
  const findScheduleEntryIdOneTime = (studentId: string, specificDate: string, time: string, teacherId: string): string => {
    const student = students.find(s => s.id === studentId);
    if (!student) return "legacy";
    
    const entries = student.scheduleEntries || [];
    const entry = entries.find(e => 
      e.type === "one_time" &&
      e.specificDate === specificDate && 
      e.time === time && 
      e.teacherId === teacherId
    );
    
    return entry?.id || "legacy";
  };

  const openCompleteDialog = (
    studentData: { id: string; studentCode: string; displayName: string; nickname?: string },
    teacher: Teacher,
    day: string,
    time: string
  ) => {
    const scheduleEntryId = findScheduleEntryIdWeekly(studentData.id, day, time, teacher.id);
    setCompleteClassData({
      student: studentData,
      teacher,
      day: normalizeDay(day),
      time,
      scheduleEntryId,
    });
    setCompletionNote("");
    setCompleteDialogOpen(true);
  };
  
  // Open complete dialog from a slot (handles both weekly and one_time)
  const openCompleteDialogFromSlot = (
    studentData: { id: string; studentCode: string; displayName: string; nickname?: string },
    teacher: Teacher,
    slot: TeacherScheduleSlot
  ) => {
    let scheduleEntryId: string;
    let dayValue: string;
    
    if (slot.type === "one_time" && slot.specificDate) {
      scheduleEntryId = findScheduleEntryIdOneTime(studentData.id, slot.specificDate, slot.time, teacher.id);
      // Keep the ISO date for validation, display formatting happens in dialog
      dayValue = slot.specificDate;
    } else if (slot.day) {
      scheduleEntryId = findScheduleEntryIdWeekly(studentData.id, slot.day, slot.time, teacher.id);
      dayValue = normalizeDay(slot.day);
    } else {
      return; // Invalid slot
    }
    
    setCompleteClassData({
      student: studentData,
      teacher,
      day: dayValue,
      time: slot.time,
      scheduleEntryId,
    });
    setCompletionNote("");
    setCompleteDialogOpen(true);
  };

  const closeCompleteDialog = () => {
    setCompleteDialogOpen(false);
    setCompleteClassData(null);
    setCompletionNote("");
  };

  const handleCompleteClass = async () => {
    if (!completeClassData || !user) return;
    
    setIsCompleting(true);
    try {
      const confirmerId = isAdmin ? user.uid : (currentTeacher?.id || user.uid);
      const result = await completeClassSession({
        studentId: completeClassData.student.id,
        scheduleEntryId: completeClassData.scheduleEntryId,
        day: completeClassData.day,
        time: completeClassData.time,
        teacherId: completeClassData.teacher.id,
        teacherCode: completeClassData.teacher.teacherCode,
        teacherName: completeClassData.teacher.displayName,
        confirmedBy: confirmerId,
        confirmedByRole: isAdmin ? "admin" : "teacher",
        note: completionNote || undefined,
      });
      
      if (result.success) {
        toast({ title: t.classCompleted });
        await fetchData();
        closeCompleteDialog();
      } else {
        // Show specific error message for classNotStarted
        const errorMessage = result.message === "classNotStarted" ? t.classNotStarted : t.error;
        toast({ title: errorMessage, variant: "destructive" });
      }
    } catch (error) {
      console.error("Error completing class:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setIsCompleting(false);
    }
  };

  if (!canView) {
    return (
      <div className="p-4">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">{t.noData}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl font-bold flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            {language === "th" ? "ตารางสอนครู" : "Teacher Schedule"}
          </h1>
          {isTeacher && (
            <Badge variant="secondary">
              {language === "th" ? "ดูอย่างเดียว" : "View only"}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex rounded-md border">
            <Button
              variant={viewMode === "calendar" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("calendar")}
              className="rounded-r-none"
              data-testid="button-view-calendar"
            >
              <CalendarDays className="h-4 w-4 mr-1" />
              {language === "th" ? "ปฏิทิน" : "Calendar"}
            </Button>
            <Button
              variant={viewMode === "list" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("list")}
              className="rounded-l-none"
              data-testid="button-view-list"
            >
              <List className="h-4 w-4 mr-1" />
              {language === "th" ? "รายการ" : "List"}
            </Button>
          </div>
          {isAdmin && (
            <>
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={language === "th" ? "ค้นหาชื่อ..." : "Search name..."}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 w-[160px]"
                  data-testid="input-search-teacher"
                />
              </div>
              <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
                <SelectTrigger className="w-[200px]" data-testid="select-teacher-filter">
                  <SelectValue placeholder={t.selectTeacher} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t.all} ({teachersWithSchedule.length})</SelectItem>
                  {teachers
                    .filter(teacher => teacher.id)
                    .filter(teacher => {
                      if (!searchQuery.trim()) return true;
                      const query = searchQuery.toLowerCase();
                      return (
                        teacher.displayName?.toLowerCase().includes(query) ||
                        teacher.nickname?.toLowerCase().includes(query) ||
                        teacher.teacherCode?.toLowerCase().includes(query)
                      );
                    })
                    .map(teacher => (
                      <SelectItem key={teacher.id} value={teacher.id}>
                        {teacher.displayName} ({teacher.teacherCode})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      </div>

      {filteredTeachers.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <Users className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
            <p className="text-muted-foreground">
              {language === "th" ? "ยังไม่มีตารางสอน" : "No teaching schedule found"}
            </p>
          </CardContent>
        </Card>
      ) : viewMode === "calendar" ? (
        <Card data-testid="calendar-view">
          <CardContent className="p-0">
            <ScrollArea className="w-full">
              <div className="min-w-[800px]">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 bg-card border-b border-r p-3 text-left text-sm font-medium text-muted-foreground min-w-[80px]">
                        <Clock className="h-4 w-4 inline mr-1" />
                        {language === "th" ? "เวลา" : "Time"}
                      </th>
                      {calendarData.dayLabels.map((dayLabel, idx) => (
                        <th key={calendarData.dayKeys[idx]} className="border-b p-3 text-center text-sm font-medium min-w-[120px]">
                          {dayLabel}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {calendarData.times.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-muted-foreground">
                          {language === "th" ? "ยังไม่มีตารางสอน" : "No schedule data"}
                        </td>
                      </tr>
                    ) : (
                      calendarData.times.map(time => (
                        <tr key={time} className="border-b last:border-b-0">
                          <td className="sticky left-0 z-10 bg-card border-r p-3 text-sm font-medium text-muted-foreground align-top">
                            {time}
                          </td>
                          {calendarData.dayKeys.map(dayKey => {
                            const key = `${dayKey}-${time}`;
                            const cellData = calendarData.gridMap.get(key) || [];
                            
                            return (
                              <td key={key} className="border-r last:border-r-0 p-2 align-top min-h-[80px]">
                                {cellData.length > 0 ? (
                                  <div className="space-y-2">
                                    {cellData.map(({ teacher, students: slotStudents, isOneTime, specificDate, endTime: slotEndTime }) => (
                                      <div 
                                        key={`${teacher.id}-${isOneTime ? specificDate : 'weekly'}`}
                                        className={`group p-2 rounded-md relative ${
                                          isOneTime 
                                            ? "bg-orange-500/10 border border-orange-500/30" 
                                            : "bg-primary/10 border border-primary/20"
                                        }`}
                                      >
                                        {canEdit && (
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            className="absolute top-1 right-1 h-5 w-5"
                                            onClick={() => openEditDialog(
                                              teacher, 
                                              isOneTime ? undefined : dayKey, 
                                              time, 
                                              slotStudents,
                                              isOneTime ? "one_time" : "weekly",
                                              specificDate,
                                              slotEndTime
                                            )}
                                            data-testid={`button-edit-slot-${dayKey}-${time}-${teacher.id}`}
                                          >
                                            <Edit2 className="h-3 w-3" />
                                          </Button>
                                        )}
                                        {isOneTime && specificDate && (
                                          <Badge 
                                            variant="outline" 
                                            className="text-[9px] px-1 py-0 mb-1 bg-orange-500/20 border-orange-500/40"
                                          >
                                            {formatDate(specificDate)}
                                          </Badge>
                                        )}
                                        <div className="flex items-center gap-1 mb-1">
                                          <Avatar className="h-5 w-5">
                                            <AvatarFallback className="text-[10px]">
                                              {getInitials(teacher.displayName)}
                                            </AvatarFallback>
                                          </Avatar>
                                          <span className="text-xs font-medium truncate">
                                            {teacher.nickname || teacher.displayName}
                                          </span>
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                          {slotStudents.slice(0, 3).map(student => (
                                            <div key={student.id} className="flex items-center gap-0.5">
                                              <Badge 
                                                variant="secondary"
                                                className="text-[10px] px-1 py-0"
                                              >
                                                {student.nickname || student.displayName.split(' ')[0]}
                                              </Badge>
                                              {isCalendarSlotTimeReady(dayKey, time, isOneTime, specificDate) ? (
                                                canComplete && (
                                                  <Button
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-4 w-4 p-0 text-green-600 dark:text-green-400"
                                                    onClick={() => isOneTime && specificDate 
                                                      ? openCompleteDialogFromSlot(student, teacher, { type: "one_time", specificDate, time, students: slotStudents })
                                                      : openCompleteDialog(student, teacher, dayKey, time)
                                                    }
                                                    data-testid={`button-complete-${student.id}-${dayKey}-${time}`}
                                                  >
                                                    <CheckCircle2 className="h-3 w-3" />
                                                  </Button>
                                                )
                                              ) : null}
                                            </div>
                                          ))}
                                          {slotStudents.length > 3 && (
                                            <Badge variant="outline" className="text-[10px] px-1 py-0">
                                              +{slotStudents.length - 3}
                                            </Badge>
                                          )}
                                          {!isCalendarSlotTimeReady(dayKey, time, isOneTime, specificDate) && (
                                            <Badge variant="outline" className="text-[9px] px-1 py-0 text-orange-600 dark:text-orange-400 border-orange-300 ml-auto">
                                              {t.waitingToTeach}
                                            </Badge>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="h-16" />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredTeachers.map(({ teacher, slots, totalStudents }) => {
            const isExpanded = expandedTeachers.has(teacher.id);
            const displaySlots = isExpanded ? slots : slots.slice(0, 3);

            return (
              <Card key={teacher.id} data-testid={`card-teacher-schedule-${teacher.id}`}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarFallback>{getInitials(teacher.displayName)}</AvatarFallback>
                      </Avatar>
                      <div>
                        <CardTitle className="text-base">{teacher.displayName}</CardTitle>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Badge variant="secondary">{teacher.teacherCode}</Badge>
                          {teacher.location && <span>{teacher.location}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        <Users className="h-3 w-3 mr-1" />
                        {totalStudents} {language === "th" ? "คน" : "students"}
                      </Badge>
                      <Badge variant="outline">
                        <CalendarIcon className="h-3 w-3 mr-1" />
                        {slots.length} {language === "th" ? "ช่วงเวลา" : "slots"}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {displaySlots.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      {language === "th" ? "ยังไม่มีตารางสอน" : "No schedule set"}
                    </p>
                  ) : (
                    displaySlots.map((slot, idx) => (
                      <div 
                        key={`${slot.type}-${slot.day || slot.specificDate}-${slot.time}-${idx}`}
                        className="flex items-start gap-3 p-3 rounded-md bg-muted/50 relative"
                      >
                        {canEdit && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="absolute top-2 right-2 h-6 w-6"
                            onClick={() => openEditDialog(
                              teacher, 
                              slot.day, 
                              slot.time, 
                              slot.students,
                              slot.type,
                              slot.specificDate,
                              slot.endTime
                            )}
                            data-testid={`button-edit-list-slot-${slot.day || slot.specificDate}-${slot.time}-${teacher.id}`}
                          >
                            <Edit2 className="h-3 w-3" />
                          </Button>
                        )}
                        <div className="flex flex-col items-center min-w-[100px]">
                          {slot.type === "one_time" ? (
                            <>
                              <Badge variant="outline" className="text-xs mb-1">{t.oneTimeClass}</Badge>
                              <span className="text-sm font-medium">{formatDate(slot.specificDate || "")}</span>
                            </>
                          ) : (
                            <span className="text-sm font-medium">{slot.day}</span>
                          )}
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {slot.time}{slot.endTime ? ` - ${slot.endTime}` : ""}
                          </div>
                        </div>
                        <div className="flex-1 pr-8">
                          <div className="flex flex-wrap gap-2 items-center">
                            {slot.students.map(student => (
                              <div key={student.id} className="flex items-center gap-1">
                                <Badge 
                                  variant="secondary"
                                  className="text-xs"
                                >
                                  <User className="h-3 w-3 mr-1" />
                                  {student.nickname || student.displayName}
                                  <span className="ml-1 opacity-70">({student.studentCode})</span>
                                </Badge>
                                {isSlotTimeReady(slot) ? (
                                  canComplete && (
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-6 w-6 text-green-600 dark:text-green-400"
                                      onClick={() => openCompleteDialogFromSlot(student, teacher, slot)}
                                      data-testid={`button-complete-list-${student.id}-${slot.day || slot.specificDate}-${slot.time}`}
                                    >
                                      <CheckCircle2 className="h-4 w-4" />
                                    </Button>
                                  )
                                ) : null}
                              </div>
                            ))}
                            {!isSlotTimeReady(slot) && (
                              <Badge variant="outline" className="text-xs text-orange-600 dark:text-orange-400 border-orange-300">
                                <Loader2 className="h-3 w-3 mr-1" />
                                {t.waitingToTeach}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  
                  {slots.length > 3 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      onClick={() => toggleExpand(teacher.id)}
                      data-testid={`button-expand-${teacher.id}`}
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="h-4 w-4 mr-1" />
                          {language === "th" ? "แสดงน้อยลง" : "Show less"}
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-4 w-4 mr-1" />
                          {language === "th" ? `แสดงทั้งหมด (${slots.length})` : `Show all (${slots.length})`}
                        </>
                      )}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit2 className="h-5 w-5" />
              {t.editScheduleSlot}
            </DialogTitle>
            <DialogDescription>
              {editSlotData && (
                <span>
                  {editSlotData.teacher.displayName} - {editSlotData.originalType === "one_time" && editSlotData.originalSpecificDate 
                    ? formatDate(editSlotData.originalSpecificDate) 
                    : editSlotData.originalDay} {editSlotData.originalTime}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          
          {editSlotData && (
            <div className="space-y-4">
              {/* Schedule Type Toggle */}
              <div className="space-y-2">
                <Label>{t.scheduleType}</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={editScheduleType === "weekly" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setEditScheduleType("weekly")}
                    className="flex-1"
                    data-testid="button-type-weekly"
                  >
                    {t.weekly}
                  </Button>
                  <Button
                    type="button"
                    variant={editScheduleType === "one_time" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setEditScheduleType("one_time")}
                    className="flex-1"
                    data-testid="button-type-specific"
                  >
                    {t.specificDate}
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {editScheduleType === "weekly" ? (
                  <div className="space-y-2">
                    <Label>{t.changeDay}</Label>
                    <Select value={editDay} onValueChange={setEditDay}>
                      <SelectTrigger data-testid="select-edit-day">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DAYS_EN.map((day, idx) => (
                          <SelectItem key={day} value={day}>
                            {language === "th" ? DAYS_TH[idx] : day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>{t.selectDay}</Label>
                    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full justify-start text-left font-normal"
                          data-testid="button-date-picker"
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {editSpecificDate ? (
                            editSpecificDate.toLocaleDateString(
                              language === "th" ? "th-TH-u-ca-gregory" : "en-US",
                              { year: "numeric", month: "short", day: "numeric" }
                            )
                          ) : (
                            <span className="text-muted-foreground">
                              {language === "th" ? "เลือกวันที่..." : "Pick a date..."}
                            </span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={editSpecificDate}
                          onSelect={(date) => {
                            setEditSpecificDate(date);
                            setCalendarOpen(false);
                          }}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                )}
                
                <div className="space-y-2">
                  <Label>{t.changeTime}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      data-testid="input-edit-time"
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      placeholder={language === "th" ? "เวลาจบ" : "End time"}
                      data-testid="input-edit-end-time"
                    />
                  </div>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>{t.changeTeacher}</Label>
                <Select value={editTeacherId} onValueChange={setEditTeacherId}>
                  <SelectTrigger data-testid="select-edit-teacher">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {teachers.filter(t => t.id).map(teacher => (
                      <SelectItem key={teacher.id} value={teacher.id}>
                        {teacher.displayName} ({teacher.teacherCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label>{t.studentsInSlot}</Label>
                <div className="space-y-2 max-h-[150px] overflow-y-auto">
                  {editSlotData.students.map(student => {
                    const isIncluded = editStudentIds.includes(student.id);
                    return (
                      <div 
                        key={student.id}
                        className={`flex items-center justify-between p-2 rounded-md border ${isIncluded ? 'bg-muted/50' : 'bg-destructive/10 opacity-60'}`}
                      >
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4" />
                          <span className="text-sm">
                            {student.nickname || student.displayName}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {student.studentCode}
                          </Badge>
                        </div>
                        <Button
                          size="icon"
                          variant={isIncluded ? "ghost" : "outline"}
                          onClick={() => {
                            if (isIncluded) {
                              removeStudentFromEdit(student.id);
                            } else {
                              setEditStudentIds(prev => [...prev, student.id]);
                            }
                          }}
                          data-testid={`button-toggle-student-${student.id}`}
                        >
                          {isIncluded ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        </Button>
                      </div>
                    );
                  })}
                  {newStudentIds.map(studentId => {
                    const student = students.find(s => s.id === studentId);
                    if (!student) return null;
                    return (
                      <div 
                        key={student.id}
                        className="flex items-center justify-between p-2 rounded-md border bg-primary/10 border-primary/30"
                      >
                        <div className="flex items-center gap-2">
                          <Plus className="h-4 w-4 text-primary" />
                          <span className="text-sm">
                            {student.nickname || student.displayName}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {student.studentCode}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            {language === "th" ? "ใหม่" : "New"}
                          </Badge>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setNewStudentIds(prev => prev.filter(id => id !== studentId))}
                          data-testid={`button-remove-new-student-${studentId}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>{language === "th" ? "เพิ่มนักเรียน" : "Add Student"}</Label>
                <Input
                  placeholder={language === "th" ? "ค้นหานักเรียน..." : "Search student..."}
                  value={addStudentSearch}
                  onChange={(e) => setAddStudentSearch(e.target.value)}
                  data-testid="input-search-add-student"
                />
                {addStudentSearch && availableStudentsToAdd.length > 0 && (
                  <div className="space-y-1 border rounded-md p-2 max-h-[120px] overflow-y-auto">
                    {availableStudentsToAdd.map(student => (
                      <div 
                        key={student.id}
                        className="flex items-center justify-between p-2 rounded-md hover-elevate cursor-pointer"
                        onClick={() => addNewStudent(student.id)}
                        data-testid={`button-add-student-${student.id}`}
                      >
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4" />
                          <span className="text-sm">
                            {student.nickname || student.displayName}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {student.studentCode}
                          </Badge>
                        </div>
                        <Plus className="h-4 w-4 text-primary" />
                      </div>
                    ))}
                  </div>
                )}
                {addStudentSearch && availableStudentsToAdd.length === 0 && (
                  <p className="text-sm text-muted-foreground p-2">
                    {language === "th" ? "ไม่พบนักเรียน" : "No students found"}
                  </p>
                )}
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={closeEditDialog} data-testid="button-cancel-edit">
                  {t.cancel}
                </Button>
                <Button 
                  onClick={handleSaveSlot} 
                  disabled={isSaving}
                  data-testid="button-save-slot"
                >
                  {isSaving ? t.saving : t.save}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={completeDialogOpen} onOpenChange={setCompleteDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              {t.completeClass}
            </DialogTitle>
            <DialogDescription>
              {completeClassData && (
                <span>
                  {completeClassData.student.nickname || completeClassData.student.displayName} ({completeClassData.student.studentCode})
                  <br />
                  {/* Format ISO date if it's a specific date (YYYY-MM-DD format), otherwise show day name */}
                  {/^\d{4}-\d{2}-\d{2}$/.test(completeClassData.day) 
                    ? formatDate(completeClassData.day) 
                    : completeClassData.day} {completeClassData.time}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t.completeClassConfirm}
            </p>
            
            <div className="space-y-2">
              <Label>{t.completionNote}</Label>
              <Textarea
                placeholder={t.completionNotePlaceholder}
                value={completionNote}
                onChange={(e) => setCompletionNote(e.target.value)}
                className="resize-none"
                rows={2}
                data-testid="input-completion-note"
              />
            </div>
          </div>
          
          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={closeCompleteDialog}
              data-testid="button-cancel-complete"
            >
              {t.cancel}
            </Button>
            <Button 
              onClick={handleCompleteClass}
              disabled={isCompleting}
              className="bg-green-600 hover:bg-green-700 text-white"
              data-testid="button-confirm-complete"
            >
              {isCompleting ? t.loading : t.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

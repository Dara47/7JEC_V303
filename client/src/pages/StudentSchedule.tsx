import { useState, useEffect, useMemo } from "react";
import { Calendar as CalendarIcon, Clock, User, List, CalendarDays, CheckCircle2, Loader2, Search } from "lucide-react";
import { getAllStudents, getAllTeachers, completeClassSession, hasScheduleEntryPassed, processExpiredEntriesForStudent } from "@/lib/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Student, Teacher, ScheduleEntry } from "@shared/schema";

type ViewMode = "list" | "calendar";

interface CompleteClassData {
  student: Student;
  teacher: Teacher;
  day: string;
  time: string;
  scheduleEntryId: string;
  isOneTime?: boolean;
  specificDate?: string;
}

interface StudentScheduleSlot {
  type: "weekly" | "one_time";
  day?: string;
  specificDate?: string;
  time: string;
  endTime?: string;
  teacher: Teacher;
  scheduleEntryId: string;
}

interface StudentWithSchedule {
  student: Student;
  slots: StudentScheduleSlot[];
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

export default function StudentSchedule() {
  const { user, student: currentStudent } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("calendar");
  const [searchQuery, setSearchQuery] = useState<string>("");
  
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [completeClassData, setCompleteClassData] = useState<CompleteClassData | null>(null);
  const [completionNote, setCompletionNote] = useState("");
  const [isCompleting, setIsCompleting] = useState(false);

  const isAdmin = user?.role === "admin";
  const isStudent = user?.role === "student";
  const canComplete = isAdmin || isStudent;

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
  const isSlotTimeReady = (slot: StudentScheduleSlot): boolean => {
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

  useEffect(() => {
    fetchData();
  }, [isAdmin, isStudent, currentStudent?.id]);

  async function fetchData() {
    setLoading(true);
    try {
      if (isAdmin) {
        const [studentsData, teachersData] = await Promise.all([
          getAllStudents(),
          getAllTeachers(),
        ]);
        setStudents(studentsData.filter(s => s.status === "active"));
        setTeachers(teachersData.filter(t => t.status === "active"));
      } else if (isStudent && currentStudent?.id) {
        const teachersData = await getAllTeachers();
        setStudents([currentStudent]);
        setTeachers(teachersData.filter(t => t.status === "active"));
        setSelectedStudentId(currentStudent.id);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }

  const normalizeDay = (day: string): string => {
    const thToEn: Record<string, string> = {
      "จันทร์": "Monday", "อังคาร": "Tuesday", "พุธ": "Wednesday",
      "พฤหัสบดี": "Thursday", "ศุกร์": "Friday", "เสาร์": "Saturday", "อาทิตย์": "Sunday",
    };
    return thToEn[day] || day;
  };

  const getWeekdayFromDate = (dateStr: string): string => {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const dayIndex = date.getDay();
    return DAYS_EN[dayIndex]; // Use correct index: 0=Sunday, 1=Monday, ..., 6=Saturday
  };

  const studentsWithSchedule = useMemo<StudentWithSchedule[]>(() => {
    const result: StudentWithSchedule[] = [];

    for (const student of students) {
      const slots: StudentScheduleSlot[] = [];
      const entries: ScheduleEntry[] = [];

      if (student.scheduleEntries && student.scheduleEntries.length > 0) {
        entries.push(...student.scheduleEntries);
      } else if (student.teacherId && student.scheduleDay && student.scheduleTime) {
        entries.push({
          id: 'legacy',
          type: 'weekly' as const,
          day: student.scheduleDay,
          time: student.scheduleTime,
          teacherId: student.teacherId,
        });
      }

      for (const entry of entries) {
        const entryType = entry.type || "weekly";
        if (entryType === "weekly" && (!entry.day || !entry.time)) continue;
        if (entryType === "one_time" && (!entry.specificDate || !entry.time)) continue;

        // Filter out expired one-time entries
        if (entryType === "one_time" && entry.specificDate && 
            hasScheduleEntryPassed(entry.specificDate, entry.time, entry.endTime)) {
          continue;
        }

        const teacher = teachers.find(t => t.id === entry.teacherId);
        if (!teacher) continue;

        slots.push({
          type: entryType,
          day: entry.day,
          specificDate: entry.specificDate,
          time: entry.time,
          endTime: entry.endTime,
          teacher,
          scheduleEntryId: entry.id,
        });
      }

      slots.sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === "weekly" ? -1 : 1;
        }
        if (a.type === "weekly" && b.type === "weekly") {
          const dayOrderA = DAY_ORDER[normalizeDay(a.day || "")] ?? 99;
          const dayOrderB = DAY_ORDER[normalizeDay(b.day || "")] ?? 99;
          if (dayOrderA !== dayOrderB) return dayOrderA - dayOrderB;
        }
        if (a.type === "one_time" && b.type === "one_time") {
          return (a.specificDate || "").localeCompare(b.specificDate || "");
        }
        return a.time.localeCompare(b.time);
      });

      if (slots.length > 0) {
        result.push({ student, slots });
      }
    }

    return result.sort((a, b) => 
      a.student.displayName.localeCompare(b.student.displayName)
    );
  }, [students, teachers]);

  const filteredStudents = useMemo(() => {
    if (selectedStudentId === "all") return studentsWithSchedule;
    return studentsWithSchedule.filter(s => s.student.id === selectedStudentId);
  }, [studentsWithSchedule, selectedStudentId]);

  const calendarData = useMemo(() => {
    const timeSet = new Set<string>();
    const gridMap = new Map<string, Array<{ student: Student; teacher: Teacher; isOneTime?: boolean; specificDate?: string; scheduleEntryId: string }>>();

    for (const { student, slots } of filteredStudents) {
      for (const slot of slots) {
        let canonicalDay: string | undefined;
        
        if (slot.type === "weekly" && slot.day) {
          canonicalDay = normalizeDay(slot.day);
        } else if (slot.type === "one_time" && slot.specificDate) {
          canonicalDay = getWeekdayFromDate(slot.specificDate);
        } else {
          continue;
        }
        
        timeSet.add(slot.time);
        const key = `${canonicalDay}-${slot.time}`;
        if (!gridMap.has(key)) {
          gridMap.set(key, []);
        }
        gridMap.get(key)!.push({ 
          student, 
          teacher: slot.teacher,
          isOneTime: slot.type === "one_time",
          specificDate: slot.specificDate,
          scheduleEntryId: slot.scheduleEntryId,
        });
      }
    }

    const sortedTimes = Array.from(timeSet).sort((a, b) => a.localeCompare(b));
    // Use Monday-first display order for headers
    const dayLabels = language === "th" ? DAYS_TH_DISPLAY : DAYS_EN_DISPLAY;

    return { times: sortedTimes, dayKeys: DAYS_EN_DISPLAY, dayLabels, gridMap };
  }, [filteredStudents, language]);

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const openCompleteDialog = (
    student: Student,
    teacher: Teacher,
    day: string,
    time: string,
    scheduleEntryId: string,
    isOneTime?: boolean,
    specificDate?: string
  ) => {
    setCompleteClassData({
      student,
      teacher,
      day: isOneTime && specificDate ? specificDate : normalizeDay(day),
      time,
      scheduleEntryId,
      isOneTime,
      specificDate,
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
      const result = await completeClassSession({
        studentId: completeClassData.student.id,
        scheduleEntryId: completeClassData.scheduleEntryId,
        day: completeClassData.day,
        time: completeClassData.time,
        teacherId: completeClassData.teacher.id,
        teacherCode: completeClassData.teacher.teacherCode,
        teacherName: completeClassData.teacher.displayName,
        confirmedBy: isAdmin ? user.uid : (currentStudent?.id || user.uid),
        confirmedByRole: isAdmin ? "admin" : "student",
        note: completionNote || undefined,
      });

      if (result.success) {
        toast({ 
          title: language === "th" ? "บันทึกสำเร็จ" : "Saved successfully",
          description: language === "th" 
            ? "บันทึกการเรียนเรียบร้อยแล้ว" 
            : "Class completion recorded"
        });
        await fetchData();
        closeCompleteDialog();
      } else {
        if (result.message === "classNotStarted") {
          toast({ 
            title: language === "th" ? "ยังไม่ถึงเวลาเรียน" : "Class time not yet", 
            variant: "destructive" 
          });
        } else if (result.message === "allClassesCompleted") {
          toast({ 
            title: language === "th" ? "เรียนครบทุกคาบแล้ว" : "All classes completed", 
            variant: "destructive" 
          });
        } else {
          toast({ title: language === "th" ? "เกิดข้อผิดพลาด" : "Error", variant: "destructive" });
        }
      }
    } catch (error) {
      console.error("Error completing class:", error);
      toast({ title: language === "th" ? "เกิดข้อผิดพลาด" : "Error", variant: "destructive" });
    } finally {
      setIsCompleting(false);
    }
  };

  const getDayLabel = (day: string): string => {
    const enToTh: Record<string, string> = {
      "Monday": "จันทร์", "Tuesday": "อังคาร", "Wednesday": "พุธ",
      "Thursday": "พฤหัสบดี", "Friday": "ศุกร์", "Saturday": "เสาร์", "Sunday": "อาทิตย์",
    };
    if (language === "th") {
      return enToTh[day] || day;
    }
    return day;
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold">
            {language === "th" ? "ตารางเรียน" : "Class Schedule"}
          </h1>
          {isStudent && (
            <Badge variant="outline" className="ml-2">
              {language === "th" ? "ดูเท่านั้น" : "View only"}
            </Badge>
          )}
        </div>
        
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center border rounded-md">
            <Button
              variant={viewMode === "calendar" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("calendar")}
              data-testid="button-view-calendar"
            >
              <CalendarDays className="h-4 w-4 mr-1" />
              {language === "th" ? "ปฏิทิน" : "Calendar"}
            </Button>
            <Button
              variant={viewMode === "list" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("list")}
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
                  data-testid="input-search-student"
                />
              </div>
              <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                <SelectTrigger className="w-[180px]" data-testid="select-student-filter">
                  <SelectValue placeholder={language === "th" ? "เลือกนักเรียน" : "Select Student"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {language === "th" ? "นักเรียนทั้งหมด" : "All Students"}
                  </SelectItem>
                  {studentsWithSchedule
                    .filter(({ student }) => {
                      if (!searchQuery.trim()) return true;
                      const query = searchQuery.toLowerCase();
                      return (
                        student.displayName?.toLowerCase().includes(query) ||
                        student.nickname?.toLowerCase().includes(query) ||
                        student.studentCode?.toLowerCase().includes(query)
                      );
                    })
                    .map(({ student }) => (
                      <SelectItem key={student.id} value={student.id}>
                        {student.nickname || student.displayName} ({student.studentCode})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      </div>

      {viewMode === "calendar" ? (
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
                          {language === "th" ? "ยังไม่มีตารางเรียน" : "No schedule data"}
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
                                    {cellData.map(({ student, teacher, isOneTime, specificDate, scheduleEntryId }) => (
                                      <div 
                                        key={`${student.id}-${isOneTime ? specificDate : 'weekly'}`}
                                        className={`group p-2 rounded-md relative ${
                                          isOneTime 
                                            ? "bg-orange-500/10 border border-orange-500/30" 
                                            : "bg-primary/10 border border-primary/20"
                                        }`}
                                      >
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
                                              {getInitials(student.displayName)}
                                            </AvatarFallback>
                                          </Avatar>
                                          <span className="text-xs font-medium truncate">
                                            {student.nickname || student.displayName}
                                          </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                          <Badge variant="secondary" className="text-[10px] px-1 py-0">
                                            <User className="h-2 w-2 mr-0.5" />
                                            {teacher.nickname || teacher.displayName}
                                          </Badge>
                                          {(() => {
                                            const tempSlot: StudentScheduleSlot = {
                                              type: isOneTime ? "one_time" : "weekly",
                                              day: isOneTime ? undefined : dayKey,
                                              specificDate,
                                              time,
                                              teacher,
                                              scheduleEntryId,
                                            };
                                            return isSlotTimeReady(tempSlot) ? (
                                              canComplete && (
                                                <Button
                                                  size="icon"
                                                  variant="ghost"
                                                  className="h-5 w-5 text-green-600 dark:text-green-400"
                                                  onClick={() => openCompleteDialog(
                                                    student, 
                                                    teacher, 
                                                    dayKey, 
                                                    time, 
                                                    scheduleEntryId,
                                                    isOneTime,
                                                    specificDate
                                                  )}
                                                  data-testid={`button-complete-${student.id}-${dayKey}-${time}`}
                                                >
                                                  <CheckCircle2 className="h-4 w-4" />
                                                </Button>
                                              )
                                            ) : (
                                              <Badge variant="outline" className="text-[9px] px-1 py-0 text-orange-600 dark:text-orange-400 border-orange-300">
                                                {t.waitingToLearn}
                                              </Badge>
                                            );
                                          })()}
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
          {filteredStudents.map(({ student, slots }) => (
            <Card key={student.id} data-testid={`card-student-schedule-${student.id}`}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-3">
                    <Avatar>
                      <AvatarFallback>{getInitials(student.displayName)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <CardTitle className="text-base">{student.displayName}</CardTitle>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Badge variant="secondary">{student.studentCode}</Badge>
                        {student.nickname && <span>{student.nickname}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">
                      <CalendarIcon className="h-3 w-3 mr-1" />
                      {slots.length} {language === "th" ? "ช่วงเวลา" : "slots"}
                    </Badge>
                    <Badge variant="outline">
                      {student.completedClasses || 0}/{student.totalClasses || 0} {language === "th" ? "คาบ" : "classes"}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {slots.map((slot, index) => (
                  <div 
                    key={index}
                    className={`flex items-center justify-between p-3 rounded-md ${
                      slot.type === "one_time" 
                        ? "bg-orange-500/10 border border-orange-500/30" 
                        : "bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="text-center min-w-[60px]">
                        {slot.type === "one_time" && slot.specificDate ? (
                          <>
                            <Badge variant="outline" className="text-xs bg-orange-500/20 border-orange-500/40">
                              {language === "th" ? "ครั้งเดียว" : "One-time"}
                            </Badge>
                            <div className="text-sm font-medium mt-1">
                              {formatDate(slot.specificDate)}
                            </div>
                          </>
                        ) : (
                          <div className="text-sm font-medium">
                            {getDayLabel(normalizeDay(slot.day || ""))}
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                          <Clock className="h-3 w-3" />
                          {slot.time}{slot.endTime ? ` - ${slot.endTime}` : ""}
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="text-xs">
                              {getInitials(slot.teacher.displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="text-sm font-medium">
                              {slot.teacher.nickname || slot.teacher.displayName}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {slot.teacher.teacherCode}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    {isSlotTimeReady(slot) ? (
                      canComplete && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-green-600 dark:text-green-400"
                          onClick={() => openCompleteDialog(
                            student,
                            slot.teacher,
                            slot.day || "",
                            slot.time,
                            slot.scheduleEntryId,
                            slot.type === "one_time",
                            slot.specificDate
                          )}
                          data-testid={`button-complete-list-${student.id}-${index}`}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          {t.completeClass}
                        </Button>
                      )
                    ) : (
                      <Badge variant="outline" className="text-orange-600 dark:text-orange-400 border-orange-300" data-testid={`badge-waiting-${student.id}-${index}`}>
                        <Loader2 className="h-3 w-3 mr-1" />
                        {t.waitingToLearn}
                      </Badge>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
          
          {filteredStudents.length === 0 && (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                {language === "th" ? "ยังไม่มีตารางเรียน" : "No schedule data"}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Dialog open={completeDialogOpen} onOpenChange={setCompleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {language === "th" ? "ยืนยันเรียนเสร็จ" : "Confirm Class Completion"}
            </DialogTitle>
            <DialogDescription>
              {completeClassData && (
                <>
                  {language === "th" ? "นักเรียน: " : "Student: "}
                  <span className="font-medium">
                    {completeClassData.student.nickname || completeClassData.student.displayName}
                  </span>
                  <br />
                  {language === "th" ? "ครู: " : "Teacher: "}
                  <span className="font-medium">
                    {completeClassData.teacher.nickname || completeClassData.teacher.displayName}
                  </span>
                  <br />
                  {completeClassData.isOneTime && completeClassData.specificDate ? (
                    <>
                      {language === "th" ? "วันที่: " : "Date: "}
                      <span className="font-medium">{formatDate(completeClassData.specificDate)}</span>
                    </>
                  ) : (
                    <>
                      {language === "th" ? "วัน: " : "Day: "}
                      <span className="font-medium">{getDayLabel(completeClassData.day)}</span>
                    </>
                  )}
                  <br />
                  {language === "th" ? "เวลา: " : "Time: "}
                  <span className="font-medium">{completeClassData.time}</span>
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="completion-note">
                {language === "th" ? "หมายเหตุ (ไม่บังคับ)" : "Note (optional)"}
              </Label>
              <Textarea
                id="completion-note"
                placeholder={language === "th" ? "เพิ่มหมายเหตุ..." : "Add a note..."}
                value={completionNote}
                onChange={(e) => setCompletionNote(e.target.value)}
                data-testid="input-completion-note"
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={closeCompleteDialog} disabled={isCompleting} data-testid="button-cancel-complete">
              {language === "th" ? "ยกเลิก" : "Cancel"}
            </Button>
            <Button onClick={handleCompleteClass} disabled={isCompleting} data-testid="button-confirm-complete">
              {isCompleting ? (
                language === "th" ? "กำลังบันทึก..." : "Saving..."
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-1" />
                  {language === "th" ? "ยืนยัน" : "Confirm"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

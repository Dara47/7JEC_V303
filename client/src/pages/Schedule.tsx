import { useState, useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { Calendar, Clock, Edit, Plus, Trash2, X, User, BookOpen, Save, Search, AlertTriangle } from "lucide-react";
import { doc, updateDoc, collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getAllTeachers } from "@/lib/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Student, Teacher, ScheduleEntry } from "@shared/schema";

// Date validation utilities
interface DateValidationResult {
  isValid: boolean;
  normalizedDate: string;
  dayOfWeek: string;
  errorMessage?: string;
}

function validateAndNormalizeDate(dateInput: string): DateValidationResult {
  if (!dateInput || !dateInput.trim()) {
    return { isValid: false, normalizedDate: "", dayOfWeek: "", errorMessage: "Date is required" };
  }
  
  // Try to parse the date
  const date = new Date(dateInput);
  
  // Check if date is valid
  if (isNaN(date.getTime())) {
    return { isValid: false, normalizedDate: "", dayOfWeek: "", errorMessage: "Invalid date format" };
  }
  
  // Very relaxed date range check - only reject clearly unreasonable dates
  // Allow historical dates (for legacy data) and future dates up to 10 years ahead
  const year = date.getFullYear();
  if (year < 2000 || year > 2100) {
    return { isValid: false, normalizedDate: "", dayOfWeek: "", errorMessage: "Date out of valid range" };
  }
  
  // Normalize to YYYY-MM-DD format (ISO 8601)
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const normalizedDate = `${year}-${month}-${day}`;
  
  // Get day of week in English
  const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayOfWeek = daysOfWeek[date.getDay()];
  
  return { isValid: true, normalizedDate, dayOfWeek };
}

function getDayOfWeekFromDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "";
  const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return daysOfWeek[date.getDay()];
}

export default function Schedule() {
  const { user, student, teacher } = useAuth();
  const { t, language } = useLanguage();
  const [, navigate] = useLocation();
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [scheduleEntries, setScheduleEntries] = useState<ScheduleEntry[]>([]);
  const [classFormData, setClassFormData] = useState({ totalClasses: "20", completedClasses: "0", course: "", note: "" });
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const query = searchQuery.toLowerCase().trim();
    return students.filter(s => {
      const matchName = s.displayName?.toLowerCase().includes(query);
      const matchCode = s.studentCode?.toLowerCase().includes(query);
      const matchNickname = s.nickname?.toLowerCase().includes(query);
      const matchLegacyDay = s.scheduleDay?.toLowerCase().includes(query);
      const matchLegacyTeacher = teachers.find(t => t.id === s.teacherId)?.displayName?.toLowerCase().includes(query);
      
      const matchEntries = s.scheduleEntries?.some(entry => {
        const entryDay = entry.day?.toLowerCase().includes(query);
        const entryDate = entry.specificDate?.toLowerCase().includes(query);
        const entryTopic = entry.topic?.toLowerCase().includes(query);
        const entryTeacherName = entry.teacherName?.toLowerCase().includes(query);
        const entryTeacherId = entry.teacherId;
        const entryTeacher = entryTeacherId ? teachers.find(t => t.id === entryTeacherId)?.displayName?.toLowerCase().includes(query) : false;
        return entryDay || entryDate || entryTopic || entryTeacherName || entryTeacher;
      });
      
      return matchName || matchCode || matchNickname || matchLegacyDay || matchLegacyTeacher || matchEntries;
    });
  }, [students, teachers, searchQuery]);

  const isAdmin = user?.role === "admin";

  // Week starts Sunday (0) and ends Saturday (6)
  const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAYS_TH = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  const DAYS = language === "th" ? DAYS_TH : DAYS_EN;

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubscribe = onSnapshot(collection(db, "students"), (snap) => {
      setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() } as Student)));
    });
    return () => unsubscribe();
  }, [isAdmin]);


  async function fetchData() {
    setLoading(true);
    try {
      try {
        const teachersData = await getAllTeachers();
        setTeachers(teachersData);
      } catch (teacherError) {
        console.log("Could not fetch teachers (may be restricted):", teacherError);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }

  const generateEntryId = () => {
    return `entry_${crypto.randomUUID()}`;
  };

  const openEdit = (s: Student) => {
    setEditingStudent(s);
    setEntryErrors({}); // Clear errors when opening dialog
    
    if (s.scheduleEntries && s.scheduleEntries.length > 0) {
      setScheduleEntries(s.scheduleEntries.map(e => ({ ...e, type: e.type || "weekly" as const })));
    } else if (s.scheduleDay && s.scheduleTime) {
      setScheduleEntries([{
        id: generateEntryId(),
        type: "weekly" as const,
        day: s.scheduleDay,
        time: s.scheduleTime,
        teacherId: s.teacherId,
      }]);
    } else {
      setScheduleEntries([]);
    }
    
    setClassFormData({
      totalClasses: s.totalClasses?.toString() || "20",
      completedClasses: s.completedClasses?.toString() || "0",
      course: s.course || "",
      note: s.note || "",
    });
    setDialogOpen(true);
  };

  const addScheduleEntry = (entryType: "weekly" | "one_time" = "weekly") => {
    setScheduleEntries([
      ...scheduleEntries,
      { 
        id: generateEntryId(), 
        type: entryType,
        day: entryType === "weekly" ? "" : undefined, 
        time: "", 
        teacherId: editingStudent?.teacherId,
        specificDate: entryType === "one_time" ? "" : undefined,
      }
    ]);
  };

  const removeScheduleEntry = (id: string) => {
    setScheduleEntries(scheduleEntries.filter(e => e.id !== id));
  };

  const updateScheduleEntry = (id: string, field: keyof ScheduleEntry, value: string) => {
    setScheduleEntries(scheduleEntries.map(e => 
      e.id === id ? { ...e, [field]: value } : e
    ));
  };

  const handleSave = async () => {
    if (!editingStudent) return;

    // Validate all entries first
    const errors: Record<string, string> = {};
    let hasErrors = false;

    for (const entry of scheduleEntries) {
      if (entry.type === "one_time") {
        // Validate one-time date entries
        if (!entry.specificDate) {
          errors[entry.id] = language === "th" ? "กรุณาระบุวันที่" : "Date is required";
          hasErrors = true;
        } else {
          const validation = validateAndNormalizeDate(entry.specificDate);
          if (!validation.isValid) {
            errors[entry.id] = language === "th"
              ? (validation.errorMessage === "Date out of valid range" ? "วันที่อยู่นอกช่วงที่กำหนด" : "รูปแบบวันที่ไม่ถูกต้อง")
              : (validation.errorMessage || "Invalid date");
            hasErrors = true;
          }
        }
        if (!entry.time) {
          errors[entry.id] = language === "th" ? "กรุณาระบุเวลา" : "Time is required";
          hasErrors = true;
        } else if (!/^\d{2}:\d{2}$/.test(entry.time)) {
          errors[entry.id] = language === "th" ? "รูปแบบเวลาไม่ถูกต้อง (HH:MM)" : "Invalid time format (HH:MM)";
          hasErrors = true;
        } else if (entry.endTime && entry.endTime <= entry.time) {
          errors[entry.id] = language === "th" ? "เวลาจบต้องมากกว่าเวลาเริ่ม" : "End time must be after start time";
          hasErrors = true;
        }
      } else {
        // Validate weekly entries
        if (!entry.day) {
          errors[entry.id] = language === "th" ? "กรุณาเลือกวัน" : "Day is required";
          hasErrors = true;
        }
        if (!entry.time) {
          errors[entry.id] = language === "th" ? "กรุณาระบุเวลา" : "Time is required";
          hasErrors = true;
        } else if (!/^\d{2}:\d{2}$/.test(entry.time)) {
          errors[entry.id] = language === "th" ? "รูปแบบเวลาไม่ถูกต้อง (HH:MM)" : "Invalid time format (HH:MM)";
          hasErrors = true;
        } else if (entry.endTime && entry.endTime <= entry.time) {
          errors[entry.id] = language === "th" ? "เวลาจบต้องมากกว่าเวลาเริ่ม" : "End time must be after start time";
          hasErrors = true;
        }
      }
    }

    setEntryErrors(errors);

    if (hasErrors) {
      toast({ 
        title: language === "th" ? "กรุณาตรวจสอบข้อมูล" : "Please check your input", 
        variant: "destructive" 
      });
      return;
    }

    setSaving(true);
    try {
      const validEntries = scheduleEntries.filter(e => 
        e.type === "weekly" ? (e.day && e.time) : (e.specificDate && e.time)
      );
      
      const cleanedEntries = validEntries.map(e => {
        const cleanEntry: Record<string, string> = {
          id: e.id,
          type: e.type || "weekly",
          time: e.time,
        };
        if (e.type === "weekly" && e.day) {
          cleanEntry.day = e.day;
        }
        if (e.type === "one_time" && e.specificDate) {
          // Normalize the date to YYYY-MM-DD format
          const validation = validateAndNormalizeDate(e.specificDate);
          cleanEntry.specificDate = validation.isValid ? validation.normalizedDate : e.specificDate;
          // Also store the derived day of week for reference
          if (validation.isValid && validation.dayOfWeek) {
            cleanEntry.derivedDay = validation.dayOfWeek;
          }
        }
        if (e.teacherId) {
          cleanEntry.teacherId = e.teacherId;
          const teacherObj = teachers.find(t => t.id === e.teacherId);
          if (teacherObj) {
            cleanEntry.teacherName = teacherObj.nickname || teacherObj.displayName;
          } else if (e.teacherName) {
            cleanEntry.teacherName = e.teacherName;
          }
        }
        if (e.topic) {
          cleanEntry.topic = e.topic;
        }
        if (e.endTime) {
          cleanEntry.endTime = e.endTime;
        }
        return cleanEntry;
      });
      
      const updateData: {
        scheduleEntries: Record<string, string>[];
        totalClasses: number;
        completedClasses: number;
        scheduleDay?: string | null;
        scheduleTime?: string | null;
        teacherId?: string | null;
        course?: string;
        note?: string;
      } = {
        scheduleEntries: cleanedEntries,
        totalClasses: parseInt(classFormData.totalClasses) || 20,
        completedClasses: parseInt(classFormData.completedClasses) || 0,
        course: classFormData.course || "",
        note: classFormData.note || "",
      };

      if (validEntries.length > 0) {
        updateData.scheduleDay = validEntries[0].day || null;
        updateData.scheduleTime = validEntries[0].time || null;
        updateData.teacherId = validEntries[0].teacherId || null;
      } else {
        updateData.scheduleDay = null;
        updateData.scheduleTime = null;
        updateData.teacherId = null;
      }

      await updateDoc(doc(db, "students", editingStudent.id), updateData);
      toast({ title: t.savedSuccessfully });
      setDialogOpen(false);
      setEditingStudent(null);
      setScheduleEntries([]);
      setEntryErrors({});
      fetchData();
    } catch (error) {
      console.error("Error saving:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const getTeacherName = (teacherId?: string) => {
    if (!teacherId) return t.notSpecified;
    return teachers.find(t => t.id === teacherId)?.displayName || t.notSpecified;
  };

  // Helper function to sort schedule entries chronologically
  const sortScheduleEntries = (entries: ScheduleEntry[]) => {
    return [...entries].sort((a, b) => {
      const getDateValue = (e: ScheduleEntry) => {
        if (e.type === "one_time" && e.specificDate) {
          return new Date(e.specificDate).getTime();
        }
        // Weekly entries: use day order + time
        const dayOrder = DAYS_EN.indexOf(e.day || "");
        const [hours, minutes] = (e.time || "00:00").split(":").map(Number);
        return dayOrder * 10000 + (hours * 60 + minutes);
      };
      return getDateValue(a) - getDateValue(b);
    });
  };

  const getScheduleDisplay = (s: Student) => {
    let entries: ScheduleEntry[] = [];
    if (s.scheduleEntries && s.scheduleEntries.length > 0) {
      entries = s.scheduleEntries.map(e => ({ ...e, type: e.type || "weekly" as const }));
    } else if (s.scheduleDay && s.scheduleTime) {
      entries = [{ id: "legacy", type: "weekly" as const, day: s.scheduleDay, time: s.scheduleTime, teacherId: s.teacherId }];
    }
    return sortScheduleEntries(entries);
  };
  
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  if (!isAdmin) {
    const rawSchedule = student?.scheduleEntries || 
      (student?.scheduleDay && student?.scheduleTime 
        ? [{ id: "1", type: "weekly" as const, day: student.scheduleDay, time: student.scheduleTime, teacherId: student.teacherId }]
        : []);
    const mySchedule = sortScheduleEntries(rawSchedule);

    const getTeacherById = (teacherId?: string) => {
      if (!teacherId) return null;
      return teachers.find(t => t.id === teacherId);
    };

    const getDayLabel = (day: string | undefined) => {
      if (!day) return "";
      const idx = DAYS_EN.indexOf(day);
      if (idx === -1) return day;
      return language === "th" ? DAYS_TH[idx] : DAYS_EN[idx];
    };

    return (
      <div className="p-4 pb-20 md:pb-4 space-y-4">
        <h1 className="text-2xl font-bold">{user?.role === "teacher" ? t.teachingSchedule : t.studySchedule}</h1>
        
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              {t.mySchedule}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {mySchedule.length > 0 ? (
              <div className="space-y-3">
                {mySchedule.map((entry, idx) => {
                  const entryTeacher = getTeacherById(entry.teacherId);
                  const isOneTime = entry.type === "one_time";
                  
                  return (
                    <div 
                      key={entry.id || idx} 
                      className={`p-3 rounded-lg border ${isOneTime ? 'border-orange-500/30 bg-orange-500/5' : 'bg-muted/50'}`}
                      data-testid={`schedule-entry-${idx}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Clock className="h-4 w-4 text-primary" />
                            <span className="font-medium">
                              {isOneTime && entry.specificDate 
                                ? formatDate(entry.specificDate)
                                : getDayLabel(entry.day)
                              }
                            </span>
                            <Badge variant="outline">{entry.time}{entry.endTime ? ` - ${entry.endTime}` : ""}</Badge>
                            {isOneTime && (
                              <Badge variant="secondary" className="text-xs">
                                {language === "th" ? "วันเฉพาะ" : "One-time"}
                              </Badge>
                            )}
                          </div>
                          
                          {(entry.teacherId || entry.teacherName) && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <User className="h-3 w-3" />
                              <span>
                                {language === "th" ? "ครู: " : "Teacher: "}
                                <span className="font-medium text-foreground">
                                  {entryTeacher 
                                    ? (entryTeacher.nickname || entryTeacher.displayName) 
                                    : (entry.teacherName || (language === "th" ? "ไม่ระบุ" : "Not specified"))
                                  }
                                </span>
                              </span>
                            </div>
                          )}
                          
                          {entry.topic && (
                            <div className="flex items-center gap-2 text-sm">
                              <BookOpen className="h-3 w-3 text-primary" />
                              <span>
                                {language === "th" ? "หัวข้อ: " : "Topic: "}
                                <span className="font-medium">{entry.topic}</span>
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">{t.noScheduleSet}</span>
              </div>
            )}
            {student && (
              <div className="pt-2 border-t">
                <p className="text-sm text-muted-foreground">
                  {t.session} {student.completedClasses + 1} {t.sessionOf} {student.totalClasses} {t.session}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <h1 className="text-2xl font-bold">{t.manageSchedule}</h1>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder={language === "th" ? "ค้นหาชื่อ, รหัส, วัน..." : "Search by name, code, day..."}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 pr-9"
          data-testid="input-search-schedule"
        />
        {searchQuery && (
          <Button 
            variant="ghost" 
            size="icon" 
            className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
            onClick={() => setSearchQuery("")}
            data-testid="button-clear-search-schedule"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t.manageSchedule} - {editingStudent?.displayName}</DialogTitle>
            <DialogDescription>{editingStudent?.studentCode}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Course and Note — shown at top for easy access */}
            <div className="grid grid-cols-2 gap-3 pb-2 border-b">
              <div className="space-y-1">
                <Label className="flex items-center gap-1 text-sm">
                  <BookOpen className="h-3.5 w-3.5" />
                  {language === "th" ? "หลักสูตรการเรียน" : "Course"}
                </Label>
                <Input
                  placeholder={language === "th" ? "เช่น Basic, IELTS..." : "e.g. Basic, IELTS..."}
                  value={classFormData.course}
                  onChange={(e) => setClassFormData({ ...classFormData, course: e.target.value })}
                  data-testid="input-course"
                />
              </div>
              <div className="space-y-1">
                <Label className="flex items-center gap-1 text-sm">
                  <Edit className="h-3.5 w-3.5" />
                  {language === "th" ? "บันทึก" : "Notes"}
                </Label>
                <Input
                  placeholder={language === "th" ? "บันทึกเพิ่มเติม..." : "Notes..."}
                  value={classFormData.note}
                  onChange={(e) => setClassFormData({ ...classFormData, note: e.target.value })}
                  data-testid="input-note"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Label className="text-base font-medium">{t.studyDays || "Study Days"}</Label>
                <div className="flex gap-2">
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm" 
                    onClick={() => addScheduleEntry("weekly")}
                    data-testid="button-add-weekly-schedule"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    {t.weekly || "Weekly"}
                  </Button>
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm" 
                    onClick={() => addScheduleEntry("one_time")}
                    data-testid="button-add-onetime-schedule"
                  >
                    <Calendar className="h-4 w-4 mr-1" />
                    {t.specificDate || "Specific Date"}
                  </Button>
                </div>
              </div>
              
              {scheduleEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {t.noScheduleSet || "No schedule set"}. {t.clickToAdd || "Click Add to add a schedule."}
                </p>
              ) : (
                <div className="space-y-3">
                  {sortScheduleEntries(scheduleEntries).map((entry, index) => {
                    const hasError = !!entryErrors[entry.id];
                    const derivedDayOfWeek = entry.type === "one_time" && entry.specificDate 
                      ? getDayOfWeekFromDate(entry.specificDate)
                      : "";
                    const derivedDayTh = derivedDayOfWeek 
                      ? DAYS_TH[DAYS_EN.indexOf(derivedDayOfWeek)] || derivedDayOfWeek
                      : "";
                    
                    return (
                    <div key={entry.id} className={`p-3 rounded-md space-y-2 ${hasError ? 'bg-destructive/10 border border-destructive/30' : 'bg-muted/50'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-muted-foreground min-w-[24px]">{index + 1}.</span>
                          <Badge variant={entry.type === "weekly" ? "default" : "secondary"}>
                            {entry.type === "weekly" ? (t.weekly || "Weekly") : (t.specificDate || "Specific Date")}
                          </Badge>
                          {entry.type === "one_time" && derivedDayOfWeek && (
                            <Badge variant="outline" className="text-xs">
                              {language === "th" ? derivedDayTh : derivedDayOfWeek}
                            </Badge>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeScheduleEntry(entry.id)}
                          data-testid={`button-remove-schedule-${index}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                      
                      {hasError && (
                        <p className="text-sm text-destructive" data-testid={`error-entry-${index}`}>
                          {entryErrors[entry.id]}
                        </p>
                      )}
                      
                      <div className="flex items-center gap-2 flex-wrap">
                        {entry.type === "weekly" ? (
                          <Select 
                            value={entry.day || ""} 
                            onValueChange={(v) => updateScheduleEntry(entry.id, "day", v)}
                          >
                            <SelectTrigger className={`w-32 ${!entry.day && hasError ? 'border-destructive' : ''}`} data-testid={`select-day-${index}`}>
                              <SelectValue placeholder={t.selectDay || "Select Day"} />
                            </SelectTrigger>
                            <SelectContent>
                              {DAYS.map((day, i) => (
                                <SelectItem key={day} value={DAYS_EN[i]}>{day}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            type="date"
                            value={entry.specificDate || ""}
                            onChange={(e) => updateScheduleEntry(entry.id, "specificDate", e.target.value)}
                            className={`w-40 ${!entry.specificDate && hasError ? 'border-destructive' : ''}`}
                            data-testid={`input-date-${index}`}
                          />
                        )}
                        <Input
                          type="time"
                          value={entry.time}
                          onChange={(e) => updateScheduleEntry(entry.id, "time", e.target.value)}
                          className={`w-28 ${!entry.time && hasError ? 'border-destructive' : ''}`}
                          data-testid={`input-time-${index}`}
                        />
                        <span className="text-muted-foreground">-</span>
                        <Input
                          type="time"
                          value={entry.endTime || ""}
                          onChange={(e) => updateScheduleEntry(entry.id, "endTime", e.target.value)}
                          className="w-28"
                          data-testid={`input-endtime-${index}`}
                        />
                        <Select 
                          value={entry.teacherId || ""} 
                          onValueChange={(v) => updateScheduleEntry(entry.id, "teacherId", v)}
                        >
                          <SelectTrigger className="w-28" data-testid={`select-teacher-${index}`}>
                            <SelectValue placeholder={t.teacher || "Teacher"} />
                          </SelectTrigger>
                          <SelectContent>
                            {teachers.filter(t => t.id).map((teacher) => (
                              <SelectItem key={teacher.id} value={teacher.id}>
                                {teacher.displayName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      
                      <div className="mt-2">
                        <Input
                          placeholder={language === "th" ? "หัวข้อที่เรียน (ไม่บังคับ)" : "Lesson topic (optional)"}
                          value={entry.topic || ""}
                          onChange={(e) => updateScheduleEntry(entry.id, "topic", e.target.value)}
                          className="w-full"
                          data-testid={`input-topic-${index}`}
                        />
                      </div>
                    </div>
                  );})}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t">
              <div className="space-y-2">
                <Label>{t.totalClasses}</Label>
                <Input
                  type="number"
                  value={classFormData.totalClasses}
                  onChange={(e) => setClassFormData({ ...classFormData, totalClasses: e.target.value })}
                  data-testid="input-total-classes"
                />
              </div>
              <div className="space-y-2">
                <Label>{t.completedClasses}</Label>
                <Input
                  type="number"
                  value={classFormData.completedClasses}
                  onChange={(e) => setClassFormData({ ...classFormData, completedClasses: e.target.value })}
                  data-testid="input-completed-classes"
                />
              </div>
            </div>

          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t.cancel}</Button>
            </DialogClose>
            <Button onClick={handleSave} disabled={saving} data-testid="button-save-schedule">
              {saving ? (t.saving || "Saving...") : t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {filteredStudents.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            {searchQuery ? (language === "th" ? "ไม่พบผลลัพธ์" : "No results found") : t.noStudents}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredStudents.map((s) => {
            const schedules = getScheduleDisplay(s);
            return (
              <Card key={s.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium">{s.displayName}</p>
                        <Badge variant="outline">{s.studentCode}</Badge>
                      </div>
                      
                      {schedules.length > 0 ? (
                        <div className="mt-2 space-y-1">
                          {schedules.map((entry, idx) => (
                            <div key={entry.id || idx} className="flex items-center gap-2 text-sm flex-wrap">
                              {entry.type === "one_time" ? (
                                <Calendar className="h-3 w-3 text-muted-foreground" />
                              ) : (
                                <Clock className="h-3 w-3 text-muted-foreground" />
                              )}
                              <span>
                                {entry.type === "one_time" 
                                  ? `${formatDate(entry.specificDate || "")} ${entry.time}${entry.endTime ? `-${entry.endTime}` : ""}`
                                  : `${entry.day} ${entry.time}${entry.endTime ? `-${entry.endTime}` : ""}`
                                }
                              </span>
                              {entry.type === "one_time" && (
                                <Badge variant="outline" className="text-xs">
                                  {t.oneTimeClass}
                                </Badge>
                              )}
                              {entry.teacherId && (
                                <Badge variant="secondary" className="text-xs">
                                  {getTeacherName(entry.teacherId)}
                                </Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-orange-500 mt-1">{t.noScheduleSet}</p>
                      )}
                      
                      <p className="text-xs text-muted-foreground mt-2">
                        {language === "th"
                          ? `เรียนแล้ว: ${s.completedClasses} | เหลือ: ${s.totalClasses - s.completedClasses} | รวม: ${s.totalClasses}`
                          : `Done: ${s.completedClasses} | Left: ${s.totalClasses - s.completedClasses} | Total: ${s.totalClasses}`}
                      </p>
                      {(() => {
                        const oneTimeEntries = s.scheduleEntries?.filter(e => e.type === "one_time") || [];
                        const hasWeekly = s.scheduleEntries?.some(e => e.type === "weekly" || !e.type) || false;
                        // Warning only for one_time-only students: count of future sessions should match remaining
                        if (!hasWeekly && oneTimeEntries.length > 0) {
                          const entrySum = s.completedClasses + oneTimeEntries.length;
                          if (entrySum !== s.totalClasses) {
                            return (
                              <button
                                type="button"
                                onClick={() => navigate(`/manual?tab=studentCompletions&student=${encodeURIComponent(s.studentCode || s.id)}`)}
                                className="flex items-center gap-1 text-xs text-orange-500 mt-0.5 hover:text-orange-600 hover:underline text-left"
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                {language === "th"
                                  ? `ข้อมูลไม่ตรงกัน: ${s.completedClasses} + ${oneTimeEntries.length} = ${entrySum} ≠ ${s.totalClasses}`
                                  : `Mismatch: ${s.completedClasses} + ${oneTimeEntries.length} = ${entrySum} ≠ ${s.totalClasses}`}
                              </button>
                            );
                          }
                        }
                        return null;
                      })()}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {s.course && (
                        <div className="flex items-center gap-1 text-xs bg-primary/10 text-primary rounded-md px-2 py-1 max-w-[140px]">
                          <BookOpen className="h-3 w-3 shrink-0" />
                          <span className="truncate">{s.course}</span>
                        </div>
                      )}
                      {s.note && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground bg-muted rounded-md px-2 py-1 max-w-[140px]">
                          <Edit className="h-3 w-3 shrink-0" />
                          <span className="truncate">{s.note}</span>
                        </div>
                      )}
                      <Button size="icon" variant="ghost" onClick={() => openEdit(s)} data-testid={`button-edit-schedule-${s.id}`}>
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from "react";
import { Video, MessageSquare, FileText, User, Calendar, AlertTriangle, BookOpen, QrCode, ExternalLink, Bell, CheckCircle, XCircle, Clock, Eye, History } from "lucide-react";
import { doc, getDoc, collection, query, where, getDocs, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { recordClassAttendance, getLeaveNotificationsForUser, markLeaveNotificationAsRead, markAllLeaveNotificationsAsRead } from "@/lib/firestore";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import type { Student, Teacher, SystemConfig, LeaveRequest, LeaveNotification } from "@shared/schema";
import welcomeBanner from "@assets/generated_images/7j_english_center_welcome_banner.png";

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

export default function StudentDashboard() {
  const { user, student, refreshUser } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [systemConfig, setSystemConfig] = useState<SystemConfig | null>(null);
  const [recentLeaves, setRecentLeaves] = useState<LeaveRequest[]>([]);
  const [leaveNotifications, setLeaveNotifications] = useState<LeaveNotification[]>([]);
  const [classHistory, setClassHistory] = useState<Array<{
    id: string;
    day: string;
    time: string;
    sessionNumber: number;
    date: string;
    teacherName: string;
    leaveDate: string | null;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [classStartingSoon, setClassStartingSoon] = useState(false);
  const [isRecordingAttendance, setIsRecordingAttendance] = useState(false);

  // Real-time teacher listener — always gets fresh googleMeetLink
  useEffect(() => {
    if (!student?.teacherId) return;
    const unsubscribe = onSnapshot(
      doc(db, "teachers", student.teacherId),
      async (snap) => {
        if (snap.exists()) {
          setTeacher({ id: snap.id, ...snap.data() } as Teacher);
        } else {
          // teacherId exists but doc not found — search all teachers as fallback
          try {
            const teachersSnap = await getDocs(collection(db, "teachers"));
            const found = teachersSnap.docs.find(d => d.id === student.teacherId);
            if (found) {
              setTeacher({ id: found.id, ...found.data() } as Teacher);
            }
          } catch (e) {
            console.error("teacher fallback search error:", e);
          }
        }
      },
      (err) => console.error("teacher snapshot error:", err)
    );
    return () => unsubscribe();
  }, [student?.teacherId]);

  useEffect(() => {
    async function fetchData() {
      if (!student) {
        setLoading(false);
        return;
      }

      try {
        const [configDoc, leavesSnap, notifications, historySnap] = await Promise.all([
          getDoc(doc(db, "settings", "system_config")),
          getDocs(query(collection(db, "leave_requests"), where("requesterId", "==", student.id))),
          getLeaveNotificationsForUser(student.uid),
          getDocs(query(collection(db, "class_completions"), where("studentId", "==", student.id))),
        ]);

        // Fallback: if teacherId not set, find teacher from most recent class completion
        if (!student.teacherId) {
          const sortedCompletions = historySnap.docs
            .map(d => ({ teacherId: d.data().teacherId as string | undefined, date: d.data().date as string | undefined }))
            .filter(d => d.teacherId)
            .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
          const fallbackTeacherId = sortedCompletions[0]?.teacherId;
          if (fallbackTeacherId) {
            // Fetch all teachers and find matching one (same as ManualSystem)
            const teachersSnap = await getDocs(collection(db, "teachers"));
            const found = teachersSnap.docs.find(d => d.id === fallbackTeacherId);
            if (found) {
              setTeacher({ id: found.id, ...found.data() } as Teacher);
            }
          }
        }

        if (configDoc.exists()) {
          setSystemConfig(configDoc.data() as SystemConfig);
        }

        const leavesData = leavesSnap.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as LeaveRequest))
          .filter(l => l.status !== "pending")
          .sort((a, b) => new Date(b.reviewedAt || b.createdAt).getTime() - new Date(a.reviewedAt || a.createdAt).getTime())
          .slice(0, 3);
        setRecentLeaves(leavesData);
        setLeaveNotifications(notifications);

        const mappedHistory = historySnap.docs.map(doc => {
            const data = doc.data();
            let displayDate = '';
            if (data.date) {
              displayDate = typeof data.date === 'string' ? data.date :
                (data.date.toDate ? data.date.toDate().toISOString().split('T')[0] : '');
            } else if (data.completedAt) {
              displayDate = typeof data.completedAt === 'string' ? data.completedAt :
                (data.completedAt.toDate ? data.completedAt.toDate().toISOString().split('T')[0] : '');
            }
            return {
              id: doc.id,
              day: data.day || '',
              time: data.time || '',
              sessionNumber: data.sessionNumber || 0,
              date: displayDate,
              teacherName: data.teacherName || '',
              leaveDate: (data.leaveDate as string | null | undefined) || null,
            };
          });

        // Assign correct sequential sessionNumbers (sort ASC by date+time)
        const sortedAsc = [...mappedHistory].sort((a, b) => {
          const da = a.date ? new Date(a.date).getTime() : 0;
          const db2 = b.date ? new Date(b.date).getTime() : 0;
          return da - db2 || (a.time ?? "").localeCompare(b.time ?? "");
        });
        const seqMap = new Map(sortedAsc.map((r, idx) => [r.id, idx + 1]));

        const historyData = mappedHistory
          .map(r => ({ ...r, sessionNumber: seqMap.get(r.id) ?? r.sessionNumber }))
          .sort((a, b) => {
            const da = a.date ? new Date(a.date).getTime() : 0;
            const db2 = b.date ? new Date(b.date).getTime() : 0;
            return db2 - da || (a.time ?? "").localeCompare(b.time ?? "");
          })
          .slice(0, 10);
        setClassHistory(historyData);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [student]);

  const handleMarkNotificationAsRead = async (notificationId: string) => {
    try {
      await markLeaveNotificationAsRead(notificationId);
      setLeaveNotifications(prev => prev.filter(n => n.id !== notificationId));
      toast({ title: t.markAsRead });
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  };

  const handleMarkAllNotificationsAsRead = async () => {
    if (!student) return;
    try {
      await markAllLeaveNotificationsAsRead(student.uid);
      setLeaveNotifications([]);
      toast({ title: t.markAllAsRead });
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
    }
  };

  useEffect(() => {
    // Get all schedule entries (from array or legacy fields)
    const getScheduleEntries = () => {
      if (student?.scheduleEntries && student.scheduleEntries.length > 0) {
        return student.scheduleEntries;
      } else if (student?.scheduleDay && student?.scheduleTime) {
        return [{ id: "legacy", day: student.scheduleDay, time: student.scheduleTime, teacherId: student.teacherId }];
      }
      return [];
    };

    const schedules = getScheduleEntries();
    if (schedules.length === 0) return;

    const checkClassTime = () => {
      const now = new Date();
      const thOffset = 7 * 60;
      const thNow = new Date(now.getTime() + (thOffset + now.getTimezoneOffset()) * 60000);
      const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const thaiDays: Record<string, string> = {
        "จันทร์": "Monday", "อังคาร": "Tuesday", "พุธ": "Wednesday",
        "พฤหัสบดี": "Thursday", "ศุกร์": "Friday", "เสาร์": "Saturday", "อาทิตย์": "Sunday"
      };
      const todayName = days[thNow.getDay()];
      const todayStr = `${thNow.getFullYear()}-${String(thNow.getMonth()+1).padStart(2,"0")}-${String(thNow.getDate()).padStart(2,"0")}`;

      for (const entry of schedules) {
        if (!entry.time) continue;
        const [hours, minutes] = entry.time.split(":").map(Number);

        // one_time entry — match by specificDate === today
        if ((entry as {type?: string}).type === "one_time") {
          const specific = (entry as {specificDate?: string}).specificDate;
          if (specific !== todayStr) continue;
        } else {
          // weekly entry — match by day name
          const scheduleDay = entry.day ? (thaiDays[entry.day] || entry.day) : "";
          if (todayName !== scheduleDay) continue;
        }

        const classTime = new Date(thNow);
        classTime.setHours(hours, minutes, 0, 0);
        const diffMinutes = (classTime.getTime() - thNow.getTime()) / 60000;
        if (diffMinutes > 0 && diffMinutes <= 15) {
          setClassStartingSoon(true);
          return;
        }
      }
      setClassStartingSoon(false);
    };

    checkClassTime();
    const interval = setInterval(checkClassTime, 60000);
    return () => clearInterval(interval);
  }, [student?.scheduleEntries, student?.scheduleDay, student?.scheduleTime, student?.teacherId]);

  const handleClassroomClick = async () => {
    if (!student || isRecordingAttendance) return;
    
    setIsRecordingAttendance(true);
    
    try {
      const result = await recordClassAttendance(student);
      
      if (result.success) {
        toast({ 
          title: t.attendanceRecorded, 
          description: `${t.sessionRecorded} ${result.sessionNumber}/${student.totalClasses}` 
        });
        await refreshUser();
      } else {
        const messageMap: Record<string, string> = {
          alreadyRecordedToday: t.alreadyRecordedToday,
          outsideClassWindow: t.outsideClassWindow,
          noScheduleSet: t.noScheduleSet,
          allClassesCompleted: t.allClassesCompleted,
        };
        const message = messageMap[result.message] || result.message;
        const description = result.message === "alreadyRecordedToday" && result.sessionNumber 
          ? `${t.sessionRecorded} ${result.sessionNumber}/${student.totalClasses}`
          : undefined;
        toast({ 
          title: message, 
          description,
          variant: result.message === "alreadyRecordedToday" ? "default" : "destructive" 
        });
      }
    } catch (error) {
      console.error("Error recording attendance:", error);
    } finally {
      setIsRecordingAttendance(false);
    }
  };

  const handleContactLine = () => {
    const lineId = systemConfig?.lineId;
    if (lineId) {
      const cleanId = lineId.replace("@", "");
      window.open(`https://line.me/ti/p/${cleanId}`, "_blank");
    }
  };

  const meetLink = teacher?.googleMeetLink || student?.googleMeetLink;

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!student) {
    return (
      <div className="p-4 pb-20 md:pb-4">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">{t.noStudentData}</p>
            <p className="text-sm text-muted-foreground mt-2">{t.contactAdminToRegister}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const progressPercent = student.totalClasses > 0 
    ? (student.completedClasses / student.totalClasses) * 100 
    : 0;
  const remainingClasses = student.totalClasses - student.completedClasses;

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4 max-w-2xl mx-auto">
      <div className="rounded-lg overflow-hidden">
        <img 
          src={welcomeBanner} 
          alt="Welcome to 7J English Center" 
          className="w-full h-auto"
          data-testid="img-welcome-banner"
        />
      </div>

      {classStartingSoon && (
        <Card className="border-orange-500 bg-orange-50 dark:bg-orange-950/20">
          <CardContent className="py-3">
            <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400">
              <AlertTriangle className="h-5 w-5" />
              <p className="font-medium">{t.classStartingSoon}</p>
            </div>
          </CardContent>
        </Card>
      )}


      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              {t.myInfo}
            </CardTitle>
            <Badge variant="secondary" className="text-sm" data-testid="text-student-code">{student.studentCode}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-4">
            <Avatar className="h-20 w-20 shrink-0">
              <AvatarImage src={student.photoURL} />
              <AvatarFallback className="text-2xl">{getInitials(student.displayName)}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <p className="font-semibold text-xl" data-testid="text-student-name">{student.displayName}</p>
              {student.nickname && <p className="text-muted-foreground">({student.nickname})</p>}
              {student.age && <p className="text-sm text-muted-foreground">{t.age} {student.age} {t.years}</p>}
            </div>
          </div>

          {teacher && (
            <div className="border-t pt-4">
              <p className="text-sm text-muted-foreground mb-1">{t.assignedTeacher}</p>
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={teacher.photoURL} />
                  <AvatarFallback>{getInitials(teacher.displayName)}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium" data-testid="text-teacher-name">{teacher.displayName}</p>
                  {teacher.nickname && <p className="text-sm text-muted-foreground">({teacher.nickname})</p>}
                  {teacher.location && <p className="text-sm text-muted-foreground">{t.locatedAt} {teacher.location}</p>}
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
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            {language === "th" ? "หลักสูตร & บันทึก" : "Course & Notes"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {!student.course && !student.note ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              {language === "th" ? "ยังไม่มีข้อมูลหลักสูตรหรือบันทึก" : "No course or notes data yet"}
            </p>
          ) : (
            <>
              {student.course && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-primary/10">
                  <BookOpen className="h-5 w-5 text-primary shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">{language === "th" ? "หลักสูตรการเรียน" : "Course"}</p>
                    <p className="font-semibold text-primary">{student.course}</p>
                  </div>
                </div>
              )}
              {student.note && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                  <FileText className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-muted-foreground">{language === "th" ? "บันทึก" : "Notes"}</p>
                    <p className="text-sm">{student.note}</p>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Video className="h-5 w-5" />
            {t.classroomLink}
          </CardTitle>
          <CardDescription>{t.clickLinkToEnter}</CardDescription>
        </CardHeader>
        <CardContent>
          {meetLink ? (
            <a
              href={meetLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleClassroomClick}
              className="flex items-center gap-2 text-primary hover:underline break-all"
              data-testid="link-classroom"
            >
              <ExternalLink className="h-4 w-4 flex-shrink-0" />
              <span>{meetLink}</span>
            </a>
          ) : (
            <p className="text-muted-foreground text-sm">{t.noClassroomLink}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            {t.myProgress}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-3xl font-bold" data-testid="text-completed-classes">
                {student.completedClasses}<span className="text-lg text-muted-foreground font-normal">/{student.totalClasses}</span>
              </p>
              <p className="text-sm text-muted-foreground">{t.classSession}</p>
            </div>
            <div className="text-right">
              {student.totalClasses > 0 && (
                <p className="text-sm text-muted-foreground" data-testid="text-current-class">
                  {t.currentClass} {Math.min(student.completedClasses + 1, student.totalClasses)}
                </p>
              )}
              <Badge variant="outline" className="mt-1" data-testid="text-remaining-classes">
                {t.remainingSessions} {remainingClasses} {t.session}
              </Badge>
            </div>
          </div>
          <Progress value={progressPercent} className="h-2" />

          {(() => {
            const schedules = student.scheduleEntries && student.scheduleEntries.length > 0
              ? student.scheduleEntries
              : student.scheduleDay && student.scheduleTime
                ? [{ id: "legacy", day: student.scheduleDay, time: student.scheduleTime }]
                : [];
            return schedules.length > 0 && (
              <div className="pt-2 border-t space-y-1">
                {schedules.map((entry, idx) => {
                  const e = entry as { id?: string; type?: string; day?: string; specificDate?: string; time?: string };
                  const isOneTime = e.type === "one_time";
                  let dayLabel = "";
                  if (isOneTime && e.specificDate) {
                    const [y, m, d] = e.specificDate.split("-").map(Number);
                    dayLabel = new Date(y, m - 1, d).toLocaleDateString(
                      language === "th" ? "th-TH-u-ca-gregory" : "en-US",
                      { year: "numeric", month: "short", day: "numeric" }
                    );
                  } else {
                    dayLabel = e.day || "";
                  }
                  const prefix = isOneTime
                    ? (language === "th" ? "วันที่ " : "Date: ")
                    : t.studyEvery;
                  return (
                    <div key={e.id || idx} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="h-4 w-4" />
                      <span>{prefix}{dayLabel} {e.time}{!isOneTime && ` ${t.atTime}`}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {(student.course || student.note) && (
            <div className="pt-2 border-t space-y-1">
              {student.course && (
                <div className="flex items-center gap-2 text-sm">
                  <BookOpen className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-muted-foreground">{language === "th" ? "หลักสูตร:" : "Course:"}</span>
                  <span className="font-medium">{student.course}</span>
                </div>
              )}
              {student.note && (
                <div className="flex items-start gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <span className="text-muted-foreground">{language === "th" ? "บันทึก:" : "Note:"}</span>
                  <span>{student.note}</span>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {systemConfig?.lineId && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              {t.contactLine}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-4">
              <span 
                className="text-lg font-medium text-primary" 
                data-testid="text-line-id"
              >
                {systemConfig.lineId}
              </span>
              <Button 
                variant="outline" 
                size="sm"
                onClick={handleContactLine}
                data-testid="button-line"
              >
                <ExternalLink className="h-4 w-4 mr-1" />
                {language === "th" ? "เปิด Line" : "Open Line"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {t.leaveRequest}
            </CardTitle>
            <Link href="/leave">
              <Button size="sm" variant="outline" data-testid="button-view-all-leaves">
                {t.all}
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {recentLeaves.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-sm text-muted-foreground mb-3">{t.noLeaveRequests}</p>
              <Link href="/leave">
                <Button variant="outline" data-testid="button-leave">
                  {t.requestLeave}
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {recentLeaves.map((leave) => (
                <div key={leave.id} className="p-3 rounded-lg bg-muted/50 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <p className="text-sm font-medium">
                        {new Date(leave.date).toLocaleDateString('th-TH-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' })}
                      </p>
                      <p className="text-xs text-muted-foreground">{leave.reason}</p>
                    </div>
                    {leave.status === "approved" ? (
                      <Badge className="bg-green-500" data-testid={`badge-status-${leave.id}`}>
                        <CheckCircle className="h-3 w-3 mr-1" />
                        {t.approved}
                      </Badge>
                    ) : (
                      <Badge variant="destructive" data-testid={`badge-status-${leave.id}`}>
                        <XCircle className="h-3 w-3 mr-1" />
                        {t.rejected}
                      </Badge>
                    )}
                  </div>
                  {leave.reviewNote && (
                    <div className="p-2 rounded-md bg-background border-l-2 border-primary">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {t.adminReviewNote}:
                      </p>
                      <p className="text-sm mt-1" data-testid={`text-review-note-${leave.id}`}>{leave.reviewNote}</p>
                    </div>
                  )}
                </div>
              ))}
              <Link href="/leave">
                <Button variant="outline" className="w-full" data-testid="button-leave">
                  {t.requestLeave}
                </Button>
              </Link>
            </>
          )}
        </CardContent>
      </Card>

      {leaveNotifications.filter(n => !n.isRead).length > 0 && (
        <Card className="border-orange-200 dark:border-orange-800">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-4">
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-orange-500" />
                {t.leaveNotifications}
                <Badge variant="secondary" className="ml-2">
                  {leaveNotifications.filter(n => !n.isRead).length}
                </Badge>
              </CardTitle>
              {leaveNotifications.filter(n => !n.isRead).length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleMarkAllNotificationsAsRead}
                  data-testid="button-mark-all-read"
                >
                  {t.markAllAsRead}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {leaveNotifications.filter(n => !n.isRead).slice(0, 5).map((notification) => (
              <div key={notification.id} className="p-3 rounded-lg bg-orange-50 dark:bg-orange-950/30 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="outline" className="text-xs">
                        {t.teacherOnLeave}
                      </Badge>
                      {notification.leaveStatus === "approved" ? (
                        <Badge className="bg-green-500 text-xs">
                          <CheckCircle className="h-3 w-3 mr-1" />
                          {t.approved}
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="text-xs">
                          <XCircle className="h-3 w-3 mr-1" />
                          {t.rejected}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm font-medium">{notification.requesterName}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.leaveRequestOn} {new Date(notification.leaveDate).toLocaleDateString('th-TH-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </p>
                    {notification.reviewNote && (
                      <p className="text-xs text-muted-foreground mt-1 italic">"{notification.reviewNote}"</p>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleMarkNotificationAsRead(notification.id)}
                    data-testid={`button-mark-read-${notification.id}`}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card data-testid="card-class-history">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            {t.myClassHistory}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {classHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4" data-testid="text-no-class-history">{t.noClassHistory}</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto" data-testid="list-class-history">
              {classHistory.map((record) => (
                <div key={record.id} className="p-3 rounded-lg bg-muted/50 flex items-center justify-between gap-2" data-testid={`row-class-history-${record.id}`}>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-xs" data-testid={`badge-session-${record.id}`}>{t.session} {record.sessionNumber}</Badge>
                      <span className="text-sm text-muted-foreground" data-testid={`text-schedule-${record.id}`}>{record.day} {record.time}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1" data-testid={`text-teacher-${record.id}`}>
                      {t.teacher}: {record.teacherName}
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="text-sm font-medium" data-testid={`text-date-${record.id}`}>
                      {record.date ? new Date(record.date).toLocaleDateString('th-TH-u-ca-gregory', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                      }) : '-'}
                    </p>
                    <p className="text-xs text-muted-foreground" data-testid={`text-leave-date-${record.id}`}>
                      {t.leaveDate}: {record.leaveDate ? new Date(record.leaveDate).toLocaleDateString('th-TH-u-ca-gregory', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                      }) : '(-)'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {systemConfig?.qrCodeImage && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5" />
              {t.paymentQrCode}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex justify-center">
            <img 
              src={systemConfig.qrCodeImage} 
              alt={t.qrCodeAlt}
              className="max-w-[240px] rounded-lg"
              data-testid="img-payment-qr"
            />
          </CardContent>
        </Card>
      )}

      {systemConfig?.adminNote && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {t.noteFromAdmin}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap" data-testid="text-admin-note">{systemConfig.adminNote}</p>
          </CardContent>
        </Card>
      )}

    </div>
  );
}

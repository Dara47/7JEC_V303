import { useState, useEffect, useMemo } from "react";
import { Video, MessageSquare, FileText, User, Calendar, Users, ExternalLink, Edit2, Save, X, Clock, Bell, CheckCircle, XCircle, Eye, BookOpen } from "lucide-react";
import { doc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { updateTeacher, getLeaveNotificationsForUser, markLeaveNotificationAsRead, markAllLeaveNotificationsAsRead, getStudentsForTeacher } from "@/lib/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "wouter";
import TeacherClassCountCard from "@/components/TeacherClassCountCard";
import type { Student, Teacher, SystemConfig, ScheduleEntry, LeaveRequest, LeaveNotification } from "@shared/schema";

interface TeachingSlot {
  day: string;
  time: string;
  students: Array<{ id: string; displayName: string; nickname?: string; studentCode: string }>;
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

export default function TeacherDashboard() {
  const { user, teacher, refreshUser } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [systemConfig, setSystemConfig] = useState<SystemConfig | null>(null);
  const [recentLeaves, setRecentLeaves] = useState<LeaveRequest[]>([]);
  const [leaveNotifications, setLeaveNotifications] = useState<LeaveNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditingMeetLink, setIsEditingMeetLink] = useState(false);
  const [meetLinkInput, setMeetLinkInput] = useState("");
  const [isSavingMeetLink, setIsSavingMeetLink] = useState(false);

  useEffect(() => {
    async function fetchData() {
      if (!teacher) {
        setLoading(false);
        return;
      }

      // Fetch students independently so other failures don't block the list
      getStudentsForTeacher(teacher.id)
        .then(setStudents)
        .catch(err => console.error("Error fetching students:", err));

      try {
        const [configDoc, leavesSnap, notifications] = await Promise.all([
          getDoc(doc(db, "settings", "system_config")),
          getDocs(query(collection(db, "leave_requests"), where("requesterId", "==", teacher.id))),
          getLeaveNotificationsForUser(teacher.uid),
        ]);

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
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [teacher]);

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
    if (!teacher) return;
    try {
      await markAllLeaveNotificationsAsRead(teacher.uid);
      setLeaveNotifications([]);
      toast({ title: t.markAllAsRead });
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
    }
  };

  const handleEditMeetLink = () => {
    setMeetLinkInput(teacher?.googleMeetLink || "");
    setIsEditingMeetLink(true);
  };

  const handleCancelEditMeetLink = () => {
    setIsEditingMeetLink(false);
    setMeetLinkInput("");
  };

  const handleSaveMeetLink = async () => {
    if (!teacher) return;
    
    setIsSavingMeetLink(true);
    try {
      await updateTeacher(teacher.id, { googleMeetLink: meetLinkInput });
      await refreshUser();
      toast({ title: t.savedSuccessfully });
      setIsEditingMeetLink(false);
    } catch (error) {
      console.error("Error saving meet link:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setIsSavingMeetLink(false);
    }
  };

  const handleContactLine = () => {
    const lineId = systemConfig?.lineId;
    if (lineId) {
      const cleanId = lineId.replace("@", "");
      window.open(`https://line.me/ti/p/${cleanId}`, "_blank");
    }
  };

  // Week starts Sunday (0) and ends Saturday (6)
  const DAY_ORDER: Record<string, number> = {
    "Sunday": 0, "Monday": 1, "Tuesday": 2, "Wednesday": 3, "Thursday": 4, "Friday": 5, "Saturday": 6,
    "อาทิตย์": 0, "จันทร์": 1, "อังคาร": 2, "พุธ": 3, "พฤหัสบดี": 4, "ศุกร์": 5, "เสาร์": 6,
  };

  const teachingSlots = useMemo<TeachingSlot[]>(() => {
    if (!teacher) return [];
    
    const slotMap = new Map<string, TeachingSlot>();
    
    for (const student of students) {
      const entries: ScheduleEntry[] = [];

      if (student.scheduleEntries && student.scheduleEntries.length > 0) {
        entries.push(...student.scheduleEntries.filter(e => e.teacherId === teacher.id));
      } else if (student.teacherId === teacher.id && student.scheduleDay && student.scheduleTime) {
        entries.push({
          id: 'legacy',
          type: 'weekly',
          day: student.scheduleDay,
          time: student.scheduleTime,
          teacherId: teacher.id,
        });
      }

      for (const entry of entries) {
        if (!entry.day || !entry.time) continue;
        
        const slotKey = `${entry.day}-${entry.time}`;
        if (!slotMap.has(slotKey)) {
          slotMap.set(slotKey, {
            day: entry.day,
            time: entry.time,
            students: [],
          });
        }
        
        const slot = slotMap.get(slotKey)!;
        if (!slot.students.find(s => s.id === student.id)) {
          slot.students.push({
            id: student.id,
            displayName: student.displayName,
            nickname: student.nickname,
            studentCode: student.studentCode,
          });
        }
      }
    }

    return Array.from(slotMap.values()).sort((a, b) => {
      const dayDiff = (DAY_ORDER[a.day] ?? 7) - (DAY_ORDER[b.day] ?? 7);
      if (dayDiff !== 0) return dayDiff;
      return a.time.localeCompare(b.time);
    });
  }, [students, teacher]);

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="p-4 pb-20 md:pb-4">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">{t.noTeacherData}</p>
            <p className="text-sm text-muted-foreground mt-2">{t.contactAdminToRegister}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4 max-w-2xl mx-auto">

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              {t.myInfo}
            </CardTitle>
            <Badge variant="secondary" className="text-sm" data-testid="text-teacher-code">{teacher.teacherCode}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-start gap-4">
            <Avatar className="h-20 w-20 shrink-0">
              <AvatarImage src={teacher.photoURL} />
              <AvatarFallback className="text-2xl">{getInitials(teacher.displayName)}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <p className="font-semibold text-xl" data-testid="text-teacher-name">{teacher.displayName}</p>
              {teacher.nickname && <p className="text-muted-foreground">({teacher.nickname})</p>}
              {teacher.age && <p className="text-sm text-muted-foreground">{t.age} {teacher.age} {t.years}</p>}
              {teacher.location && <p className="text-sm text-muted-foreground">{t.locatedAt} {teacher.location}</p>}
            </div>
          </div>
        </CardContent>
      </Card>

      <TeacherClassCountCard teacherId={teacher.id} />

      {teachingSlots.length > 0 && (
        <Card data-testid="card-teaching-schedule">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              {t.teachingSchedule}
            </CardTitle>
            <CardDescription>
              {language === "th" ? "ตารางสอนประจำสัปดาห์" : "Your weekly teaching schedule"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {teachingSlots.map((slot, idx) => (
              <div 
                key={`${slot.day}-${slot.time}-${idx}`}
                className="flex items-start gap-3 p-3 rounded-md bg-muted/50"
                data-testid={`slot-${slot.day}-${slot.time}`}
              >
                <div className="flex flex-col items-center min-w-[80px]">
                  <span className="text-sm font-medium">{slot.day}</span>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {slot.time}
                  </div>
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap gap-2">
                    {slot.students.map(student => (
                      <Badge 
                        key={student.id} 
                        variant="secondary"
                        className="text-xs"
                      >
                        <User className="h-3 w-3 mr-1" />
                        {student.nickname || student.displayName}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Video className="h-5 w-5" />
                {t.classroomLink}
              </CardTitle>
              <CardDescription>{t.myMeetLinkDescription}</CardDescription>
            </div>
            {!isEditingMeetLink && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleEditMeetLink}
                data-testid="button-edit-meet-link"
              >
                <Edit2 className="h-4 w-4 mr-1" />
                {t.edit}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isEditingMeetLink ? (
            <div className="flex items-center gap-2 flex-wrap">
              <Input
                value={meetLinkInput}
                onChange={(e) => setMeetLinkInput(e.target.value)}
                placeholder={t.meetLinkPlaceholder}
                className="flex-1 min-w-[200px]"
                data-testid="input-teacher-meet-link"
              />
              <Button
                size="icon"
                onClick={handleSaveMeetLink}
                disabled={isSavingMeetLink}
                data-testid="button-save-meet-link"
              >
                <Save className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={handleCancelEditMeetLink}
                disabled={isSavingMeetLink}
                data-testid="button-cancel-meet-link"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : teacher.googleMeetLink ? (
            <a
              href={teacher.googleMeetLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-primary hover:underline break-all"
              data-testid="link-classroom"
            >
              <ExternalLink className="h-4 w-4 flex-shrink-0" />
              <span>{teacher.googleMeetLink}</span>
            </a>
          ) : (
            <p className="text-muted-foreground text-sm">{t.noClassroomLink}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            {t.studentsTeaching} ({students.length} {t.person})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">{t.noStudentsAssigned}</p>
          ) : (
            <div className="space-y-3">
              {/* Aggregate stats summary */}
              {(() => {
                const totalCompleted = students.reduce((sum, s) => sum + (s.completedClasses ?? 0), 0);
                const totalClasses = students.reduce((sum, s) => sum + (s.totalClasses ?? 0), 0);
                const totalPending = totalClasses - totalCompleted;
                return (
                  <div className="grid grid-cols-3 gap-2 mb-3 p-3 rounded-lg bg-muted/40">
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">{language === "th" ? "สอนแล้ว" : "Completed"}</p>
                      <p className="text-lg font-bold text-primary">{totalCompleted}</p>
                      <p className="text-xs text-muted-foreground">{language === "th" ? "คาบ" : "sessions"}</p>
                    </div>
                    <div className="text-center border-x">
                      <p className="text-xs text-muted-foreground">{language === "th" ? "รอสอน" : "Pending"}</p>
                      <p className="text-lg font-bold text-orange-500">{totalPending}</p>
                      <p className="text-xs text-muted-foreground">{language === "th" ? "คาบ" : "sessions"}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">{language === "th" ? "รวมทั้งหมด" : "Total"}</p>
                      <p className="text-lg font-bold">{totalClasses}</p>
                      <p className="text-xs text-muted-foreground">{language === "th" ? "คาบ" : "sessions"}</p>
                    </div>
                  </div>
                );
              })()}
              {students.map((student) => {
                const progressPercent = student.totalClasses > 0 
                  ? (student.completedClasses / student.totalClasses) * 100 
                  : 0;
                const remaining = student.totalClasses - student.completedClasses;

                return (
                  <div key={student.id} className="border rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarImage src={student.photoURL} />
                          <AvatarFallback>{getInitials(student.displayName)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium" data-testid={`text-student-name-${student.id}`}>
                            {student.displayName}
                          </p>
                          {student.nickname && (
                            <p className="text-sm text-muted-foreground">({student.nickname})</p>
                          )}
                          {student.age && (
                            <p className="text-sm text-muted-foreground">{t.age} {student.age} {t.years}</p>
                          )}
                        </div>
                      </div>
                      <Badge variant="outline">{student.studentCode}</Badge>
                    </div>
                    
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-muted-foreground">
                        {student.totalClasses > 0 && (
                          <>{t.currentClass} {Math.min(student.completedClasses + 1, student.totalClasses)} | </>
                        )}
                        {t.session} {student.completedClasses}/{student.totalClasses}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {t.remaining} {remaining} {t.session}
                      </Badge>
                    </div>
                    <Progress value={progressPercent} className="h-1.5" />

                    {student.scheduleDay && student.scheduleTime && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        <span>{student.scheduleDay} {student.scheduleTime} {t.atTime}</span>
                      </div>
                    )}
                    {student.course && (
                      <div className="flex items-center gap-2 text-xs">
                        <BookOpen className="h-3 w-3 text-primary shrink-0" />
                        <span className="text-muted-foreground">{language === "th" ? "หลักสูตร:" : "Course:"}</span>
                        <span className="font-medium">{student.course}</span>
                      </div>
                    )}
                    {student.note && (
                      <div className="flex items-start gap-2 text-xs text-muted-foreground">
                        <FileText className="h-3 w-3 shrink-0 mt-0.5" />
                        <span>{student.note}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            {language === "th" ? "หลักสูตร & บันทึก นักเรียน" : "Student Courses & Notes"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">{t.noStudentsAssigned}</p>
          ) : students.filter(s => s.course || s.note).length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              {language === "th" ? "ยังไม่มีข้อมูลหลักสูตรหรือบันทึก" : "No course or notes data yet"}
            </p>
          ) : (
            students.filter(s => s.course || s.note).map(s => (
              <div key={s.id} className="rounded-lg border p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{s.displayName}</span>
                  <span className="text-xs text-muted-foreground">{s.studentCode}</span>
                </div>
                {s.course && (
                  <div className="flex items-center gap-2 p-2 rounded-md bg-primary/10">
                    <BookOpen className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">{language === "th" ? "หลักสูตร" : "Course"}</p>
                      <p className="text-sm font-semibold text-primary">{s.course}</p>
                    </div>
                  </div>
                )}
                {s.note && (
                  <div className="flex items-start gap-2 p-2 rounded-md bg-muted/50">
                    <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs text-muted-foreground">{language === "th" ? "บันทึก" : "Notes"}</p>
                      <p className="text-sm">{s.note}</p>
                    </div>
                  </div>
                )}
              </div>
            ))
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
                  {t.requestTeachingLeave}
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
                  {t.requestTeachingLeave}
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
                        {t.studentOnLeave}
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

import { useState, useEffect } from "react";
import { Users, GraduationCap, BookOpen, FileText, Clock, Trash2 } from "lucide-react";
import { collection, getDocs, query, where, orderBy, limit, doc, deleteDoc, getCountFromServer } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import TeacherPerformanceTable from "@/components/TeacherPerformanceTable";
import type { Student, Teacher, LeaveRequest, LoginLog } from "@shared/schema";

export default function AdminDashboard() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    pendingLeaves: 0,
    todayLogins: 0,
  });
  const [recentLogins, setRecentLogins] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  const handleDeleteLoginLog = async (logId: string) => {
    try {
      setDeletingLogId(logId);
      await deleteDoc(doc(db, "login_logs", logId));
      setRecentLogins(prev => prev.filter(log => log.id !== logId));
      toast({ title: t.deletedSuccessfully });
    } catch (error) {
      console.error("Error deleting login log:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeletingLogId(null);
    }
  };

  useEffect(() => {
    async function fetchStats() {
      try {
        const today = new Date().toISOString().split('T')[0];
        const [studentsCount, teachersCount, leavesCount, loginsCount, recentLogsSnap] = await Promise.all([
          getCountFromServer(collection(db, "students")),
          getCountFromServer(collection(db, "teachers")),
          getCountFromServer(query(collection(db, "leave_requests"), where("status", "==", "pending"))),
          getCountFromServer(query(collection(db, "login_logs"), where("date", "==", today))),
          getDocs(query(collection(db, "login_logs"), orderBy("timestamp", "desc"), limit(10))),
        ]);

        setStats({
          totalStudents: studentsCount.data().count,
          totalTeachers: teachersCount.data().count,
          pendingLeaves: leavesCount.data().count,
          todayLogins: loginsCount.data().count,
        });

        setRecentLogins(recentLogsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as LoginLog)));
      } catch (error) {
        console.error("Error fetching stats:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-6">
      <h1 className="text-2xl font-bold">{t.adminDashboard}</h1>
      
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium">{t.students}</CardTitle>
            <GraduationCap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-student-count">{stats.totalStudents}</div>
            <p className="text-xs text-muted-foreground">{t.people}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium">{t.teachers}</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-teacher-count">{stats.totalTeachers}</div>
            <p className="text-xs text-muted-foreground">{t.people}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium">{t.pendingLeaves}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-pending-leaves">{stats.pendingLeaves}</div>
            <p className="text-xs text-muted-foreground">{t.items}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium">{t.todayLogins}</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-today-logins">{stats.todayLogins}</div>
            <p className="text-xs text-muted-foreground">{t.person}</p>
          </CardContent>
        </Card>
      </div>

      <TeacherPerformanceTable />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t.recentLogins}</CardTitle>
        </CardHeader>
        <CardContent>
          {recentLogins.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noLoginHistory}</p>
          ) : (
            <div className="space-y-2">
              {recentLogins.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 py-2 border-b last:border-0">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{log.userName}</p>
                    <p className="text-xs text-muted-foreground">
                      {log.userCode} - {log.role === "student" ? t.student : t.teacher}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-muted-foreground">
                      {new Date(log.timestamp).toLocaleDateString('th-TH-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(log.timestamp).toLocaleTimeString('th-TH-u-ca-gregory', { hour: '2-digit', minute: '2-digit', hour12: true })}
                    </p>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button 
                        size="icon" 
                        variant="ghost" 
                        className="shrink-0 text-destructive hover:text-destructive"
                        disabled={deletingLogId === log.id}
                        data-testid={`button-delete-log-${log.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {log.userName} - {log.userCode}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                        <AlertDialogAction 
                          onClick={() => handleDeleteLoginLog(log.id)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {t.delete}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

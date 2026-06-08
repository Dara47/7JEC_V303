import { Switch, Route, Redirect } from "wouter";
import { useEffect, useRef, lazy, Suspense } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageToggle } from "@/components/LanguageToggle";
import { AppSidebar } from "@/components/AppSidebar";
import { BottomNav } from "@/components/BottomNav";
import { Skeleton } from "@/components/ui/skeleton";
import { getAllStudents, getAllTeachers, processExpiredEntriesForStudent, getStudentsForTeacher } from "@/lib/firestore";
import logoBg from "@assets/logo_bg.png";

// Critical path — loaded immediately (login/dashboard shown first)
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import AdminDashboard from "@/pages/AdminDashboard";
import StudentDashboard from "@/pages/StudentDashboard";
import TeacherDashboard from "@/pages/TeacherDashboard";

// Lazy loaded — only fetched when user navigates to that route
const UserManagement = lazy(() => import("@/pages/UserManagement"));
const Schedule = lazy(() => import("@/pages/Schedule"));
const TeacherSchedule = lazy(() => import("@/pages/TeacherSchedule"));
const StudentSchedule = lazy(() => import("@/pages/StudentSchedule"));
const LeaveRequest = lazy(() => import("@/pages/LeaveRequest"));
const AttendanceLogs = lazy(() => import("@/pages/AttendanceLogs"));
const Settings = lazy(() => import("@/pages/Settings"));
const DataCleanup = lazy(() => import("@/pages/DataCleanup"));
const ManualSystem = lazy(() => import("@/pages/ManualSystem"));
const ClassCompletionReports = lazy(() => import("@/pages/ClassCompletionReports"));
const TeacherAvailability = lazy(() => import("@/pages/TeacherAvailability"));
const FinancialCalculation = lazy(() => import("@/pages/FinancialCalculation"));
const StudentClassReports = lazy(() => import("@/pages/StudentClassReports"));
const NotFound = lazy(() => import("@/pages/not-found"));
import { InstallPrompt } from "@/components/InstallPrompt";
import { ErrorBoundary } from "@/components/ErrorBoundary";

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-2xl animate-pulse">
          7J
        </div>
        <Skeleton className="h-4 w-32" />
      </div>
    </div>
  );
}

function AdminRouter() {
  return (
    <Switch>
      <Route path="/" component={AdminDashboard} />
      <Route path="/users" component={UserManagement} />
      <Route path="/schedule" component={Schedule} />
      <Route path="/teacher-schedule" component={TeacherSchedule} />
      <Route path="/student-schedule" component={StudentSchedule} />
      <Route path="/teacher-availability" component={TeacherAvailability} />
      <Route path="/leave" component={LeaveRequest} />
      <Route path="/attendance" component={AttendanceLogs} />
      <Route path="/manual" component={ManualSystem} />
      <Route path="/class-reports" component={ClassCompletionReports} />
      <Route path="/financial" component={FinancialCalculation} />
      <Route path="/financial-calculation">{() => <Redirect to="/financial" />}</Route>
      <Route path="/settings" component={Settings} />
      <Route path="/data-cleanup" component={DataCleanup} />
      <Route component={NotFound} />
    </Switch>
  );
}

function StudentRouter() {
  return (
    <Switch>
      <Route path="/" component={StudentDashboard} />
      <Route path="/schedule" component={Schedule} />
      <Route path="/student-schedule" component={StudentSchedule} />
      <Route path="/student-reports" component={StudentClassReports} />
      <Route path="/leave" component={LeaveRequest} />
      <Route>{() => <Redirect to="/" />}</Route>
    </Switch>
  );
}

function TeacherRouter() {
  return (
    <Switch>
      <Route path="/" component={TeacherDashboard} />
      <Route path="/teacher-schedule" component={TeacherSchedule} />
      <Route path="/leave" component={LeaveRequest} />
      <Route>{() => <Redirect to="/" />}</Route>
    </Switch>
  );
}

function AppLayout() {
  const { user, student, teacher, loading } = useAuth();
  const isRunning = useRef(false);

  // Auto-process expired class sessions
  // Admin: all students every 30 minutes
  // Teacher: own students every 10 minutes
  // Student: self every 5 minutes
  useEffect(() => {
    if (!user) return;

    async function runAutoProcess() {
      if (document.visibilityState !== "visible") return;
      if (isRunning.current) return;

      // Only run between 06:00–23:00 Thailand time
      const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Bangkok" }));
      const hour = now.getHours();
      if (hour < 6 || hour >= 23) return;

      isRunning.current = true;
      try {
        if (user.role === "admin") {
          const [studentsData, teachersData] = await Promise.all([
            getAllStudents(),
            getAllTeachers(),
          ]);
          const getTeacher = (id: string) => teachersData.find(t => t.id === id);
          // Only process students who actually have schedule entries (skip empty ones)
          const activeStudents = studentsData.filter(s =>
            (s.scheduleEntries && s.scheduleEntries.length > 0) ||
            (s.scheduleDay && s.scheduleTime)
          );
          for (const s of activeStudents) {
            const processed = await processExpiredEntriesForStudent(s, getTeacher);
            if (processed.length > 0) console.log(`[Auto] Processed ${processed.length} for ${s.studentCode}`);
          }
        } else if (user.role === "teacher" && teacher) {
          const [studentsData, teachersData] = await Promise.all([
            getStudentsForTeacher(teacher.id),
            getAllTeachers(),
          ]);
          const getTeacher = (id: string) => teachersData.find(t => t.id === id);
          const activeStudents = studentsData.filter(s =>
            (s.scheduleEntries && s.scheduleEntries.length > 0) ||
            (s.scheduleDay && s.scheduleTime)
          );
          for (const s of activeStudents) {
            const processed = await processExpiredEntriesForStudent(s, getTeacher);
            if (processed.length > 0) console.log(`[Auto/Teacher] Processed ${processed.length} for ${s.studentCode}`);
          }
        } else if (user.role === "student" && student) {
          const teachersData = await getAllTeachers();
          const getTeacher = (id: string) => teachersData.find(t => t.id === id);
          await processExpiredEntriesForStudent(student, getTeacher);
        }
      } catch (err) {
        console.error("[Auto] processExpiredEntries error:", err);
      } finally {
        isRunning.current = false;
      }
    }

    const interval =
      user.role === "admin" ? 30 * 60 * 1000 :
      user.role === "teacher" ? 10 * 60 * 1000 :
      5 * 60 * 1000;

    runAutoProcess();
    const timer = setInterval(runAutoProcess, interval);
    return () => clearInterval(timer);
  }, [user, student, teacher]);

  if (loading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return (
      <Switch>
        <Route path="/register" component={Register} />
        <Route component={Login} />
      </Switch>
    );
  }

  const sidebarStyle = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  } as React.CSSProperties;

  return (
    <SidebarProvider style={sidebarStyle}>
      <div className="relative flex min-h-screen w-full">
        {/* Sidebar - renders as drawer/sheet on mobile, fixed sidebar on desktop */}
        <AppSidebar role={user.role} />
        
        <div className="flex flex-1 flex-col relative z-10">
          <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4">
            <div className="flex items-center gap-2">
              <SidebarTrigger data-testid="button-sidebar-toggle" />
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
                  7J
                </div>
                <span className="font-semibold text-sm">7J English</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <LanguageToggle />
              <ThemeToggle />
            </div>
          </header>
          
          <main className="flex-1 overflow-auto relative">
            {/* Logo watermark background - all roles */}
            <div
              className="absolute inset-0 z-0 pointer-events-none"
              style={{
                backgroundImage: `url(${logoBg})`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center center',
                backgroundSize: '45%',
                backgroundAttachment: 'fixed',
                opacity: 0.36,
              }}
            />
            {/* Teacher background gradient - green */}
            {user.role === "teacher" && (
              <div
                className="absolute inset-0 z-0 opacity-[0.18] dark:opacity-[0.12] pointer-events-none"
                style={{
                  background: 'linear-gradient(135deg, #4ade80 0%, #16a34a 50%, #14532d 100%)',
                }}
              />
            )}
            {/* Student background gradient - orange */}
            {user.role === "student" && (
              <div
                className="absolute inset-0 z-0 opacity-[0.18] dark:opacity-[0.12] pointer-events-none"
                style={{
                  background: 'linear-gradient(135deg, #fdba74 0%, #ea580c 50%, #7c2d12 100%)',
                }}
              />
            )}
            {/* Page content - above background */}
            <div className="relative z-10">
              <ErrorBoundary>
                <Suspense fallback={<div className="p-8 text-center text-muted-foreground">กำลังโหลด...</div>}>
                  {user.role === "admin" && <AdminRouter />}
                  {user.role === "student" && <StudentRouter />}
                  {user.role === "teacher" && <TeacherRouter />}
                </Suspense>
              </ErrorBoundary>
            </div>
          </main>
        </div>

        <BottomNav role={user.role} />
      </div>
    </SidebarProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <TooltipProvider>
              <Toaster />
              <InstallPrompt />
              <AppLayout />
            </TooltipProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

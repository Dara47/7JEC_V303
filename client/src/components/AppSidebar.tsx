import { Home, Users, Calendar, FileText, Settings, LogOut, MessageSquare, Wrench, GraduationCap, BookOpen, ClipboardCheck, Clock, Calculator, Trash2 } from "lucide-react";
import { Link, useLocation } from "wouter";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { UserRole } from "@shared/schema";

interface AppSidebarProps {
  role: UserRole;
}

export function AppSidebar({ role }: AppSidebarProps) {
  const [location] = useLocation();
  const { signOut, user } = useAuth();
  const { t, language } = useLanguage();

  const adminItems = [
    { title: t.dashboard, url: "/", icon: Home },
    { title: t.userManagement, url: "/users", icon: Users },
    { title: t.schedule, url: "/schedule", icon: Calendar },
    { title: t.teacherScheduleMenu, url: "/teacher-schedule", icon: GraduationCap },
    { title: t.studentScheduleMenu, url: "/student-schedule", icon: BookOpen },
    { title: t.teacherAvailabilityMenu, url: "/teacher-availability", icon: Clock },
    { title: t.leaveRequest, url: "/leave", icon: FileText },
    { title: t.attendanceLogs, url: "/attendance", icon: MessageSquare },
    { title: t.classCompletionReports, url: "/class-reports", icon: ClipboardCheck },
    { title: t.manualSystem, url: "/manual", icon: Wrench },
    { title: t.financialCalculation, url: "/financial", icon: Calculator },
    { title: t.settings, url: "/settings", icon: Settings },
    { title: language === "th" ? "ลบข้อมูล" : "Data Cleanup", url: "/data-cleanup", icon: Trash2 },
  ];

  const studentItems = [
    { title: t.dashboard, url: "/", icon: Home },
    { title: t.schedule, url: "/schedule", icon: Calendar },
    { title: t.studentScheduleMenu, url: "/student-schedule", icon: BookOpen },
    { title: t.classReportsMenu, url: "/student-reports", icon: ClipboardCheck },
    { title: t.leaveRequest, url: "/leave", icon: FileText },
  ];

  const teacherItems = [
    { title: t.dashboard, url: "/", icon: Home },
    { title: t.teacherScheduleMenu, url: "/teacher-schedule", icon: GraduationCap },
    { title: t.leaveRequest, url: "/leave", icon: FileText },
  ];

  const items = role === "admin" ? adminItems : role === "teacher" ? teacherItems : studentItems;

  const roleLabel = role === "admin" ? t.admin : role === "teacher" ? t.teacher : t.student;

  return (
    <Sidebar className="bg-sky-100 dark:bg-sky-950 border-sky-200 dark:border-sky-800">
      <SidebarHeader className="p-4 bg-sky-100 dark:bg-sky-950">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
            7J
          </div>
          <div>
            <p className="font-semibold text-sm">7J English Center</p>
            <p className="text-xs text-muted-foreground">{roleLabel}</p>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent className="bg-sky-100 dark:bg-sky-950">
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={location === item.url}>
                    <Link href={item.url} data-testid={`link-${item.url.replace('/', '') || 'home'}`}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 bg-sky-100 dark:bg-sky-950">
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
          <Button variant="outline" size="sm" onClick={signOut} data-testid="button-logout">
            <LogOut className="h-4 w-4 mr-2" />
            {t.logout}
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

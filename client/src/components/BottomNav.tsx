import { Home, Users, FileText, Settings, GraduationCap, BookOpen } from "lucide-react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import type { UserRole } from "@shared/schema";

interface BottomNavProps {
  role: UserRole;
}

export function BottomNav({ role }: BottomNavProps) {
  const [location] = useLocation();
  const { t, language } = useLanguage();

  const adminItems = [
    { title: language === "th" ? "หลัก" : "Home", url: "/", icon: Home },
    { title: language === "th" ? "ผู้ใช้" : "Users", url: "/users", icon: Users },
    { title: language === "th" ? "ใบลา" : "Leave", url: "/leave", icon: FileText },
    { title: language === "th" ? "ตั้งค่า" : "Settings", url: "/settings", icon: Settings },
  ];

  const studentItems = [
    { title: language === "th" ? "หลัก" : "Home", url: "/", icon: Home },
    { title: language === "th" ? "ตารางเรียน" : "Classes", url: "/student-schedule", icon: BookOpen },
    { title: language === "th" ? "รายงาน" : "Reports", url: "/student-reports", icon: GraduationCap },
    { title: language === "th" ? "แจ้งลา" : "Leave", url: "/leave", icon: FileText },
  ];

  const teacherItems = [
    { title: language === "th" ? "หลัก" : "Home", url: "/", icon: Home },
    { title: language === "th" ? "ตารางสอน" : "Schedule", url: "/teacher-schedule", icon: GraduationCap },
    { title: language === "th" ? "แจ้งลา" : "Leave", url: "/leave", icon: FileText },
  ];

  const items = role === "admin" ? adminItems : role === "teacher" ? teacherItems : studentItems;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur md:hidden">
      <div className="flex items-center justify-around py-2">
        {items.map((item) => {
          const isActive = location === item.url;
          return (
            <Link
              key={item.url}
              href={item.url}
              data-testid={`nav-${item.url.replace('/', '') || 'home'}`}
              className={cn(
                "flex flex-col items-center gap-1 px-3 py-1 text-xs transition-colors",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

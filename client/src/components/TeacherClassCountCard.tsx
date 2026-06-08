import { useState, useEffect, useMemo } from "react";
import { RefreshCw, BookOpen, Eye } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { collection, getDocs, query, where, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useLanguage } from "@/contexts/LanguageContext";
import type { ClassCompletion } from "@shared/schema";

interface TeacherClassCountCardProps {
  teacherId: string;
}

function getThailandDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getThailandDateParts(): { year: number; month: number; day: number; dayOfWeek: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  
  const parts = formatter.formatToParts(new Date());
  const year = parseInt(parts.find(p => p.type === 'year')?.value || '2025');
  const month = parseInt(parts.find(p => p.type === 'month')?.value || '1');
  const day = parseInt(parts.find(p => p.type === 'day')?.value || '1');
  
  const weekdayStr = parts.find(p => p.type === 'weekday')?.value || 'Mon';
  const weekdayMap: Record<string, number> = { 'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6 };
  const dayOfWeek = weekdayMap[weekdayStr] ?? 1;
  
  return { year, month, day, dayOfWeek };
}

function getThailandWeekRange(): { start: string; end: string } {
  const { year, month, day, dayOfWeek } = getThailandDateParts();

  // Use UTC Date to avoid local-timezone shifts when doing date arithmetic
  const todayUtc = Date.UTC(year, month - 1, day);
  const MS_PER_DAY = 86400000;
  const startUtc = todayUtc - dayOfWeek * MS_PER_DAY;       // back to Sunday
  const endUtc   = startUtc + 6 * MS_PER_DAY;               // forward to Saturday

  const formatDate = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  };

  return { start: formatDate(startUtc), end: formatDate(endUtc) };
}

function getThailandMonthRange(): { start: string; end: string } {
  const { year, month } = getThailandDateParts();
  
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);
  
  const formatDate = (d: Date) => 
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  
  return { start: formatDate(startDate), end: formatDate(endDate) };
}

export default function TeacherClassCountCard({ teacherId }: TeacherClassCountCardProps) {
  const { t, language } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [completions, setCompletions] = useState<ClassCompletion[]>([]);

  const fetchData = async () => {
    try {
      console.log("[TeacherClassCountCard] Fetching completions for teacherId:", teacherId);
      
      // Query by teacherId only (no orderBy to avoid composite index requirement)
      // Sorting is done client-side after fetching
      const completionsRef = collection(db, "class_completions");
      const q = query(completionsRef, where("teacherId", "==", teacherId));
      const snapshot = await getDocs(q);
      
      // Map documents and sort client-side
      const teacherCompletions = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as ClassCompletion))
        .sort((a, b) => {
          // Sort by date descending
          const dateA = a.date || "";
          const dateB = b.date || "";
          return dateB.localeCompare(dateA);
        });
      
      console.log("[TeacherClassCountCard] Found", teacherCompletions.length, "completions for teacherId:", teacherId);
      setCompletions(teacherCompletions);
    } catch (error) {
      console.error("[TeacherClassCountCard] Error fetching teacher class count:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (teacherId) {
      fetchData();
    }
  }, [teacherId]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const dateLabels = useMemo(() => {
    const { year, month, day } = getThailandDateParts();
    const weekRange = getThailandWeekRange();
    
    const weekStartParts = weekRange.start.split('-').map(Number);
    const weekEndParts = weekRange.end.split('-').map(Number);
    const weekStartDay = weekStartParts[2];
    const weekEndDay = weekEndParts[2];
    const weekStartMonth = weekStartParts[1] - 1;
    const weekEndMonth = weekEndParts[1] - 1;
    const weekStartYear = weekStartParts[0];
    const weekEndYear = weekEndParts[0];
    
    const thaiMonths = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    const thaiMonthsFull = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
    const engMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const engMonthsFull = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    
    if (language === "th") {
      const todayLabel = `${day} ${thaiMonths[month - 1]} ${year}`;
      let weekLabel: string;
      // Format: "วันอาทิตย์ที่ 11-17 มกราคม 2026"
      if (weekStartYear === weekEndYear && weekStartMonth === weekEndMonth) {
        weekLabel = `วันอาทิตย์ที่ ${weekStartDay}-${weekEndDay} ${thaiMonthsFull[weekStartMonth]} ${weekStartYear}`;
      } else if (weekStartYear === weekEndYear) {
        weekLabel = `วันอาทิตย์ที่ ${weekStartDay} ${thaiMonthsFull[weekStartMonth]} - ${weekEndDay} ${thaiMonthsFull[weekEndMonth]} ${weekEndYear}`;
      } else {
        weekLabel = `วันอาทิตย์ที่ ${weekStartDay} ${thaiMonthsFull[weekStartMonth]} ${weekStartYear} - ${weekEndDay} ${thaiMonthsFull[weekEndMonth]} ${weekEndYear}`;
      }
      const monthLabel = `${thaiMonthsFull[month - 1]} ${year}`;
      return { todayLabel, weekLabel, monthLabel };
    } else {
      const todayLabel = `${day} ${engMonths[month - 1]} ${year}`;
      let weekLabel: string;
      if (weekStartYear === weekEndYear && weekStartMonth === weekEndMonth) {
        weekLabel = `Sun ${weekStartDay}-${weekEndDay} ${engMonths[weekStartMonth]} ${weekStartYear}`;
      } else if (weekStartYear === weekEndYear) {
        weekLabel = `Sun ${weekStartDay} ${engMonths[weekStartMonth]} - ${weekEndDay} ${engMonths[weekEndMonth]} ${weekEndYear}`;
      } else {
        weekLabel = `Sun ${weekStartDay} ${engMonths[weekStartMonth]} ${weekStartYear} - ${weekEndDay} ${engMonths[weekEndMonth]} ${weekEndYear}`;
      }
      const monthLabel = `${engMonthsFull[month - 1]} ${year}`;
      return { todayLabel, weekLabel, monthLabel };
    }
  }, [language]);

  const counts = useMemo(() => {
    const todayStr = getThailandDateString();
    const weekRange = getThailandWeekRange();
    const monthRange = getThailandMonthRange();

    const extractDateStr = (completion: ClassCompletion): string | null => {
      if (completion.date && typeof completion.date === "string") {
        return completion.date;
      }
      if (completion.completedAt) {
        if (typeof completion.completedAt === "object" && "toDate" in completion.completedAt) {
          const d = (completion.completedAt as any).toDate();
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        if (typeof completion.completedAt === "string") {
          return completion.completedAt.split("T")[0];
        }
      }
      return null;
    };

    let today = 0;
    let thisWeek = 0;
    let thisMonth = 0;
    let total = 0;

    completions.forEach(completion => {
      const dateStr = extractDateStr(completion);
      if (!dateStr) return;

      total++;

      if (dateStr === todayStr) {
        today++;
      }

      if (dateStr >= weekRange.start && dateStr <= weekRange.end) {
        thisWeek++;
      }
      
      if (dateStr >= monthRange.start && dateStr <= monthRange.end) {
        thisMonth++;
      }
    });

    return { today, thisWeek, thisMonth, total };
  }, [completions]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-60 mt-2" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-teacher-class-count">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <div className="flex-1">
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            {language === "th" ? "ผลการสอนของคุณ" : "Your Teaching Results"}
          </CardTitle>
          <CardDescription className="flex items-center gap-1 mt-1">
            <Eye className="h-3 w-3" />
            {language === "th" ? "ดูได้อย่างเดียว (ข้อมูลจาก Admin)" : "View only (Data from Admin)"}
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleRefresh}
          disabled={refreshing}
          data-testid="button-refresh-class-count"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-3 rounded-lg bg-muted/50" data-testid="stat-today">
            <div className="text-xs text-muted-foreground mb-1">{t.classesToday}</div>
            <div className="text-xs text-muted-foreground mb-2">{dateLabels.todayLabel}</div>
            <Badge variant={counts.today > 0 ? "default" : "secondary"} className="text-lg px-3 py-1">
              {counts.today}
            </Badge>
            <div className="text-xs text-muted-foreground mt-1">{language === "th" ? "คาบ" : "classes"}</div>
          </div>
          
          <div className="text-center p-3 rounded-lg bg-muted/50" data-testid="stat-week">
            <div className="text-xs text-muted-foreground mb-1">{t.classesThisWeek}</div>
            <div className="text-xs text-muted-foreground mb-2">{dateLabels.weekLabel}</div>
            <Badge variant={counts.thisWeek > 0 ? "default" : "secondary"} className="text-lg px-3 py-1">
              {counts.thisWeek}
            </Badge>
            <div className="text-xs text-muted-foreground mt-1">{language === "th" ? "คาบ" : "classes"}</div>
          </div>
          
          <div className="text-center p-3 rounded-lg bg-muted/50" data-testid="stat-month">
            <div className="text-xs text-muted-foreground mb-1">{t.classesThisMonth}</div>
            <div className="text-xs text-muted-foreground mb-2">{dateLabels.monthLabel}</div>
            <Badge variant={counts.thisMonth > 0 ? "default" : "secondary"} className="text-lg px-3 py-1">
              {counts.thisMonth}
            </Badge>
            <div className="text-xs text-muted-foreground mt-1">{language === "th" ? "คาบ" : "classes"}</div>
          </div>
          
          <div className="text-center p-3 rounded-lg bg-muted/50" data-testid="stat-total">
            <div className="text-xs text-muted-foreground mb-1">{language === "th" ? "รวมทั้งหมด" : "Total"}</div>
            <div className="text-xs text-muted-foreground mb-2">&nbsp;</div>
            <Badge variant="outline" className="text-lg px-3 py-1 font-bold">
              {counts.total}
            </Badge>
            <div className="text-xs text-muted-foreground mt-1">{language === "th" ? "คาบ" : "classes"}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

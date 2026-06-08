import { useState, useEffect, useMemo } from "react";
import { RefreshCw, Users, BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { getClassCompletionsByDateRange, getAllTeachers } from "@/lib/firestore";
import type { ClassCompletion, Teacher } from "@shared/schema";

interface TeacherPerformance {
  teacherId: string;
  teacherCode: string;
  teacherName: string;
  classesToday: number;
  studentsToday: number;
  classesThisWeek: number;
  studentsThisWeek: number;
}

function getThailandDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getThailandWeekStartDate(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  
  const now = new Date();
  const parts = formatter.formatToParts(now);
  const year = parseInt(parts.find(p => p.type === 'year')?.value || '2025');
  const month = parseInt(parts.find(p => p.type === 'month')?.value || '1') - 1;
  const day = parseInt(parts.find(p => p.type === 'day')?.value || '1');
  
  const thailandDate = new Date(year, month, day);
  const dayOfWeek = thailandDate.getDay();
  // Week starts on Sunday (dayOfWeek 0) - just subtract dayOfWeek to get to Sunday
  const diff = thailandDate.getDate() - dayOfWeek;
  thailandDate.setDate(diff);
  
  return `${thailandDate.getFullYear()}-${String(thailandDate.getMonth() + 1).padStart(2, '0')}-${String(thailandDate.getDate()).padStart(2, '0')}`;
}

export default function TeacherPerformanceTable() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [completions, setCompletions] = useState<ClassCompletion[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);

  const fetchData = async () => {
    try {
      const today = getThailandDateString();
      const weekStart = getThailandWeekStartDate();
      
      const [completionsData, teachersData] = await Promise.all([
        getClassCompletionsByDateRange(weekStart, today),
        getAllTeachers(),
      ]);
      
      setCompletions(completionsData);
      setTeachers(teachersData);
    } catch (error) {
      console.error("Error fetching teacher performance data:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const performanceData = useMemo(() => {
    const today = getThailandDateString();
    
    const teacherMap = new Map<string, TeacherPerformance>();
    
    teachers.forEach(teacher => {
      teacherMap.set(teacher.id, {
        teacherId: teacher.id,
        teacherCode: teacher.teacherCode,
        teacherName: teacher.displayName,
        classesToday: 0,
        studentsToday: 0,
        classesThisWeek: 0,
        studentsThisWeek: 0,
      });
    });
    
    const todayStudentsByTeacher = new Map<string, Set<string>>();
    const weekStudentsByTeacher = new Map<string, Set<string>>();
    
    completions.forEach(completion => {
      const teacherId = completion.teacherId;
      
      if (!teacherMap.has(teacherId)) {
        teacherMap.set(teacherId, {
          teacherId,
          teacherCode: completion.teacherCode || "",
          teacherName: completion.teacherName || "",
          classesToday: 0,
          studentsToday: 0,
          classesThisWeek: 0,
          studentsThisWeek: 0,
        });
      }
      
      const perf = teacherMap.get(teacherId)!;
      
      perf.classesThisWeek += 1;
      
      if (!weekStudentsByTeacher.has(teacherId)) {
        weekStudentsByTeacher.set(teacherId, new Set());
      }
      weekStudentsByTeacher.get(teacherId)!.add(completion.studentId);
      
      if (completion.date === today) {
        perf.classesToday += 1;
        
        if (!todayStudentsByTeacher.has(teacherId)) {
          todayStudentsByTeacher.set(teacherId, new Set());
        }
        todayStudentsByTeacher.get(teacherId)!.add(completion.studentId);
      }
    });
    
    teacherMap.forEach((perf, teacherId) => {
      perf.studentsToday = todayStudentsByTeacher.get(teacherId)?.size || 0;
      perf.studentsThisWeek = weekStudentsByTeacher.get(teacherId)?.size || 0;
    });
    
    return Array.from(teacherMap.values())
      .filter(p => p.classesThisWeek > 0 || p.classesToday > 0)
      .sort((a, b) => b.classesToday - a.classesToday || b.classesThisWeek - a.classesThisWeek);
  }, [completions, teachers]);

  const totals = useMemo(() => {
    return performanceData.reduce(
      (acc, p) => ({
        classesToday: acc.classesToday + p.classesToday,
        studentsToday: acc.studentsToday + p.studentsToday,
        classesThisWeek: acc.classesThisWeek + p.classesThisWeek,
        studentsThisWeek: acc.studentsThisWeek + p.studentsThisWeek,
      }),
      { classesToday: 0, studentsToday: 0, classesThisWeek: 0, studentsThisWeek: 0 }
    );
  }, [performanceData]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-40" />
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-lg">{t.teacherPerformance}</CardTitle>
        </div>
        <Button
          size="icon"
          variant="ghost"
          onClick={handleRefresh}
          disabled={refreshing}
          data-testid="button-refresh-performance"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        </Button>
      </CardHeader>
      <CardContent>
        {performanceData.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            {t.noData}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.teacher}</TableHead>
                  <TableHead className="text-center">{t.classesToday}</TableHead>
                  <TableHead className="text-center">{t.studentsToday}</TableHead>
                  <TableHead className="text-center">{t.classesThisWeek}</TableHead>
                  <TableHead className="text-center">{t.studentsThisWeek}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {performanceData.map((perf) => (
                  <TableRow key={perf.teacherId} data-testid={`row-teacher-${perf.teacherCode}`}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{perf.teacherName}</p>
                        <p className="text-xs text-muted-foreground">{perf.teacherCode}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={perf.classesToday > 0 ? "default" : "secondary"}>
                        {perf.classesToday}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Users className="h-3 w-3 text-muted-foreground" />
                        <span>{perf.studentsToday}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline">
                        {perf.classesThisWeek}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Users className="h-3 w-3 text-muted-foreground" />
                        <span>{perf.studentsThisWeek}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/50 font-semibold">
                  <TableCell>{t.total}</TableCell>
                  <TableCell className="text-center">{totals.classesToday}</TableCell>
                  <TableCell className="text-center">{totals.studentsToday}</TableCell>
                  <TableCell className="text-center">{totals.classesThisWeek}</TableCell>
                  <TableCell className="text-center">{totals.studentsThisWeek}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

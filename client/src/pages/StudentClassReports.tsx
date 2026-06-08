import { useState, useEffect } from "react";
import { FileText, Calendar, Clock, User, BookOpen, Search } from "lucide-react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface ClassReport {
  id: string;
  day: string;
  time: string;
  sessionNumber: number;
  date: string;
  teacherName: string;
  teacherCode: string;
  leaveDate: string | null;
}

export default function StudentClassReports() {
  const { student } = useAuth();
  const { t, language } = useLanguage();
  const [classReports, setClassReports] = useState<ClassReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    async function fetchData() {
      if (!student) {
        setLoading(false);
        return;
      }

      try {
        const completionsSnap = await getDocs(
          query(collection(db, "class_completions"), where("studentId", "==", student.id))
        );

        const mapped = completionsSnap.docs.map(doc => {
            const data = doc.data();
            // Normalize date - handle both string and Firestore Timestamp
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
              teacherCode: data.teacherCode || '',
              leaveDate: (data.leaveDate as string | null | undefined) || null
            };
          });

        // Sort ASC by date+time to assign correct sequential session numbers
        const sortedAsc = [...mapped].sort((a, b) => {
          const dateA = a.date ? new Date(a.date).getTime() : 0;
          const dateB = b.date ? new Date(b.date).getTime() : 0;
          return dateA - dateB || (a.time ?? "").localeCompare(b.time ?? "");
        });
        const seqMap = new Map(sortedAsc.map((r, idx) => [r.id, idx + 1]));

        const reports = mapped
          .map(r => ({ ...r, sessionNumber: seqMap.get(r.id) ?? r.sessionNumber }))
          .sort((a, b) => {
            const dateA = a.date ? new Date(a.date).getTime() : 0;
            const dateB = b.date ? new Date(b.date).getTime() : 0;
            return dateB - dateA || (a.time ?? "").localeCompare(b.time ?? "");
          });
        
        setClassReports(reports);
      } catch (error) {
        console.error("Error fetching class reports:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [student]);

  const filteredReports = classReports.filter(report => {
    if (!searchTerm) return true;
    const searchLower = searchTerm.toLowerCase();
    return (
      report.day?.toLowerCase().includes(searchLower) ||
      report.time?.toLowerCase().includes(searchLower) ||
      report.teacherName?.toLowerCase().includes(searchLower) ||
      report.date?.includes(searchTerm) ||
      String(report.sessionNumber).includes(searchTerm)
    );
  });

  if (loading) {
    return (
      <div className="p-4 space-y-4 pb-20">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full" />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map(i => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="p-4">
        <p className="text-muted-foreground">{language === "th" ? "กรุณาเข้าสู่ระบบ" : "Please login"}</p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 pb-20">
      <div className="flex items-center gap-2">
        <FileText className="h-6 w-6 text-primary" />
        <h1 className="text-xl font-bold" data-testid="title-class-reports">
          {language === "th" ? "รายงานการเรียนที่เสร็จแล้ว" : "Completed Class Reports"}
        </h1>
      </div>

      <Card data-testid="card-student-info">
        <CardContent className="pt-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-medium" data-testid="text-student-name">{student.displayName}</p>
              <p className="text-sm text-muted-foreground" data-testid="text-student-code">{student.studentCode}</p>
            </div>
            <Badge variant="outline" className="ml-auto" data-testid="badge-total-sessions">
              {classReports.length} {t.session}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder={t.search}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
          data-testid="input-search-reports"
        />
      </div>

      {filteredReports.length === 0 ? (
        <Card>
          <CardContent className="py-8">
            <p className="text-center text-muted-foreground" data-testid="text-no-reports">
              {searchTerm ? t.noResults : (language === "th" ? "ยังไม่มีรายงานการเรียน" : "No class reports yet")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3" data-testid="list-class-reports">
          {filteredReports.map((report) => (
            <Card key={report.id} data-testid={`card-report-${report.id}`}>
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="default" data-testid={`badge-session-${report.id}`}>
                        {t.session} {report.sessionNumber}
                      </Badge>
                      <Badge variant="outline" data-testid={`badge-day-${report.id}`}>
                        {report.day}
                      </Badge>
                    </div>
                    
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        <span data-testid={`text-time-${report.id}`}>{report.time}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <User className="h-3.5 w-3.5" />
                        <span data-testid={`text-teacher-${report.id}`}>{report.teacherName}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="text-right space-y-1">
                    <div className="flex items-center gap-1 text-sm">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-medium" data-testid={`text-class-date-${report.id}`}>
                        {report.date ? new Date(report.date).toLocaleDateString('th-TH-u-ca-gregory', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        }) : '-'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground" data-testid={`text-leave-date-${report.id}`}>
                      {t.leaveDate}: {report.leaveDate ? new Date(report.leaveDate).toLocaleDateString('th-TH-u-ca-gregory', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                      }) : '(-)'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

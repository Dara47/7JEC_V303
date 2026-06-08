import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  ClipboardCheck, 
  Calendar as CalendarIcon, 
  Clock, 
  User, 
  GraduationCap,
  FileText,
  Filter,
  X,
  Trash2
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { getClassCompletions, getAllTeachers, deleteClassCompletion } from "@/lib/firestore";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { ClassCompletion, Teacher } from "@shared/schema";

export default function ClassCompletionReports() {
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [completions, setCompletions] = useState<ClassCompletion[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  
  const [filterTeacherId, setFilterTeacherId] = useState<string>("all");
  const [filterStartDate, setFilterStartDate] = useState<string>("");
  const [filterEndDate, setFilterEndDate] = useState<string>("");
  
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string>("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [completionsData, teachersData] = await Promise.all([
        getClassCompletions(),
        getAllTeachers(),
      ]);
      setCompletions(completionsData);
      setTeachers(teachersData);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const formatDateTime = (dateTimeStr: string) => {
    if (!dateTimeStr) return "";
    try {
      const date = new Date(dateTimeStr);
      return date.toLocaleString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return dateTimeStr;
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    try {
      const [year, month, day] = dateStr.split("-").map(Number);
      const date = new Date(year, month - 1, day);
      return date.toLocaleDateString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const filteredCompletions = useMemo(() => {
    let filtered = [...completions];

    if (filterTeacherId !== "all") {
      filtered = filtered.filter((c) => c.teacherId === filterTeacherId);
    }

    if (filterStartDate) {
      filtered = filtered.filter((c) => c.date >= filterStartDate);
    }

    if (filterEndDate) {
      filtered = filtered.filter((c) => c.date <= filterEndDate);
    }

    // Recalculate true per-student session numbers from ALL completions (not just filtered)
    // so seq numbers remain historically correct when filters are active.
    const byStudentAll = new Map<string, ClassCompletion[]>();
    completions.forEach(c => {
      if (!byStudentAll.has(c.studentId)) byStudentAll.set(c.studentId, []);
      byStudentAll.get(c.studentId)!.push(c);
    });
    byStudentAll.forEach(records =>
      records.sort((a, b) =>
        (a.date ?? "").localeCompare(b.date ?? "") ||
        (a.time ?? "").localeCompare(b.time ?? "")
      )
    );
    const seqMap = new Map<string, number>();
    byStudentAll.forEach(records => records.forEach((r, idx) => seqMap.set(r.id, idx + 1)));

    return filtered
      .map(c => ({ ...c, sessionNumber: seqMap.get(c.id) ?? c.sessionNumber }))
      .sort((a, b) =>
        (b.date ?? "").localeCompare(a.date ?? "") ||
        (a.time ?? "").localeCompare(b.time ?? "")
      );
  }, [completions, filterTeacherId, filterStartDate, filterEndDate]);

  const clearFilters = () => {
    setFilterTeacherId("all");
    setFilterStartDate("");
    setFilterEndDate("");
  };

  const hasFilters = filterTeacherId !== "all" || filterStartDate || filterEndDate;

  const openDeleteDialog = (completionId: string) => {
    setDeletingId(completionId);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      await deleteClassCompletion(deletingId);
      toast({ title: t.deletedSuccessfully });
      setDeleteDialogOpen(false);
      fetchData();
    } catch (error) {
      console.error("Error deleting class completion:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5" />
          {t.classCompletionReports}
        </h1>
        <Badge variant="secondary">
          {filteredCompletions.length} {language === "th" ? "รายการ" : "records"}
        </Badge>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Filter className="h-4 w-4" />
            {language === "th" ? "ตัวกรอง" : "Filters"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>{language === "th" ? "ครู" : "Teacher"}</Label>
              <Select value={filterTeacherId} onValueChange={setFilterTeacherId}>
                <SelectTrigger data-testid="select-filter-teacher">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {language === "th" ? "ทั้งหมด" : "All Teachers"}
                  </SelectItem>
                  {teachers.map((teacher) => (
                    <SelectItem key={teacher.id} value={teacher.id || ""}>
                      {teacher.displayName} ({teacher.teacherCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t.startDate}</Label>
              <Input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                data-testid="input-filter-start-date"
              />
            </div>

            <div className="space-y-2">
              <Label>{t.endDate}</Label>
              <Input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                data-testid="input-filter-end-date"
              />
            </div>
          </div>

          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="mt-3"
              data-testid="button-clear-filters"
            >
              <X className="h-4 w-4 mr-1" />
              {language === "th" ? "ล้างตัวกรอง" : "Clear Filters"}
            </Button>
          )}
        </CardContent>
      </Card>

      {filteredCompletions.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <ClipboardCheck className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">{t.noCompletions}</p>
          </CardContent>
        </Card>
      ) : (
        <ScrollArea className="h-[calc(100vh-300px)]">
          <div className="space-y-3">
            {filteredCompletions.map((completion) => (
              <Card key={completion.id} data-testid={`card-completion-${completion.id}`}>
                <CardContent className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                    <div className="flex items-center gap-3 flex-1">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="text-xs bg-primary/10">
                          {getInitials(completion.studentName || "?")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium truncate">
                            {completion.studentName}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {completion.studentCode}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                          <GraduationCap className="h-3 w-3" />
                          <span className="truncate">
                            {completion.teacherName} ({completion.teacherCode})
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end gap-1 text-sm">
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="h-3 w-3 text-muted-foreground" />
                        <span>
                          {completion.day} {completion.time}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>{formatDateTime(completion.completedAt || "")}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="secondary" className="text-xs">
                          {t.sessionNumber} {completion.sessionNumber}
                        </Badge>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openDeleteDialog(completion.id)}
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                          data-testid={`button-delete-${completion.id}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {(completion.confirmedBy || completion.note) && (
                    <div className="mt-3 pt-3 border-t space-y-2">
                      {completion.confirmedBy && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <User className="h-3 w-3" />
                          <span>
                            {t.confirmedBy}: {completion.confirmedBy} (
                            {completion.confirmedByRole === "admin"
                              ? t.admin
                              : completion.confirmedByRole === "teacher"
                              ? t.teacher
                              : completion.confirmedByRole}
                            )
                          </span>
                        </div>
                      )}
                      {completion.note && (
                        <div className="flex items-start gap-2 text-sm text-muted-foreground">
                          <FileText className="h-3 w-3 mt-0.5" />
                          <span>{completion.note}</span>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </ScrollArea>
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteConfirmCompletion}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              {deleting ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useState, useEffect } from "react";
import { Clock, User, Trash2 } from "lucide-react";
import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { deleteLoginLog, deleteLoginLogsByDateRange } from "@/lib/firestore";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { LoginLog } from "@shared/schema";

export default function AttendanceLogs() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [logs, setLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState("");
  
  const [deleteStartDate, setDeleteStartDate] = useState("");
  const [deleteEndDate, setDeleteEndDate] = useState("");
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const [showSingleDeleteDialog, setShowSingleDeleteDialog] = useState(false);
  const [logToDelete, setLogToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function fetchLogs() {
    try {
      const snapshot = await getDocs(query(collection(db, "login_logs"), orderBy("timestamp", "desc"), limit(500)));
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as LoginLog));
      setLogs(data);
    } catch (error) {
      console.error("Error fetching logs:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = filterDate
    ? logs.filter(log => log.date === filterDate)
    : logs;

  const handleSingleDelete = async () => {
    if (!logToDelete) return;
    
    setIsDeleting(true);
    try {
      await deleteLoginLog(logToDelete);
      setLogs(prev => prev.filter(log => log.id !== logToDelete));
      toast({
        title: t.success,
        description: t.logsDeleted,
      });
    } catch (error) {
      console.error("Error deleting log:", error);
      toast({
        variant: "destructive",
        title: t.error,
        description: String(error),
      });
    } finally {
      setIsDeleting(false);
      setShowSingleDeleteDialog(false);
      setLogToDelete(null);
    }
  };

  const handleBulkDelete = async () => {
    if (!deleteStartDate || !deleteEndDate) return;
    
    setIsDeleting(true);
    try {
      const count = await deleteLoginLogsByDateRange(deleteStartDate, deleteEndDate);
      if (count > 0) {
        await fetchLogs();
        toast({
          title: t.success,
          description: `${t.logsDeleted} (${count} ${t.items})`,
        });
      } else {
        toast({
          title: t.noData,
          description: t.noLogsToDelete,
        });
      }
    } catch (error) {
      console.error("Error deleting logs:", error);
      toast({
        variant: "destructive",
        title: t.error,
        description: String(error),
      });
    } finally {
      setIsDeleting(false);
      setShowBulkDeleteDialog(false);
      setDeleteStartDate("");
      setDeleteEndDate("");
    }
  };

  const openSingleDeleteDialog = (logId: string) => {
    setLogToDelete(logId);
    setShowSingleDeleteDialog(true);
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <h1 className="text-2xl font-bold">{t.loginHistory}</h1>

      <div className="flex flex-wrap items-center gap-4">
        <Input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="w-auto"
          data-testid="input-filter-date"
        />
        {filterDate && (
          <button 
            onClick={() => setFilterDate("")}
            className="text-sm text-muted-foreground hover:text-foreground"
            data-testid="button-clear-filter"
          >
            {t.clearFilter}
          </button>
        )}
      </div>

      <Card className="border-dashed">
        <CardContent className="p-4">
          <p className="text-sm font-medium mb-3">{t.deleteByDateRange}</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t.startDate}</label>
              <Input
                type="date"
                value={deleteStartDate}
                onChange={(e) => setDeleteStartDate(e.target.value)}
                className="w-auto"
                data-testid="input-delete-start-date"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t.endDate}</label>
              <Input
                type="date"
                value={deleteEndDate}
                onChange={(e) => setDeleteEndDate(e.target.value)}
                className="w-auto"
                data-testid="input-delete-end-date"
              />
            </div>
            <Button
              variant="destructive"
              size="default"
              onClick={() => setShowBulkDeleteDialog(true)}
              disabled={!deleteStartDate || !deleteEndDate || isDeleting}
              data-testid="button-bulk-delete"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {t.delete}
            </Button>
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        {t.showing} {filteredLogs.length} {t.items}
      </p>

      {filteredLogs.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            {t.noLoginHistory}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredLogs.map((log) => (
            <Card key={log.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                      <User className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium">{log.userName}</p>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {log.userCode || "-"}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {log.role === "student" ? t.student : log.role === "teacher" ? t.teacher : t.admin}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-medium">
                        {new Date(log.timestamp).toLocaleDateString('th-TH-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' })}
                      </p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 justify-end">
                        <Clock className="h-3 w-3" />
                        {new Date(log.timestamp).toLocaleTimeString('th-TH-u-ca-gregory', { hour: '2-digit', minute: '2-digit', hour12: true })}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openSingleDeleteDialog(log.id)}
                      className="text-muted-foreground hover:text-destructive"
                      data-testid={`button-delete-log-${log.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog open={showSingleDeleteDialog} onOpenChange={setShowSingleDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.confirm}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.deleteLogConfirm}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleSingleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              {isDeleting ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteByDateRange}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.deleteBulkConfirm}
              <br />
              <span className="font-medium">
                {deleteStartDate} - {deleteEndDate}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-bulk-delete"
            >
              {isDeleting ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

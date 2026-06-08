import { useState, useEffect } from "react";
import { Plus, Clock, CheckCircle, XCircle, MessageSquare, Trash2, Search } from "lucide-react";
import { collection, query, where, getDocs, addDoc, doc, updateDoc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { createLeaveNotificationsBatch, findStudentsAffectedByTeacherLeave, deleteLeaveRequest } from "@/lib/firestore";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { LeaveRequest, InsertLeaveNotification } from "@shared/schema";

export default function LeaveRequestPage() {
  const { user, student, teacher } = useAuth();
  const { t } = useLanguage();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({ date: "", reason: "" });
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewAction, setReviewAction] = useState<"approved" | "rejected">("approved");
  const [reviewNote, setReviewNote] = useState("");
  const [selectedRequestId, setSelectedRequestId] = useState<string>("");
  const [reviewing, setReviewing] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string>("");
  const [deleting, setDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const isAdmin = user?.role === "admin";
  const requesterName = student?.displayName || teacher?.displayName || user?.displayName || "";
  const requesterId = student?.id || teacher?.id || user?.uid || "";
  const requesterRole = user?.role === "teacher" ? "teacher" : "student";

  // Filter requests by search term (only for admin)
  const filteredRequests = isAdmin
    ? requests.filter(req => {
        const searchLower = searchTerm.toLowerCase();
        return (
          req.requesterName?.toLowerCase().includes(searchLower) ||
          req.reason?.toLowerCase().includes(searchLower) ||
          req.date?.includes(searchTerm)
        );
      })
    : requests;

  useEffect(() => {
    fetchRequests();
  }, [user]);

  async function fetchRequests() {
    if (!user) return;
    
    setLoading(true);
    try {
      let q;
      if (isAdmin) {
        q = query(collection(db, "leave_requests"));
      } else {
        q = query(
          collection(db, "leave_requests"),
          where("requesterId", "==", requesterId)
        );
      }
      
      const snapshot = await getDocs(q);
      const data = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as LeaveRequest))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setRequests(data);
    } catch (error) {
      console.error("Error fetching requests:", error);
    } finally {
      setLoading(false);
    }
  }

  const handleSubmit = async () => {
    if (!formData.date || !formData.reason) {
      toast({ title: t.pleaseFillAllFields, variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, "leave_requests"), {
        requesterId,
        requesterRole,
        requesterName,
        date: formData.date,
        reason: formData.reason,
        status: "pending",
        createdAt: new Date().toISOString(),
      });
      
      toast({ title: t.leaveSubmitted });
      setDialogOpen(false);
      setFormData({ date: "", reason: "" });
      fetchRequests();
    } catch (error) {
      console.error("Error submitting request:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const openReviewDialog = (requestId: string, action: "approved" | "rejected") => {
    setSelectedRequestId(requestId);
    setReviewAction(action);
    setReviewNote("");
    setReviewDialogOpen(true);
  };

  const handleConfirmReview = async () => {
    if (!selectedRequestId) return;

    setReviewing(true);
    try {
      // First get the leave request details
      const requestDoc = await getDoc(doc(db, "leave_requests", selectedRequestId));
      if (!requestDoc.exists()) {
        toast({ title: t.error, variant: "destructive" });
        return;
      }
      
      const requestData = requestDoc.data() as LeaveRequest;
      
      const updateData: {
        status: string;
        reviewedAt: string;
        reviewedBy: string | undefined;
        reviewNote?: string;
      } = {
        status: reviewAction,
        reviewedAt: new Date().toISOString(),
        reviewedBy: user?.uid,
      };

      if (reviewNote.trim()) {
        updateData.reviewNote = reviewNote.trim();
      }

      await updateDoc(doc(db, "leave_requests", selectedRequestId), updateData);
      
      // Create notifications for affected parties
      const notifications: InsertLeaveNotification[] = [];
      const statusText = reviewAction === "approved" ? t.approved : t.rejected;
      
      if (requestData.requesterRole === "teacher") {
        // Teacher leave: notify all students who have class with this teacher on leave date
        const affectedStudents = await findStudentsAffectedByTeacherLeave(
          requestData.requesterId,
          requestData.date
        );
        
        for (const affectedStudent of affectedStudents) {
          const message = `${requestData.requesterName} (${t.teacher}) ${t.leaveRequestOn} ${requestData.date} - ${statusText}`;
          notifications.push({
            type: "leave_notification",
            recipientId: affectedStudent.uid,
            recipientRole: "student",
            leaveRequestId: selectedRequestId,
            requesterName: requestData.requesterName,
            requesterRole: "teacher",
            leaveDate: requestData.date,
            leaveStatus: reviewAction,
            reviewNote: reviewNote.trim() || undefined,
            message,
          });
        }
      } else {
        // Student leave: notify the assigned teacher
        // requesterId is the student's document ID, fetch it directly
        const studentDoc = await getDoc(doc(db, "students", requestData.requesterId));
        
        if (studentDoc.exists()) {
          const studentData = studentDoc.data();
          // Get teacher document IDs from schedule entries
          const teacherDocIds = new Set<string>();
          
          if (studentData.teacherId) {
            teacherDocIds.add(studentData.teacherId);
          }
          
          if (studentData.scheduleEntries && Array.isArray(studentData.scheduleEntries)) {
            for (const entry of studentData.scheduleEntries) {
              if (entry.teacherId) {
                teacherDocIds.add(entry.teacherId);
              }
            }
          }
          
          // Create notification for each teacher
          for (const teacherDocId of Array.from(teacherDocIds)) {
            // Fetch teacher document directly using document ID
            const teacherDoc = await getDoc(doc(db, "teachers", teacherDocId));
            if (teacherDoc.exists()) {
              const teacherData = teacherDoc.data();
              const message = `${requestData.requesterName} (${t.student}) ${t.leaveRequestOn} ${requestData.date} - ${statusText}`;
              notifications.push({
                type: "leave_notification",
                recipientId: teacherData.uid,
                recipientRole: "teacher",
                leaveRequestId: selectedRequestId,
                requesterName: requestData.requesterName,
                requesterRole: "student",
                leaveDate: requestData.date,
                leaveStatus: reviewAction,
                reviewNote: reviewNote.trim() || undefined,
                message,
              });
            }
          }
        }
      }
      
      // Batch create all notifications
      if (notifications.length > 0) {
        await createLeaveNotificationsBatch(notifications);
      }
      
      toast({ title: reviewAction === "approved" ? t.approved : t.rejected });
      setReviewDialogOpen(false);
      setReviewNote("");
      fetchRequests();
    } catch (error) {
      console.error("Error updating status:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setReviewing(false);
    }
  };

  const openDeleteDialog = (requestId: string) => {
    setDeletingId(requestId);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      await deleteLeaveRequest(deletingId);
      toast({ title: t.deletedSuccessfully });
      setDeleteDialogOpen(false);
      fetchRequests();
    } catch (error) {
      console.error("Error deleting leave request:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" />{t.pending}</Badge>;
      case "approved":
        return <Badge className="bg-green-500"><CheckCircle className="h-3 w-3 mr-1" />{t.approved}</Badge>;
      case "rejected":
        return <Badge variant="destructive"><XCircle className="h-3 w-3 mr-1" />{t.rejected}</Badge>;
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold">{isAdmin ? t.leaveManagement : t.leaveRequest}</h1>
        
        {isAdmin && (
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t.search}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
              data-testid="input-search-leave"
            />
          </div>
        )}
        
        {!isAdmin && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-new-leave">
                <Plus className="h-4 w-4 mr-2" />
                {t.newLeave}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{requesterRole === "teacher" ? t.requestTeacherLeave : t.requestStudentLeave}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>{t.dateToLeave}</Label>
                  <Input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    data-testid="input-leave-date"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t.reason}</Label>
                  <Textarea
                    value={formData.reason}
                    onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                    placeholder={t.reasonPlaceholder}
                    rows={3}
                    data-testid="input-leave-reason"
                  />
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{t.cancel}</Button>
                </DialogClose>
                <Button onClick={handleSubmit} disabled={submitting} data-testid="button-submit-leave">
                  {submitting ? t.submitting : t.submitLeave}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {filteredRequests.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            {searchTerm ? (isAdmin ? t.noResults : t.noLeaveRequests) : t.noLeaveRequests}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((request) => (
            <Card key={request.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-1">
                    {isAdmin && (
                      <p className="font-medium">
                        {request.requesterName}
                        <span className="text-sm text-muted-foreground ml-2">
                          ({request.requesterRole === "teacher" ? t.teacher : t.student})
                        </span>
                      </p>
                    )}
                    <p className="text-sm">
                      <span className="text-muted-foreground">{t.leaveDate}:</span> {new Date(request.date).toLocaleDateString('th-TH-u-ca-gregory', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                    <p className="text-sm">
                      <span className="text-muted-foreground">{t.reason}:</span> {request.reason}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t.submittedOn}: {new Date(request.createdAt).toLocaleDateString('th-TH-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' })} {new Date(request.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: true })}
                    </p>
                    
                    {request.reviewNote && request.status !== "pending" && (
                      <div className="mt-2 p-2 rounded-md bg-muted/50 border-l-2 border-primary">
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" />
                          {t.adminReviewNote}:
                        </p>
                        <p className="text-sm mt-1">{request.reviewNote}</p>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {getStatusBadge(request.status)}
                    
                    {isAdmin && request.status === "pending" && (
                      <div className="flex gap-2 mt-2">
                        <Button 
                          size="sm" 
                          onClick={() => openReviewDialog(request.id, "approved")}
                          data-testid={`button-approve-${request.id}`}
                        >
                          {t.approve}
                        </Button>
                        <Button 
                          size="sm" 
                          variant="destructive"
                          onClick={() => openReviewDialog(request.id, "rejected")}
                          data-testid={`button-reject-${request.id}`}
                        >
                          {t.reject}
                        </Button>
                      </div>
                    )}
                    {isAdmin && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openDeleteDialog(request.id)}
                        className="text-muted-foreground hover:text-destructive"
                        data-testid={`button-delete-${request.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "approved" ? t.confirmApprove : t.confirmReject}
            </DialogTitle>
            <DialogDescription>
              {reviewAction === "approved" ? t.approve : t.reject}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{t.reviewNote}</Label>
              <Textarea
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={t.reviewNotePlaceholder}
                rows={3}
                data-testid="input-review-note"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialogOpen(false)}>
              {t.cancel}
            </Button>
            <Button 
              onClick={handleConfirmReview} 
              disabled={reviewing}
              variant={reviewAction === "rejected" ? "destructive" : "default"}
              data-testid="button-confirm-review"
            >
              {reviewing ? t.loading : (reviewAction === "approved" ? t.approve : t.reject)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteConfirmLeave}</AlertDialogDescription>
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

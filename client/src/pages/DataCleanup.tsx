import { useState } from "react";
import { Trash2, Search, AlertTriangle, User, ShieldAlert, Lock } from "lucide-react";
import { collection, query, where, getDocs, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

interface FoundUser {
  id: string;
  displayName: string;
  code: string;
  role: "student" | "teacher";
}

interface PreviewCounts {
  classCompletions: number;
  loginLogs: number;
  leaveRequests: number;
  leaveNotifications: number;
}

const ACCESS_PASSWORD = "MissXL49";

export default function DataCleanup() {
  const { toast } = useToast();
  const { language } = useLanguage();

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState(false);

  const [userCode, setUserCode] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searching, setSearching] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [foundUser, setFoundUser] = useState<FoundUser | null>(null);
  const [preview, setPreview] = useState<PreviewCounts | null>(null);

  const th = language === "th";

  const handleSearch = async () => {
    const code = userCode.trim().toUpperCase();
    if (!code) {
      toast({ title: th ? "กรุณากรอก User ID" : "Please enter User ID", variant: "destructive" });
      return;
    }
    if (!startDate || !endDate) {
      toast({ title: th ? "กรุณาเลือกช่วงวันที่" : "Please select date range", variant: "destructive" });
      return;
    }
    if (startDate > endDate) {
      toast({ title: th ? "วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด" : "Start date must not exceed end date", variant: "destructive" });
      return;
    }

    setSearching(true);
    setFoundUser(null);
    setPreview(null);

    try {
      let user: FoundUser | null = null;

      if (code.startsWith("S")) {
        const snap = await getDocs(query(collection(db, "students"), where("studentCode", "==", code)));
        if (!snap.empty) {
          const d = snap.docs[0];
          user = { id: d.id, displayName: d.data().displayName || d.data().name || code, code, role: "student" };
        }
      } else if (code.startsWith("T")) {
        const snap = await getDocs(query(collection(db, "teachers"), where("teacherCode", "==", code)));
        if (!snap.empty) {
          const d = snap.docs[0];
          user = { id: d.id, displayName: d.data().displayName || code, code, role: "teacher" };
        }
      }

      if (!user) {
        toast({ title: th ? `ไม่พบผู้ใช้รหัส ${code}` : `User ${code} not found`, variant: "destructive" });
        setSearching(false);
        return;
      }

      setFoundUser(user);

      // Count records in each collection within date range
      const [ccSnap, llSnap, lrSnap, lnSnap] = await Promise.all([
        user.role === "student"
          ? getDocs(query(collection(db, "class_completions"), where("studentId", "==", user.id), where("date", ">=", startDate), where("date", "<=", endDate)))
          : getDocs(query(collection(db, "class_completions"), where("teacherId", "==", user.id), where("date", ">=", startDate), where("date", "<=", endDate))),
        getDocs(query(collection(db, "login_logs"), where("userId", "==", user.id), where("date", ">=", startDate), where("date", "<=", endDate))),
        getDocs(query(collection(db, "leave_requests"), where("requesterId", "==", user.id), where("date", ">=", startDate), where("date", "<=", endDate))),
        getDocs(query(collection(db, "leave_notifications"), where("recipientId", "==", user.id), where("leaveDate", ">=", startDate), where("leaveDate", "<=", endDate))),
      ]);

      setPreview({
        classCompletions: ccSnap.size,
        loginLogs: llSnap.size,
        leaveRequests: lrSnap.size,
        leaveNotifications: lnSnap.size,
      });
    } catch (error) {
      console.error("Error searching:", error);
      toast({ title: th ? "เกิดข้อผิดพลาด" : "Error occurred", variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  const handleDelete = async () => {
    if (!foundUser || !preview) return;
    setDeleting(true);
    setConfirmOpen(false);

    try {
      const deleteIds = async (col: string, field: string, value: string, dateField: string) => {
        const snap = await getDocs(
          query(collection(db, col), where(field, "==", value), where(dateField, ">=", startDate), where(dateField, "<=", endDate))
        );
        await Promise.all(snap.docs.map(d => deleteDoc(doc(db, col, d.id))));
        return snap.size;
      };

      if (foundUser.role === "student") {
        // Delete class_completions and sync completedClasses
        const ccSnap = await getDocs(
          query(collection(db, "class_completions"), where("studentId", "==", foundUser.id), where("date", ">=", startDate), where("date", "<=", endDate))
        );
        await Promise.all(ccSnap.docs.map(d => deleteDoc(doc(db, "class_completions", d.id))));

        // Recount remaining completions from Firestore and sync
        const remainingSnap = await getDocs(
          query(collection(db, "class_completions"), where("studentId", "==", foundUser.id))
        );
        await updateDoc(doc(db, "students", foundUser.id), { completedClasses: remainingSnap.size });
      } else {
        await deleteIds("class_completions", "teacherId", foundUser.id, "date");
      }

      await Promise.all([
        deleteIds("login_logs", "userId", foundUser.id, "date"),
        deleteIds("leave_requests", "requesterId", foundUser.id, "date"),
        deleteIds("leave_notifications", "recipientId", foundUser.id, "leaveDate"),
      ]);

      const total = preview.classCompletions + preview.loginLogs + preview.leaveRequests + preview.leaveNotifications;
      toast({ title: th ? `ลบข้อมูลสำเร็จ ${total} รายการ` : `Deleted ${total} records successfully` });

      setPreview(null);
      setFoundUser(null);
      setUserCode("");
      setStartDate("");
      setEndDate("");
    } catch (error) {
      console.error("Error deleting:", error);
      toast({ title: th ? "เกิดข้อผิดพลาดระหว่างลบ" : "Error during deletion", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const totalRecords = preview
    ? preview.classCompletions + preview.loginLogs + preview.leaveRequests + preview.leaveNotifications
    : 0;

  const handleUnlock = () => {
    if (passwordInput === ACCESS_PASSWORD) {
      setIsUnlocked(true);
      setPasswordError(false);
      setPasswordInput("");
    } else {
      setPasswordError(true);
    }
  };

  if (!isUnlocked) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
              <Lock className="h-6 w-6 text-destructive" />
            </div>
            <CardTitle>{language === "th" ? "ลบข้อมูลผู้ใช้" : "Delete User Data"}</CardTitle>
            <CardDescription>
              {language === "th" ? "กรุณาใส่รหัสผ่านเพื่อเข้าใช้งาน" : "Enter password to access this function"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>{language === "th" ? "รหัสผ่าน" : "Password"}</Label>
              <Input
                type="password"
                value={passwordInput}
                onChange={e => { setPasswordInput(e.target.value); setPasswordError(false); }}
                onKeyDown={e => e.key === "Enter" && handleUnlock()}
                className={passwordError ? "border-destructive" : ""}
                placeholder="••••••••"
                autoFocus
              />
              {passwordError && (
                <p className="text-sm text-destructive">
                  {language === "th" ? "รหัสผ่านไม่ถูกต้อง" : "Incorrect password"}
                </p>
              )}
            </div>
            <Button className="w-full" onClick={handleUnlock}>
              {language === "th" ? "เข้าสู่ระบบ" : "Unlock"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4 max-w-2xl mx-auto">
      <div className="flex items-center gap-2">
        <Trash2 className="h-6 w-6 text-destructive" />
        <h1 className="text-2xl font-bold">{th ? "ลบข้อมูลผู้ใช้" : "Delete User Data"}</h1>
      </div>

      <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
        <CardContent className="pt-4 flex gap-2">
          <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-800 dark:text-amber-200">
            {th
              ? "การลบข้อมูลไม่สามารถกู้คืนได้ กรุณาตรวจสอบให้ถูกต้องก่อนยืนยัน"
              : "Deleted data cannot be recovered. Please verify carefully before confirming."}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{th ? "ค้นหาผู้ใช้" : "Search User"}</CardTitle>
          <CardDescription>
            {th ? "กรอก User ID เช่น S260001 หรือ T260001" : "Enter User ID e.g. S260001 or T260001"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{th ? "User ID (รหัสนักเรียน / รหัสครู)" : "User ID (Student / Teacher code)"}</Label>
            <Input
              placeholder="S260001 / T260001"
              value={userCode}
              onChange={e => setUserCode(e.target.value.toUpperCase())}
              className="font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{th ? "วันที่เริ่มต้น" : "Start date"}</Label>
              <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{th ? "วันที่สิ้นสุด" : "End date"}</Label>
              <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>

          <Button onClick={handleSearch} disabled={searching} className="w-full gap-2">
            <Search className="h-4 w-4" />
            {searching ? (th ? "กำลังค้นหา..." : "Searching...") : (th ? "ค้นหาและแสดงตัวอย่าง" : "Search & Preview")}
          </Button>
        </CardContent>
      </Card>

      {foundUser && preview && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4" />
              {th ? "ผลการค้นหา" : "Search Result"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted">
              <div>
                <p className="font-semibold">{foundUser.displayName}</p>
                <p className="text-sm text-muted-foreground font-mono">{foundUser.code}</p>
              </div>
              <Badge variant={foundUser.role === "student" ? "default" : "secondary"} className="ml-auto">
                {foundUser.role === "student" ? (th ? "นักเรียน" : "Student") : (th ? "ครู" : "Teacher")}
              </Badge>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">
                {th ? `ช่วงวันที่: ${startDate} ถึง ${endDate}` : `Date range: ${startDate} to ${endDate}`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: th ? "คาบเรียน" : "Class completions", count: preview.classCompletions },
                  { label: th ? "ประวัติเข้าสู่ระบบ" : "Login logs", count: preview.loginLogs },
                  { label: th ? "ใบลา" : "Leave requests", count: preview.leaveRequests },
                  { label: th ? "การแจ้งเตือน" : "Notifications", count: preview.leaveNotifications },
                ].map(item => (
                  <div key={item.label} className="flex items-center justify-between p-2 rounded border">
                    <span className="text-sm">{item.label}</span>
                    <Badge variant={item.count > 0 ? "destructive" : "outline"}>{item.count}</Badge>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                <span className="font-semibold text-destructive">{th ? "รวมทั้งหมด" : "Total records"}</span>
                <Badge variant="destructive" className="text-base px-3">{totalRecords}</Badge>
              </div>
            </div>

            {totalRecords === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-2">
                {th ? "ไม่มีข้อมูลในช่วงวันที่นี้" : "No records found in this date range"}
              </p>
            ) : (
              <Button
                variant="destructive"
                className="w-full gap-2"
                onClick={() => setConfirmOpen(true)}
                disabled={deleting}
              >
                <Trash2 className="h-4 w-4" />
                {deleting
                  ? (th ? "กำลังลบ..." : "Deleting...")
                  : (th ? `ลบข้อมูลทั้งหมด ${totalRecords} รายการ` : `Delete all ${totalRecords} records`)}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              {th ? "ยืนยันการลบข้อมูล" : "Confirm Delete"}
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                {th
                  ? `จะลบข้อมูลของ "${foundUser?.displayName}" (${foundUser?.code}) จำนวน ${totalRecords} รายการ ในช่วง ${startDate} ถึง ${endDate}`
                  : `Will delete ${totalRecords} records for "${foundUser?.displayName}" (${foundUser?.code}) from ${startDate} to ${endDate}`}
              </span>
              <span className="block font-semibold text-destructive">
                {th ? "ข้อมูลที่ลบไปแล้วไม่สามารถกู้คืนได้" : "Deleted data cannot be recovered."}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{th ? "ยกเลิก" : "Cancel"}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {th ? "ยืนยันลบ" : "Confirm Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

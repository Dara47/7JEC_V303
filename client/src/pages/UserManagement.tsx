import { useState, useEffect, useMemo } from "react";
import { Plus, Edit, Trash2, GraduationCap, Users, BookOpen, Search, X } from "lucide-react";
import { doc, setDoc, updateDoc, deleteField, FieldValue, collection, query, orderBy, limit, startAfter, getDocs, type QueryDocumentSnapshot, type DocumentData } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { generateStudentCode, generateTeacherCode, getAllTeachers, removeUndefined, deleteStudentWithCascade, deleteTeacherWithCascade } from "@/lib/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Student, Teacher } from "@shared/schema";

function getInitials(name: string | undefined | null): string {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .filter(word => word.length > 0)
    .map(word => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';
}

export default function UserManagement() {
  const { t, language } = useLanguage();
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [studentDialogOpen, setStudentDialogOpen] = useState(false);
  const [teacherDialogOpen, setTeacherDialogOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [formData, setFormData] = useState({
    displayName: "",
    nickname: "",
    age: "",
    location: "",
    teacherId: "none",
    googleMeetLink: "",
  });
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [lastStudentDoc, setLastStudentDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreStudents, setHasMoreStudents] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const { toast } = useToast();

  const PAGE_SIZE = 50;

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const query = searchQuery.toLowerCase().trim();
    return students.filter(s => 
      s.displayName?.toLowerCase().includes(query) ||
      s.studentCode?.toLowerCase().includes(query) ||
      s.nickname?.toLowerCase().includes(query)
    );
  }, [students, searchQuery]);

  const filteredTeachers = useMemo(() => {
    if (!searchQuery.trim()) return teachers;
    const query = searchQuery.toLowerCase().trim();
    return teachers.filter(t => 
      t.displayName?.toLowerCase().includes(query) ||
      t.teacherCode?.toLowerCase().includes(query) ||
      t.nickname?.toLowerCase().includes(query) ||
      t.location?.toLowerCase().includes(query)
    );
  }, [teachers, searchQuery]);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [studentsSnap, teachersData] = await Promise.all([
        getDocs(query(collection(db, "students"), orderBy("displayName"), limit(PAGE_SIZE))),
        getAllTeachers(),
      ]);
      const studentsData = studentsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Student));
      setStudents(studentsData);
      setLastStudentDoc(studentsSnap.docs[studentsSnap.docs.length - 1] ?? null);
      setHasMoreStudents(studentsSnap.docs.length === PAGE_SIZE);
      setTeachers(teachersData);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function loadMoreStudents() {
    if (!lastStudentDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const snap = await getDocs(
        query(collection(db, "students"), orderBy("displayName"), startAfter(lastStudentDoc), limit(PAGE_SIZE))
      );
      const more = snap.docs.map(d => ({ id: d.id, ...d.data() } as Student));
      setStudents(prev => [...prev, ...more]);
      setLastStudentDoc(snap.docs[snap.docs.length - 1] ?? null);
      setHasMoreStudents(snap.docs.length === PAGE_SIZE);
    } catch (error) {
      console.error("Error loading more students:", error);
    } finally {
      setLoadingMore(false);
    }
  }

  async function loadAllStudents() {
    if (!hasMoreStudents || loadingAll || loadingMore) return;
    setLoadingAll(true);
    try {
      let cursor = lastStudentDoc;
      let allMore: Student[] = [];
      while (cursor) {
        const snap = await getDocs(
          query(collection(db, "students"), orderBy("displayName"), startAfter(cursor), limit(PAGE_SIZE))
        );
        const more = snap.docs.map(d => ({ id: d.id, ...d.data() } as Student));
        allMore = [...allMore, ...more];
        cursor = snap.docs.length === PAGE_SIZE ? snap.docs[snap.docs.length - 1] : null;
        if (snap.docs.length < PAGE_SIZE) break;
      }
      setStudents(prev => [...prev, ...allMore]);
      setLastStudentDoc(null);
      setHasMoreStudents(false);
    } catch (error) {
      console.error("Error loading all students:", error);
    } finally {
      setLoadingAll(false);
    }
  }

  useEffect(() => {
    if (searchQuery.trim() && hasMoreStudents) {
      loadAllStudents();
    }
  }, [searchQuery]);

  const resetForm = () => {
    setFormData({ displayName: "", nickname: "", age: "", location: "", teacherId: "none", googleMeetLink: "" });
    setEditingStudent(null);
    setEditingTeacher(null);
  };

  const handleAddStudent = async () => {
    if (!formData.displayName) {
      toast({ title: t.pleaseEnterName, variant: "destructive" });
      return;
    }

    try {
      setSaving(true);
      const studentCode = await generateStudentCode();
      const id = `student_${Date.now()}`;
      
      const studentData = removeUndefined({
        studentCode,
        displayName: formData.displayName,
        nickname: formData.nickname || undefined,
        age: formData.age ? parseInt(formData.age) : undefined,
        teacherId: formData.teacherId && formData.teacherId !== "none" ? formData.teacherId : undefined,
        googleMeetLink: formData.googleMeetLink || undefined,
        totalClasses: 20,
        completedClasses: 0,
        status: "active",
      });
      
      await setDoc(doc(db, "students", id), studentData);
      toast({ title: t.addedSuccessfully });
      setStudents(prev => [{ id, ...studentData } as Student, ...prev]);
      setStudentDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error("Error adding student:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStudent = async () => {
    if (!editingStudent) return;

    try {
      setSaving(true);
      
      const updateData: { [key: string]: string | number | FieldValue } = {
        displayName: formData.displayName,
        nickname: formData.nickname || deleteField(),
        age: formData.age ? parseInt(formData.age) : deleteField(),
        teacherId: formData.teacherId && formData.teacherId !== "none" ? formData.teacherId : deleteField(),
        googleMeetLink: formData.googleMeetLink || deleteField(),
      };
      
      await updateDoc(doc(db, "students", editingStudent.id), updateData);
      toast({ title: t.updatedSuccessfully });
      setStudents(prev => prev.map(s => s.id !== editingStudent.id ? s : {
        ...s,
        displayName: formData.displayName,
        nickname: formData.nickname || undefined,
        age: formData.age ? parseInt(formData.age) : undefined,
        teacherId: formData.teacherId !== "none" ? formData.teacherId : undefined,
        googleMeetLink: formData.googleMeetLink || undefined,
      }));
      setStudentDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error("Error updating student:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    try {
      await deleteStudentWithCascade(id);
      toast({ title: t.deletedSuccessfully });
      setStudents(prev => prev.filter(s => s.id !== id));
    } catch (error) {
      console.error("Error deleting student:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  };

  const handleAddTeacher = async () => {
    if (!formData.displayName) {
      toast({ title: t.pleaseEnterName, variant: "destructive" });
      return;
    }

    try {
      setSaving(true);
      const teacherCode = await generateTeacherCode();
      const id = `teacher_${Date.now()}`;
      
      const teacherData = removeUndefined({
        teacherCode,
        displayName: formData.displayName,
        nickname: formData.nickname || undefined,
        age: formData.age ? parseInt(formData.age) : undefined,
        location: formData.location || undefined,
        googleMeetLink: formData.googleMeetLink || undefined,
        status: "active",
      });
      
      await setDoc(doc(db, "teachers", id), teacherData);
      toast({ title: t.addedSuccessfully });
      setTeachers(prev => [{ id, ...teacherData } as Teacher, ...prev]);
      setTeacherDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error("Error adding teacher:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTeacher = async () => {
    if (!editingTeacher) return;

    try {
      setSaving(true);
      
      const updateData: { [key: string]: string | number | FieldValue } = {
        displayName: formData.displayName,
        nickname: formData.nickname || deleteField(),
        age: formData.age ? parseInt(formData.age) : deleteField(),
        location: formData.location || deleteField(),
        googleMeetLink: formData.googleMeetLink || deleteField(),
      };
      
      await updateDoc(doc(db, "teachers", editingTeacher.id), updateData);
      toast({ title: t.updatedSuccessfully });
      setTeachers(prev => prev.map(t => t.id !== editingTeacher.id ? t : {
        ...t,
        displayName: formData.displayName,
        nickname: formData.nickname || undefined,
        age: formData.age ? parseInt(formData.age) : undefined,
        location: formData.location || undefined,
        googleMeetLink: formData.googleMeetLink || undefined,
      }));
      setTeacherDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error("Error updating teacher:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeacher = async (id: string) => {
    try {
      await deleteTeacherWithCascade(id);
      toast({ title: t.deletedSuccessfully });
      setTeachers(prev => prev.filter(t => t.id !== id));
    } catch (error) {
      console.error("Error deleting teacher:", error);
      toast({ title: t.error, variant: "destructive" });
    }
  };

  const openEditStudent = (student: Student) => {
    setEditingStudent(student);
    setFormData({
      displayName: student.displayName || "",
      nickname: student.nickname || "",
      age: student.age?.toString() || "",
      location: "",
      teacherId: student.teacherId || "none",
      googleMeetLink: student.googleMeetLink || "",
    });
    setStudentDialogOpen(true);
  };

  const openEditTeacher = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setFormData({
      displayName: teacher.displayName || "",
      nickname: teacher.nickname || "",
      age: teacher.age?.toString() || "",
      location: teacher.location || "",
      teacherId: "none",
      googleMeetLink: teacher.googleMeetLink || "",
    });
    setTeacherDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <h1 className="text-2xl font-bold">{t.userManagement}</h1>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder={language === "th" ? "ค้นหาชื่อ, รหัส, ชื่อเล่น..." : "Search by name, code, or nickname..."}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 pr-9"
          data-testid="input-search-users"
        />
        {searchQuery && (
          <Button 
            variant="ghost" 
            size="icon" 
            className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
            onClick={() => setSearchQuery("")}
            data-testid="button-clear-search"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <Tabs defaultValue="students" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="students" className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4" />
            {t.students} ({filteredStudents.length}{searchQuery ? `/${students.length}` : (hasMoreStudents ? `/${students.length}+` : `/${students.length}`)})
          </TabsTrigger>
          <TabsTrigger value="teachers" className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            {t.teachers} ({filteredTeachers.length}{searchQuery ? `/${teachers.length}` : ""})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="space-y-4">
          <Dialog open={studentDialogOpen} onOpenChange={(open) => { setStudentDialogOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button className="w-full" data-testid="button-add-student">
                <Plus className="h-4 w-4 mr-2" />
                {t.addStudent}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingStudent ? t.editStudent : t.addStudent}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>{t.fullName} *</Label>
                  <Input
                    value={formData.displayName}
                    onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                    data-testid="input-student-name"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t.nickname}</Label>
                    <Input
                      value={formData.nickname}
                      onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                      data-testid="input-student-nickname"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.age}</Label>
                    <Input
                      type="number"
                      value={formData.age}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      data-testid="input-student-age"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t.selectTeacher}</Label>
                  <Select value={formData.teacherId} onValueChange={(v) => setFormData({ ...formData, teacherId: v })}>
                    <SelectTrigger data-testid="select-teacher">
                      <SelectValue placeholder={t.selectTeacher} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t.notSpecified}</SelectItem>
                      {teachers.map(teacher => (
                        <SelectItem key={teacher.id} value={teacher.id}>{teacher.displayName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t.googleMeetLink}</Label>
                  <Input
                    value={formData.googleMeetLink}
                    onChange={(e) => setFormData({ ...formData, googleMeetLink: e.target.value })}
                    placeholder={t.meetLinkPlaceholder}
                    data-testid="input-student-meet"
                  />
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{t.cancel}</Button>
                </DialogClose>
                <Button 
                  onClick={editingStudent ? handleUpdateStudent : handleAddStudent}
                  disabled={saving}
                  data-testid="button-save-student"
                >
                  {saving ? (t.saving || "Saving...") : (editingStudent ? t.save : t.add)}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {filteredStudents.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                {searchQuery ? (language === "th" ? "ไม่พบผลลัพธ์" : "No results found") : t.noStudents}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {filteredStudents.map((student) => (
                <Card key={student.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <Avatar className="h-12 w-12 shrink-0">
                        <AvatarImage src={student.photoURL} />
                        <AvatarFallback>{getInitials(student.displayName)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium">{student.displayName}</p>
                          <Badge variant="outline">{student.studentCode}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {student.nickname && `(${student.nickname})`} 
                          {student.age && ` ${t.age} ${student.age}`}
                        </p>
                        {student.teacherId && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {t.teacher}: {teachers.find(t => t.id === student.teacherId)?.displayName || t.notSpecified}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                          <BookOpen className="h-3 w-3" />
                          <span data-testid={`text-progress-${student.id}`}>
                            {t.session} {student.completedClasses}/{student.totalClasses} ({t.remaining} {student.totalClasses - student.completedClasses})
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="icon" variant="ghost" onClick={() => openEditStudent(student)} data-testid={`button-edit-student-${student.id}`}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" data-testid={`button-delete-student-${student.id}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
                              <AlertDialogDescription>{t.deleteConfirmStudent}</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteStudent(student.id)}>{t.delete}</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {loadingAll && (
            <div className="text-center text-sm text-muted-foreground py-2">
              {language === "th" ? "กำลังโหลดข้อมูลทั้งหมดเพื่อค้นหา..." : "Loading all data for search..."}
            </div>
          )}
          {hasMoreStudents && !searchQuery && !loadingAll && (
            <Button
              variant="outline"
              className="w-full"
              onClick={loadMoreStudents}
              disabled={loadingMore}
            >
              {loadingMore
                ? (language === "th" ? "กำลังโหลด..." : "Loading...")
                : (language === "th" ? `โหลดเพิ่ม (${students.length} / โหลดแล้ว)` : `Load more (${students.length} loaded)`)}
            </Button>
          )}
        </TabsContent>

        <TabsContent value="teachers" className="space-y-4">
          <Dialog open={teacherDialogOpen} onOpenChange={(open) => { setTeacherDialogOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button className="w-full" data-testid="button-add-teacher">
                <Plus className="h-4 w-4 mr-2" />
                {t.addTeacher}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingTeacher ? t.editTeacher : t.addTeacher}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>{t.fullName} *</Label>
                  <Input
                    value={formData.displayName}
                    onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                    data-testid="input-teacher-name"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t.nickname}</Label>
                    <Input
                      value={formData.nickname}
                      onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                      data-testid="input-teacher-nickname"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.age}</Label>
                    <Input
                      type="number"
                      value={formData.age}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      data-testid="input-teacher-age"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t.location}</Label>
                  <Input
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    data-testid="input-teacher-location"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t.googleMeetLink}</Label>
                  <Input
                    value={formData.googleMeetLink}
                    onChange={(e) => setFormData({ ...formData, googleMeetLink: e.target.value })}
                    placeholder={t.meetLinkPlaceholder}
                    data-testid="input-teacher-meet"
                  />
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{t.cancel}</Button>
                </DialogClose>
                <Button 
                  onClick={editingTeacher ? handleUpdateTeacher : handleAddTeacher}
                  disabled={saving}
                  data-testid="button-save-teacher"
                >
                  {saving ? (t.saving || "Saving...") : (editingTeacher ? t.save : t.add)}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {filteredTeachers.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                {searchQuery ? (language === "th" ? "ไม่พบผลลัพธ์" : "No results found") : t.noTeachers}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {filteredTeachers.map((teacher) => (
                <Card key={teacher.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <Avatar className="h-12 w-12 shrink-0">
                        <AvatarImage src={teacher.photoURL} />
                        <AvatarFallback>{getInitials(teacher.displayName)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium">{teacher.displayName}</p>
                          <Badge variant="outline">{teacher.teacherCode}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {teacher.nickname && `(${teacher.nickname})`}
                          {teacher.location && ` - ${teacher.location}`}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="icon" variant="ghost" onClick={() => openEditTeacher(teacher)} data-testid={`button-edit-teacher-${teacher.id}`}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" data-testid={`button-delete-teacher-${teacher.id}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
                              <AlertDialogDescription>{t.deleteConfirmTeacher}</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteTeacher(teacher.id)}>{t.delete}</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

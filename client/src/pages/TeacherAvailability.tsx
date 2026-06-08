import { useState, useEffect, useMemo } from "react";
import { Clock, Plus, Edit2, Trash2, Calendar, User, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  getAllTeachersWithAvailability,
  addTeacherAvailableSlot,
  updateTeacherAvailableSlot,
  deleteTeacherAvailableSlot,
} from "@/lib/firestore";
import type { Teacher, AvailableSlot, InsertAvailableSlot, AvailableSlotType } from "@shared/schema";

interface TeacherWithSlots {
  teacher: Teacher;
  availableSlots: AvailableSlot[];
}

// Week starts Sunday (0) and ends Saturday (6)
const DAYS_OF_WEEK = [
  { value: "sunday", labelTh: "อาทิตย์", labelEn: "Sunday" },
  { value: "monday", labelTh: "จันทร์", labelEn: "Monday" },
  { value: "tuesday", labelTh: "อังคาร", labelEn: "Tuesday" },
  { value: "wednesday", labelTh: "พุธ", labelEn: "Wednesday" },
  { value: "thursday", labelTh: "พฤหัสบดี", labelEn: "Thursday" },
  { value: "friday", labelTh: "ศุกร์", labelEn: "Friday" },
  { value: "saturday", labelTh: "เสาร์", labelEn: "Saturday" },
];

export default function TeacherAvailability() {
  const { t, language } = useLanguage();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [teachersWithSlots, setTeachersWithSlots] = useState<TeacherWithSlots[]>([]);
  const [expandedTeachers, setExpandedTeachers] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [saving, setSaving] = useState(false);

  const [slotForm, setSlotForm] = useState<{
    type: AvailableSlotType;
    day: string;
    specificDate: string;
    startTime: string;
    endTime: string;
    note: string;
  }>({
    type: "weekly",
    day: "sunday",
    specificDate: "",
    startTime: "09:00",
    endTime: "10:00",
    note: "",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await getAllTeachersWithAvailability();
      setTeachersWithSlots(data);
    } catch (error) {
      console.error("Error loading data:", error);
      toast({
        title: t.error,
        description: String(error),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredTeachers = useMemo(() => {
    if (!searchQuery.trim()) return teachersWithSlots;
    const query = searchQuery.toLowerCase();
    return teachersWithSlots.filter(
      ({ teacher }) =>
        teacher.displayName.toLowerCase().includes(query) ||
        teacher.teacherCode.toLowerCase().includes(query) ||
        (teacher.nickname && teacher.nickname.toLowerCase().includes(query))
    );
  }, [teachersWithSlots, searchQuery]);

  const toggleExpand = (teacherId: string) => {
    setExpandedTeachers((prev) => {
      const next = new Set(prev);
      if (next.has(teacherId)) {
        next.delete(teacherId);
      } else {
        next.add(teacherId);
      }
      return next;
    });
  };

  const getDayLabel = (dayValue: string) => {
    const day = DAYS_OF_WEEK.find((d) => d.value === dayValue);
    return day ? (language === "th" ? day.labelTh : day.labelEn) : dayValue;
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const openAddDialog = (teacherId: string) => {
    setSelectedTeacherId(teacherId);
    setSlotForm({
      type: "weekly",
      day: "monday",
      specificDate: "",
      startTime: "09:00",
      endTime: "10:00",
      note: "",
    });
    setShowAddDialog(true);
  };

  const openEditDialog = (teacherId: string, slot: AvailableSlot) => {
    setSelectedTeacherId(teacherId);
    setSelectedSlot(slot);
    setSlotForm({
      type: slot.type,
      day: slot.day || "monday",
      specificDate: slot.specificDate || "",
      startTime: slot.startTime,
      endTime: slot.endTime,
      note: slot.note || "",
    });
    setShowEditDialog(true);
  };

  const openDeleteDialog = (teacherId: string, slot: AvailableSlot) => {
    setSelectedTeacherId(teacherId);
    setSelectedSlot(slot);
    setShowDeleteDialog(true);
  };

  const handleAddSlot = async () => {
    if (!selectedTeacherId) return;

    const newSlot: InsertAvailableSlot = {
      type: slotForm.type,
      day: slotForm.type === "weekly" ? slotForm.day : undefined,
      specificDate: slotForm.type === "specific_date" ? slotForm.specificDate : undefined,
      startTime: slotForm.startTime,
      endTime: slotForm.endTime,
      note: slotForm.note || undefined,
    };

    try {
      setSaving(true);
      await addTeacherAvailableSlot(selectedTeacherId, newSlot);
      toast({ title: t.success, description: t.slotAddedSuccessfully });
      setShowAddDialog(false);
      loadData();
    } catch (error) {
      console.error("Error adding slot:", error);
      toast({
        title: t.error,
        description: String(error),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSlot = async () => {
    if (!selectedTeacherId || !selectedSlot) return;

    const updates: Partial<InsertAvailableSlot> = {
      type: slotForm.type,
      day: slotForm.type === "weekly" ? slotForm.day : undefined,
      specificDate: slotForm.type === "specific_date" ? slotForm.specificDate : undefined,
      startTime: slotForm.startTime,
      endTime: slotForm.endTime,
      note: slotForm.note || undefined,
    };

    try {
      setSaving(true);
      await updateTeacherAvailableSlot(selectedTeacherId, selectedSlot.id, updates);
      toast({ title: t.success, description: t.slotUpdatedSuccessfully });
      setShowEditDialog(false);
      loadData();
    } catch (error) {
      console.error("Error updating slot:", error);
      toast({
        title: t.error,
        description: String(error),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async () => {
    if (!selectedTeacherId || !selectedSlot) return;

    try {
      setSaving(true);
      await deleteTeacherAvailableSlot(selectedTeacherId, selectedSlot.id);
      toast({ title: t.success, description: t.slotDeletedSuccessfully });
      setShowDeleteDialog(false);
      loadData();
    } catch (error) {
      console.error("Error deleting slot:", error);
      toast({
        title: t.error,
        description: String(error),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Clock className="h-5 w-5" />
          {t.teacherAvailability}
        </h1>
      </div>

      <p className="text-sm text-muted-foreground">{t.teacherAvailabilityDesc}</p>

      <div className="relative">
        <Input
          placeholder={t.search}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-4"
          data-testid="input-search-teachers"
        />
      </div>

      <div className="space-y-3">
        {filteredTeachers.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              {t.noTeachers}
            </CardContent>
          </Card>
        ) : (
          filteredTeachers.map(({ teacher, availableSlots }) => {
            const isExpanded = expandedTeachers.has(teacher.id);
            return (
              <Card key={teacher.id}>
                <CardHeader className="py-3 px-4">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => toggleExpand(teacher.id)}
                      className="flex items-center gap-2 text-left flex-1"
                      data-testid={`btn-expand-${teacher.teacherCode}`}
                    >
                      <User className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="font-medium">{teacher.displayName}</p>
                        <p className="text-xs text-muted-foreground">
                          {teacher.teacherCode}
                          {teacher.nickname && ` (${teacher.nickname})`}
                        </p>
                      </div>
                      <Badge variant="secondary" className="ml-2">
                        {availableSlots.length} {language === "th" ? "ช่วง" : "slots"}
                      </Badge>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 ml-auto" />
                      ) : (
                        <ChevronDown className="h-4 w-4 ml-auto" />
                      )}
                    </button>
                    <Button
                      size="sm"
                      onClick={() => openAddDialog(teacher.id)}
                      data-testid={`btn-add-slot-${teacher.teacherCode}`}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      {t.add}
                    </Button>
                  </div>
                </CardHeader>

                {isExpanded && (
                  <CardContent className="pt-0 px-4 pb-4">
                    {availableSlots.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        {t.noAvailableSlots}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {availableSlots
                          .sort((a, b) => {
                            if (a.type === "weekly" && b.type !== "weekly") return -1;
                            if (a.type !== "weekly" && b.type === "weekly") return 1;
                            if (a.type === "weekly" && b.type === "weekly") {
                              const dayOrder = DAYS_OF_WEEK.map((d) => d.value);
                              return (
                                dayOrder.indexOf(a.day || "") - dayOrder.indexOf(b.day || "")
                              );
                            }
                            return (a.specificDate || "").localeCompare(b.specificDate || "");
                          })
                          .map((slot) => (
                            <div
                              key={slot.id}
                              className="flex items-center justify-between gap-2 p-3 rounded-lg bg-muted/50"
                            >
                              <div className="flex items-center gap-3 flex-1">
                                <div className="flex items-center gap-2">
                                  {slot.type === "weekly" ? (
                                    <Badge variant="outline">
                                      {getDayLabel(slot.day || "")}
                                    </Badge>
                                  ) : (
                                    <Badge variant="secondary">
                                      <Calendar className="h-3 w-3 mr-1" />
                                      {formatDate(slot.specificDate || "")}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-sm">
                                  <span className="font-medium">
                                    {slot.startTime} - {slot.endTime}
                                  </span>
                                  {slot.note && (
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                      {slot.note}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openEditDialog(teacher.id, slot)}
                                  data-testid={`btn-edit-slot-${slot.id}`}
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openDeleteDialog(teacher.id, slot)}
                                  data-testid={`btn-delete-slot-${slot.id}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })
        )}
      </div>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.addAvailableSlot}</DialogTitle>
            <DialogDescription>{t.teacherAvailabilityDesc}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t.slotType}</Label>
              <Select
                value={slotForm.type}
                onValueChange={(value: AvailableSlotType) =>
                  setSlotForm({ ...slotForm, type: value })
                }
              >
                <SelectTrigger data-testid="select-slot-type">
                  <SelectValue placeholder={t.selectSlotType} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">{t.weeklySlot}</SelectItem>
                  <SelectItem value="specific_date">{t.specificDateSlot}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {slotForm.type === "weekly" ? (
              <div className="space-y-2">
                <Label>{t.scheduleDay}</Label>
                <Select
                  value={slotForm.day}
                  onValueChange={(value) => setSlotForm({ ...slotForm, day: value })}
                >
                  <SelectTrigger data-testid="select-day">
                    <SelectValue placeholder={t.selectDay} />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS_OF_WEEK.map((day) => (
                      <SelectItem key={day.value} value={day.value}>
                        {language === "th" ? day.labelTh : day.labelEn}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>{t.specificDate}</Label>
                <Input
                  type="date"
                  value={slotForm.specificDate}
                  onChange={(e) => setSlotForm({ ...slotForm, specificDate: e.target.value })}
                  data-testid="input-specific-date"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t.availableFrom}</Label>
                <Input
                  type="time"
                  value={slotForm.startTime}
                  onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                  data-testid="input-start-time"
                />
              </div>
              <div className="space-y-2">
                <Label>{t.availableTo}</Label>
                <Input
                  type="time"
                  value={slotForm.endTime}
                  onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                  data-testid="input-end-time"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t.slotNote}</Label>
              <Textarea
                placeholder={t.slotNotePlaceholder}
                value={slotForm.note}
                onChange={(e) => setSlotForm({ ...slotForm, note: e.target.value })}
                rows={2}
                data-testid="input-slot-note"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              {t.cancel}
            </Button>
            <Button onClick={handleAddSlot} disabled={saving} data-testid="btn-save-slot">
              {saving ? t.saving : t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.editAvailableSlot}</DialogTitle>
            <DialogDescription>{t.teacherAvailabilityDesc}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t.slotType}</Label>
              <Select
                value={slotForm.type}
                onValueChange={(value: AvailableSlotType) =>
                  setSlotForm({ ...slotForm, type: value })
                }
              >
                <SelectTrigger data-testid="select-edit-slot-type">
                  <SelectValue placeholder={t.selectSlotType} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">{t.weeklySlot}</SelectItem>
                  <SelectItem value="specific_date">{t.specificDateSlot}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {slotForm.type === "weekly" ? (
              <div className="space-y-2">
                <Label>{t.scheduleDay}</Label>
                <Select
                  value={slotForm.day}
                  onValueChange={(value) => setSlotForm({ ...slotForm, day: value })}
                >
                  <SelectTrigger data-testid="select-edit-day">
                    <SelectValue placeholder={t.selectDay} />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS_OF_WEEK.map((day) => (
                      <SelectItem key={day.value} value={day.value}>
                        {language === "th" ? day.labelTh : day.labelEn}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>{t.specificDate}</Label>
                <Input
                  type="date"
                  value={slotForm.specificDate}
                  onChange={(e) => setSlotForm({ ...slotForm, specificDate: e.target.value })}
                  data-testid="input-edit-specific-date"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t.availableFrom}</Label>
                <Input
                  type="time"
                  value={slotForm.startTime}
                  onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                  data-testid="input-edit-start-time"
                />
              </div>
              <div className="space-y-2">
                <Label>{t.availableTo}</Label>
                <Input
                  type="time"
                  value={slotForm.endTime}
                  onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                  data-testid="input-edit-end-time"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t.slotNote}</Label>
              <Textarea
                placeholder={t.slotNotePlaceholder}
                value={slotForm.note}
                onChange={(e) => setSlotForm({ ...slotForm, note: e.target.value })}
                rows={2}
                data-testid="input-edit-slot-note"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditDialog(false)}>
              {t.cancel}
            </Button>
            <Button onClick={handleUpdateSlot} disabled={saving} data-testid="btn-update-slot">
              {saving ? t.saving : t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteAvailableSlot}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteSlotConfirm}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSlot}
              disabled={saving}
              data-testid="btn-confirm-delete-slot"
            >
              {saving ? t.loading : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

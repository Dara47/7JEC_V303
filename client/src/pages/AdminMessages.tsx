import { useState, useEffect, useMemo } from "react";
import { Mail, MailOpen, Trash2, User, Clock, Filter, CheckCircle, Send, Search, GraduationCap, BookOpen, Reply } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getMessagesForAdmin, markMessageAsRead, deleteContactMessage, getAllStudents, getAllTeachers, sendAdminMessageToUser, getAllAdminSentMessages, deleteAdminSentMessage, type AdminOutboundMessage } from "@/lib/firestore";
import type { Message, Student, Teacher } from "@shared/schema";

export default function AdminMessages() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterRole, setFilterRole] = useState<string>("all");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string>("");
  const [deleting, setDeleting] = useState(false);

  // Main tab state (inbox vs sent)
  const [mainTab, setMainTab] = useState<"inbox" | "sent">("inbox");

  // Sent messages state
  const [sentMessages, setSentMessages] = useState<AdminOutboundMessage[]>([]);
  const [loadingSent, setLoadingSent] = useState(false);
  const [sentFilterRole, setSentFilterRole] = useState<string>("all");
  const [sentSearchQuery, setSentSearchQuery] = useState("");
  const [deleteSentDialogOpen, setDeleteSentDialogOpen] = useState(false);
  const [deletingSentId, setDeletingSentId] = useState<string>("");
  const [deletingSent, setDeletingSent] = useState(false);

  // Compose state
  const [composeDialogOpen, setComposeDialogOpen] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [composeTab, setComposeTab] = useState<"student" | "teacher">("student");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRecipient, setSelectedRecipient] = useState<{ id: string; name: string; code: string; role: "student" | "teacher" } | null>(null);
  const [composeForm, setComposeForm] = useState({ subject: "", message: "" });
  const [sending, setSending] = useState(false);

  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (isAdmin) {
      fetchMessages();
      fetchUsers();
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && mainTab === "sent") {
      fetchSentMessages();
    }
  }, [isAdmin, mainTab]);

  async function fetchMessages() {
    setLoading(true);
    try {
      const data = await getMessagesForAdmin();
      setMessages(data);
    } catch (error) {
      console.error("Error fetching messages:", error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchUsers() {
    setLoadingUsers(true);
    try {
      const [studentsData, teachersData] = await Promise.all([
        getAllStudents(),
        getAllTeachers()
      ]);
      setStudents(studentsData);
      setTeachers(teachersData);
    } catch (error) {
      console.error("Error fetching users:", error);
      toast({ title: t.error || "Error loading users", variant: "destructive" });
    } finally {
      setLoadingUsers(false);
    }
  }

  async function fetchSentMessages() {
    setLoadingSent(true);
    try {
      const data = await getAllAdminSentMessages();
      setSentMessages(data);
    } catch (error) {
      console.error("Error fetching sent messages:", error);
    } finally {
      setLoadingSent(false);
    }
  }

  const openDeleteSentDialog = (id: string) => {
    setDeletingSentId(id);
    setDeleteSentDialogOpen(true);
  };

  const handleDeleteSent = async () => {
    if (!deletingSentId) return;
    setDeletingSent(true);
    try {
      await deleteAdminSentMessage(deletingSentId);
      setSentMessages(sentMessages.filter(m => m.id !== deletingSentId));
      toast({ title: t.deletedSuccessfully || "Deleted successfully" });
      setDeleteSentDialogOpen(false);
    } catch (error) {
      console.error("Error deleting sent message:", error);
      toast({ title: t.error || "Error", variant: "destructive" });
    } finally {
      setDeletingSent(false);
    }
  };

  const filteredSentMessages = useMemo(() => {
    let result = sentMessages;
    if (sentFilterRole !== "all") {
      result = result.filter(m => m.recipientRole === sentFilterRole);
    }
    if (sentSearchQuery.trim()) {
      const q = sentSearchQuery.toLowerCase();
      result = result.filter(m => 
        m.recipientName?.toLowerCase().includes(q) ||
        m.recipientCode?.toLowerCase().includes(q) ||
        m.subject?.toLowerCase().includes(q) ||
        m.message?.toLowerCase().includes(q)
      );
    }
    return result;
  }, [sentMessages, sentFilterRole, sentSearchQuery]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await markMessageAsRead(id);
      setMessages(messages.map(m => m.id === id ? { ...m, isRead: true } : m));
      toast({ title: language === "th" ? "ทำเครื่องหมายว่าอ่านแล้ว" : "Marked as read" });
    } catch (error) {
      console.error("Error marking as read:", error);
      toast({ title: t.error || "Error", variant: "destructive" });
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const unreadMessages = messages.filter(m => !m.isRead);
      for (const msg of unreadMessages) {
        await markMessageAsRead(msg.id);
      }
      setMessages(messages.map(m => ({ ...m, isRead: true })));
      toast({ title: language === "th" ? "ทำเครื่องหมายทั้งหมดว่าอ่านแล้ว" : "All marked as read" });
    } catch (error) {
      console.error("Error marking all as read:", error);
      toast({ title: t.error || "Error", variant: "destructive" });
    }
  };

  const openDeleteDialog = (id: string) => {
    setDeletingId(id);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;

    setDeleting(true);
    try {
      await deleteContactMessage(deletingId);
      setMessages(messages.filter(m => m.id !== deletingId));
      toast({ title: t.deletedSuccessfully || "Deleted successfully" });
      setDeleteDialogOpen(false);
    } catch (error) {
      console.error("Error deleting message:", error);
      toast({ title: t.error || "Error", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString(language === "th" ? "th-TH-u-ca-gregory" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  // Compose functions
  const openComposeDialog = () => {
    setComposeDialogOpen(true);
    setSelectedRecipient(null);
    setComposeForm({ subject: "", message: "" });
    setSearchQuery("");
  };

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase();
    return students.filter(s => 
      s.displayName?.toLowerCase().includes(q) ||
      s.nickname?.toLowerCase().includes(q) ||
      s.studentCode?.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const filteredTeachers = useMemo(() => {
    if (!searchQuery.trim()) return teachers;
    const q = searchQuery.toLowerCase();
    return teachers.filter(t => 
      t.displayName?.toLowerCase().includes(q) ||
      t.nickname?.toLowerCase().includes(q) ||
      t.teacherCode?.toLowerCase().includes(q)
    );
  }, [teachers, searchQuery]);

  const selectRecipient = (user: Student | Teacher, role: "student" | "teacher") => {
    const code = role === "student" ? (user as Student).studentCode : (user as Teacher).teacherCode;
    // Use uid for recipientId (matches Firebase Auth UID used in ContactAdmin queries)
    // Fallback to id if uid not available for legacy data
    setSelectedRecipient({
      id: user.uid || user.id,
      name: user.displayName || user.nickname || "",
      code: code || "",
      role
    });
  };

  const handleSendMessage = async () => {
    if (!selectedRecipient || !composeForm.message.trim()) {
      toast({ title: t.pleaseFillAllFields || "Please fill all required fields", variant: "destructive" });
      return;
    }

    setSending(true);
    try {
      await sendAdminMessageToUser({
        recipientId: selectedRecipient.id,
        recipientName: selectedRecipient.name,
        recipientRole: selectedRecipient.role,
        recipientCode: selectedRecipient.code,
        subject: composeForm.subject.trim() || undefined,
        message: composeForm.message.trim(),
      });
      toast({ title: t.messageSent || "Message sent successfully" });
      setComposeDialogOpen(false);
      setSelectedRecipient(null);
      setComposeForm({ subject: "", message: "" });
    } catch (error) {
      console.error("Error sending message:", error);
      toast({ title: t.error || "Error", variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  // Reply directly to a message sender
  const handleReply = (msg: Message) => {
    if (loadingUsers) {
      toast({ title: language === "th" ? "กำลังโหลดข้อมูล..." : "Loading...", variant: "default" });
      return;
    }
    
    // Find the sender from preloaded students/teachers list
    let senderCode = "";
    let senderUid = "";
    let senderFound = false;
    
    if (msg.senderRole === "student") {
      const student = students.find(s => s.id === msg.senderId || s.uid === msg.senderId);
      if (student) {
        senderCode = student.studentCode || "";
        senderUid = student.uid;
        senderFound = true;
      }
    } else if (msg.senderRole === "teacher") {
      const teacher = teachers.find(t => t.id === msg.senderId || t.uid === msg.senderId);
      if (teacher) {
        senderCode = teacher.teacherCode || "";
        senderUid = teacher.uid;
        senderFound = true;
      }
    }
    
    // If sender not found in our lists, show error
    if (!senderFound) {
      toast({ 
        title: language === "th" ? "ไม่พบผู้ส่ง" : "Sender not found", 
        description: language === "th" ? "ใช้ปุ่มส่งข้อความเพื่อค้นหาผู้รับ" : "Use compose button to search for recipient",
        variant: "destructive" 
      });
      return;
    }
    
    // Use uid for recipientId (matches Firebase Auth UID used in ContactAdmin queries)
    // Fallback to senderId if uid not resolved for legacy data
    setSelectedRecipient({
      id: senderUid || msg.senderId,
      name: msg.senderName,
      code: senderCode,
      role: msg.senderRole as "student" | "teacher"
    });
    setComposeForm({ subject: "", message: "" });
    setComposeDialogOpen(true);
  };

  const filteredMessages = messages.filter(m => {
    if (filterRole === "all") return true;
    return m.senderRole === filterRole;
  });

  const unreadCount = messages.filter(m => !m.isRead).length;

  if (!isAdmin) {
    return (
      <div className="p-4">
        <p className="text-center text-muted-foreground">
          {language === "th" ? "เฉพาะผู้ดูแลระบบเท่านั้น" : "Admin access only"}
        </p>
      </div>
    );
  }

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
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold">{t.adminInbox || "Admin Inbox"}</h1>
          {unreadCount > 0 && (
            <Badge variant="destructive" data-testid="badge-unread-count">
              {unreadCount}
            </Badge>
          )}
        </div>
        <Button onClick={openComposeDialog} data-testid="button-compose-message">
          <Send className="h-4 w-4 mr-1" />
          {language === "th" ? "ส่งข้อความ" : "Compose"}
        </Button>
      </div>

      <Tabs value={mainTab} onValueChange={(v) => setMainTab(v as "inbox" | "sent")}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="inbox" className="flex items-center gap-1" data-testid="tab-inbox">
            <Mail className="h-4 w-4" />
            {language === "th" ? "กล่องข้อความ" : "Inbox"}
            {unreadCount > 0 && <Badge variant="destructive" className="ml-1 text-xs">{unreadCount}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="sent" className="flex items-center gap-1" data-testid="tab-sent">
            <Send className="h-4 w-4" />
            {language === "th" ? "ข้อความที่ส่ง" : "Sent"}
            {sentMessages.length > 0 && <Badge variant="secondary" className="ml-1 text-xs">{sentMessages.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inbox" className="space-y-4 mt-4">
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={filterRole} onValueChange={setFilterRole}>
              <SelectTrigger className="w-32" data-testid="select-filter-role">
                <Filter className="h-4 w-4 mr-1" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.all || "All"}</SelectItem>
                <SelectItem value="student">{t.student}</SelectItem>
                <SelectItem value="teacher">{t.teacher}</SelectItem>
              </SelectContent>
            </Select>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={handleMarkAllAsRead} data-testid="button-mark-all-read">
                <CheckCircle className="h-4 w-4 mr-1" />
                {language === "th" ? "อ่านทั้งหมด" : "Mark All Read"}
              </Button>
            )}
          </div>

          {/* Messages List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                {t.messages || "Messages"} ({filteredMessages.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {filteredMessages.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  {t.noMessages || "No messages yet"}
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredMessages.map((msg) => (
                    <div 
                      key={msg.id} 
                      className={`p-4 rounded-lg border ${!msg.isRead ? 'bg-primary/5 border-primary/20' : 'bg-muted/30'}`}
                      data-testid={`message-${msg.id}`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <div className="flex items-center gap-1">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span className="font-medium">{msg.senderName}</span>
                            </div>
                            <Badge variant="outline">
                              {msg.senderRole === "student" ? t.student : t.teacher}
                            </Badge>
                            {!msg.isRead && (
                              <Badge variant="default">
                                {language === "th" ? "ใหม่" : "New"}
                              </Badge>
                            )}
                          </div>
                          {msg.subject && (
                            <p className="font-medium text-sm">{msg.subject}</p>
                          )}
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                            {msg.message}
                          </p>
                          <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {formatDate(msg.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button 
                            size="icon" 
                            variant="ghost" 
                            onClick={() => handleReply(msg)}
                            title={language === "th" ? "ตอบกลับ" : "Reply"}
                            data-testid={`button-reply-${msg.id}`}
                          >
                            <Reply className="h-4 w-4" />
                          </Button>
                          {!msg.isRead && (
                            <Button 
                              size="icon" 
                              variant="ghost" 
                              onClick={() => handleMarkAsRead(msg.id)}
                              title={language === "th" ? "ทำเครื่องหมายว่าอ่านแล้ว" : "Mark as read"}
                              data-testid={`button-mark-read-${msg.id}`}
                            >
                              <MailOpen className="h-4 w-4" />
                            </Button>
                          )}
                          <Button 
                            size="icon" 
                            variant="ghost" 
                            onClick={() => openDeleteDialog(msg.id)}
                            data-testid={`button-delete-${msg.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sent" className="space-y-4 mt-4">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={language === "th" ? "ค้นหา..." : "Search..."}
                value={sentSearchQuery}
                onChange={(e) => setSentSearchQuery(e.target.value)}
                className="pl-10"
                data-testid="input-search-sent"
              />
            </div>
            <Select value={sentFilterRole} onValueChange={setSentFilterRole}>
              <SelectTrigger className="w-32" data-testid="select-filter-sent-role">
                <Filter className="h-4 w-4 mr-1" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.all || "All"}</SelectItem>
                <SelectItem value="student">{t.student}</SelectItem>
                <SelectItem value="teacher">{t.teacher}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loadingSent ? (
            <div className="space-y-2">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Send className="h-5 w-5" />
                  {language === "th" ? "ข้อความที่ส่ง" : "Sent Messages"} ({filteredSentMessages.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {filteredSentMessages.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    {language === "th" ? "ยังไม่มีข้อความที่ส่ง" : "No sent messages yet"}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredSentMessages.map((msg) => (
                      <div 
                        key={msg.id} 
                        className={`p-4 rounded-lg border ${msg.isRead ? 'bg-muted/30' : 'bg-card'}`}
                        data-testid={`sent-message-${msg.id}`}
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="text-xs text-muted-foreground">
                                {language === "th" ? "ถึง:" : "To:"}
                              </span>
                              <div className="flex items-center gap-1">
                                {msg.recipientRole === "student" ? (
                                  <BookOpen className="h-4 w-4 text-muted-foreground" />
                                ) : (
                                  <GraduationCap className="h-4 w-4 text-muted-foreground" />
                                )}
                                <span className="font-medium">{msg.recipientName}</span>
                              </div>
                              <Badge variant="outline">{msg.recipientCode}</Badge>
                              <Badge variant="secondary">
                                {msg.recipientRole === "student" ? t.student : t.teacher}
                              </Badge>
                              {msg.isRead && (
                                <Badge variant="outline" className="text-green-600 border-green-600">
                                  <MailOpen className="h-3 w-3 mr-1" />
                                  {language === "th" ? "อ่านแล้ว" : "Read"}
                                </Badge>
                              )}
                            </div>
                            {msg.subject && (
                              <p className="font-medium text-sm">{msg.subject}</p>
                            )}
                            <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                              {msg.message}
                            </p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {formatDate(msg.createdAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button 
                              size="icon" 
                              variant="ghost" 
                              onClick={() => openDeleteSentDialog(msg.id)}
                              data-testid={`button-delete-sent-${msg.id}`}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Compose Message Dialog */}
      <Dialog open={composeDialogOpen} onOpenChange={setComposeDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{language === "th" ? "ส่งข้อความ" : "Send Message"}</DialogTitle>
            <DialogDescription>
              {language === "th" ? "เลือกผู้รับและพิมพ์ข้อความ" : "Select a recipient and compose your message"}
            </DialogDescription>
          </DialogHeader>
          
          {!selectedRecipient ? (
            <div className="flex-1 overflow-hidden flex flex-col space-y-4">
              <Tabs value={composeTab} onValueChange={(v) => { setComposeTab(v as "student" | "teacher"); setSearchQuery(""); }}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="student" className="flex items-center gap-1" data-testid="tab-select-student">
                    <BookOpen className="h-4 w-4" />
                    {t.student} ({students.length})
                  </TabsTrigger>
                  <TabsTrigger value="teacher" className="flex items-center gap-1" data-testid="tab-select-teacher">
                    <GraduationCap className="h-4 w-4" />
                    {t.teacher} ({teachers.length})
                  </TabsTrigger>
                </TabsList>

                <div className="relative mt-3">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={language === "th" ? "ค้นหาชื่อหรือรหัส..." : "Search by name or code..."}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                    data-testid="input-search-recipient"
                  />
                </div>

                <TabsContent value="student" className="mt-0">
                  <ScrollArea className="h-[300px] border rounded-md">
                    {loadingUsers ? (
                      <div className="p-4 space-y-2">
                        <Skeleton className="h-12" />
                        <Skeleton className="h-12" />
                        <Skeleton className="h-12" />
                      </div>
                    ) : filteredStudents.length === 0 ? (
                      <p className="text-center text-muted-foreground py-8">
                        {language === "th" ? "ไม่พบนักเรียน" : "No students found"}
                      </p>
                    ) : (
                      <div className="p-2 space-y-1">
                        {filteredStudents.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => selectRecipient(s, "student")}
                            className="w-full text-left p-3 rounded-md hover-elevate flex items-center justify-between gap-2"
                            data-testid={`select-student-${s.id}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <User className="h-4 w-4 text-muted-foreground shrink-0" />
                              <span className="font-medium truncate">{s.displayName || s.nickname}</span>
                            </div>
                            <Badge variant="outline" className="shrink-0">{s.studentCode}</Badge>
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="teacher" className="mt-0">
                  <ScrollArea className="h-[300px] border rounded-md">
                    {loadingUsers ? (
                      <div className="p-4 space-y-2">
                        <Skeleton className="h-12" />
                        <Skeleton className="h-12" />
                        <Skeleton className="h-12" />
                      </div>
                    ) : filteredTeachers.length === 0 ? (
                      <p className="text-center text-muted-foreground py-8">
                        {language === "th" ? "ไม่พบครู" : "No teachers found"}
                      </p>
                    ) : (
                      <div className="p-2 space-y-1">
                        {filteredTeachers.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => selectRecipient(t, "teacher")}
                            className="w-full text-left p-3 rounded-md hover-elevate flex items-center justify-between gap-2"
                            data-testid={`select-teacher-${t.id}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <GraduationCap className="h-4 w-4 text-muted-foreground shrink-0" />
                              <span className="font-medium truncate">{t.displayName || t.nickname}</span>
                            </div>
                            <Badge variant="outline" className="shrink-0">{t.teacherCode}</Badge>
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-muted/50 rounded-md">
                <div className="flex items-center gap-2">
                  {selectedRecipient.role === "student" ? (
                    <BookOpen className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <GraduationCap className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span className="font-medium">{selectedRecipient.name}</span>
                  <Badge variant="outline">{selectedRecipient.code}</Badge>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedRecipient(null)} data-testid="button-change-recipient">
                  {language === "th" ? "เปลี่ยน" : "Change"}
                </Button>
              </div>

              <div className="space-y-2">
                <Label>{t.subject || "Subject"} <span className="text-muted-foreground text-xs">({t.optional || "optional"})</span></Label>
                <Input
                  placeholder={language === "th" ? "หัวข้อ" : "Subject"}
                  value={composeForm.subject}
                  onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
                  data-testid="input-compose-subject"
                />
              </div>

              <div className="space-y-2">
                <Label>{t.message || "Message"} *</Label>
                <Textarea
                  placeholder={language === "th" ? "พิมพ์ข้อความของคุณ..." : "Type your message..."}
                  value={composeForm.message}
                  onChange={(e) => setComposeForm({ ...composeForm, message: e.target.value })}
                  rows={5}
                  data-testid="input-compose-message"
                />
              </div>
            </div>
          )}

          <DialogFooter className="mt-4">
            <DialogClose asChild>
              <Button variant="outline">{t.cancel}</Button>
            </DialogClose>
            {selectedRecipient && (
              <Button onClick={handleSendMessage} disabled={sending || !composeForm.message.trim()} data-testid="button-send-message">
                {sending ? (language === "th" ? "กำลังส่ง..." : "Sending...") : (
                  <>
                    <Send className="h-4 w-4 mr-1" />
                    {t.send || "Send"}
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.confirmDelete || "Confirm Delete"}</AlertDialogTitle>
            <AlertDialogDescription>
              {language === "th" 
                ? "ต้องการลบข้อความนี้หรือไม่?" 
                : "Are you sure you want to delete this message?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} data-testid="button-confirm-delete">
              {deleting ? (t.deleting || "Deleting...") : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Sent Message Confirmation */}
      <AlertDialog open={deleteSentDialogOpen} onOpenChange={setDeleteSentDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.confirmDelete || "Confirm Delete"}</AlertDialogTitle>
            <AlertDialogDescription>
              {language === "th" 
                ? "ต้องการลบข้อความนี้หรือไม่?" 
                : "Are you sure you want to delete this message?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSent} disabled={deletingSent} data-testid="button-confirm-delete-sent">
              {deletingSent ? (t.deleting || "Deleting...") : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

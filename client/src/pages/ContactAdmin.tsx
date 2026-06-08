import { useState, useEffect, useMemo } from "react";
import { Send, MessageSquare, Clock, CheckCircle, User, Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { sendMessageToAdmin, getMessagesBySender, getAdminMessagesForUser, markAdminMessageAsRead, type AdminOutboundMessage } from "@/lib/firestore";
import type { Message } from "@shared/schema";

type CombinedMessage = {
  id: string;
  subject?: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  direction: "sent" | "received";
};

export default function ContactAdmin() {
  const { user, student, teacher } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [sentMessages, setSentMessages] = useState<Message[]>([]);
  const [receivedMessages, setReceivedMessages] = useState<AdminOutboundMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({ subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);

  const senderName = student?.displayName || teacher?.displayName || user?.displayName || "";
  // Use uid for queries to match admin_outbound_messages.recipientId which now stores Firebase Auth UID
  // Fallback to document ID for backward compatibility with legacy messages
  const primaryId = user?.uid || student?.uid || teacher?.uid || "";
  const legacyDocId = student?.id || teacher?.id || "";
  // Use primaryId if available, else fallback to legacyDocId for legacy users
  const senderId = primaryId || legacyDocId;
  const senderRole = user?.role || "student";

  useEffect(() => {
    fetchMessages();
  }, [senderId, legacyDocId]);

  async function fetchMessages() {
    if (!senderId && !legacyDocId) return;
    
    setLoading(true);
    try {
      const [sentData, receivedData] = await Promise.all([
        getMessagesBySender(senderId, legacyDocId || undefined),
        getAdminMessagesForUser(senderId, legacyDocId || undefined)
      ]);
      setSentMessages(sentData);
      setReceivedMessages(receivedData);
    } catch (error) {
      console.error("Error fetching messages:", error);
    } finally {
      setLoading(false);
    }
  }

  const combinedMessages = useMemo((): CombinedMessage[] => {
    const sent: CombinedMessage[] = sentMessages.map(m => ({
      id: m.id,
      subject: m.subject,
      message: m.message,
      createdAt: m.createdAt,
      isRead: m.isRead,
      direction: "sent" as const,
    }));
    
    const received: CombinedMessage[] = receivedMessages.map(m => ({
      id: m.id,
      subject: m.subject,
      message: m.message,
      createdAt: m.createdAt,
      isRead: m.isRead,
      direction: "received" as const,
    }));
    
    return [...sent, ...received].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [sentMessages, receivedMessages]);

  const handleMarkReceivedAsRead = async (id: string) => {
    try {
      await markAdminMessageAsRead(id);
      setReceivedMessages(prev => prev.map(m => 
        m.id === id ? { ...m, isRead: true } : m
      ));
    } catch (error) {
      console.error("Error marking as read:", error);
    }
  };

  const handleSubmit = async () => {
    if (!formData.message.trim()) {
      toast({ title: t.pleaseFillAllFields || "Please fill all required fields", variant: "destructive" });
      return;
    }

    // Validate sender data - use senderId which already includes fallback to legacyDocId
    if ((!senderId && !legacyDocId) || !senderName || !senderRole || (senderRole !== "student" && senderRole !== "teacher")) {
      toast({ title: t.error || "Error", description: "Unable to send message. Please try again.", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      await sendMessageToAdmin({
        senderId,
        senderName,
        senderRole: senderRole as "student" | "teacher",
        subject: formData.subject.trim() || undefined,
        message: formData.message.trim(),
      });
      
      toast({ title: t.messageSent || "Message sent successfully" });
      setDialogOpen(false);
      setFormData({ subject: "", message: "" });
      fetchMessages();
    } catch (error) {
      console.error("Error sending message:", error);
      toast({ title: t.error || "Error", variant: "destructive" });
    } finally {
      setSubmitting(false);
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
    });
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
        <h1 className="text-2xl font-bold">{t.contactAdmin || "Contact Admin"}</h1>
        <Button onClick={() => setDialogOpen(true)} data-testid="button-new-message">
          <Send className="h-4 w-4 mr-2" />
          {t.sendMessage || "Send Message"}
        </Button>
      </div>

      {/* New Message Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t.sendMessageToAdmin || "Send Message to Admin"}</DialogTitle>
            <DialogDescription>
              {language === "th" 
                ? "ส่งข้อความถึงผู้ดูแลระบบ" 
                : "Your message will be sent to the system administrator"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{t.subject || "Subject"} ({t.optional || "optional"})</Label>
              <Input
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                placeholder={language === "th" ? "หัวข้อ (ไม่บังคับ)" : "Subject (optional)"}
                data-testid="input-subject"
              />
            </div>
            <div className="space-y-2">
              <Label>{t.message || "Message"} *</Label>
              <Textarea
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                placeholder={language === "th" ? "พิมพ์ข้อความของคุณ..." : "Type your message..."}
                rows={4}
                data-testid="input-message"
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t.cancel}</Button>
            </DialogClose>
            <Button onClick={handleSubmit} disabled={submitting} data-testid="button-submit-message">
              {submitting ? (t.sending || "Sending...") : (t.send || "Send")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Message History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            {t.messageHistory || "Message History"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {combinedMessages.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              {t.noMessages || "No messages yet"}
            </p>
          ) : (
            <div className="space-y-3">
              {combinedMessages.map((msg) => (
                <div 
                  key={`${msg.direction}-${msg.id}`} 
                  className={`p-3 rounded-lg border ${
                    msg.direction === "received" 
                      ? "bg-primary/5 border-primary/20" 
                      : "bg-muted/30"
                  }`}
                  data-testid={`message-${msg.direction}-${msg.id}`}
                  onClick={() => {
                    if (msg.direction === "received" && !msg.isRead) {
                      handleMarkReceivedAsRead(msg.id);
                    }
                  }}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 mb-1">
                      {msg.direction === "sent" ? (
                        <>
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="text-xs font-medium text-muted-foreground">
                            {language === "th" ? "คุณ" : "You"}
                          </span>
                        </>
                      ) : (
                        <>
                          <Shield className="h-4 w-4 text-primary" />
                          <span className="text-xs font-medium text-primary">
                            {language === "th" ? "ผู้ดูแลระบบ" : "Admin"}
                          </span>
                        </>
                      )}
                    </div>
                    <Badge variant={msg.direction === "received" 
                      ? (msg.isRead ? "secondary" : "default")
                      : (msg.isRead ? "secondary" : "outline")
                    }>
                      {msg.direction === "sent" 
                        ? (msg.isRead 
                            ? (language === "th" ? "อ่านแล้ว" : "Read") 
                            : (language === "th" ? "ส่งแล้ว" : "Sent"))
                        : (msg.isRead 
                            ? (language === "th" ? "อ่านแล้ว" : "Read") 
                            : (language === "th" ? "ใหม่" : "New"))
                      }
                    </Badge>
                  </div>
                  <div className="flex-1 min-w-0 mt-1">
                    {msg.subject && (
                      <p className="font-medium">{msg.subject}</p>
                    )}
                    <p className="text-sm whitespace-pre-wrap">
                      {msg.message}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatDate(msg.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

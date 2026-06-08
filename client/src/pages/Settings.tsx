import { useState, useEffect, useRef } from "react";
import { Save, QrCode, MessageSquare, Upload, X } from "lucide-react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import type { SystemConfig } from "@shared/schema";

export default function Settings() {
  const { t } = useLanguage();
  const [config, setConfig] = useState<Partial<SystemConfig>>({
    lineId: "",
    adminNote: "",
    qrCodeImage: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file type
    if (!file.type.startsWith('image/')) {
      toast({ title: t.invalidImageFormat, variant: "destructive" });
      return;
    }

    // Check file size (max 500KB)
    if (file.size > 500 * 1024) {
      toast({ title: t.imageTooLarge, variant: "destructive" });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setConfig({ ...config, qrCodeImage: base64 });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setConfig({ ...config, qrCodeImage: "" });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  useEffect(() => {
    async function fetchConfig() {
      try {
        const configDoc = await getDoc(doc(db, "settings", "system_config"));
        if (configDoc.exists()) {
          const data = configDoc.data() as SystemConfig;
          setConfig({
            lineId: data.lineId || "",
            adminNote: data.adminNote || "",
            qrCodeImage: data.qrCodeImage || "",
          });
        }
      } catch (error) {
        console.error("Error fetching config:", error);
      } finally {
        setLoading(false);
      }
    }
    fetchConfig();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, "settings", "system_config"), config, { merge: true });
      toast({ title: t.savedSuccessfully });
    } catch (error) {
      console.error("Error saving config:", error);
      toast({ title: t.error, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-20 md:pb-4 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{t.systemSettings}</h1>
        <Button onClick={handleSave} disabled={saving} data-testid="button-save-settings">
          <Save className="h-4 w-4 mr-2" />
          {saving ? t.saving : t.save}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            {t.lineIdLabel}
          </CardTitle>
          <CardDescription>{t.lineIdDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <Input
            value={config.lineId || ""}
            onChange={(e) => setConfig({ ...config, lineId: e.target.value })}
            placeholder={t.lineIdPlaceholder}
            data-testid="input-line-id"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5" />
            {t.qrCodeLabel}
          </CardTitle>
          <CardDescription>{t.qrCodeDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{t.uploadImage}</Label>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
                data-testid="input-qr-file"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                data-testid="button-upload-qr"
              >
                <Upload className="h-4 w-4 mr-2" />
                {t.chooseFile}
              </Button>
              {config.qrCodeImage && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveImage}
                  data-testid="button-remove-qr"
                >
                  <X className="h-4 w-4 mr-1" />
                  {t.removeImage}
                </Button>
              )}
            </div>
          </div>
          
          <div className="space-y-2">
            <Label className="text-muted-foreground">{t.orEnterUrl}</Label>
            <Input
              value={config.qrCodeImage?.startsWith('data:') ? '' : (config.qrCodeImage || '')}
              onChange={(e) => setConfig({ ...config, qrCodeImage: e.target.value })}
              placeholder={t.qrCodePlaceholder}
              data-testid="input-qr-code"
            />
          </div>
          
          {config.qrCodeImage && (
            <div className="border rounded-md p-4 bg-muted">
              <p className="text-sm text-muted-foreground mb-2">{t.preview}:</p>
              <img 
                src={config.qrCodeImage} 
                alt={t.qrCodeAlt} 
                className="max-w-[250px] mx-auto rounded"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.adminNoteLabel}</CardTitle>
          <CardDescription>{t.adminNoteDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            value={config.adminNote || ""}
            onChange={(e) => setConfig({ ...config, adminNote: e.target.value })}
            placeholder={t.adminNotePlaceholder}
            rows={4}
            data-testid="input-admin-note"
          />
        </CardContent>
      </Card>
    </div>
  );
}

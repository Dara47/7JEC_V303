import { useState, useEffect, useCallback } from "react";
import { Calculator, Lock, FileSpreadsheet, Loader2, Plus, Trash2, Save, Copy, ClipboardPaste, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  getAllFinancialReportRows,
  createFinancialReportRow,
  updateFinancialReportRow,
  deleteFinancialReportRow,
  getSystemConfig,
  updateSystemConfig,
  getAdminConfig,
  type FinancialReportRow,
  type InsertFinancialReportRow
} from "@/lib/firestore";

interface EditableRow extends FinancialReportRow {
  isNew?: boolean;
  isEditing?: boolean;
}

export default function FinancialCalculation() {
  const { t, language } = useLanguage();
  const { toast } = useToast();
  
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState("");
  const [accessError, setAccessError] = useState(false);
  const [configAccessCode, setConfigAccessCode] = useState("XLC123");
  
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<string | null>(null);
  
  const [googleSheetsLoading, setGoogleSheetsLoading] = useState(false);
  const [googleSheetsError, setGoogleSheetsError] = useState<string | null>(null);
  const [googleSheetUrl, setGoogleSheetUrl] = useState("");
  const [savingSheetUrl, setSavingSheetUrl] = useState(false);

  useEffect(() => {
    getAdminConfig().then(config => setConfigAccessCode(config.financialAccessCode));
  }, []);

  const handleUnlock = () => {
    if (accessCodeInput === configAccessCode) {
      setIsUnlocked(true);
      setAccessError(false);
    } else {
      setAccessError(true);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [data, config] = await Promise.all([
        getAllFinancialReportRows(),
        getSystemConfig()
      ]);
      setRows(data);
      if (config?.financialGoogleSheetUrl) {
        setGoogleSheetUrl(config.financialGoogleSheetUrl);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({
        title: language === "th" ? "เกิดข้อผิดพลาด" : "Error",
        description: language === "th" ? "ไม่สามารถโหลดข้อมูลได้" : "Failed to load data",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  }, [language, toast]);

  useEffect(() => {
    if (isUnlocked) {
      fetchData();
    }
  }, [isUnlocked, fetchData]);

  const calculateRowTotal = (row: EditableRow): number => {
    return (row.period1Amount || 0) + (row.period2Amount || 0) + (row.period3Amount || 0);
  };

  const handleCellChange = (rowId: string, field: keyof EditableRow, value: string | number) => {
    setRows(prev => prev.map(row => {
      if (row.id !== rowId) return row;
      
      const updated = { ...row, [field]: value, isEditing: true };
      
      if (field === 'ratePerClass' || field.includes('Classes')) {
        const rate = field === 'ratePerClass' ? Number(value) : row.ratePerClass;
        const p1 = field === 'period1Classes' ? Number(value) : row.period1Classes;
        const p2 = field === 'period2Classes' ? Number(value) : row.period2Classes;
        const p3 = field === 'period3Classes' ? Number(value) : row.period3Classes;
        
        updated.period1Amount = p1 * rate;
        updated.period2Amount = p2 * rate;
        updated.period3Amount = p3 * rate;
        updated.totalAmount = updated.period1Amount + updated.period2Amount + updated.period3Amount;
      }
      
      if (field.includes('Amount')) {
        updated.totalAmount = calculateRowTotal(updated);
      }
      
      return updated;
    }));
  };

  const handleAddRow = () => {
    const tempId = `temp-${Date.now()}`;
    const newRow: EditableRow = {
      id: tempId,
      teacherName: "",
      level: "Basic",
      ratePerClass: 0,
      period1Classes: 0,
      period1Amount: 0,
      period2Classes: 0,
      period2Amount: 0,
      period3Classes: 0,
      period3Amount: 0,
      totalAmount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isNew: true,
      isEditing: true
    };
    setRows(prev => [...prev, newRow]);
  };

  const handleSaveRow = async (row: EditableRow) => {
    if (!row.teacherName.trim()) {
      toast({
        title: language === "th" ? "กรุณากรอกชื่อครู" : "Please enter teacher name",
        variant: "destructive"
      });
      return;
    }

    setSaving(true);
    try {
      const data: InsertFinancialReportRow = {
        teacherName: row.teacherName,
        level: row.level,
        ratePerClass: row.ratePerClass,
        period1Classes: row.period1Classes,
        period1Amount: row.period1Amount,
        period2Classes: row.period2Classes,
        period2Amount: row.period2Amount,
        period3Classes: row.period3Classes,
        period3Amount: row.period3Amount,
        totalAmount: row.totalAmount,
        note: row.note
      };

      if (row.isNew) {
        const newId = await createFinancialReportRow(data);
        setRows(prev => prev.map(r => 
          r.id === row.id ? { ...r, id: newId, isNew: false, isEditing: false } : r
        ));
      } else {
        await updateFinancialReportRow(row.id, data);
        setRows(prev => prev.map(r => 
          r.id === row.id ? { ...r, isEditing: false } : r
        ));
      }

      toast({
        title: language === "th" ? "บันทึกสำเร็จ" : "Saved successfully"
      });
    } catch (error) {
      console.error("Error saving row:", error);
      toast({
        title: language === "th" ? "เกิดข้อผิดพลาด" : "Error",
        variant: "destructive"
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    const row = rows.find(r => r.id === id);
    if (row?.isNew) {
      setRows(prev => prev.filter(r => r.id !== id));
      setDeleteDialog(null);
      return;
    }

    setSaving(true);
    try {
      await deleteFinancialReportRow(id);
      setRows(prev => prev.filter(r => r.id !== id));
      toast({
        title: language === "th" ? "ลบสำเร็จ" : "Deleted successfully"
      });
    } catch (error) {
      console.error("Error deleting row:", error);
      toast({
        title: language === "th" ? "เกิดข้อผิดพลาด" : "Error",
        variant: "destructive"
      });
    } finally {
      setSaving(false);
      setDeleteDialog(null);
    }
  };

  const handleCopyTable = async () => {
    const headers = ["ชื่อครู", "ระดับ", "อัตรา/คาบ", "คาบ 1", "จำนวน 1", "คาบ 2", "จำนวน 2", "คาบ 3", "จำนวน 3", "รวม"];
    const tableData = rows.map(row => [
      row.teacherName,
      row.level || "",
      row.ratePerClass,
      row.period1Classes,
      row.period1Amount,
      row.period2Classes,
      row.period2Amount,
      row.period3Classes,
      row.period3Amount,
      row.totalAmount
    ].join("\t")).join("\n");
    
    const clipboardText = headers.join("\t") + "\n" + tableData;
    
    try {
      await navigator.clipboard.writeText(clipboardText);
      toast({
        title: language === "th" ? "คัดลอกตารางแล้ว" : "Table copied to clipboard"
      });
    } catch (error) {
      toast({
        title: language === "th" ? "ไม่สามารถคัดลอกได้" : "Failed to copy",
        variant: "destructive"
      });
    }
  };

  const handlePasteData = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const lines = text.trim().split("\n");
      
      if (lines.length < 2) {
        toast({
          title: language === "th" ? "ไม่พบข้อมูลในคลิปบอร์ด" : "No data found in clipboard",
          variant: "destructive"
        });
        return;
      }

      const newRows: EditableRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cells = lines[i].split("\t");
        if (cells.length >= 2 && cells[0].trim()) {
          const rate = parseFloat(cells[2]) || 0;
          const p1c = parseInt(cells[3]) || 0;
          const p2c = parseInt(cells[5]) || 0;
          const p3c = parseInt(cells[7]) || 0;
          
          newRows.push({
            id: `temp-${Date.now()}-${i}`,
            teacherName: cells[0].trim(),
            level: cells[1]?.trim() || "Basic",
            ratePerClass: rate,
            period1Classes: p1c,
            period1Amount: p1c * rate,
            period2Classes: p2c,
            period2Amount: p2c * rate,
            period3Classes: p3c,
            period3Amount: p3c * rate,
            totalAmount: (p1c + p2c + p3c) * rate,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            isNew: true,
            isEditing: true
          });
        }
      }

      if (newRows.length > 0) {
        setRows(prev => [...prev, ...newRows]);
        toast({
          title: language === "th" ? `วางข้อมูล ${newRows.length} แถว` : `Pasted ${newRows.length} rows`,
        });
      }
    } catch (error) {
      toast({
        title: language === "th" ? "ไม่สามารถวางข้อมูลได้" : "Failed to paste data",
        description: language === "th" ? "กรุณาอนุญาตการเข้าถึงคลิปบอร์ด" : "Please allow clipboard access",
        variant: "destructive"
      });
    }
  };

  const handleSaveAll = async () => {
    const editedRows = rows.filter(r => r.isEditing || r.isNew);
    if (editedRows.length === 0) {
      toast({
        title: language === "th" ? "ไม่มีข้อมูลที่ต้องบันทึก" : "No changes to save"
      });
      return;
    }

    setSaving(true);
    try {
      for (const row of editedRows) {
        if (!row.teacherName.trim()) continue;
        
        const data: InsertFinancialReportRow = {
          teacherName: row.teacherName,
          level: row.level,
          ratePerClass: row.ratePerClass,
          period1Classes: row.period1Classes,
          period1Amount: row.period1Amount,
          period2Classes: row.period2Classes,
          period2Amount: row.period2Amount,
          period3Classes: row.period3Classes,
          period3Amount: row.period3Amount,
          totalAmount: row.totalAmount,
          note: row.note
        };

        if (row.isNew) {
          await createFinancialReportRow(data);
        } else {
          await updateFinancialReportRow(row.id, data);
        }
      }

      await fetchData();
      toast({
        title: language === "th" ? `บันทึก ${editedRows.length} รายการสำเร็จ` : `Saved ${editedRows.length} rows`
      });
    } catch (error) {
      console.error("Error saving all:", error);
      toast({
        title: language === "th" ? "เกิดข้อผิดพลาด" : "Error",
        variant: "destructive"
      });
    } finally {
      setSaving(false);
    }
  };

  async function fetchGoogleSheetsData() {
    setGoogleSheetsLoading(true);
    setGoogleSheetsError(null);
    
    try {
      const response = await fetch(`/api/google-sheets/financial`, {
        headers: {
          "x-access-code": ACCESS_CODE
        }
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to fetch data");
      }
      
      const data = await response.json();
      
      if (data.length === 0) {
        toast({
          title: language === "th" ? "ไม่พบข้อมูล" : "No data found",
        });
        return;
      }

      const newRows: EditableRow[] = data.map((item: any, idx: number) => ({
        id: `temp-${Date.now()}-${idx}`,
        teacherName: item.teacherName || "",
        level: item.level || "Basic",
        ratePerClass: item.rate || 0,
        period1Classes: item.periods?.[0]?.classes || 0,
        period1Amount: item.periods?.[0]?.amount || 0,
        period2Classes: item.periods?.[1]?.classes || 0,
        period2Amount: item.periods?.[1]?.amount || 0,
        period3Classes: item.periods?.[2]?.classes || 0,
        period3Amount: item.periods?.[2]?.amount || 0,
        totalAmount: item.totalAmount || 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isNew: true,
        isEditing: true
      }));

      setRows(prev => [...prev, ...newRows]);
      toast({
        title: language === "th" ? `นำเข้า ${newRows.length} แถว` : `Imported ${newRows.length} rows`,
      });
    } catch (error: any) {
      console.error("Error fetching Google Sheets:", error);
      setGoogleSheetsError(error.message);
      toast({ 
        title: language === "th" ? "เกิดข้อผิดพลาด" : "Error", 
        description: language === "th" 
          ? "ไม่สามารถดึงข้อมูลได้ กรุณาตรวจสอบว่าไฟล์เป็น Google Sheet แท้"
          : "Could not fetch data. Please ensure the file is a native Google Sheet.",
        variant: "destructive" 
      });
    } finally {
      setGoogleSheetsLoading(false);
    }
  }

  const handleSaveGoogleSheetUrl = async () => {
    setSavingSheetUrl(true);
    try {
      await updateSystemConfig({ financialGoogleSheetUrl: googleSheetUrl.trim() });
      toast({
        title: language === "th" ? "บันทึกลิ้งก์สำเร็จ" : "Link saved successfully"
      });
    } catch (error) {
      console.error("Error saving Google Sheet URL:", error);
      toast({
        title: language === "th" ? "เกิดข้อผิดพลาด" : "Error",
        variant: "destructive"
      });
    } finally {
      setSavingSheetUrl(false);
    }
  };

  const isValidGoogleSheetUrl = (url: string): boolean => {
    if (!url.trim()) return true; // Empty is valid (optional field)
    try {
      const parsed = new URL(url);
      const hostname = parsed.hostname.toLowerCase();
      // Accept official Google Sheets domains
      return hostname === "docs.google.com" || 
             hostname === "sheets.google.com" ||
             hostname === "www.docs.google.com" ||
             hostname === "www.sheets.google.com";
    } catch {
      return false; // Invalid URL format
    }
  };

  const handleOpenGoogleSheet = () => {
    if (googleSheetUrl.trim()) {
      window.open(googleSheetUrl.trim(), "_blank", "noopener,noreferrer");
    }
  };

  const grandTotal = rows.reduce((sum, row) => sum + (row.totalAmount || 0), 0);

  if (!isUnlocked) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
              <Lock className="w-8 h-8 text-primary" />
            </div>
            <CardTitle>{t.financialCalculation}</CardTitle>
            <CardDescription>{t.enterAccessCode}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>{t.accessCode}</Label>
              <Input
                type="password"
                placeholder={t.accessCodePlaceholder}
                value={accessCodeInput}
                onChange={(e) => {
                  setAccessCodeInput(e.target.value);
                  setAccessError(false);
                }}
                onKeyDown={(e) => e.key === "Enter" && handleUnlock()}
                data-testid="input-access-code"
              />
              {accessError && (
                <p className="text-sm text-destructive">{t.invalidAccessCode}</p>
              )}
            </div>
            <Button 
              className="w-full" 
              onClick={handleUnlock}
              data-testid="button-unlock"
            >
              {t.unlock}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container mx-auto p-4 space-y-6">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Calculator className="w-8 h-8 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">{t.financialCalculation}</h1>
            <p className="text-muted-foreground">{t.financialCalculationDesc}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyTable}
            className="gap-2"
            data-testid="button-copy-table"
          >
            <Copy className="w-4 h-4" />
            {language === "th" ? "คัดลอก" : "Copy"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePasteData}
            className="gap-2"
            data-testid="button-paste-data"
          >
            <ClipboardPaste className="w-4 h-4" />
            {language === "th" ? "วาง" : "Paste"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchGoogleSheetsData}
            disabled={googleSheetsLoading}
            className="gap-2"
            data-testid="button-import-google-sheets"
          >
            {googleSheetsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            {language === "th" ? "นำเข้า Sheet" : "Import Sheet"}
          </Button>
        </div>
      </div>

      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-center gap-2 flex-wrap">
            <Label className="whitespace-nowrap text-muted-foreground">
              {language === "th" ? "ลิ้งก์ Google Sheet (ทางเลือก):" : "Google Sheet Link (optional):"}
            </Label>
            <div className="flex-1 min-w-[200px]">
              <Input
                type="url"
                placeholder={language === "th" ? "วาง URL ของ Google Sheet ที่นี่..." : "Paste Google Sheet URL here..."}
                value={googleSheetUrl}
                onChange={(e) => setGoogleSheetUrl(e.target.value)}
                className={!isValidGoogleSheetUrl(googleSheetUrl) ? "border-destructive" : ""}
                data-testid="input-google-sheet-url"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenGoogleSheet}
              disabled={!googleSheetUrl.trim()}
              className="gap-2"
              data-testid="button-open-google-sheet"
            >
              <ExternalLink className="w-4 h-4" />
              {language === "th" ? "เปิด" : "Open"}
            </Button>
            <Button
              size="sm"
              onClick={handleSaveGoogleSheetUrl}
              disabled={savingSheetUrl || !isValidGoogleSheetUrl(googleSheetUrl)}
              className="gap-2"
              data-testid="button-save-google-sheet-url"
            >
              {savingSheetUrl ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {language === "th" ? "บันทึก" : "Save"}
            </Button>
          </div>
          {!isValidGoogleSheetUrl(googleSheetUrl) && (
            <p className="text-sm text-destructive mt-2">
              {language === "th" ? "กรุณาใส่ลิ้งก์ Google Sheet ที่ถูกต้อง" : "Please enter a valid Google Sheet URL"}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 flex-wrap">
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            {language === "th" ? "ตารางการเงินครู" : "Teacher Financial Table"}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleAddRow}
              data-testid="button-add-row"
            >
              <Plus className="w-4 h-4 mr-2" />
              {language === "th" ? "เพิ่มแถว" : "Add Row"}
            </Button>
            <Button
              size="sm"
              onClick={handleSaveAll}
              disabled={saving || !rows.some(r => r.isEditing || r.isNew)}
              data-testid="button-save-all"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              {language === "th" ? "บันทึกทั้งหมด" : "Save All"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileSpreadsheet className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <p className="text-lg mb-4">
                {language === "th" ? "ยังไม่มีข้อมูล" : "No data yet"}
              </p>
              <Button onClick={handleAddRow} variant="outline" data-testid="button-add-first-row">
                <Plus className="w-4 h-4 mr-2" />
                {language === "th" ? "เพิ่มแถวแรก" : "Add First Row"}
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[900px]">
                <thead className="sticky top-0 bg-background border-b">
                  <tr>
                    <th className="text-left py-2 px-2 font-semibold w-40">{language === "th" ? "ชื่อครู" : "Teacher"}</th>
                    <th className="text-center py-2 px-2 font-semibold w-24">{language === "th" ? "ระดับ" : "Level"}</th>
                    <th className="text-center py-2 px-2 font-semibold w-20">{language === "th" ? "อัตรา" : "Rate"}</th>
                    <th className="text-center py-2 px-1 font-semibold w-16 bg-blue-50 dark:bg-blue-950">{language === "th" ? "คาบ1" : "P1"}</th>
                    <th className="text-center py-2 px-1 font-semibold w-20 bg-blue-50 dark:bg-blue-950">{language === "th" ? "จำนวน1" : "Amt1"}</th>
                    <th className="text-center py-2 px-1 font-semibold w-16 bg-green-50 dark:bg-green-950">{language === "th" ? "คาบ2" : "P2"}</th>
                    <th className="text-center py-2 px-1 font-semibold w-20 bg-green-50 dark:bg-green-950">{language === "th" ? "จำนวน2" : "Amt2"}</th>
                    <th className="text-center py-2 px-1 font-semibold w-16 bg-purple-50 dark:bg-purple-950">{language === "th" ? "คาบ3" : "P3"}</th>
                    <th className="text-center py-2 px-1 font-semibold w-20 bg-purple-50 dark:bg-purple-950">{language === "th" ? "จำนวน3" : "Amt3"}</th>
                    <th className="text-right py-2 px-2 font-semibold w-24">{language === "th" ? "รวม" : "Total"}</th>
                    <th className="text-center py-2 px-2 w-20"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr 
                      key={row.id} 
                      className={`border-b hover:bg-muted/50 ${row.isEditing || row.isNew ? 'bg-yellow-50/50 dark:bg-yellow-950/20' : ''}`}
                      data-testid={`row-financial-${idx}`}
                    >
                      <td className="py-1 px-2">
                        <Input
                          value={row.teacherName}
                          onChange={(e) => handleCellChange(row.id, 'teacherName', e.target.value)}
                          className="h-8 text-sm"
                          placeholder={language === "th" ? "ชื่อครู" : "Name"}
                          data-testid={`input-name-${idx}`}
                        />
                      </td>
                      <td className="py-1 px-2">
                        <Select
                          value={row.level || "Basic"}
                          onValueChange={(v) => handleCellChange(row.id, 'level', v)}
                        >
                          <SelectTrigger className="h-8 text-sm" data-testid={`select-level-${idx}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Basic">Basic</SelectItem>
                            <SelectItem value="Intermediate">Intermediate</SelectItem>
                            <SelectItem value="Advanced">Advanced</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-1 px-2">
                        <Input
                          type="number"
                          value={row.ratePerClass || ""}
                          onChange={(e) => handleCellChange(row.id, 'ratePerClass', Number(e.target.value))}
                          className="h-8 text-sm text-center"
                          data-testid={`input-rate-${idx}`}
                        />
                      </td>
                      <td className="py-1 px-1 bg-blue-50/50 dark:bg-blue-950/30">
                        <Input
                          type="number"
                          value={row.period1Classes || ""}
                          onChange={(e) => handleCellChange(row.id, 'period1Classes', Number(e.target.value))}
                          className="h-8 text-sm text-center"
                          data-testid={`input-p1c-${idx}`}
                        />
                      </td>
                      <td className="py-1 px-1 bg-blue-50/50 dark:bg-blue-950/30">
                        <div className="text-center text-sm font-medium">
                          {(row.period1Amount || 0).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-1 px-1 bg-green-50/50 dark:bg-green-950/30">
                        <Input
                          type="number"
                          value={row.period2Classes || ""}
                          onChange={(e) => handleCellChange(row.id, 'period2Classes', Number(e.target.value))}
                          className="h-8 text-sm text-center"
                          data-testid={`input-p2c-${idx}`}
                        />
                      </td>
                      <td className="py-1 px-1 bg-green-50/50 dark:bg-green-950/30">
                        <div className="text-center text-sm font-medium">
                          {(row.period2Amount || 0).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-1 px-1 bg-purple-50/50 dark:bg-purple-950/30">
                        <Input
                          type="number"
                          value={row.period3Classes || ""}
                          onChange={(e) => handleCellChange(row.id, 'period3Classes', Number(e.target.value))}
                          className="h-8 text-sm text-center"
                          data-testid={`input-p3c-${idx}`}
                        />
                      </td>
                      <td className="py-1 px-1 bg-purple-50/50 dark:bg-purple-950/30">
                        <div className="text-center text-sm font-medium">
                          {(row.period3Amount || 0).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-1 px-2 text-right">
                        <span className="font-bold text-primary">
                          {(row.totalAmount || 0).toLocaleString()}
                        </span>
                      </td>
                      <td className="py-1 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {(row.isEditing || row.isNew) && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleSaveRow(row)}
                              disabled={saving}
                              className="h-7 w-7"
                              data-testid={`button-save-${idx}`}
                            >
                              <Save className="w-3 h-3 text-green-600" />
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setDeleteDialog(row.id)}
                            className="h-7 w-7"
                            data-testid={`button-delete-${idx}`}
                          >
                            <Trash2 className="w-3 h-3 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 bg-muted/30">
                  <tr className="font-bold">
                    <td colSpan={9} className="py-3 px-2 text-right text-lg">
                      {language === "th" ? "รวมทั้งหมด:" : "Grand Total:"}
                    </td>
                    <td className="py-3 px-2 text-right text-primary text-xl">
                      {grandTotal.toLocaleString()} {t.baht}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteDialog} onOpenChange={() => setDeleteDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{language === "th" ? "ยืนยันการลบ" : "Confirm Delete"}</AlertDialogTitle>
            <AlertDialogDescription>
              {language === "th" ? "ต้องการลบแถวนี้หรือไม่?" : "Are you sure you want to delete this row?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">
              {language === "th" ? "ยกเลิก" : "Cancel"}
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => deleteDialog && handleDeleteRow(deleteDialog)}
              data-testid="button-confirm-delete"
            >
              {language === "th" ? "ลบ" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

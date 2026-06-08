import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";

export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();

  const toggleLanguage = () => {
    setLanguage(language === "th" ? "en" : "th");
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleLanguage}
      data-testid="button-language-toggle"
      title={language === "th" ? "Switch to English" : "เปลี่ยนเป็นภาษาไทย"}
    >
      <Languages className="h-5 w-5" />
      <span className="sr-only">{language === "th" ? "EN" : "TH"}</span>
    </Button>
  );
}

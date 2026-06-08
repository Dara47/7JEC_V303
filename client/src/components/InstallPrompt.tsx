import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Download, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { useLanguage } from '@/contexts/LanguageContext';

export function InstallPrompt() {
  const { isInstallable, isInstalled, installApp } = usePWAInstall();
  const { language } = useLanguage();
  const [dismissed, setDismissed] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    const wasDismissed = localStorage.getItem('pwa-install-dismissed');
    if (wasDismissed) {
      const dismissedTime = parseInt(wasDismissed, 10);
      const daysPassed = (Date.now() - dismissedTime) / (1000 * 60 * 60 * 24);
      if (daysPassed < 7) {
        setDismissed(true);
      } else {
        localStorage.removeItem('pwa-install-dismissed');
      }
    }

    const timer = setTimeout(() => {
      setShowPrompt(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  const handleInstall = async () => {
    const success = await installApp();
    if (success) {
      setDismissed(true);
    }
  };

  if (!isInstallable || isInstalled || dismissed || !showPrompt) {
    return null;
  }

  const t = {
    title: language === 'th' ? 'ติดตั้งแอป 7J English' : 'Install 7J English App',
    description: language === 'th' 
      ? 'ติดตั้งแอปลงมือถือเพื่อการใช้งานที่สะดวกยิ่งขึ้น' 
      : 'Install the app on your phone for easier access',
    install: language === 'th' ? 'ติดตั้ง' : 'Install',
    later: language === 'th' ? 'ภายหลัง' : 'Later'
  };

  return (
    <div className="fixed bottom-20 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-sm">
      <Card className="shadow-lg border-primary/20">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
              <Smartphone className="w-6 h-6 text-primary-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-sm mb-1">{t.title}</h3>
              <p className="text-xs text-muted-foreground mb-3">{t.description}</p>
              <div className="flex gap-2">
                <Button 
                  size="sm" 
                  onClick={handleInstall}
                  className="gap-1"
                  data-testid="button-install-pwa"
                >
                  <Download className="w-4 h-4" />
                  {t.install}
                </Button>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  onClick={handleDismiss}
                  data-testid="button-dismiss-install"
                >
                  {t.later}
                </Button>
              </div>
            </div>
            <Button 
              size="icon" 
              variant="ghost" 
              className="flex-shrink-0" 
              onClick={handleDismiss}
              data-testid="button-close-install-prompt"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

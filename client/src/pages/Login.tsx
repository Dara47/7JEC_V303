import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Mail, Lock, KeyRound, User, ShieldCheck } from "lucide-react";
import logoImage from "@assets/Gemini_Generated_Image_7ybt4s7ybt4s7ybt-removebg-preview_1767249989759.png";
import loginBgImage from "@assets/main_bg.jpg";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const { user, loading, signInWithEmail, signInWithCode } = useAuth();
  const { t } = useLanguage();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [isSigningInAdmin, setIsSigningInAdmin] = useState(false);
  const [isSigningInCode, setIsSigningInCode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [activeTab, setActiveTab] = useState("code");

  useEffect(() => {
    if (user && !loading) {
      navigate("/");
    }
  }, [user, loading, navigate]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast({ 
        title: t.pleaseFillAllFields, 
        variant: "destructive" 
      });
      return;
    }

    setIsSigningInAdmin(true);
    try {
      await signInWithEmail(email, password);
      toast({ title: t.loginSuccess });
    } catch (error: any) {
      let message = t.error;
      if (error.code === "auth/user-not-found" || error.code === "auth/wrong-password" || error.code === "auth/invalid-credential") {
        message = t.invalidCredentials;
      } else if (error.code === "auth/invalid-email") {
        message = t.invalidEmail;
      } else if (error.code === "auth/too-many-requests") {
        message = t.tooManyAttempts;
      }
      toast({ 
        title: t.loginFailed, 
        description: message,
        variant: "destructive" 
      });
    } finally {
      setIsSigningInAdmin(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!code.trim()) {
      toast({ 
        title: t.pleaseFillAllFields, 
        variant: "destructive" 
      });
      return;
    }

    setIsSigningInCode(true);
    try {
      await signInWithCode(code);
      toast({ title: t.loginSuccess });
    } catch (error: any) {
      const message = error.message === "codeNotFound" ? t.codeNotFound : t.error;
      toast({ 
        title: t.loginFailed, 
        description: message,
        variant: "destructive" 
      });
    } finally {
      setIsSigningInCode(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-lg bg-muted" />
          <div className="h-4 w-32 rounded bg-muted" />
        </div>
      </div>
    );
  }

  return (
    <div 
      className="relative min-h-screen flex items-start justify-end px-6 sm:px-10 md:px-16 py-8 sm:py-12 md:py-16"
      style={{
        backgroundImage: `url(${loginBgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <Card className="relative z-10 w-full max-w-sm sm:max-w-md border-card-border bg-background/95 backdrop-blur-sm shadow-2xl">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto flex h-20 w-20 items-center justify-center">
            <img src={logoImage} alt="7J English Center" className="h-20 w-20 object-contain" />
          </div>
          <div>
            <CardTitle className="text-2xl font-bold">7J English Center</CardTitle>
            <CardDescription className="mt-2">
              {t.loginDescription}
            </CardDescription>
            <p className="text-xs text-muted-foreground">V.2.0.4</p>
          </div>
        </CardHeader>
        
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="code" className="flex items-center gap-2" data-testid="tab-code-login">
                <User className="h-4 w-4" />
                {t.studentTeacherLogin}
              </TabsTrigger>
              <TabsTrigger value="admin" className="flex items-center gap-2" data-testid="tab-admin-login">
                <ShieldCheck className="h-4 w-4" />
                {t.adminLogin}
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="code" className="mt-6">
              <form onSubmit={handleCodeSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="code">{t.enterCode}</Label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="code"
                      type="text"
                      placeholder={t.codePlaceholder}
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="pl-10 uppercase"
                      disabled={isSigningInCode}
                      autoComplete="off"
                      data-testid="input-code"
                    />
                  </div>
                </div>
                
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSigningInCode}
                  data-testid="button-code-signin"
                >
                  {isSigningInCode ? (
                    <>
                      <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                      {t.loggingIn}
                    </>
                  ) : (
                    t.login
                  )}
                </Button>
              </form>
            </TabsContent>
            
            <TabsContent value="admin" className="mt-6">
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">{t.email}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder={t.emailPlaceholder}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                      disabled={isSigningInAdmin}
                      data-testid="input-email"
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="password">{t.password}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      placeholder={t.password}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                      disabled={isSigningInAdmin}
                      data-testid="input-password"
                    />
                  </div>
                </div>
                
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSigningInAdmin}
                  data-testid="button-signin"
                >
                  {isSigningInAdmin ? (
                    <>
                      <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                      {t.loggingIn}
                    </>
                  ) : (
                    t.login
                  )}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

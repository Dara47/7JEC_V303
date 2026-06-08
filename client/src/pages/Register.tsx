import { useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Mail, Lock, User, MapPin } from "lucide-react";
import logoImage from "@assets/Gemini_Generated_Image_7ybt4s7ybt4s7ybt-removebg-preview_1767249989759.png";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { registerWithEmail } from "@/lib/firebase";
import { doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { generateStudentCode, generateTeacherCode } from "@/lib/firestore";
import type { UserRole } from "@shared/schema";

export default function Register() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [isRegistering, setIsRegistering] = useState(false);
  
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [nickname, setNickname] = useState("");
  const [age, setAge] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [location, setLocation] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password || !displayName || !nickname) {
      toast({ 
        title: t.pleaseFillAllFields, 
        variant: "destructive" 
      });
      return;
    }

    if (password !== confirmPassword) {
      toast({ 
        title: t.passwordMismatch, 
        variant: "destructive" 
      });
      return;
    }

    if (password.length < 6) {
      toast({ 
        title: t.passwordMinLength, 
        variant: "destructive" 
      });
      return;
    }

    if (role === "teacher" && !location) {
      toast({ 
        title: t.pleaseEnterLocation, 
        variant: "destructive" 
      });
      return;
    }

    setIsRegistering(true);
    try {
      const userCredential = await registerWithEmail(email, password);
      const uid = userCredential.user.uid;

      await setDoc(doc(db, "users", uid), {
        uid,
        email,
        displayName,
        role,
        status: "pending",
        createdAt: new Date().toISOString(),
      });

      if (role === "student") {
        const studentCode = await generateStudentCode();
        await setDoc(doc(db, "students", uid), {
          id: uid,
          uid,
          studentCode,
          displayName,
          nickname,
          age: age ? parseInt(age) : null,
          teacherId: null,
          scheduleDay: null,
          scheduleTime: null,
          totalClasses: 20,
          completedClasses: 0,
          status: "active",
          createdAt: new Date().toISOString(),
        });
      } else if (role === "teacher") {
        const teacherCode = await generateTeacherCode();
        await setDoc(doc(db, "teachers", uid), {
          id: uid,
          uid,
          teacherCode,
          displayName,
          nickname,
          age: age ? parseInt(age) : null,
          location,
          googleMeetLink: null,
          status: "active",
          createdAt: new Date().toISOString(),
        });
      }

      toast({ title: t.waitingApproval });
      navigate("/");
    } catch (error: any) {
      let message = t.error;
      if (error.code === "auth/email-already-in-use") {
        message = t.emailInUse;
      } else if (error.code === "auth/invalid-email") {
        message = t.invalidEmail;
      } else if (error.code === "auth/weak-password") {
        message = t.weakPassword;
      }
      toast({ 
        title: t.registerFailed, 
        description: message,
        variant: "destructive" 
      });
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-md border-card-border">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center">
            <img src={logoImage} alt="7J English Center" className="h-16 w-16 object-contain" />
          </div>
          <div>
            <CardTitle className="text-xl font-bold">{t.register}</CardTitle>
            <CardDescription className="mt-1">
              {t.registerDescription}
            </CardDescription>
          </div>
        </CardHeader>
        
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role">{t.userType}</Label>
              <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
                <SelectTrigger data-testid="select-role">
                  <SelectValue placeholder={t.selectType} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">{t.student}</SelectItem>
                  <SelectItem value="teacher">{t.teacher}</SelectItem>
                </SelectContent>
              </Select>
            </div>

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
                  disabled={isRegistering}
                  data-testid="input-email"
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-3">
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
                    disabled={isRegistering}
                    data-testid="input-password"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t.confirmPassword}</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder={t.confirm}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pl-10"
                    disabled={isRegistering}
                    data-testid="input-confirm-password"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="displayName">{t.fullName}</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="displayName"
                  type="text"
                  placeholder={t.fullName}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="pl-10"
                  disabled={isRegistering}
                  data-testid="input-displayname"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="nickname">{t.nickname}</Label>
                <Input
                  id="nickname"
                  type="text"
                  placeholder={t.nickname}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  disabled={isRegistering}
                  data-testid="input-nickname"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="age">{t.age}</Label>
                <Input
                  id="age"
                  type="number"
                  placeholder={t.age}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  disabled={isRegistering}
                  data-testid="input-age"
                />
              </div>
            </div>

            {role === "teacher" && (
              <div className="space-y-2">
                <Label htmlFor="location">{t.teachingLocation}</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="location"
                    type="text"
                    placeholder={t.teachingLocationPlaceholder}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="pl-10"
                    disabled={isRegistering}
                    data-testid="input-location"
                  />
                </div>
              </div>
            )}
            
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isRegistering}
              data-testid="button-register"
            >
              {isRegistering ? (
                <>
                  <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                  {t.registering}
                </>
              ) : (
                t.register
              )}
            </Button>

            <div className="text-center">
              <Button
                type="button"
                variant="ghost"
                onClick={() => navigate("/")}
                data-testid="link-login"
              >
                {t.alreadyHaveAccount}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

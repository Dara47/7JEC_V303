import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser 
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { logLoginAttendance, getStudentByUid, getTeacherByUid, getStudentByCode, getTeacherByCode, getAdminConfig } from "@/lib/firestore";
import type { User, UserRole, Student, Teacher } from "@shared/schema";

const CODE_SESSION_KEY = "7j_code_session";

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  user: User | null;
  student: Student | null;
  teacher: Teacher | null;
  loading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithCode: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUserRole: (role: UserRole) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [loading, setLoading] = useState(true);
  const [codeSession, setCodeSession] = useState<{ code: string; role: "student" | "teacher" } | null>(null);
  const lastLoggedDate = useRef<string | null>(null);

  const loadUser = async (fbUser: FirebaseUser) => {
    const email = fbUser.email?.toLowerCase() || "";
    const adminConfig = await getAdminConfig();
    const isAdmin = adminConfig.adminEmails.includes(email);

    try {
      const userDoc = await getDoc(doc(db, "users", fbUser.uid));
      
      let userData: User;
      
      if (userDoc.exists()) {
        userData = userDoc.data() as User;
        
        if (isAdmin && userData.role !== "admin") {
          userData.role = "admin";
          userData.status = "active";
          await setDoc(doc(db, "users", fbUser.uid), userData);
        }
      } else {
        // New user - create document (omit photoURL if null to avoid Firestore undefined error)
        const baseUserData: Record<string, unknown> = {
          uid: fbUser.uid,
          email: fbUser.email || "",
          displayName: fbUser.displayName || (isAdmin ? "Admin" : "User"),
          role: isAdmin ? "admin" : "student",
          status: isAdmin ? "active" : "pending",
          createdAt: new Date().toISOString(),
        };
        if (fbUser.photoURL) {
          baseUserData.photoURL = fbUser.photoURL;
        }
        await setDoc(doc(db, "users", fbUser.uid), baseUserData);
        userData = baseUserData as User;
      }
      
      setUser(userData);
      
      // Fetch role-specific data based on actual role from Firestore
      if (userData.role === "student") {
        setTeacher(null);
        try {
          const studentData = await getStudentByUid(fbUser.uid);
          setStudent(studentData);
          
          // Log attendance for every login (Thailand timezone handled in logLoginAttendance)
          if (studentData && studentData.studentCode) {
            logLoginAttendance(fbUser.uid, userData.displayName, studentData.studentCode, "student").catch(console.error);
          }
        } catch (e) {
          console.error("Error fetching student data:", e);
          setStudent(null);
        }
      } else if (userData.role === "teacher") {
        setStudent(null);
        try {
          const teacherData = await getTeacherByUid(fbUser.uid);
          setTeacher(teacherData);
          
          // Log attendance for every login (Thailand timezone handled in logLoginAttendance)
          if (teacherData && teacherData.teacherCode) {
            logLoginAttendance(fbUser.uid, userData.displayName, teacherData.teacherCode, "teacher").catch(console.error);
          }
        } catch (e) {
          console.error("Error fetching teacher data:", e);
          setTeacher(null);
        }
      } else {
        // Admin - no role-specific data needed
        setStudent(null);
        setTeacher(null);
      }
    } catch (error) {
      console.error("Firestore error:", error);
      // On complete failure, set minimal fallback but preserve existing data if available
      const fallbackUser: User = {
        uid: fbUser.uid,
        email: fbUser.email || "",
        displayName: fbUser.displayName || (isAdmin ? "Admin" : "User"),
        photoURL: fbUser.photoURL || undefined,
        role: isAdmin ? "admin" : "student",
        status: isAdmin ? "active" : "pending",
        createdAt: new Date().toISOString(),
      };
      setUser(fallbackUser);
      setStudent(null);
      setTeacher(null);
    }
  };

  // Load code-based session from localStorage
  const loadCodeSession = async (code: string, role: "student" | "teacher") => {
    try {
      if (role === "student") {
        const studentData = await getStudentByCode(code);
        if (studentData && studentData.status === "active") {
          // Ensure student has proper id (use doc ID as uid for consistency)
          const studentId = studentData.id;
          const normalizedStudent: Student = {
            ...studentData,
            id: studentId,
            uid: studentData.uid || studentId,
            createdAt: studentData.createdAt || new Date().toISOString(),
          };
          
          const userData: User = {
            uid: studentId,
            email: "",
            displayName: normalizedStudent.displayName,
            role: "student",
            status: "active",
            createdAt: normalizedStudent.createdAt,
          };
          setUser(userData);
          setStudent(normalizedStudent);
          setTeacher(null);
          setCodeSession({ code, role });
          
          // Log attendance for every login (Thailand timezone handled in logLoginAttendance)
          logLoginAttendance(studentId, normalizedStudent.displayName, normalizedStudent.studentCode, "student").catch(console.error);
          return true;
        }
      } else if (role === "teacher") {
        const teacherData = await getTeacherByCode(code);
        if (teacherData && teacherData.status === "active") {
          // Ensure teacher has proper id (use doc ID as uid for consistency)
          const teacherId = teacherData.id;
          const normalizedTeacher: Teacher = {
            ...teacherData,
            id: teacherId,
            uid: teacherData.uid || teacherId,
            createdAt: teacherData.createdAt || new Date().toISOString(),
          };
          
          const userData: User = {
            uid: teacherId,
            email: "",
            displayName: normalizedTeacher.displayName,
            role: "teacher",
            status: "active",
            createdAt: normalizedTeacher.createdAt,
          };
          setUser(userData);
          setTeacher(normalizedTeacher);
          setStudent(null);
          setCodeSession({ code, role });
          
          // Log attendance for every login (Thailand timezone handled in logLoginAttendance)
          logLoginAttendance(teacherId, normalizedTeacher.displayName, normalizedTeacher.teacherCode, "teacher").catch(console.error);
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error("Error loading code session:", error);
      return false;
    }
  };

  useEffect(() => {
    // Check for saved code session
    const savedSession = localStorage.getItem(CODE_SESSION_KEY);
    
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      
      if (fbUser) {
        // Firebase user takes priority
        await loadUser(fbUser);
        setLoading(false);
      } else if (savedSession) {
        // Try to restore code-based session
        try {
          const session = JSON.parse(savedSession);
          const success = await loadCodeSession(session.code, session.role);
          if (!success) {
            localStorage.removeItem(CODE_SESSION_KEY);
          }
        } catch (e) {
          localStorage.removeItem(CODE_SESSION_KEY);
        }
        setLoading(false);
      } else {
        // No Firebase user and no saved session
        setUser(null);
        setStudent(null);
        setTeacher(null);
        lastLoggedDate.current = null;
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const refreshUser = async () => {
    if (firebaseUser) {
      await loadUser(firebaseUser);
    } else if (codeSession) {
      await loadCodeSession(codeSession.code, codeSession.role);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      console.error("Error signing in:", error);
      throw error;
    }
  };

  const signInWithCode = async (code: string) => {
    const upperCode = code.toUpperCase().trim();
    
    // Determine role from code prefix
    let role: "student" | "teacher";
    if (upperCode.startsWith("S")) {
      role = "student";
    } else if (upperCode.startsWith("T")) {
      role = "teacher";
    } else {
      throw new Error("codeNotFound");
    }
    
    const success = await loadCodeSession(upperCode, role);
    if (success) {
      localStorage.setItem(CODE_SESSION_KEY, JSON.stringify({ code: upperCode, role }));
    } else {
      throw new Error("codeNotFound");
    }
  };

  const signOut = async () => {
    try {
      // Clear code session if exists
      localStorage.removeItem(CODE_SESSION_KEY);
      setCodeSession(null);
      
      // Sign out from Firebase if applicable
      if (firebaseUser) {
        await firebaseSignOut(auth);
      }
      
      setUser(null);
      setStudent(null);
      setTeacher(null);
      lastLoggedDate.current = null;
    } catch (error) {
      console.error("Error signing out:", error);
      throw error;
    }
  };

  const updateUserRole = async (role: UserRole) => {
    if (!firebaseUser || !user) return;
    
    const updatedUser = { ...user, role, status: "active" as const };
    await setDoc(doc(db, "users", firebaseUser.uid), updatedUser);
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider value={{ 
      firebaseUser, 
      user, 
      student,
      teacher,
      loading,
      signInWithEmail,
      signInWithCode,
      signOut,
      updateUserRole,
      refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

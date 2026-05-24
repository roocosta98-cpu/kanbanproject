import { createContext, useContext, useEffect, useState } from 'react';
import { 
  onAuthStateChanged, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role: 'super_admin' | 'org_admin' | 'org_user' | 'admin' | 'user';
  organizationId?: string | null;
  organizationName?: string | null;
}

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  error: string | null;
  loginWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => setError(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && firebaseUser.email) {
        const emailKey = firebaseUser.email.toLowerCase();
        
        try {
          const isSuperAdmin = emailKey === 'roocosta98@gmail.com';
          // 1. Busca o e-mail na whitelist (invited_users)
          const inviteDoc = await getDoc(doc(db, 'invited_users', emailKey));
          
          // 2. Busca o perfil do usuário existente no Firestore
          const userRef = doc(db, 'users', firebaseUser.uid);
          const userDoc = await getDoc(userRef);
          const userData = userDoc.exists() ? userDoc.data() : {};
          
          const inviteData = inviteDoc.exists() ? inviteDoc.data() : {};
          const role = isSuperAdmin ? 'super_admin' : (inviteData.role || userData.role || 'org_user');
          const name = inviteData.name || firebaseUser.displayName || userData.displayName || (isSuperAdmin ? 'Roocosta' : 'Usuário');
          
          // O organizationId pode vir da whitelist (se convidado manualmente) ou do próprio perfil (se aceitou o link)
          const organizationId = inviteData.organizationId || userData.organizationId || null;
          const organizationName = inviteData.organizationName || userData.organizationName || null;
          
          const newUser: UserProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: name,
            photoURL: firebaseUser.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`,
            role,
            organizationId,
            organizationName
          };

          // Registra/Atualiza a entrada do usuário
          await setDoc(userRef, {
            ...newUser,
            lastLogin: serverTimestamp()
          });

          setUser(newUser);
          setError(null);
        } catch (err: any) {
          console.error("Erro na validação do usuário:", err);
          await signOut(auth);
          setUser(null);
          setError("Erro ao autenticar. Tente novamente mais tarde.");
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      setLoading(true);
      setError(null);
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      console.error(err);
      let msg = "Erro ao fazer login. Verifique suas credenciais.";
      if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        msg = "E-mail ou senha incorretos.";
      } else if (err.code === 'auth/invalid-email') {
        msg = "E-mail inválido.";
      }
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    const emailKey = email.trim().toLowerCase();
    try {
      setLoading(true);
      setError(null);

      // Cria o usuário em Auth diretamente (aberto a qualquer e-mail)
      const userCredential = await createUserWithEmailAndPassword(auth, emailKey, password);
      
      // Atualiza o perfil no Firebase Auth
      await updateProfile(userCredential.user, {
        displayName: name.trim()
      });

    } catch (err: any) {
      console.error(err);
      let msg = "Erro ao cadastrar usuário.";
      if (err.code === 'auth/email-already-in-use') {
        msg = "Este e-mail já está cadastrado.";
      } else if (err.code === 'auth/weak-password') {
        msg = "A senha deve ter pelo menos 6 caracteres.";
      } else if (err.message) {
        msg = err.message;
      }
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, loading, error, loginWithGoogle, signInWithEmail, signUpWithEmail, logout, clearError }}>
      {children}
    </AuthContext.Provider>
  );
};

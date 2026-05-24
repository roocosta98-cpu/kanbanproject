import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { KanbanSquare, Mail, Lock, User, LogIn, UserPlus } from 'lucide-react';

export const Login: React.FC = () => {
  const { loginWithGoogle, signInWithEmail, signUpWithEmail, error: authError, clearError } = useAuth();
  
  // View states: 'signin' | 'signup'
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setLocalError(null);
    clearError();
    try {
      await loginWithGoogle();
    } catch (err: any) {
      console.error(err);
      setLocalError('Erro ao fazer login com Google. Verifique sua conexão.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setLocalError(null);
    clearError();

    if (!email.trim() || !password) {
      setLocalError('Por favor, preencha todos os campos obrigatórios.');
      setIsLoading(false);
      return;
    }

    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else {
        if (!name.trim()) {
          setLocalError('Por favor, informe seu nome completo.');
          setIsLoading(false);
          return;
        }
        await signUpWithEmail(name.trim(), email.trim(), password);
        alert('Conta criada com sucesso! Você já está logado no sistema.');
      }
    } catch (err: any) {
      console.error(err);
      setLocalError(err.message || 'Ocorreu um erro no processo. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  const activeError = localError || authError;

  return (
    <div style={{ 
      height: '100vh', 
      width: '100vw', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center', 
      background: 'radial-gradient(circle at top right, rgba(99, 102, 241, 0.15), transparent), radial-gradient(circle at bottom left, rgba(139, 92, 246, 0.15), transparent), var(--bg-main)'
    }}>
      <div style={{
        background: 'var(--bg-card)', 
        padding: '2.5rem', 
        borderRadius: '16px', 
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-lg)', 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        gap: '1.25rem',
        maxWidth: '420px', 
        width: '90%', 
        textAlign: 'center',
        backdropFilter: 'blur(10px)'
      }}>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <KanbanSquare size={36} color="var(--accent)" />
          <span style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.02em', background: 'linear-gradient(135deg, #fff, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            NoteThink
          </span>
        </div>

        <div style={{ marginBottom: '0.5rem' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {mode === 'signin' ? 'Bem-vindo de volta!' : 'Crie sua conta'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
            {mode === 'signin' ? 'Insira suas credenciais para entrar.' : 'Crie sua conta para começar.'}
          </p>
        </div>

        {(() => {
          const params = new URLSearchParams(window.location.search);
          const orgNameParam = params.get('orgName');
          if (orgNameParam) {
            return (
              <div style={{ 
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15), rgba(139, 92, 246, 0.15))', 
                border: '1px solid rgba(59, 130, 246, 0.3)',
                padding: '0.8rem 1rem', 
                borderRadius: '8px', 
                color: '#fff', 
                fontSize: '0.85rem',
                width: '100%',
                textAlign: 'left',
                lineHeight: 1.4
              }}>
                🌟 Você foi convidado para a organização <strong>{orgNameParam}</strong>! Faça login ou crie uma conta para aceitar o convite e acessar.
              </div>
            );
          }
          return null;
        })()}

        {activeError && (
          <div style={{ 
            color: 'var(--danger)', 
            fontSize: '0.8rem', 
            background: 'rgba(239, 68, 68, 0.08)', 
            padding: '0.75rem', 
            borderRadius: '8px',
            border: '1px solid rgba(239, 68, 68, 0.15)',
            width: '100%',
            textAlign: 'left'
          }}>
            {activeError}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {mode === 'signup' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', textAlign: 'left' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Nome Completo</label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <User size={16} style={{ position: 'absolute', left: '12px', color: 'var(--text-secondary)' }} />
                <input 
                  type="text"
                  placeholder="Seu nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.75rem 0.75rem 0.75rem 2.5rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'rgba(255,255,255,0.02)',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    fontSize: '0.9rem'
                  }}
                  required
                />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', textAlign: 'left' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Endereço de E-mail</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Mail size={16} style={{ position: 'absolute', left: '12px', color: 'var(--text-secondary)' }} />
              <input 
                type="email"
                placeholder="seuemail@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.75rem 0.75rem 0.75rem 2.5rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'rgba(255,255,255,0.02)',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  fontSize: '0.9rem'
                }}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', textAlign: 'left' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Senha de Acesso</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Lock size={16} style={{ position: 'absolute', left: '12px', color: 'var(--text-secondary)' }} />
              <input 
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.75rem 0.75rem 0.75rem 2.5rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'rgba(255,255,255,0.02)',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  fontSize: '0.9rem'
                }}
                required
              />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={isLoading}
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.85rem', justifyContent: 'center', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}
          >
            {mode === 'signin' ? <LogIn size={18} /> : <UserPlus size={18} />}
            <span style={{ fontWeight: 600 }}>{isLoading ? 'Carregando...' : (mode === 'signin' ? 'Entrar' : 'Cadastrar e Entrar')}</span>
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', width: '100%', margin: '0.5rem 0' }}>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
          <span style={{ padding: '0 0.75rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>OU</span>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>

        <button 
          onClick={handleGoogleLogin} 
          disabled={isLoading}
          className="btn"
          style={{ width: '100%', padding: '0.85rem', justifyContent: 'center', background: '#fff', color: '#000', display: 'flex', alignItems: 'center', gap: '0.75rem', border: '1px solid #ddd' }}
        >
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="G" style={{ width: 18 }} />
          <span style={{ fontWeight: 600 }}>Entrar com o Google</span>
        </button>

        <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          {mode === 'signin' ? (
            <span>
              Não tem uma senha ainda?{' '}
              <button 
                onClick={() => { setMode('signup'); setLocalError(null); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 600, padding: 0 }}
              >
                Cadastrar-se
              </button>
            </span>
          ) : (
            <span>
              Já possui uma conta?{' '}
              <button 
                onClick={() => { setMode('signin'); setLocalError(null); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 600, padding: 0 }}
              >
                Fazer Login
              </button>
            </span>
          )}
        </div>

      </div>
    </div>
  );
};

import { useState, useEffect } from 'react';
import { KanbanProvider } from './context/KanbanContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/Header';
import { KanbanBoard } from './components/KanbanBoard';
import { ProjectSidebar } from './components/ProjectSidebar';
import { Login } from './components/Login';
import { AdminPanel } from './components/AdminPanel';
import { GlobalTasksPanel } from './components/GlobalTasksPanel';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase/config';
import './index.css';

const AuthenticatedApp = () => {
  const { user, loading } = useAuth();
  const [currentTab, setCurrentTab] = useState<'kanban' | 'admin'>('kanban');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isTasksPanelOpen, setIsTasksPanelOpen] = useState(false);

  const handleTabChange = (tab: 'kanban' | 'admin') => {
    setCurrentTab(tab);
    setIsMobileSidebarOpen(false); // Garante que não fique fixo/aberto ao voltar
  };

  useEffect(() => {
    if (!user) return;

    const params = new URLSearchParams(window.location.search);
    const orgId = params.get('orgId');
    const orgName = params.get('orgName');

    if (orgId && orgName) {
      const linkOrganization = async () => {
        try {
          // 1. Atualiza dados do usuário no Firestore
          const userRef = doc(db, 'users', user.uid);
          await updateDoc(userRef, {
            organizationId: orgId,
            organizationName: orgName
          });

          alert(`Sucesso: Você agora faz parte da organização "${orgName}"!`);
          
          // Limpa os parâmetros da URL para evitar loops e recarrega para sincronizar o context
          window.history.replaceState({}, document.title, window.location.pathname);
          window.location.reload();
        } catch (err) {
          console.error("Erro ao vincular à organização:", err);
          alert("Erro ao aceitar convite da organização. Fale com o administrador.");
        }
      };

      linkOrganization();
    }
  }, [user]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', width: '100vw', background: 'var(--bg-main)' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <KanbanProvider>
      <div className="kanban-layout">
        <Header 
          currentTab={currentTab} 
          setCurrentTab={handleTabChange} 
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(prev => !prev)} 
          onToggleTasksPanel={() => setIsTasksPanelOpen(prev => !prev)}
        />
        
        {currentTab === 'kanban' ? (
          <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
            <ProjectSidebar 
              isMobileOpen={isMobileSidebarOpen} 
              onCloseMobile={() => setIsMobileSidebarOpen(false)} 
            />
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
              <KanbanBoard />
            </div>
          </div>
        ) : (
          <AdminPanel onSwitchToKanban={() => handleTabChange('kanban')} />
        )}

        {isTasksPanelOpen && (
          <GlobalTasksPanel onClose={() => setIsTasksPanelOpen(false)} />
        )}
      </div>
    </KanbanProvider>
  );
};

function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

export default App;

import React, { useState } from 'react';
import { KanbanSquare, Shield, LogOut, Menu, Bell, AtSign, MessageSquare, UserPlus, Check, ListTodo } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useKanban } from '../context/KanbanContext';

interface HeaderProps {
  currentTab: 'kanban' | 'admin';
  setCurrentTab: (tab: 'kanban' | 'admin') => void;
  onToggleMobileSidebar?: () => void;
  onToggleTasksPanel?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ 
  currentTab, 
  setCurrentTab, 
  onToggleMobileSidebar,
  onToggleTasksPanel 
}) => {
  const { user, logout } = useAuth();
  const { 
    currentProject, 
    notifications, 
    unreadNotificationsCount, 
    markNotificationAsRead, 
    markAllNotificationsAsRead 
  } = useKanban();

  const [isNotifOpen, setIsNotifOpen] = useState(false);

  return (
    <header className="kanban-header">
      <div className="header-brand">
        {currentTab === 'kanban' && onToggleMobileSidebar && (
          <button 
            className="mobile-menu-btn"
            onClick={onToggleMobileSidebar}
            title="Abrir Menu de Projetos"
          >
            <Menu size={20} />
          </button>
        )}

        <KanbanSquare size={28} color="#60a5fa" className="logo-icon" />
        <h1 className="logo-text">NoteThink</h1>
        
        {currentTab === 'kanban' && currentProject && (
          <>
            <span className="logo-pipe">|</span>
            <span className="project-pill">
              {currentProject.name}
            </span>
          </>
        )}
      </div>

      <nav className="header-nav">
        <button 
          className={`btn ${currentTab === 'kanban' ? 'btn-primary' : 'glass-btn'}`}
          onClick={() => setCurrentTab('kanban')}
        >
          Meu Kanban
        </button>
        
        {currentTab === 'kanban' && onToggleTasksPanel && (
          <button 
            className="btn glass-btn nav-btn-icon"
            onClick={onToggleTasksPanel}
          >
            <ListTodo size={16} /> <span className="nav-text">Painel de Demandas</span>
          </button>
        )}
        
        {(user?.role === 'admin' || user?.role === 'super_admin' || user?.role === 'org_admin') && (
          <button 
            className={`btn ${currentTab === 'admin' ? 'btn-primary' : 'glass-btn'} nav-btn-icon`}
            onClick={() => setCurrentTab('admin')}
          >
            <Shield size={16} /> <span className="nav-text">Painel Admin</span>
          </button>
        )}
      </nav>

      <div className="header-actions">
        <span className="user-greeting">
          Olá, {user?.displayName?.split(' ')[0] || 'Usuário'}
        </span>
        {user?.photoURL && (
          <img src={user.photoURL} alt="Avatar" className="user-avatar" />
        )}

        {/* Notificações Bell Icon */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <button 
            className="btn-icon" 
            onClick={() => setIsNotifOpen(!isNotifOpen)} 
            title="Notificações"
            style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Bell size={18} />
            {unreadNotificationsCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-4px',
                right: '-4px',
                background: '#ef4444',
                color: 'white',
                fontSize: '0.65rem',
                fontWeight: 700,
                borderRadius: '50%',
                padding: '1px 4px',
                minWidth: '15px',
                height: '15px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)',
                animation: 'pulse 1.5s infinite'
              }}>
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Notificações Panel */}
          {isNotifOpen && (
            <div className="notifications-dropdown">
              <div className="notifications-header">
                <h3>Notificações</h3>
                {unreadNotificationsCount > 0 && (
                  <button 
                    onClick={() => markAllNotificationsAsRead()} 
                    className="mark-all-btn"
                  >
                    Marcar todas como lidas
                  </button>
                )}
              </div>

              <div className="notifications-list">
                {notifications.length === 0 ? (
                  <div className="no-notifications">Você não tem notificações.</div>
                ) : (
                  notifications.map((n) => (
                    <div 
                      key={n.id} 
                      className={`notification-item ${!n.read ? 'unread' : ''}`}
                      onClick={() => markNotificationAsRead(n.id)}
                    >
                      <div className="notification-icon">
                        {n.type === 'project_invite' && <UserPlus size={16} color="#60a5fa" />}
                        {n.type === 'mention_desc' && <AtSign size={16} color="#f59e0b" />}
                        {n.type === 'mention_comment' && <MessageSquare size={16} color="#10b981" />}
                      </div>
                      <div className="notification-content">
                        <p className="notification-msg">{n.message}</p>
                        <span className="notification-time">
                          {n.createdAt?.toDate 
                            ? n.createdAt.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) 
                            : 'Agora'}
                        </span>
                      </div>
                      <div className="notification-actions">
                        {!n.read && (
                          <button 
                            className="notif-action-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              markNotificationAsRead(n.id);
                            }}
                            title="Marcar como lida"
                          >
                            <Check size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button className="btn-icon danger-icon" onClick={logout} title="Sair do Sistema">
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
};

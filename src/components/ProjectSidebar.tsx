import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useKanban } from '../context/KanbanContext';
import { useAuth } from '../context/AuthContext';
import { Users, Share2, Eye, Edit2, X, Plus, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';

interface ProjectSidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const ProjectSidebar: React.FC<ProjectSidebarProps> = ({ isMobileOpen = false, onCloseMobile }) => {
  const { user } = useAuth();
  const {
    projects,
    currentProject,
    projectMembers,
    projectRole,
    selectProject,
    createNewProject,
    shareCurrentProject,
    unshareCurrentProject,
    removeCurrentProject,
    editProjectName
  } = useKanban();

  const isOwner = projectRole === 'owner';

  // Filter projects by ownership and membership
  const myProjects = projects.filter(p => p.ownerEmail.toLowerCase() === user?.email?.toLowerCase());
  
  const sharedProjects = projects.filter(p => {
    const isOwner = p.ownerEmail.toLowerCase() === user?.email?.toLowerCase();
    const isMember = p.memberEmails?.some(email => email.toLowerCase() === user?.email?.toLowerCase());
    return !isOwner && isMember;
  });


  const renderProjectList = (projectList: typeof projects, emptyText: string) => {
    if (projectList.length === 0) {
      return (
        <span style={{ 
          fontSize: '0.85rem', 
          color: 'var(--text-secondary)', 
          fontStyle: 'italic',
          textAlign: (isCollapsed && !isMobile) ? 'center' : 'left',
          padding: isCollapsed ? '0' : '0.5rem 1rem'
        }}>
          {(isCollapsed && !isMobile) ? '—' : emptyText}
        </span>
      );
    }

    return projectList.map((p) => {
      const isActive = p.id === currentProject?.id;
      const initials = p.name.substring(0, 2).toUpperCase();
      
      if (isCollapsed && !isMobile) {
        return (
          <button
            key={p.id}
            onClick={() => selectProject(p.id)}
            title={p.name}
            style={{
              width: '40px',
              height: '40px',
              minWidth: '40px',
              borderRadius: '50%',
              background: isActive ? 'linear-gradient(135deg, #3b82f6, #8b5cf6)' : 'rgba(255,255,255,0.03)',
              border: isActive ? '2px solid #fff' : '1px solid var(--border)',
              color: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.8rem',
              transition: 'all 0.2s',
              boxShadow: isActive ? '0 0 10px rgba(59, 130, 246, 0.4)' : 'none',
              marginBottom: '0.25rem'
            }}
          >
            {initials}
          </button>
        );
      }

      return (
        <button
          key={p.id}
          onClick={() => {
            selectProject(p.id);
            if (isMobile && onCloseMobile) onCloseMobile();
          }}
          style={{
            width: '100%',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            background: isActive ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
            border: isActive ? '1px solid var(--accent)' : '1px solid transparent',
            color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
            textAlign: 'left',
            cursor: 'pointer',
            fontWeight: isActive ? 600 : 400,
            fontSize: '0.9rem',
            transition: 'all 0.2s',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '0.5rem' }}>{p.name}</span>
          {isActive && (
            <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
              {projectRole?.toUpperCase()}
            </span>
          )}
        </button>
      );
    });
  };

  // Resize listener to track mobile screens
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Collapse Sidebar state persisted in localStorage (desktop only)
  const [isCollapsed, setIsCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('sidebar-collapsed', String(next));
      return next;
    });
  };

  // Modais e inputs local state
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('viewer');

  const [isEditProjectNameOpen, setIsEditProjectNameOpen] = useState(false);
  const [editProjectNameInput, setEditProjectNameInput] = useState('');

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newProjectName.trim()) {
      try {
        await createNewProject(newProjectName.trim());
        setNewProjectName('');
        setIsNewProjectOpen(false);
      } catch (err) {
        alert("Erro ao criar projeto.");
      }
    }
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    try {
      await shareCurrentProject(cleanEmail, inviteRole);
      setInviteEmail('');
      alert(`Projeto compartilhado com ${cleanEmail} com sucesso!`);
    } catch (err: any) {
      alert(err || "Erro ao compartilhar.");
    }
  };

  const [unshareTargetEmail, setUnshareTargetEmail] = useState<string | null>(null);
  const [isConfirmDeleteProjectOpen, setIsConfirmDeleteProjectOpen] = useState(false);

  const confirmUnshare = async (email: string) => {
    try {
      await unshareCurrentProject(email);
      setUnshareTargetEmail(null);
    } catch (err: any) {
      console.error("Erro ao remover acesso:", err);
    }
  };

  const confirmDeleteProject = async () => {
    try {
      await removeCurrentProject();
      setIsConfirmDeleteProjectOpen(false);
    } catch (err: any) {
      console.error("Erro ao deletar projeto:", err);
    }
  };

  const handleEditProjectNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (editProjectNameInput.trim() && editProjectNameInput.trim() !== currentProject?.name) {
      try {
        await editProjectName(editProjectNameInput.trim());
        setIsEditProjectNameOpen(false);
      } catch (err) {
        console.error("Erro ao renomear projeto:", err);
      }
    }
  };

  const sidebarContent = (
    <div style={{
      position: isMobile ? 'fixed' : 'relative',
      left: 0,
      top: isMobile ? 0 : 'auto',
      bottom: isMobile ? 0 : 'auto',
      zIndex: isMobile ? 1000 : 'auto',
      width: isMobile ? '280px' : (isCollapsed ? '68px' : '260px'),
      minWidth: isMobile ? '280px' : (isCollapsed ? '68px' : '260px'),
      transform: isMobile ? (isMobileOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none',
      background: isMobile ? 'rgba(15, 23, 42, 0.98)' : 'rgba(15, 23, 42, 0.65)',
      borderRight: '1px solid var(--border)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      flexDirection: 'column',
      height: isMobile ? '100vh' : '100%', // Se adapta perfeitamente ao container flex no desktop
      padding: isMobile ? '1.5rem 1rem' : (isCollapsed ? '1.5rem 0.5rem' : '1.5rem 1rem'),
      justifyContent: 'space-between',
      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      overflow: 'visible'
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowY: 'auto', overflowX: 'hidden', flex: 1 }}>
        
        {/* Cabeçalho da Sidebar */}
        <div style={{ 
          display: 'flex', 
          flexDirection: (isCollapsed && !isMobile) ? 'column' : 'row',
          alignItems: 'center', 
          justifyContent: (isCollapsed && !isMobile) ? 'center' : 'space-between',
          gap: (isCollapsed && !isMobile) ? '1rem' : '0.5rem',
          width: '100%'
        }}>
          {(!isCollapsed || isMobile) && (
            <span style={{ 
              fontSize: '0.75rem', 
              fontWeight: 700, 
              color: 'var(--text-secondary)', 
              letterSpacing: '0.05em',
              whiteSpace: 'nowrap'
            }}>
              MEUS PROJETOS
            </span>
          )}
          
          <div style={{ 
            display: 'flex', 
            flexDirection: (isCollapsed && !isMobile) ? 'column' : 'row', 
            alignItems: 'center', 
            gap: '0.5rem' 
          }}>
            <button 
              onClick={() => setIsNewProjectOpen(true)}
              style={{ 
                background: (isCollapsed && !isMobile) ? 'rgba(255,255,255,0.03)' : 'transparent', 
                color: 'var(--accent)', 
                cursor: 'pointer', 
                display: 'flex', 
                alignItems: 'center',
                justifyContent: 'center',
                width: (isCollapsed && !isMobile) ? '32px' : 'auto',
                height: (isCollapsed && !isMobile) ? '32px' : 'auto',
                borderRadius: (isCollapsed && !isMobile) ? '50%' : 'none',
                border: (isCollapsed && !isMobile) ? '1px solid rgba(255,255,255,0.1)' : 'none'
              }}
              title="Criar Novo Projeto"
            >
              <Plus size={18} />
            </button>



            {/* Apenas exibe o botão de fechar a gaveta no mobile */}
            {isMobile && onCloseMobile && (
              <button 
                onClick={onCloseMobile}
                style={{ 
                  background: 'rgba(255,255,255,0.03)', 
                  border: '1px solid rgba(255,255,255,0.1)', 
                  color: 'var(--text-secondary)', 
                  cursor: 'pointer', 
                  display: 'flex', 
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  transition: 'all 0.2s'
                }}
                title="Fechar Menu"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Lista de Meus Projetos */}
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '0.5rem', 
          alignItems: (isCollapsed && !isMobile) ? 'center' : 'stretch' 
        }}>
          {renderProjectList(myProjects, 'Nenhum projeto próprio.')}
        </div>

        {/* Separador e Lista de Projetos Compartilhados */}
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '0.5rem', 
          alignItems: (isCollapsed && !isMobile) ? 'center' : 'stretch',
          marginTop: '1.5rem'
        }}>
          {(!isCollapsed || isMobile) ? (
            <span style={{ 
              fontSize: '0.75rem', 
              fontWeight: 700, 
              color: 'var(--text-secondary)', 
              letterSpacing: '0.05em',
              whiteSpace: 'nowrap',
              marginBottom: '0.25rem'
            }}>
              COMPARTILHADOS COMIGO
            </span>
          ) : (
            <div style={{ height: '1px', background: 'var(--border)', margin: '0.5rem 0', width: '24px' }} />
          )}
          {renderProjectList(sharedProjects, 'Nenhum projeto compartilhado.')}
        </div>


        {/* Informações e Membros do Projeto Atual */}
        {currentProject && !isMobile && !isCollapsed && (
          <div style={{ 
            marginTop: '1rem', 
            paddingTop: '1.5rem', 
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>{currentProject.name}</h4>
                {isOwner && (
                  <button 
                    onClick={() => {
                      setEditProjectNameInput(currentProject.name);
                      setIsEditProjectNameOpen(true);
                    }}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.15rem', display: 'flex', alignItems: 'center' }}
                    title="Renomear Projeto"
                  >
                    <Edit2 size={12} />
                  </button>
                )}
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginTop: '0.35rem', lineHeight: 1.4 }}>
                <strong>Criado por:</strong> {currentProject.creatorName || currentProject.ownerEmail.split('@')[0]}<br/>
                <strong>Dono:</strong> {currentProject.ownerEmail}
              </span>
            </div>

            {/* Ações do Projeto */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%' }}>
              <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                <button 
                  onClick={() => setIsShareOpen(true)}
                  className="btn" 
                  style={{ flex: 1, padding: '0.4rem', justifyContent: 'center', background: projectRole === 'owner' ? 'var(--accent)' : 'rgba(255,255,255,0.05)', color: '#fff', border: projectRole === 'owner' ? 'none' : '1px solid var(--border)' }}
                >
                  <Users size={14} /> {projectRole === 'owner' ? 'Compartilhar' : 'Ver Membros'}
                </button>
                {projectRole === 'owner' && (
                  <button 
                    onClick={() => setIsConfirmDeleteProjectOpen(true)}
                    className="btn" 
                    style={{ padding: '0.4rem', color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                    title="Excluir Projeto"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              
              {projectRole !== 'owner' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.4rem 0.6rem', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
                  {projectRole === 'viewer' ? <Eye size={14} color="#f59e0b" /> : <Edit2 size={14} color="#10b981" />}
                  <span>Modo: {projectRole === 'viewer' ? 'Apenas Leitura (Viewer)' : 'Edição Concedida (Editor)'}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Informações Resumidas do Projeto Atual (Collapsed state - Desktop only) */}
        {currentProject && isCollapsed && !isMobile && (
          <div style={{ 
            marginTop: '0.5rem', 
            paddingTop: '1rem', 
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            {projectRole === 'owner' ? (
              <button 
                onClick={() => setIsShareOpen(true)}
                style={{ 
                  background: 'rgba(255,255,255,0.03)', 
                  border: '1px solid rgba(255,255,255,0.1)', 
                  color: 'var(--accent)', 
                  cursor: 'pointer', 
                  display: 'flex', 
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  transition: 'all 0.2s'
                }}
                title={`Compartilhar ${currentProject.name}`}
              >
                <Share2 size={14} />
              </button>
            ) : (
              <div 
                style={{ color: 'var(--text-secondary)', display: 'flex', justifyContent: 'center' }} 
                title={projectRole === 'viewer' ? 'Modo Leitura' : 'Modo Edição'}
              >
                {projectRole === 'viewer' ? <Eye size={16} /> : <Edit2 size={16} />}
              </div>
            )}
          </div>
        )}

        {/* Informações Completas do Projeto Atual (Mobile Drawer Footer) */}
        {currentProject && isMobile && (
          <div style={{ 
            marginTop: '1rem', 
            paddingTop: '1.5rem', 
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>{currentProject.name}</h4>
                {isOwner && (
                  <button 
                    onClick={() => {
                      setEditProjectNameInput(currentProject.name);
                      setIsEditProjectNameOpen(true);
                    }}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.15rem', display: 'flex', alignItems: 'center' }}
                    title="Renomear Projeto"
                  >
                    <Edit2 size={12} />
                  </button>
                )}
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Dono: {currentProject.ownerEmail.split('@')[0]}</span>
            </div>

            {/* Ações do Projeto */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%' }}>
              <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                <button 
                  onClick={() => setIsShareOpen(true)}
                  className="btn" 
                  style={{ flex: 1, padding: '0.4rem', justifyContent: 'center', background: projectRole === 'owner' ? 'var(--accent)' : 'rgba(255,255,255,0.05)', color: '#fff', border: projectRole === 'owner' ? 'none' : '1px solid var(--border)' }}
                >
                  <Users size={14} /> {projectRole === 'owner' ? 'Compartilhar' : 'Ver Membros'}
                </button>
                {projectRole === 'owner' && (
                  <button 
                    onClick={() => setIsConfirmDeleteProjectOpen(true)}
                    className="btn" 
                    style={{ padding: '0.4rem', color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                    title="Excluir Projeto"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              
              {projectRole !== 'owner' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.4rem 0.6rem', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
                  {projectRole === 'viewer' ? <Eye size={14} color="#f59e0b" /> : <Edit2 size={14} color="#10b981" />}
                  <span>Modo: {projectRole === 'viewer' ? 'Apenas Leitura (Viewer)' : 'Edição Concedida (Editor)'}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal: Criar Projeto */}
      {isNewProjectOpen && createPortal(
        <div className="modal-overlay" onClick={() => setIsNewProjectOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.2rem' }}>Novo Projeto</h3>
              <button className="btn-icon close-btn" onClick={() => setIsNewProjectOpen(false)}><X size={18}/></button>
            </div>
            <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <input
                type="text"
                placeholder="Nome do Workspace"
                required
                className="modal-input"
                value={newProjectName}
                onChange={e => setNewProjectName(e.target.value)}
                style={{ width: '100%' }}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center' }}>Criar Projeto</button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: Compartilhamento e Permissões */}
      {isShareOpen && currentProject && createPortal(
        <div className="modal-overlay" onClick={() => setIsShareOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Users size={20} /> {projectRole === 'owner' ? 'Compartilhar Projeto' : 'Membros do Projeto'}
              </h3>
              <button className="btn-icon close-btn" onClick={() => setIsShareOpen(false)}><X size={18}/></button>
            </div>

            {/* Novo compartilhamento (Apenas Dono) */}
            {projectRole === 'owner' && (
              <form onSubmit={handleShare} style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
                <input
                  type="email"
                  placeholder="email@do.usuario.com"
                  required
                  className="modal-input"
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  style={{ flex: 1 }}
                />
                <select
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value as 'editor' | 'viewer')}
                  className="modal-input"
                  style={{ width: '110px' }}
                >
                  <option value="viewer">Leitor</option>
                  <option value="editor">Editor</option>
                </select>
                <button type="submit" className="btn btn-primary">Adicionar</button>
              </form>
            )}

            {/* Lista de Membros Existentes */}
            <h4 style={{ fontSize: '0.9rem', marginBottom: '0.75rem', color: 'var(--text-secondary)' }}>Membros com acesso:</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '200px', overflowY: 'auto' }}>
              {projectMembers.map((member) => {
                const isOwner = member.role === 'owner';
                
                return (
                  <div key={member.email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>{member.email}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Cargo: {member.role.toUpperCase()}</span>
                    </div>
                    {projectRole === 'owner' && !isOwner ? (
                      unshareTargetEmail === member.email ? (
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.7rem', color: 'var(--danger)', fontWeight: 600 }}>Remover?</span>
                          <button 
                            type="button"
                            className="btn" 
                            style={{ padding: '0.2rem 0.45rem', fontSize: '0.7rem', minHeight: 'auto', height: 'auto' }} 
                            onClick={() => setUnshareTargetEmail(null)}
                          >
                            Não
                          </button>
                          <button 
                            type="button"
                            className="btn btn-primary danger" 
                            style={{ padding: '0.2rem 0.45rem', fontSize: '0.7rem', background: 'var(--danger)', color: '#fff', border: 'none', minHeight: 'auto', height: 'auto' }} 
                            onClick={() => confirmUnshare(member.email)}
                          >
                            Sim
                          </button>
                        </div>
                      ) : (
                        <button 
                          onClick={() => setUnshareTargetEmail(member.email)}
                          style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                          title="Remover acesso"
                        >
                          <X size={16} />
                        </button>
                      )
                    ) : (
                      isOwner && <span style={{ fontSize: '0.7rem', color: 'var(--accent)', fontWeight: 500 }}>Dono</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Customizado: Confirmar Exclusão de Projeto */}
      {isConfirmDeleteProjectOpen && createPortal(
        <div className="modal-overlay" onClick={() => setIsConfirmDeleteProjectOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '450px', padding: '2rem', textAlign: 'center' }}>
            <div className="modal-header" style={{ marginBottom: '1rem', border: 'none', justifyContent: 'center' }}>
              <h3 style={{ fontSize: '1.25rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Trash2 size={22} /> Excluir Workspace?
              </h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <p style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                ATENÇÃO: Isso deletará permanentemente o projeto <strong>"{currentProject?.name}"</strong>, todas as suas colunas, notas e sub-tarefas. Esta ação é irreversível!
              </p>
              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                <button 
                  type="button"
                  className="btn" 
                  style={{ flex: 1, justifyContent: 'center' }} 
                  onClick={() => setIsConfirmDeleteProjectOpen(false)}
                >
                  Cancelar
                </button>
                <button 
                  type="button"
                  className="btn btn-primary danger" 
                  style={{ flex: 1, justifyContent: 'center', background: 'var(--danger)', color: '#fff', borderColor: 'var(--danger)' }} 
                  onClick={confirmDeleteProject}
                >
                  Sim, Excluir
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Customizado: Renomear Projeto */}
      {isEditProjectNameOpen && createPortal(
        <div className="modal-overlay" onClick={() => setIsEditProjectNameOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.2rem' }}>Editar Nome do Projeto</h3>
              <button className="btn-icon close-btn" onClick={() => setIsEditProjectNameOpen(false)}><X size={18}/></button>
            </div>
            <form onSubmit={handleEditProjectNameSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <input
                type="text"
                placeholder="Novo Nome do Projeto"
                required
                className="modal-input"
                value={editProjectNameInput}
                onChange={e => setEditProjectNameInput(e.target.value)}
                style={{ width: '100%' }}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center' }}>Salvar Alteração</button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Botão Flutuante Premium de Recolher/Expandir posicionado entre a Sidebar e o Kanban */}
      {!isMobile && (
        <button 
          onClick={toggleCollapse}
          className="sidebar-toggle-btn"
          style={{ 
            position: 'absolute',
            top: '50%',
            right: '-13px',
            transform: 'translateY(-50%)',
            cursor: 'pointer', 
            display: 'flex', 
            alignItems: 'center',
            justifyContent: 'center',
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            zIndex: 100,
          }}
          title={isCollapsed ? "Expandir Menu" : "Recolher Menu"}
        >
          {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      )}

    </div>
  );

  return (
    <>
      {/* Mobile Drawer Overlay Background */}
      {isMobile && isMobileOpen && (
        <div 
          onClick={onCloseMobile} 
          style={{ 
            position: 'fixed', 
            inset: 0, 
            background: 'rgba(0,0,0,0.5)', 
            backdropFilter: 'blur(4px)', 
            zIndex: 999 
          }} 
        />
      )}
      {sidebarContent}
    </>
  );
};

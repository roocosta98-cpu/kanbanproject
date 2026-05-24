import React, { useEffect, useState } from 'react';
import { 
  getInvitedUsers, 
  getInvitedUsersByOrg, 
  inviteUserToOrg, 
  getOrganizations, 
  createOrganization, 
  removeInvitation 
} from '../services/userService';
import type { InvitedUser, Organization } from '../services/userService';
import { Shield, UserPlus, Trash2, Mail, Building, Link, Copy, Check, Users, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useKanban } from '../context/KanbanContext';
import { deleteProject } from '../services/projectService';
import { format } from 'date-fns';

interface AdminPanelProps {
  onSwitchToKanban?: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onSwitchToKanban }) => {
  const { user } = useAuth();
  const { projects, selectProject } = useKanban();
  const [activeTab, setActiveTab] = useState<'users' | 'projects'>('users');
  const [invitedList, setInvitedList] = useState<InvitedUser[]>([]);
  const [orgList, setOrgList] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Super Admin Form States
  const [newOrgName, setNewOrgName] = useState('');
  const [isCreatingOrg, setIsCreatingOrg] = useState(false);

  // Invite Form States
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'org_admin' | 'org_user'>('org_user');
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [isSubmittingInvite, setIsSubmittingInvite] = useState(false);

  const fetchAdminData = async () => {
    try {
      if (user?.role === 'super_admin') {
        const [users, orgs] = await Promise.all([getInvitedUsers(), getOrganizations()]);
        setInvitedList(users);
        setOrgList(orgs);
        if (orgs.length > 0) {
          setSelectedOrgId(orgs[0].id);
        }
      } else if (user?.role === 'org_admin' && user.organizationId) {
        const users = await getInvitedUsersByOrg(user.organizationId);
        setInvitedList(users);
      }
    } catch (err) {
      console.error("Erro ao carregar dados do painel admin:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, [user]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;

    setIsCreatingOrg(true);
    try {
      const newOrgId = await createOrganization(newOrgName, user!.email!);
      setNewOrgName('');
      alert("Organização criada com sucesso!");
      await fetchAdminData();
      setSelectedOrgId(newOrgId);
    } catch (err) {
      alert("Erro ao criar organização.");
    } finally {
      setIsCreatingOrg(false);
    }
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    // Determina id e nome da organização
    let orgId = '';
    let orgName = '';

    if (user?.role === 'super_admin') {
      orgId = selectedOrgId;
      const targetOrg = orgList.find(o => o.id === selectedOrgId);
      orgName = targetOrg ? targetOrg.name : '';
    } else if (user?.role === 'org_admin' && user.organizationId) {
      orgId = user.organizationId;
      orgName = user.organizationName || 'Organização';
    }

    if (!orgId) {
      alert("Por favor, crie ou selecione uma organização primeiro!");
      return;
    }

    setIsSubmittingInvite(true);
    try {
      await inviteUserToOrg(cleanEmail, newRole, orgId, orgName);
      setNewEmail('');
      alert(`Usuário cadastrado com sucesso para a organização "${orgName}"!`);
      await fetchAdminData();
    } catch (err) {
      alert("Erro ao autorizar e-mail na organização.");
    } finally {
      setIsSubmittingInvite(false);
    }
  };

  const handleRevoke = async (email: string) => {
    if (email === user?.email?.toLowerCase()) {
      alert("Você não pode revogar o seu próprio acesso.");
      return;
    }

    if (window.confirm(`Tem certeza que deseja revogar o acesso do usuário ${email}?`)) {
      try {
        await removeInvitation(email);
        await fetchAdminData();
      } catch (err) {
        alert("Erro ao revogar acesso.");
      }
    }
  };

  // Geração do Link de Convite
  const handleCopyLink = () => {
    const orgId = user?.organizationId || '';
    const orgName = user?.organizationName || '';
    if (!orgId) return;

    const inviteLink = `${window.location.origin}${window.location.pathname}?orgId=${orgId}&orgName=${encodeURIComponent(orgName)}`;
    
    navigator.clipboard.writeText(inviteLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Pendente';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(d, 'dd/MM/yyyy HH:mm');
  };

  if (loading) return <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>Carregando painel administrativo...</div>;

  return (
    <div style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Cabeçalho do Painel */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        borderBottom: '1px solid var(--border)', 
        paddingBottom: '1.5rem' 
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Shield size={32} color="var(--accent)" />
          <div>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 700 }}>Controle de Acesso Multi-Tenant</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              Nível: <strong style={{ color: 'var(--accent)', textTransform: 'uppercase' }}>{user?.role}</strong> 
              {user?.organizationName && ` | Organização: ${user.organizationName}`}
            </p>
          </div>
        </div>
      </div>

      {/* Abas do Painel Admin */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', gap: '1.5rem', marginTop: '-0.5rem', marginBottom: '0.5rem' }}>
        <button 
          onClick={() => setActiveTab('users')}
          style={{
            padding: '0.75rem 0.25rem',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'users' ? '2px solid var(--accent)' : '2px solid transparent',
            color: activeTab === 'users' ? 'var(--text-primary)' : 'var(--text-secondary)',
            fontWeight: activeTab === 'users' ? 600 : 400,
            cursor: 'pointer',
            fontSize: '0.95rem',
            transition: 'all 0.2s',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Users size={16} /> Controle de Usuários
        </button>
        <button 
          onClick={() => setActiveTab('projects')}
          style={{
            padding: '0.75rem 0.25rem',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'projects' ? '2px solid var(--accent)' : '2px solid transparent',
            color: activeTab === 'projects' ? 'var(--text-primary)' : 'var(--text-secondary)',
            fontWeight: activeTab === 'projects' ? 600 : 400,
            cursor: 'pointer',
            fontSize: '0.95rem',
            transition: 'all 0.2s',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Building size={16} /> Gerenciador de Projetos ({projects.length})
        </button>
      </div>

      {activeTab === 'users' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {/* Super Admin - Bloco de Criação de Organizações */}
          {user?.role === 'super_admin' && (
            <div style={{ 
              background: 'var(--bg-card)', 
              padding: '1.5rem', 
              borderRadius: '12px', 
              border: '1px solid var(--border)' 
            }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 650, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                <Building size={18} color="var(--accent)" /> Criar Nova Organização
              </h3>
              <form onSubmit={handleCreateOrg} style={{ display: 'flex', gap: '1rem' }}>
                <input 
                  type="text" 
                  placeholder="Nome da Organização (ex: Empresa Alfa)" 
                  required
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  className="modal-input"
                  style={{ flex: 1 }}
                />
                <button 
                  type="submit" 
                  className="btn btn-primary" 
                  disabled={isCreatingOrg}
                  style={{ height: '42px', padding: '0 1.5rem' }}
                >
                  {isCreatingOrg ? 'Criando...' : 'Criar Org'}
                </button>
              </form>
            </div>
          )}

          {/* Org Admin - Cartão Premium de Copiar Link de Convite */}
          {user?.role === 'org_admin' && user?.organizationId && (
            <div style={{ 
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08), rgba(139, 92, 246, 0.08))', 
              padding: '1.5rem', 
              borderRadius: '12px', 
              border: '1px solid rgba(59, 130, 246, 0.2)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem'
            }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 650, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Link size={18} color="var(--accent)" /> Convidar via Link de Acesso
                </h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem', maxWidth: '600px' }}>
                  Copie o link abaixo e envie para novos colaboradores. Novos usuários criados sem vínculo poderão clicar no link para se associar automaticamente como membros da sua organização.
                </p>
              </div>
              <button 
                onClick={handleCopyLink} 
                className="btn btn-primary"
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.5rem', 
                  height: '42px', 
                  padding: '0 1.5rem', 
                  background: copied ? 'var(--success)' : 'var(--accent)',
                  borderColor: copied ? 'var(--success)' : 'var(--accent)'
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Link Copiado!' : 'Copiar Link de Convite'}
              </button>
            </div>
          )}

          {/* Grid: Formulário de Cadastro manual de Membros + Lista */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem' }}>
            
            {/* Bloco de Autorização manual de novos membros */}
            <div style={{ 
              background: 'var(--bg-card)', 
              padding: '1.5rem', 
              borderRadius: '12px', 
              border: '1px solid var(--border)' 
            }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 650, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                <UserPlus size={18} color="var(--accent)" /> Cadastrar Usuário Manualmente
              </h3>
              
              <form onSubmit={handleInviteUser} style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: '250px', position: 'relative' }}>
                  <input 
                    type="email" 
                    placeholder="colaborador@email.com" 
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="modal-input"
                    style={{ width: '100%', paddingLeft: '2.5rem' }}
                  />
                  <Mail size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
                </div>

                {user?.role === 'super_admin' && (
                  <select 
                    value={selectedOrgId}
                    onChange={(e) => setSelectedOrgId(e.target.value)}
                    className="modal-input"
                    style={{ width: '220px' }}
                  >
                    {orgList.length === 0 && <option value="">Sem Organizações</option>}
                    {orgList.map(org => (
                      <option key={org.id} value={org.id}>{org.name}</option>
                    ))}
                  </select>
                )}

                <select 
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'org_admin' | 'org_user')}
                  className="modal-input"
                  style={{ width: '160px' }}
                >
                  <option value="org_user">Usuário Comum</option>
                  <option value="org_admin">Administrador (Admin)</option>
                </select>

                <button 
                  type="submit" 
                  className="btn btn-primary" 
                  disabled={isSubmittingInvite}
                  style={{ height: '42px', padding: '0 1.5rem' }}
                >
                  {isSubmittingInvite ? 'Cadastrando...' : 'Cadastrar Usuário'}
                </button>
              </form>
            </div>

            {/* Bloco de Visualização de Membros Cadastrados */}
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>
                {user?.role === 'super_admin' ? 'Todos os Usuários Autorizados no Sistema' : `Colaboradores da Organização "${user?.organizationName}"`}
              </h3>
              
              <div style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
                {invitedList.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                    Nenhum usuário convidado ou cadastrado para esta organização ainda.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border)' }}>
                          <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>E-mail Autorizado</th>
                          <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Organização</th>
                          <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Cargo</th>
                          <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Criado Em</th>
                          <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'center' }}>Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invitedList.map((u) => (
                          <tr key={u.email} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }}>
                            <td style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {u.email} {u.email === user?.email?.toLowerCase() && <span style={{ color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 500, marginLeft: '0.25rem' }}>(Você)</span>}
                            </td>
                            <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                              {u.organizationName || 'Nenhuma (Super Admin)'}
                            </td>
                            <td style={{ padding: '1rem' }}>
                              <span style={{ 
                                padding: '0.25rem 0.65rem', 
                                borderRadius: '999px', 
                                fontSize: '0.75rem', 
                                fontWeight: 700,
                                background: u.role === 'super_admin' || u.role === 'admin' 
                                  ? 'rgba(245, 158, 11, 0.15)' 
                                  : u.role === 'org_admin' 
                                    ? 'rgba(96, 165, 250, 0.15)' 
                                    : 'rgba(255,255,255,0.06)',
                                color: u.role === 'super_admin' || u.role === 'admin'
                                  ? '#f59e0b'
                                  : u.role === 'org_admin'
                                    ? 'var(--accent)'
                                    : 'var(--text-primary)',
                                textTransform: 'uppercase'
                              }}>
                                {u.role === 'org_user' ? 'comum' : u.role === 'org_admin' ? 'admin' : u.role}
                              </span>
                            </td>
                            <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                              {formatDate(u.invitedAt)}
                            </td>
                            <td style={{ padding: '1rem', textAlign: 'center' }}>
                              <button 
                                onClick={() => handleRevoke(u.email)}
                                className="btn-icon danger-icon"
                                disabled={u.email === user?.email?.toLowerCase()}
                                title="Remover acesso"
                                style={{ 
                                  background: 'transparent', 
                                  border: 'none', 
                                  cursor: u.email === user?.email?.toLowerCase() ? 'not-allowed' : 'pointer', 
                                  opacity: u.email === user?.email?.toLowerCase() ? 0.3 : 1 
                                }}
                              >
                                <Trash2 size={16} style={{ color: 'var(--danger)' }} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Bloco de Organizações Cadastradas (Exclusivo Super Admin) */}
            {user?.role === 'super_admin' && (
              <div style={{ marginTop: '1rem' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>
                  Organizações Cadastradas no Sistema
                </h3>
                
                <div style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
                  {orgList.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      Nenhuma organização criada ainda.
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border)' }}>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Nome da Organização</th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Criado Por</th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Criado Em</th>
                            <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'center' }}>Total de Usuários</th>
                          </tr>
                        </thead>
                        <tbody>
                          {orgList.map((org) => {
                            const totalUsers = invitedList.filter(u => u.organizationId === org.id).length;
                            return (
                              <tr key={org.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }}>
                                <td style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                  {org.name}
                                </td>
                                <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                  {org.createdBy}
                                </td>
                                <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                                  {formatDate(org.createdAt)}
                                </td>
                                <td style={{ padding: '1rem', textAlign: 'center' }}>
                                  <span style={{ 
                                    padding: '0.25rem 0.65rem', 
                                    borderRadius: '999px', 
                                    fontSize: '0.75rem', 
                                    fontWeight: 700,
                                    background: totalUsers > 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255,255,255,0.06)',
                                    color: totalUsers > 0 ? 'var(--success)' : 'var(--text-secondary)'
                                  }}>
                                    {totalUsers} {totalUsers === 1 ? 'colaborador' : 'colaboradores'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Gerenciador de Projetos */
        <div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>
            {user?.role === 'super_admin' ? 'Todos os Projetos do Sistema' : 'Todos os Projetos da Organização'}
          </h3>
          
          <div style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden' }}>
            {projects.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Nenhum projeto encontrado.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Nome do Projeto</th>
                      <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Dono / Criador</th>
                      <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'center' }}>Total de Membros</th>
                      <th style={{ padding: '1rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'center' }}>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }}>
                        <td style={{ padding: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {p.name}
                        </td>
                        <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                          {p.ownerEmail}
                        </td>
                        <td style={{ padding: '1rem', textAlign: 'center' }}>
                          <span style={{ 
                            padding: '0.25rem 0.65rem', 
                            borderRadius: '999px', 
                            fontSize: '0.75rem', 
                            fontWeight: 700,
                            background: 'rgba(255,255,255,0.06)',
                            color: 'var(--text-secondary)'
                          }}>
                            {p.memberEmails?.length || 1} {p.memberEmails?.length === 1 ? 'membro' : 'membros'}
                          </span>
                        </td>
                        <td style={{ padding: '1rem', textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                            <button 
                              onClick={() => {
                                selectProject(p.id);
                                if (onSwitchToKanban) onSwitchToKanban();
                              }}
                              className="btn btn-secondary"
                              title="Visualizar Workspace"
                              style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '0.25rem', 
                                padding: '0.35rem 0.75rem', 
                                fontSize: '0.8rem',
                                border: '1px solid var(--border)',
                                cursor: 'pointer'
                              }}
                            >
                              <Eye size={14} /> Visualizar
                            </button>
                            <button 
                              onClick={async () => {
                                if (window.confirm(`ATENÇÃO: Tem certeza que deseja deletar permanentemente o projeto "${p.name}"? Esta ação é irreversível!`)) {
                                  try {
                                    await deleteProject(p.id);
                                    alert("Projeto deletado com sucesso!");
                                  } catch (err: any) {
                                    alert(`Erro ao deletar projeto: ${err.message || err}`);
                                  }
                                }
                              }}
                              className="btn btn-secondary danger-icon"
                              title="Excluir Projeto"
                              style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '0.25rem', 
                                padding: '0.35rem 0.75rem', 
                                fontSize: '0.8rem',
                                border: '1px solid var(--border)',
                                color: 'var(--danger)',
                                cursor: 'pointer'
                              }}
                            >
                              <Trash2 size={14} /> Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};

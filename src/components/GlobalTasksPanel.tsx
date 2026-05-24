import React, { useState } from 'react';
import { X, Clock, Filter, ListTodo, User, AlertCircle, Folder } from 'lucide-react';
import { useKanban } from '../context/KanbanContext';
import { useAuth } from '../context/AuthContext';
import { isCardOverdue } from '../services/kanbanService';
import { format } from 'date-fns';

interface GlobalTasksPanelProps {
  onClose: () => void;
}

export const GlobalTasksPanel: React.FC<GlobalTasksPanelProps> = ({ onClose }) => {
  const { user } = useAuth();
  const { 
    projects, 
    allProjectsCards, 
    allProjectsColumns, 
    moveCardAcrossProjects,
    selectProject,
    setSelectedCardId
  } = useKanban();

  const [filterType, setFilterType] = useState<'mine' | 'all'>('mine');

  // Gather all cards across all projects
  const allCards: (any & { projectId: string; projectName: string })[] = [];

  const cleanEmail = user?.email?.toLowerCase();
  projects.forEach(project => {
    // Only display demands from projects owned by or shared with the active user
    const isOwner = project.ownerEmail?.toLowerCase() === cleanEmail;
    const isMember = project.memberEmails?.some(email => email.toLowerCase() === cleanEmail);
    if (!isOwner && !isMember) return;

    const cards = allProjectsCards[project.id] || [];
    cards.forEach(card => {
      allCards.push({
        ...card,
        projectId: project.id,
        projectName: project.name
      });
    });
  });

  // Filter cards
  const filteredCards = allCards.filter(card => {
    if (filterType === 'mine') {
      return card.assigneeEmail?.toLowerCase() === user?.email?.toLowerCase();
    }
    return true;
  });

  // Sort cards: urgency first (high -> medium -> low -> none), then deadline (earliest first)
  const urgencyOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
  
  const sortedCards = [...filteredCards].sort((a, b) => {
    const uA = a.urgency ? urgencyOrder[a.urgency] : 99;
    const uB = b.urgency ? urgencyOrder[b.urgency] : 99;
    if (uA !== uB) return uA - uB;

    const tA = a.deadlineAt ? (a.deadlineAt.seconds || new Date(a.deadlineAt).getTime() / 1000) : 9999999999;
    const tB = b.deadlineAt ? (b.deadlineAt.seconds || new Date(b.deadlineAt).getTime() / 1000) : 9999999999;
    return tA - tB;
  });

  const formatDate = (timestamp: any) => {
    if (!timestamp) return null;
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(date, 'dd/MM/yyyy');
  };

  const handleCardClick = (projectId: string, cardId: string) => {
    selectProject(projectId);
    setSelectedCardId(cardId);
    onClose();
  };

  return (
    <div 
      className="sidebar-backdrop" 
      onClick={onClose} 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        background: 'rgba(0, 0, 0, 0.45)',
        backdropFilter: 'blur(5px)',
        zIndex: 1040,
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      <div 
        className="sidebar-panel" 
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          right: 0,
          top: 0,
          height: '100vh',
          width: '100%',
          maxWidth: '500px',
          background: 'var(--bg-card)',
          borderLeft: '1px solid var(--border)',
          boxShadow: '-10px 0 30px rgba(0, 0, 0, 0.4)',
          display: 'flex',
          flexDirection: 'column',
          padding: '1.5rem',
          zIndex: 1050,
          animation: 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        <style>{`
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes slideInRight {
            from { transform: translateX(100%); }
            to { transform: translateX(0); }
          }
          .demand-card-hover {
            cursor: pointer;
            transition: all 0.22s ease;
          }
          .demand-card-hover:hover {
            background: rgba(255, 255, 255, 0.04) !important;
            border-color: var(--accent) !important;
            transform: translateY(-2px);
          }
        `}</style>

        {/* Header */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          borderBottom: '1px solid var(--border)', 
          paddingBottom: '1rem',
          marginBottom: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <ListTodo size={22} color="var(--accent)" />
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>Demandas Gerais</h2>
          </div>
          <button className="btn-icon close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        {/* Filter Tabs */}
        <div style={{ 
          display: 'flex', 
          gap: '0.5rem', 
          marginBottom: '1rem',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '0.75rem'
        }}>
          <button 
            onClick={() => setFilterType('mine')}
            className={`btn ${filterType === 'mine' ? 'btn-primary' : 'glass-btn'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', padding: '0.4rem 0.75rem' }}
          >
            <User size={13} /> Minhas ({allCards.filter(c => c.assigneeEmail?.toLowerCase() === user?.email?.toLowerCase()).length})
          </button>
          <button 
            onClick={() => setFilterType('all')}
            className={`btn ${filterType === 'all' ? 'btn-primary' : 'glass-btn'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', padding: '0.4rem 0.75rem' }}
          >
            <Filter size={13} /> Todas ({allCards.length})
          </button>
        </div>

        {/* Content list */}
        <div style={{ 
          flex: 1, 
          overflowY: 'auto', 
          paddingRight: '0.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem'
        }}>
          {sortedCards.length === 0 ? (
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              alignItems: 'center', 
              justifyContent: 'center', 
              padding: '4rem 1.5rem',
              color: 'var(--text-secondary)',
              gap: '0.75rem'
            }}>
              <AlertCircle size={36} style={{ opacity: 0.5 }} />
              <p style={{ textAlign: 'center', fontSize: '0.9rem' }}>
                {filterType === 'mine' 
                  ? 'Você não possui nenhuma demanda vinculada a você no momento.' 
                  : 'Nenhuma tarefa encontrada nos seus projetos.'}
              </p>
            </div>
          ) : (
            sortedCards.map((card, idx) => {
              const projectColumns = allProjectsColumns[card.projectId] || [];
              const isOverdue = isCardOverdue(card, projectColumns);
              const cardNumStr = String(idx + 1).padStart(2, '0');
              const shortId = card.id.substring(0, 6).toUpperCase();
              
              return (
                <div 
                  key={card.id} 
                  onClick={() => handleCardClick(card.projectId, card.id)}
                  style={{
                    background: isOverdue 
                      ? 'linear-gradient(135deg, rgba(30, 41, 59, 0.95) 0%, rgba(239, 68, 68, 0.03) 100%)' 
                      : 'rgba(255,255,255,0.015)',
                    border: isOverdue ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid var(--border)',
                    borderRadius: '8px',
                    padding: '0.95rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.65rem',
                    position: 'relative'
                  }}
                  className={`demand-card-hover border-${card.urgency || ''} ${isOverdue ? 'overdue' : ''}`}
                >
                  {/* Evident Card Number & Project Identification Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span style={{ 
                        background: 'var(--accent)', 
                        color: '#000', 
                        fontWeight: 800, 
                        fontSize: '0.7rem', 
                        padding: '0.15rem 0.4rem', 
                        borderRadius: '4px' 
                      }}>
                        #{cardNumStr}
                      </span>
                      <span style={{ 
                        color: 'var(--text-secondary)', 
                        fontFamily: 'monospace', 
                        fontSize: '0.65rem',
                        background: 'rgba(255,255,255,0.05)',
                        padding: '0.15rem 0.35rem',
                        borderRadius: '4px',
                        border: '1px solid rgba(255,255,255,0.05)'
                      }}>
                        ID: {shortId}
                      </span>
                    </div>

                    {/* Prominent Project Identification Tag */}
                    <span style={{ 
                      fontSize: '0.65rem', 
                      fontWeight: 700, 
                      color: 'var(--accent)', 
                      background: 'rgba(59, 130, 246, 0.1)', 
                      padding: '0.2rem 0.5rem', 
                      borderRadius: '50px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      border: '1px solid rgba(59, 130, 246, 0.2)'
                    }}>
                      <Folder size={10} /> {card.projectName}
                    </span>
                  </div>

                  {/* Title & Status Changer */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {card.title}
                    </span>

                    {/* Status Select inside Card */}
                    <div 
                      onClick={(e) => e.stopPropagation()} // Avoid triggering parent modal click
                      style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', marginTop: '0.15rem' }}
                    >
                      <label style={{ fontSize: '0.6rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Coluna/Status no Projeto</label>
                      <select 
                        value={card.columnId}
                        onChange={async (e) => {
                          try {
                            await moveCardAcrossProjects(card.projectId, card.id, e.target.value);
                          } catch (err) {
                            alert("Sem permissão para alterar o status no projeto correspondente.");
                          }
                        }}
                        className="modal-input"
                        style={{ 
                          fontSize: '0.75rem', 
                          padding: '0.3rem 0.45rem', 
                          borderRadius: '6px',
                          background: 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border)'
                        }}
                      >
                        {projectColumns.map(col => (
                          <option key={col.id} value={col.id}>
                            {col.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Badges of urgency, deadline, and assignee info */}
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center', 
                    flexWrap: 'wrap', 
                    gap: '0.4rem',
                    borderTop: '1px solid rgba(255,255,255,0.03)',
                    paddingTop: '0.55rem',
                    fontSize: '0.72rem'
                  }}>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {card.urgency && (
                        <span className={`urgency-badge ${card.urgency}`} style={{ fontSize: '0.62rem', padding: '0.1rem 0.35rem' }}>
                          Urgência: {card.urgency === 'low' ? 'Baixa' : card.urgency === 'medium' ? 'Média' : 'Alta'}
                        </span>
                      )}
                      
                      {card.deadlineAt && (
                        <span className={`badge ${isOverdue ? 'danger' : ''}`} style={{ fontSize: '0.62rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                          <Clock size={11} className={isOverdue ? 'pulse-animation' : ''} /> Prazo: {formatDate(card.deadlineAt)}{isOverdue ? ' (Atrasado)' : ''}
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                      {card.assigneeName ? (
                        <span>Resp: <strong style={{ color: 'var(--text-primary)' }}>{card.assigneeName}</strong></span>
                      ) : (
                        <span style={{ fontStyle: 'italic' }}>Sem responsável</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div style={{ 
          borderTop: '1px solid var(--border)', 
          paddingTop: '0.75rem', 
          marginTop: '1rem',
          display: 'flex',
          justifyContent: 'flex-end'
        }}>
          <button className="btn" onClick={onClose} style={{ fontSize: '0.8rem', padding: '0.45rem 1rem' }}>Fechar</button>
        </div>
      </div>
    </div>
  );
};

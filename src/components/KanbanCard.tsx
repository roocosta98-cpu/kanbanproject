import React from 'react';
import { Draggable } from '@hello-pangea/dnd';
import type { Card } from '../services/kanbanService';
import { formatEstimate, isCardOverdue } from '../services/kanbanService';
import { format } from 'date-fns';
import { Calendar, CheckSquare, Clock } from 'lucide-react';

import { useKanban } from '../context/KanbanContext';

interface KanbanCardProps {
  card: Card;
  index: number;
  onClick: () => void;
  isDragDisabled?: boolean;
}

export const KanbanCard: React.FC<KanbanCardProps> = ({ card, index, onClick, isDragDisabled = false }) => {
  const { projectMembers, columns } = useKanban();
  const assignee = projectMembers.find(m => m.email.toLowerCase() === card.assigneeEmail?.toLowerCase());
  const isOverdue = isCardOverdue(card, columns);

  // Cálculo do progresso do checklist
  const totalItems = card.checklist?.length || 0;
  const completedItems = card.checklist?.filter(item => item.isDone).length || 0;
  const progressPercent = totalItems > 0 ? (completedItems / totalItems) * 100 : 0;

  // Formatação segura para objetos Timestamp do Firestore
  const formatDate = (timestamp: any) => {
    if (!timestamp) return null;
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(date, 'dd/MM/yyyy');
  };

  // Tempo total gasto na demanda
  const totalTimeSeconds = card.timeLogs?.reduce((acc, log) => acc + log.duration, 0) || 0;
  const formatTotalTime = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const m = Math.floor(seconds / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const remainingMin = m % 60;
    return remainingMin > 0 ? `${h}h ${remainingMin}m` : `${h}h`;
  };

  return (
    <Draggable draggableId={card.id} index={index} isDragDisabled={isDragDisabled}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          className={`kanban-card ${card.urgency ? `border-${card.urgency}` : ''} ${snapshot.isDragging ? 'is-dragging' : ''} ${isOverdue ? 'overdue' : ''}`}
          style={provided.draggableProps.style}
          onClick={onClick}
        >
          {/* Imagem de Capa */}
          {card.imageUrl && (
            <img src={card.imageUrl} alt="Capa da Nota" className="card-cover" />
          )}

          {/* Badges de Urgência, Atraso e Relógio Ativo */}
          {(card.urgency || card.timerStartedAt || isOverdue) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.15rem' }}>
              {card.urgency && (
                <span className={`urgency-badge ${card.urgency}`}>
                  {card.urgency === 'low' && 'Baixa'}
                  {card.urgency === 'medium' && 'Média'}
                  {card.urgency === 'high' && 'Alta'}
                </span>
              )}
              {isOverdue && (
                <span className="urgency-badge high" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                  <Clock size={10} className="pulse-animation" />
                  Atrasado
                </span>
              )}
              {card.timerStartedAt && (
                <span className="badge timer-active-badge" style={{ padding: '0.15rem 0.45rem', fontSize: '0.65rem' }}>
                  <Clock size={10} className="pulse-animation" />
                  Foco Ativo
                </span>
              )}
            </div>
          )}
          
          <div className="card-title">{card.title}</div>
          
          {/* Metadados (Checklist, Datas e Tempo Gasto) */}
          {(totalItems > 0 || card.plannedAt || card.deadlineAt || totalTimeSeconds > 0) && (
            <div className="card-meta">
              
              {/* Barra de Progresso do Checklist */}
              {totalItems > 0 && (
                <div style={{ width: '100%', marginBottom: '0.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem' }}>
                      <CheckSquare size={12} /> {completedItems}/{totalItems} concluídos
                    </span>
                  </div>
                  <div className="progress-bar-container">
                    <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
                  </div>
                </div>
              )}

              {/* Badges de Datas */}
              {card.plannedAt && (
                <div className="badge" title="Data Planejada">
                  <Calendar size={12} />
                  {formatDate(card.plannedAt)}
                </div>
              )}

              {card.deadlineAt && (
                <div className={`badge ${isOverdue ? 'danger' : ''}`} title={isOverdue ? "Prazo Vencido (Atrasado)" : "Prazo Final"}>
                  <Clock size={12} />
                  {formatDate(card.deadlineAt)}{isOverdue ? ' (Atrasado)' : ''}
                </div>
              )}

              {/* Badge de Tempo Gasto */}
              {totalTimeSeconds > 0 && (
                <div className="badge" style={{ color: 'var(--success)', borderColor: 'rgba(16, 185, 129, 0.2)' }} title="Tempo total gasto nesta demanda">
                  <Clock size={12} />
                  {formatTotalTime(totalTimeSeconds)}
                </div>
              )}

              {/* Badge de Estimativa */}
              {card.estimateHours && card.estimateHours > 0 && (
                <div className="badge" style={{ color: 'var(--accent)', borderColor: 'rgba(59, 130, 246, 0.2)' }} title={`Estimativa: ${card.estimateHours}h (${formatEstimate(card.estimateHours)})`}>
                  <Clock size={12} />
                  <span>Est: {formatEstimate(card.estimateHours)}</span>
                </div>
              )}

              {card.creatorName && (
                <div style={{ width: '100%', fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.4rem', fontStyle: 'italic', borderTop: '1px solid var(--border)', paddingTop: '0.4rem' }}>
                  Criado por: <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{card.creatorName}</span>
                </div>
              )}
              
              {card.assigneeName && (
                <div style={{ 
                  width: '100%', 
                  fontSize: '0.7rem', 
                  color: 'var(--text-secondary)', 
                  marginTop: '0.4rem', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  borderTop: card.creatorName ? 'none' : '1px solid var(--border)',
                  paddingTop: card.creatorName ? '0' : '0.4rem'
                }}>
                  <span>Responsável:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <img 
                      src={assignee?.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(assignee?.displayName || card.assigneeName || 'U')}`} 
                      alt={assignee?.displayName || card.assigneeName} 
                      style={{ width: 18, height: 18, borderRadius: '50%', objectFit: 'cover' }} 
                    />
                    <span style={{ 
                      fontWeight: 600, 
                      color: 'var(--accent)', 
                      background: 'rgba(59, 130, 246, 0.08)', 
                      padding: '0.15rem 0.35rem', 
                      borderRadius: '4px', 
                      fontSize: '0.65rem' 
                    }}>
                      {assignee?.displayName || card.assigneeName}
                    </span>
                  </div>
                </div>
              )}
              
            </div>
          )}
        </div>
      )}
    </Draggable>
  );
};

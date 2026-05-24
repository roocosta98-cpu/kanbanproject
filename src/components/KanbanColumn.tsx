import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Droppable } from '@hello-pangea/dnd';
import type { Column, Card } from '../services/kanbanService';
import { formatEstimate } from '../services/kanbanService';
import { KanbanCard } from './KanbanCard';
import { MoreHorizontal, Plus, X, Clock } from 'lucide-react';
import { useKanban } from '../context/KanbanContext';

interface KanbanColumnProps {
  column: Column;
  cards: Card[];
  onAddCard: (columnId: string) => void;
  onCardClick: (cardId: string) => void;
  isEditable: boolean;
}

export const KanbanColumn: React.FC<KanbanColumnProps> = ({ 
  column, 
  cards, 
  onAddCard, 
  onCardClick,
  isEditable
}) => {
  const { editColTitle, removeCol } = useKanban();

  // Calcular o total de horas estimadas na coluna
  const totalEstimatedHours = cards.reduce((sum, card) => sum + (card.estimateHours || 0), 0);

  // Estados para controle do modal customizado de ações
  const [isActionsModalOpen, setIsActionsModalOpen] = useState(false);
  const [columnName, setColumnName] = useState(column.title);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

  const handleColumnActionsClick = () => {
    if (!isEditable) return;
    setColumnName(column.title);
    setIsConfirmDeleteOpen(false);
    setIsActionsModalOpen(true);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditable) return;
    if (columnName.trim() && columnName.trim() !== column.title) {
      try {
        await editColTitle(column.id, columnName.trim());
        setIsActionsModalOpen(false);
      } catch (err) {
        console.error("Erro ao renomear coluna:", err);
      }
    }
  };

  const handleDeleteSubmit = async () => {
    if (!isEditable) return;
    try {
      await removeCol(column.id);
      setIsActionsModalOpen(false);
      setIsConfirmDeleteOpen(false);
    } catch (err) {
      console.error("Erro ao excluir coluna:", err);
    }
  };

  return (
    <div className="kanban-column">
      {/* Cabeçalho da Coluna */}
      <div className="kanban-column-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <span>{column.title}</span>
          <span style={{ 
            fontSize: '0.75rem', 
            background: 'rgba(255,255,255,0.1)', 
            padding: '0.1rem 0.5rem', 
            borderRadius: '999px',
            color: 'var(--text-secondary)'
          }}>
            {cards.length}
          </span>
          {totalEstimatedHours > 0 && (
            <span style={{ 
              fontSize: '0.7rem', 
              color: 'var(--accent)', 
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.15)',
              padding: '0.1rem 0.45rem', 
              borderRadius: '6px',
              fontWeight: 500,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem'
            }} title={`Total Estimado nesta coluna: ${totalEstimatedHours}h`}>
              <Clock size={10} />
              <span>{formatEstimate(totalEstimatedHours)}</span>
            </span>
          )}
        </div>
        
        {isEditable && (
          <button 
            className="btn-icon" 
            title="Opções da Coluna"
            onClick={handleColumnActionsClick}
          >
            <MoreHorizontal size={18} />
          </button>
        )}
      </div>

      {/* Zona Soltável (Droppable) */}
      <Droppable droppableId={column.id} type="card">
        {(provided, snapshot) => (
          <div
            className="kanban-column-content"
            ref={provided.innerRef}
            {...provided.droppableProps}
            style={{
              backgroundColor: snapshot.isDraggingOver ? 'rgba(255,255,255,0.03)' : 'transparent',
              transition: 'background-color 0.2s ease'
            }}
          >
            {/* Renderização dos Cards */}
            {cards.map((card, index) => (
              <KanbanCard 
                key={card.id} 
                card={card} 
                index={index} 
                onClick={() => onCardClick(card.id)}
                isDragDisabled={!isEditable}
              />
            ))}
            {provided.placeholder}
            
            {/* Botão de Adicionar Nota (Apenas Editores) */}
            {isEditable && (
              <button 
                className="btn" 
                style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem', borderStyle: 'dashed' }}
                onClick={() => onAddCard(column.id)}
              >
                <Plus size={16} /> Nova Nota
              </button>
            )}
          </div>
        )}
      </Droppable>

      {/* Modal Customizado: Ações da Coluna */}
      {isActionsModalOpen && createPortal(
        <div className="modal-overlay" onClick={() => { setIsActionsModalOpen(false); setIsConfirmDeleteOpen(false); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.2rem' }}>Opções da Coluna</h3>
              <button className="btn-icon close-btn" onClick={() => { setIsActionsModalOpen(false); setIsConfirmDeleteOpen(false); }}><X size={18}/></button>
            </div>

            {!isConfirmDeleteOpen ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {/* Form de Renomear */}
                <form onSubmit={handleRenameSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Nome da Coluna</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      className="modal-input"
                      value={columnName}
                      onChange={e => setColumnName(e.target.value)}
                      style={{ flex: 1 }}
                      required
                    />
                    <button 
                      type="submit" 
                      className="btn btn-primary" 
                      disabled={!columnName.trim() || columnName.trim() === column.title}
                    >
                      Salvar
                    </button>
                  </div>
                </form>

                <div style={{ height: '1px', background: 'var(--border)' }} />

                {/* Perigo: Excluir */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Zona de Perigo</span>
                  <button 
                    type="button"
                    onClick={() => setIsConfirmDeleteOpen(true)}
                    className="btn danger"
                    style={{ justifyContent: 'center', width: '100%', padding: '0.75rem' }}
                  >
                    Excluir Coluna
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
                <span style={{ color: 'var(--danger)', fontSize: '0.95rem', fontWeight: 500, lineHeight: 1.5 }}>
                  Tem certeza que deseja excluir a coluna <strong>"{column.title}"</strong> e todos os seus <strong>{cards.length}</strong> cartões permanentemente?
                </span>
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                  <button 
                    type="button"
                    onClick={() => setIsConfirmDeleteOpen(false)}
                    className="btn"
                    style={{ flex: 1, justifyContent: 'center' }}
                  >
                    Voltar
                  </button>
                  <button 
                    type="button"
                    onClick={handleDeleteSubmit}
                    className="btn btn-primary danger"
                    style={{ flex: 1, justifyContent: 'center', background: 'var(--danger)', color: '#fff', borderColor: 'var(--danger)' }}
                  >
                    Sim, Excluir
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

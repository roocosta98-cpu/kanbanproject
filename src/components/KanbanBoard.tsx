import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { DragDropContext } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';
import { useKanban } from '../context/KanbanContext';
import { KanbanColumn } from './KanbanColumn';
import { CardModal } from './CardModal';
import { Plus, Layout, X, Printer } from 'lucide-react';
import type { CardBatchPositionUpdate } from '../services/kanbanService';
import { exportTasksBatchToPDF } from '../services/pdfService';

export const KanbanBoard: React.FC = () => {
  const { 
    columns, 
    cards, 
    loading, 
    error, 
    moveCardsBatch, 
    addCol, 
    addCard,
    currentProject,
    projectRole,
    selectedCardId,
    setSelectedCardId
  } = useKanban();

  // States para modais customizados de ação
  const [isAddColOpen, setIsAddColOpen] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  
  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [targetColumnId, setTargetColumnId] = useState<string | null>(null);

  // Estados para exportação em lote
  const [isBatchExportOpen, setIsBatchExportOpen] = useState(false);
  const [batchCols, setBatchCols] = useState<{ [columnId: string]: boolean }>({});
  const [batchUrgencies, setBatchUrgencies] = useState<{ [urgency: string]: boolean }>({
    low: true,
    medium: true,
    high: true,
    none: true
  });
  const [batchAssignee, setBatchAssignee] = useState<string>('all');
  const [batchCardIds, setBatchCardIds] = useState<{ [cardId: string]: boolean }>({});

  const openBatchExport = () => {
    // Inicializa colunas
    const initialCols: { [columnId: string]: boolean } = {};
    columns.forEach(col => {
      initialCols[col.id] = true;
    });
    setBatchCols(initialCols);

    // Inicializa caixas de seleção individuais dos cartões
    const initialCards: { [cardId: string]: boolean } = {};
    cards.forEach(card => {
      initialCards[card.id] = true;
    });
    setBatchCardIds(initialCards);

    setBatchUrgencies({
      low: true,
      medium: true,
      high: true,
      none: true
    });
    setBatchAssignee('all');
    setIsBatchExportOpen(true);
  };

  const toggleCardSelection = (cardId: string) => {
    setBatchCardIds(prev => ({
      ...prev,
      [cardId]: prev[cardId] === false ? true : false
    }));
  };

  const toggleAllFilteredCards = (checked: boolean) => {
    const nextStates = { ...batchCardIds };
    filteredCards.forEach(c => {
      nextStates[c.id] = checked;
    });
    setBatchCardIds(nextStates);
  };

  // Cartões correspondentes aos filtros aplicados
  const filteredCards = cards.filter(card => {
    // Filtro de Coluna
    if (!batchCols[card.columnId]) return false;

    // Filtro de Urgência
    const cardUrgency = card.urgency || 'none';
    if (!batchUrgencies[cardUrgency]) return false;

    // Filtro de Responsável
    if (batchAssignee !== 'all') {
      if (batchAssignee === 'none') {
        if (card.assigneeEmail) return false;
      } else {
        if (card.assigneeEmail?.toLowerCase() !== batchAssignee.toLowerCase()) return false;
      }
    }

    return true;
  });

  const selectedCardsToExport = filteredCards.filter(card => batchCardIds[card.id] !== false);

  const isEditable = projectRole === 'owner' || projectRole === 'editor';

  // Tratamento Lógico de Drag & Drop
  const handleDragEnd = async (result: DropResult) => {
    // Se for apenas leitor, barra qualquer rearranjo
    if (!isEditable) return;

    const { destination, source, draggableId } = result;

    if (!destination) return; 

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return; 
    }

    const sourceColId = source.droppableId;
    const destColId = destination.droppableId;

    const sourceCards = cards.filter(c => c.columnId === sourceColId).sort((a,b) => a.position - b.position);
    const destCards = sourceColId === destColId ? sourceCards : cards.filter(c => c.columnId === destColId).sort((a,b) => a.position - b.position);

    const draggedCard = cards.find(c => c.id === draggableId);
    if (!draggedCard) return;

    let updates: CardBatchPositionUpdate[] = [];

    if (sourceColId === destColId) {
      const newCards = Array.from(sourceCards);
      newCards.splice(source.index, 1);
      newCards.splice(destination.index, 0, draggedCard);

      updates = newCards.map((card, index) => ({
        id: card.id,
        position: index * 1024,
      }));
    } else {
      const newSourceCards = Array.from(sourceCards);
      newSourceCards.splice(source.index, 1);

      const newDestCards = Array.from(destCards);
      newDestCards.splice(destination.index, 0, draggedCard);

      const sourceUpdates = newSourceCards.map((card, index) => ({
        id: card.id,
        position: index * 1024,
      }));

      const destUpdates = newDestCards.map((card, index) => ({
        id: card.id,
        position: index * 1024,
        columnId: destColId 
      }));

      updates = [...sourceUpdates, ...destUpdates];
    }

    try {
      await moveCardsBatch(updates);
    } catch (err) {
      console.error("Falha ao salvar a nova posição:", err);
    }
  };

  const handleAddColumn = () => {
    if (!isEditable) return;
    setNewColTitle('');
    setIsAddColOpen(true);
  };

  const handleCreateColumnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditable) return;
    if (newColTitle.trim()) {
      const position = columns.length * 1024;
      try {
        await addCol(newColTitle.trim(), position);
        setNewColTitle('');
        setIsAddColOpen(false);
      } catch (err) {
        console.error("Erro ao adicionar coluna:", err);
      }
    }
  };

  const handleAddCard = (columnId: string) => {
    if (!isEditable) return;
    setTargetColumnId(columnId);
    setNewCardTitle('');
    setIsAddCardOpen(true);
  };

  const handleCreateCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditable || !targetColumnId) return;
    if (newCardTitle.trim()) {
      const colCards = cards.filter(c => c.columnId === targetColumnId);
      const position = colCards.length * 1024;
      try {
        await addCard({
          title: newCardTitle.trim(),
          columnId: targetColumnId,
          position,
          description: "",
          imageUrl: null,
          plannedAt: null,
          deadlineAt: null,
        });
        setNewCardTitle('');
        setTargetColumnId(null);
        setIsAddCardOpen(false);
      } catch (err) {
        console.error("Erro ao adicionar card:", err);
      }
    }
  };

  // Helper para renderizar conteúdo de acordo com o estado do workspace
  const renderContent = () => {
    if (loading) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', width: '100%', color: 'var(--text-secondary)', minHeight: 'calc(100vh - 120px)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '40px', height: '40px', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
            Carregando Workspace...
          </div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      );
    }

    if (error) {
      return (
        <div style={{ padding: '2rem', color: 'var(--danger)', textAlign: 'center', width: '100%', minHeight: 'calc(100vh - 120px)' }}>
          <h2>Erro ao conectar com o servidor</h2>
          <p>{error.message}</p>
        </div>
      );
    }

    if (!currentProject) {
      return (
        <div style={{ 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          height: '100%', 
          width: '100%', 
          color: 'var(--text-secondary)',
          minHeight: 'calc(100vh - 120px)'
        }}>
          <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            gap: '1rem', 
            textAlign: 'center', 
            padding: '2rem', 
            maxWidth: '450px',
            background: 'var(--bg-card)',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <Layout size={48} color="var(--accent)" />
            <h3 style={{ fontSize: '1.25rem', color: 'var(--text-primary)' }}>Nenhum Workspace Ativo</h3>
            <p style={{ fontSize: '0.9rem' }}>
              Para começar, crie um novo projeto clicando no botão <strong>"+"</strong> no menu lateral ou peça para o dono de um projeto convidar o seu e-mail!
            </p>
          </div>
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, height: '100%' }}>
        {/* Barra de Ações Superior do Quadro */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          padding: '1.25rem 2rem 0.25rem 2rem',
        }}>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Ações do Quadro:</span>
            <button 
              className="btn"
              onClick={openBatchExport}
              style={{ 
                display: 'flex', 
                gap: '0.5rem', 
                alignItems: 'center', 
                background: 'rgba(255, 255, 255, 0.02)', 
                padding: '0.35rem 0.75rem', 
                fontSize: '0.75rem',
                border: '1px solid var(--border)',
                borderRadius: '6px',
                color: 'var(--text-primary)'
              }}
            >
              <Printer size={14} /> Exportar PDF em Lote
            </button>
          </div>
        </div>

        <div className="kanban-board-container" style={{ flex: 1, padding: '1rem 2rem 2rem 2rem', display: 'flex', gap: '1.5rem', alignItems: 'flex-start' }}>
          <DragDropContext onDragEnd={handleDragEnd}>
            {columns.map(column => {
              const columnCards = cards
                .filter(card => card.columnId === column.id)
                .sort((a, b) => a.position - b.position);

              return (
                <KanbanColumn 
                  key={column.id} 
                  column={column} 
                  cards={columnCards} 
                  onAddCard={handleAddCard}
                  onCardClick={setSelectedCardId}
                  isEditable={isEditable}
                />
              );
            })}
          </DragDropContext>

          {isEditable && (
            <button className="add-column-btn" onClick={handleAddColumn} style={{ height: 'max-content' }}>
              <Plus size={20} /> Adicionar Nova Coluna
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flex: 1, flexDirection: 'column', overflowY: 'auto' }}>
      {renderContent()}

      {/* Modal Customizado: Criar Coluna */}
      {isAddColOpen && createPortal(
        <div className="modal-overlay" onClick={() => setIsAddColOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.2rem' }}>Nova Coluna</h3>
              <button className="btn-icon close-btn" onClick={() => setIsAddColOpen(false)}><X size={18}/></button>
            </div>
            <form onSubmit={handleCreateColumnSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <input
                type="text"
                placeholder="Ex: A Fazer, Em Andamento, Concluído"
                required
                className="modal-input"
                value={newColTitle}
                onChange={e => setNewColTitle(e.target.value)}
                style={{ width: '100%' }}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center' }}>Adicionar Coluna</button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Customizado: Criar Card / Nota */}
      {isAddCardOpen && createPortal(
        <div className="modal-overlay" onClick={() => { setIsAddCardOpen(false); setTargetColumnId(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.2rem' }}>Nova Nota Curta</h3>
              <button className="btn-icon close-btn" onClick={() => { setIsAddCardOpen(false); setTargetColumnId(null); }}><X size={18}/></button>
            </div>
            <form onSubmit={handleCreateCardSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <input
                type="text"
                placeholder="Título da Nota"
                required
                className="modal-input"
                value={newCardTitle}
                onChange={e => setNewCardTitle(e.target.value)}
                style={{ width: '100%' }}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center' }}>Adicionar Nota</button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {selectedCardId && createPortal(
        <CardModal 
          cardId={selectedCardId} 
          onClose={() => setSelectedCardId(null)} 
        />,
        document.body
      )}

      {/* Modal Customizado: Exportação em Lote */}
      {isBatchExportOpen && createPortal(
        <div className="modal-overlay" onClick={() => setIsBatchExportOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '650px', padding: '2rem' }}>
            <div className="modal-header" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Printer size={22} color="var(--accent)" />
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Exportar Tarefas em Lote</h3>
              </div>
              <button className="btn-icon close-btn" onClick={() => setIsBatchExportOpen(false)}><X size={18}/></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowY: 'auto', maxHeight: 'calc(90vh - 12rem)' }}>
              {/* Seção 1: Filtros */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', background: 'rgba(255, 255, 255, 0.02)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Filtros de Seleção</h4>
                
                {/* Filtro por Colunas */}
                <div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>Colunas do Quadro</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {columns.map(col => {
                      const isSelected = batchCols[col.id];
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setBatchCols(prev => ({ ...prev, [col.id]: !prev[col.id] }))}
                          style={{
                            padding: '0.35rem 0.65rem',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 500,
                            cursor: 'pointer',
                            border: '1px solid',
                            borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                            background: isSelected ? 'rgba(59, 130, 246, 0.15)' : 'rgba(255,255,255,0.02)',
                            color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                            transition: 'all 0.2s',
                            backgroundClip: 'padding-box'
                          }}
                        >
                          {col.title}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  {/* Filtro por Urgência */}
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>Urgência</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {([
                        { key: 'high', label: 'Alta', color: '#ef4444' },
                        { key: 'medium', label: 'Média', color: '#f59e0b' },
                        { key: 'low', label: 'Baixa', color: '#10b981' },
                        { key: 'none', label: 'Sem Urgência', color: 'var(--text-secondary)' }
                      ] as const).map(item => {
                        const isSelected = batchUrgencies[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setBatchUrgencies(prev => ({ ...prev, [item.key]: !prev[item.key] }))}
                            style={{
                              padding: '0.25rem 0.5rem',
                              borderRadius: '4px',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              border: '1px solid',
                              borderColor: isSelected ? item.color : 'var(--border)',
                              background: isSelected ? `${item.color}24` : 'rgba(255,255,255,0.02)',
                              color: isSelected ? item.color : 'var(--text-secondary)',
                              transition: 'all 0.2s'
                            }}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Filtro por Responsável */}
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>Responsável Atribuído</span>
                    <select
                      value={batchAssignee}
                      onChange={e => setBatchAssignee(e.target.value)}
                      className="modal-input"
                      style={{
                        width: '100%',
                        padding: '0.35rem 0.5rem',
                        fontSize: '0.8rem',
                        background: 'rgba(15, 23, 42, 0.95)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)',
                        borderRadius: '6px'
                      }}
                    >
                      <option value="all">Todos os Membros</option>
                      <option value="none">Sem Atribuição</option>
                      {columns.flatMap(c => cards.filter(card => card.columnId === c.id))
                        .map(card => card.assigneeEmail)
                        .filter((email, index, self) => email && self.indexOf(email) === index)
                        .map(email => (
                          <option key={email} value={email || ''}>{email?.split('@')[0]} ({email})</option>
                        ))
                      }
                    </select>
                  </div>
                </div>
              </div>

              {/* Seção 2: Lista de Cartões Correspondentes */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Tarefas Correspondentes ({filteredCards.length})
                  </span>
                  
                  {filteredCards.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => toggleAllFilteredCards(true)}
                        style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 500 }}
                      >
                        Marcar Todas
                      </button>
                      <span style={{ color: 'var(--border)' }}>|</span>
                      <button
                        type="button"
                        onClick={() => toggleAllFilteredCards(false)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 500 }}
                      >
                        Desmarcar Todas
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ 
                  maxHeight: '220px', 
                  overflowY: 'auto', 
                  border: '1px solid var(--border)', 
                  borderRadius: '8px', 
                  background: 'rgba(0,0,0,0.15)',
                  display: 'flex',
                  flexDirection: 'column'
                }}>
                  {filteredCards.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                      Nenhuma tarefa encontrada com os filtros selecionados.
                    </div>
                  ) : (
                    filteredCards.map(card => {
                      const isCardSelected = batchCardIds[card.id] !== false;
                      const colName = columns.find(c => c.id === card.columnId)?.title || '';
                      
                      let urgencyColor = 'var(--text-secondary)';
                      let urgencyLabel = '';
                      if (card.urgency) {
                        urgencyColor = card.urgency === 'high' ? '#ef4444' : card.urgency === 'medium' ? '#f59e0b' : '#10b981';
                        urgencyLabel = card.urgency === 'high' ? 'Alta' : card.urgency === 'medium' ? 'Média' : 'Baixa';
                      }

                      return (
                        <div 
                          key={card.id} 
                          onClick={() => toggleCardSelection(card.id)}
                          style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '0.75rem', 
                            padding: '0.65rem 0.85rem', 
                            borderBottom: '1px solid var(--border)',
                            cursor: 'pointer',
                            background: isCardSelected ? 'rgba(255, 255, 255, 0.01)' : 'transparent',
                            transition: 'background 0.2s'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isCardSelected}
                            onChange={() => {}}
                            className="custom-checkbox"
                            style={{ pointerEvents: 'none' }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.7rem', color: 'var(--accent)', background: 'rgba(59, 130, 246, 0.08)', padding: '0.05rem 0.35rem', borderRadius: '4px', border: '1px solid rgba(59, 130, 246, 0.15)' }}>{colName}</span>
                              {card.urgency && (
                                <span style={{ fontSize: '0.65rem', color: urgencyColor, background: `${urgencyColor}18`, padding: '0.05rem 0.35rem', borderRadius: '4px', fontWeight: 600 }}>{urgencyLabel}</span>
                              )}
                              {card.estimateHours && (
                                <span style={{ fontSize: '0.65rem', color: 'var(--success)', background: 'rgba(16, 185, 129, 0.08)', padding: '0.05rem 0.35rem', borderRadius: '4px', border: '1px solid rgba(16, 185, 129, 0.15)' }}>{card.estimateHours}h</span>
                              )}
                            </div>
                            <p style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-primary)', marginTop: '0.2rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{card.title}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '2rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border)' }}>
              <button 
                type="button" 
                className="btn" 
                onClick={() => setIsBatchExportOpen(false)}
                style={{ minWidth: '100px', justifyContent: 'center' }}
              >
                Cancelar
              </button>
              <button 
                type="button" 
                className="btn btn-primary" 
                disabled={selectedCardsToExport.length === 0 || !currentProject}
                onClick={() => {
                  if (currentProject) {
                    exportTasksBatchToPDF(selectedCardsToExport, currentProject.name, columns);
                    setIsBatchExportOpen(false);
                  }
                }}
                style={{ minWidth: '160px', justifyContent: 'center' }}
              >
                Gerar PDF ({selectedCardsToExport.length} {selectedCardsToExport.length === 1 ? 'tarefa' : 'tarefas'})
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

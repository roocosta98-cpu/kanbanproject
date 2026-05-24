import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, CheckSquare, Printer } from 'lucide-react';
import { useKanban } from '../context/KanbanContext';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { formatEstimate, isCardOverdue } from '../services/kanbanService';
import { exportSingleTaskToPDF } from '../services/pdfService';
import '../modal.css';

interface CardModalProps {
  cardId: string;
  onClose: () => void;
}

export const CardModal: React.FC<CardModalProps> = ({ cardId, onClose }) => {
  const { 
    cards, 
    editCard, 
    addCheckItem, 
    removeCheckItem, 
    toggleCheckItem, 
    editCheckItemText,
    removeCard,
    projectRole,
    startTimer,
    stopTimer,
    addComment,
    projectMembers,
    sendMentionNotifications,
    currentProject,
    columns
  } = useKanban();
  
  const card = cards.find(c => c.id === cardId);
  const isOverdue = card ? isCardOverdue(card, columns) : false;
  const [newCheckItem, setNewCheckItem] = useState('');

  // Local controlled state for editing fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [urgencyState, setUrgencyState] = useState<'low' | 'medium' | 'high' | null>(null);
  const [assigneeEmailState, setAssigneeEmailState] = useState<string | null>(null);
  const [isAssigneeDropdownOpen, setIsAssigneeDropdownOpen] = useState(false);
  const [estimateHoursState, setEstimateHoursState] = useState<number | null>(null);
  
  // Local state for adding timeline comments
  const [commentText, setCommentText] = useState('');

  // Mentions local state
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionField, setMentionField] = useState<'description' | 'comment' | null>(null);
  const [mentionIndex, setMentionIndex] = useState<number>(-1);

  const filteredMembers = projectMembers.filter(m => 
    m.email.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  const selectMention = (memberEmail: string) => {
    const username = memberEmail.split('@')[0];
    const mentionText = `@${username} `;
    
    if (mentionField === 'description') {
      const before = description.slice(0, mentionIndex);
      const after = description.slice(mentionIndex + mentionQuery.length + 1);
      setDescription(before + mentionText + after);
    } else if (mentionField === 'comment') {
      const before = commentText.slice(0, mentionIndex);
      const after = commentText.slice(mentionIndex + mentionQuery.length + 1);
      setCommentText(before + mentionText + after);
    }
    setMentionField(null);
    setMentionQuery('');
  };

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (!isEditable) return;
    const val = e.target.value;
    setDescription(val);

    const selectionStart = e.target.selectionStart ?? 0;
    const textBeforeCursor = val.slice(0, selectionStart);
    const words = textBeforeCursor.split(/[\s\n]/);
    const lastWord = words[words.length - 1];

    if (lastWord.startsWith('@')) {
      setMentionField('description');
      setMentionQuery(lastWord.slice(1));
      setMentionIndex(selectionStart - lastWord.length);
    } else {
      setMentionField(null);
    }
  };

  const handleCommentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCommentText(val);

    const selectionStart = e.target.selectionStart ?? 0;
    const textBeforeCursor = val.slice(0, selectionStart);
    const words = textBeforeCursor.split(/[\s\n]/);
    const lastWord = words[words.length - 1];

    if (lastWord.startsWith('@')) {
      setMentionField('comment');
      setMentionQuery(lastWord.slice(1));
      setMentionIndex(selectionStart - lastWord.length);
    } else {
      setMentionField(null);
    }
  };

  // Sincroniza stopwatch
  const [activeTimeElapsed, setActiveTimeElapsed] = useState('00:00:00');

  // Sync state with card when card loads or changes
  useEffect(() => {
    if (card) {
      setTitle(card.title);
      setDescription(card.description);
      setUrgencyState(card.urgency || null);
      setAssigneeEmailState(card.assigneeEmail || null);
      setEstimateHoursState(card.estimateHours || null);
    }
  }, [cardId, card]);

  // Real-time ticking stopwatch for active timer focus session
  useEffect(() => {
    if (!card?.timerStartedAt) {
      setActiveTimeElapsed('00:00:00');
      return;
    }

    const startSec = card.timerStartedAt.seconds;
    
    const updateTime = () => {
      const diff = Math.max(0, Math.floor(Date.now() / 1000) - startSec);
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      
      const pad = (n: number) => String(n).padStart(2, '0');
      setActiveTimeElapsed(`${pad(h)}:${pad(m)}:${pad(s)}`);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [card?.timerStartedAt]);

  if (!card) return null;

  const isEditable = projectRole === 'owner' || projectRole === 'editor';

  // Explicit Save and close
  const handleSave = async () => {
    if (!isEditable) return;
    const updates: any = {};
    const hasNewDesc = description !== card.description;
    if (title.trim() && title.trim() !== card.title) {
      updates.title = title.trim();
    }
    if (hasNewDesc) {
      updates.description = description;
    }
    if (urgencyState !== card.urgency) {
      updates.urgency = urgencyState;
    }
    if (assigneeEmailState !== card.assigneeEmail) {
      updates.assigneeEmail = assigneeEmailState;
      updates.assigneeName = assigneeEmailState ? assigneeEmailState.split('@')[0] : null;
    }
    if (estimateHoursState !== card.estimateHours) {
      updates.estimateHours = estimateHoursState;
    }
    if (Object.keys(updates).length > 0) {
      try {
        await editCard(cardId, updates);
        if (hasNewDesc) {
          await sendMentionNotifications(cardId, description, 'mention_desc');
        }
      } catch (err) {
        console.error("Erro ao salvar nota:", err);
      }
    }
    onClose();
  };

  // Safe Auto-Save on clicking outside / overlay close
  const handleCloseSave = async () => {
    if (isEditable) {
      const updates: any = {};
      const hasNewDesc = description !== card.description;
      if (title.trim() && title.trim() !== card.title) {
        updates.title = title.trim();
      }
      if (hasNewDesc) {
        updates.description = description;
      }
      if (urgencyState !== card.urgency) {
        updates.urgency = urgencyState;
      }
      if (assigneeEmailState !== card.assigneeEmail) {
        updates.assigneeEmail = assigneeEmailState;
        updates.assigneeName = assigneeEmailState ? assigneeEmailState.split('@')[0] : null;
      }
      if (estimateHoursState !== card.estimateHours) {
        updates.estimateHours = estimateHoursState;
      }
      if (Object.keys(updates).length > 0) {
        try {
          await editCard(cardId, updates);
          if (hasNewDesc) {
            await sendMentionNotifications(cardId, description, 'mention_desc');
          }
        } catch (err) {
          console.error("Erro ao auto-salvar nota:", err);
        }
      }
    }
    onClose();
  };

  // Explicit Discard/Cancel handler
  const handleCloseDiscard = () => {
    onClose();
  };

  const parseDateForInput = (timestamp: any) => {
    if (!timestamp) return '';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(d, 'yyyy-MM-dd');
  };

  const parseDateForDisplay = (timestamp: any) => {
    if (!timestamp) return 'Indisponível';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(d, 'dd/MM/yyyy HH:mm');
  };

  const formatTimelineDate = (timestamp: any) => {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return format(date, 'dd/MM/yyyy HH:mm');
  };

  const handleDateChange = (field: 'plannedAt' | 'deadlineAt', value: string) => {
    if (!isEditable) return;
    const newDate = value ? Timestamp.fromDate(new Date(`${value}T12:00:00`)) : null;
    editCard(cardId, { [field]: newDate });
  };

  const handleAddCheckItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditable) return;
    if (newCheckItem.trim()) {
      await addCheckItem(cardId, newCheckItem.trim());
      setNewCheckItem('');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      await addComment(cardId, commentText.trim());
      setCommentText('');
    } catch (err) {
      console.error("Erro ao adicionar comentário à linha do tempo:", err);
    }
  };

  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

  const confirmDeleteCard = async () => {
    if (!isEditable) return;
    try {
      await removeCard(cardId);
      onClose();
    } catch (err) {
      console.error("Erro ao excluir cartão:", err);
    }
  };

  // Accumulate total active work log seconds
  const totalTimeSeconds = card.timeLogs?.reduce((acc, log) => acc + log.duration, 0) || 0;
  const formatTotalTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${m}m ${s}s`;
  };

  return (
    <div className="modal-overlay" onMouseDown={handleCloseSave}>
      <div className="modal-content" onMouseDown={(e) => e.stopPropagation()}>
        
        <div className="modal-body">
          {/* Seção 1: Cabeçalho com Título Editável */}
          <div className="modal-header">
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <input 
                type="text" 
                className="modal-title-input" 
                value={title} 
                onChange={e => setTitle(e.target.value)}
                placeholder="Título da Nota"
                style={{ paddingLeft: '0', width: '100%' }}
                readOnly={!isEditable}
              />
              {card.creatorName && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.1rem', display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                  <span>Criada por:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{card.creatorName}</span>
                  {card.createdByEmail && (
                    <span style={{ opacity: 0.7 }}>({card.createdByEmail})</span>
                  )}
                </div>
              )}
            </div>
            <button className="btn-icon close-btn" onClick={handleCloseSave}><X size={20}/></button>
          </div>

          <div className="modal-grid">
            {/* Coluna Principal: Descrição e Checklist */}
            <div className="modal-main-col">
              
              {/* Seção 2: Descrição */}
              <div className="modal-section" style={{ position: 'relative' }}>
                <h3 className="section-title">Descrição</h3>
                <textarea 
                  className="modal-textarea" 
                  value={description} 
                  onChange={handleDescriptionChange}
                  placeholder={isEditable ? "Adicione anotações detalhadas sobre esta tarefa..." : "Sem descrição detalhada."}
                  rows={6}
                  readOnly={!isEditable}
                />
                
                {/* Dropdown de Menção na Descrição */}
                {mentionField === 'description' && filteredMembers.length > 0 && (
                  <div className="mention-dropdown">
                    {filteredMembers.map(member => (
                      <button 
                        key={member.email} 
                        type="button" 
                        className="mention-item"
                        onClick={() => selectMention(member.email)}
                      >
                        <span className="mention-name">{member.email.split('@')[0]}</span>
                        <span className="mention-email">{member.email}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Seção 3: Checklist */}
              <div className="modal-section">
                <h3 className="section-title"><CheckSquare size={16} color="var(--accent)"/> Sub-tarefas</h3>
                
                <div className="checklist">
                  {card.checklist?.map(item => (
                    <div key={item.id} className="checklist-item">
                      <input 
                        type="checkbox" 
                        checked={item.isDone} 
                        onChange={() => toggleCheckItem(cardId, item.id)} 
                        className="custom-checkbox"
                        disabled={!isEditable}
                      />
                      <input 
                        type="text" 
                        defaultValue={item.text} 
                        onBlur={(e) => editCheckItemText(cardId, item.id, e.target.value)}
                        className={`checklist-text-input ${item.isDone ? 'done' : ''}`}
                        readOnly={!isEditable}
                      />
                      {isEditable && (
                        <button className="btn-icon danger-icon" onClick={() => removeCheckItem(cardId, item.id)} title="Remover item">
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {isEditable && (
                  <form onSubmit={handleAddCheckItem} className="add-checklist-form">
                    <input 
                      type="text" 
                      value={newCheckItem} 
                      onChange={e => setNewCheckItem(e.target.value)} 
                      placeholder="Novo subitem..." 
                      className="modal-input flex-1"
                    />
                    <button type="submit" className="btn btn-primary" disabled={!newCheckItem.trim()}>Adicionar</button>
                  </form>
                )}
              </div>



              {/* Seção 5: Linha do Tempo / Histórico da Nota */}
              <div className="modal-section" style={{ marginTop: '2.5rem', borderTop: '1px solid var(--border)', paddingTop: '2rem' }}>
                <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '1.25rem' }}>
                  <Calendar size={16} color="var(--accent)"/> Linha do Tempo da Demanda
                </h3>

                {/* Lista de Eventos */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', position: 'relative', paddingLeft: '1.25rem' }}>
                  {/* Linha vertical central */}
                  <div style={{ 
                    position: 'absolute', 
                    left: '5px', 
                    top: '6px', 
                    bottom: '6px', 
                    width: '2px', 
                    background: 'var(--border)' 
                  }} />

                  {(!card.timeline || card.timeline.length === 0) ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', paddingLeft: '0.5rem' }}>Nenhum evento registrado ainda.</div>
                  ) : (
                    card.timeline.map((event) => (
                      <div key={event.id} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {/* Ponto na timeline */}
                        <div style={{ 
                          position: 'absolute', 
                          left: '-24px', 
                          top: '4px', 
                          width: '10px', 
                          height: '10px', 
                          borderRadius: '50%', 
                          background: event.type === 'timer_start' 
                            ? 'var(--accent)' 
                            : event.type === 'timer_stop' 
                              ? 'var(--success)' 
                              : event.type === 'comment' 
                                ? '#a78bfa' 
                                : 'var(--text-secondary)',
                          border: '2px solid var(--bg-card)',
                          boxShadow: '0 0 4px rgba(0,0,0,0.5)'
                        }} />

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {event.userEmail}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                            {formatTimelineDate(event.timestamp)}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
                          {event.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Adicionar Comentário/Anotação Manual */}
                {isEditable && (
                  <div style={{ position: 'relative', width: '100%', marginTop: '1.5rem' }}>
                    <form onSubmit={handleCommentSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
                      <input 
                        type="text" 
                        placeholder="Adicione um comentário ou anotação ao histórico..." 
                        value={commentText} 
                        onChange={handleCommentChange} 
                        className="modal-input"
                        style={{ flex: 1, fontSize: '0.8rem', padding: '0.5rem 0.75rem' }}
                      />
                      <button type="submit" className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }} disabled={!commentText.trim()}>
                        Comentar
                      </button>
                    </form>
                    
                    {/* Dropdown de Menção no Comentário */}
                    {mentionField === 'comment' && filteredMembers.length > 0 && (
                      <div className="mention-dropdown" style={{ bottom: '45px', top: 'auto' }}>
                        {filteredMembers.map(member => (
                          <button 
                            key={member.email} 
                            type="button" 
                            className="mention-item"
                            onClick={() => selectMention(member.email)}
                          >
                            <span className="mention-name">{member.email.split('@')[0]}</span>
                            <span className="mention-email">{member.email}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Coluna Lateral: Datas e Ações Rápidas */}
            <div className="modal-side-col">
              
              {/* Seção de Controle do Cronômetro (Timer) */}
              <div className="modal-section" style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1.25rem', marginBottom: '1.25rem' }}>
                <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Clock size={16} color="var(--accent)"/> Cronômetro
                </h3>
                
                {card.timerStartedAt ? (
                  /* Timer Rodando */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <div style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'space-between', 
                      background: 'rgba(59, 130, 246, 0.08)', 
                      padding: '0.75rem 1rem', 
                      borderRadius: '8px',
                      border: '1px solid rgba(59, 130, 246, 0.2)'
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Foco Ativo...</span>
                        <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#60a5fa', fontFamily: 'monospace' }}>
                          {activeTimeElapsed}
                        </span>
                      </div>
                      <Clock size={20} className="pulse-animation" />
                    </div>
                    {isEditable && (
                      <button 
                        onClick={() => stopTimer(cardId)}
                        className="btn btn-primary" 
                        style={{ 
                          width: '100%', 
                          background: 'var(--danger)', 
                          borderColor: 'var(--danger)',
                          color: '#fff',
                          justifyContent: 'center'
                        }}
                      >
                        Parar Relógio
                      </button>
                    )}
                  </div>
                ) : (
                  /* Timer Parado */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Acumulado:</span>
                      <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--success)' }}>
                        {formatTotalTime(totalTimeSeconds)}
                      </span>
                    </div>
                    {isEditable && (
                      <button 
                        onClick={() => startTimer(cardId)}
                        className="btn btn-primary" 
                        style={{ 
                          width: '100%', 
                          background: 'var(--accent)', 
                          borderColor: 'var(--accent)',
                          color: '#fff',
                          justifyContent: 'center'
                        }}
                      >
                        Iniciar Relógio
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Seção 4: Datas Estruturadas e Urgência */}
              <div className="modal-section sticky-side">
                <h3 className="section-title">Atribuição e Datas</h3>
                <div className="date-field" style={{ marginBottom: '1rem', position: 'relative' }}>
                  <label className="date-label">Atribuir a</label>
                  {isEditable ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsAssigneeDropdownOpen(!isAssigneeDropdownOpen)}
                        className="custom-assignee-trigger"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          width: '100%',
                          padding: '0.5rem',
                          borderRadius: '6px',
                          background: 'rgba(0,0,0,0.2)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: '0.85rem',
                          minHeight: '38px',
                          transition: 'all 0.2s',
                          justifyContent: 'flex-start'
                        }}
                      >
                        {(() => {
                          const currentAssignee = projectMembers.find(
                            m => m.email.toLowerCase() === assigneeEmailState?.toLowerCase()
                          );
                          if (currentAssignee) {
                            return (
                              <>
                                <img 
                                  src={currentAssignee.photoURL} 
                                  alt={currentAssignee.displayName}
                                  style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover' }}
                                />
                                <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {currentAssignee.displayName}
                                </span>
                              </>
                            );
                          }
                          return <span style={{ color: 'var(--text-secondary)' }}>Sem atribuição</span>;
                        })()}
                      </button>
                      
                      {isAssigneeDropdownOpen && (
                        <>
                          <div 
                            style={{ position: 'fixed', inset: 0, zIndex: 998 }} 
                            onClick={() => setIsAssigneeDropdownOpen(false)}
                          />
                          <div 
                            style={{
                              position: 'absolute',
                              top: '100%',
                              left: 0,
                              right: 0,
                              marginTop: '4px',
                              background: 'rgba(15, 23, 42, 0.95)',
                              backdropFilter: 'blur(12px)',
                              border: '1px solid var(--border)',
                              borderRadius: '8px',
                              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -2px rgba(0, 0, 0, 0.5)',
                              zIndex: 999,
                              maxHeight: '220px',
                              overflowY: 'auto',
                              padding: '4px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '2px'
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setAssigneeEmailState(null);
                                setIsAssigneeDropdownOpen(false);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                width: '100%',
                                padding: '0.5rem',
                                border: 'none',
                                background: !assigneeEmailState ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                                color: 'var(--text-primary)',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                textAlign: 'left',
                                fontSize: '0.8rem',
                                transition: 'background 0.2s'
                              }}
                            >
                              Sem atribuição
                            </button>
                            
                            {projectMembers.map(member => {
                              const isSelected = assigneeEmailState?.toLowerCase() === member.email.toLowerCase();
                              return (
                                <button
                                  key={member.email}
                                  type="button"
                                  onClick={() => {
                                    setAssigneeEmailState(member.email.toLowerCase());
                                    setIsAssigneeDropdownOpen(false);
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    width: '100%',
                                    padding: '0.5rem',
                                    border: 'none',
                                    background: isSelected ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                                    color: 'var(--text-primary)',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    fontSize: '0.8rem',
                                    transition: 'background 0.2s'
                                  }}
                                >
                                  <img 
                                    src={member.photoURL} 
                                    alt={member.displayName}
                                    style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover' }}
                                  />
                                  <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                                    <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{member.displayName}</span>
                                    <span style={{ fontSize: '0.7rem', opacity: 0.6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{member.email}</span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        width: '100%',
                        padding: '0.5rem',
                        borderRadius: '6px',
                        background: 'rgba(255, 255, 255, 0.01)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border)',
                        fontSize: '0.85rem',
                        minHeight: '38px'
                      }}
                    >
                      {(() => {
                        const currentAssignee = projectMembers.find(
                          m => m.email.toLowerCase() === assigneeEmailState?.toLowerCase()
                        );
                        if (currentAssignee) {
                          return (
                            <>
                              <img 
                                src={currentAssignee.photoURL} 
                                alt={currentAssignee.displayName}
                                style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover' }}
                              />
                              <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                                {currentAssignee.displayName}
                              </span>
                              <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                                ({currentAssignee.email})
                              </span>
                            </>
                          );
                        }
                        return <span>Sem atribuição</span>;
                      })()}
                    </div>
                  )}
                </div>

                <div className="date-field">
                  <label className="date-label">Estado da Demanda</label>
                  {isOverdue ? (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.45rem 0.65rem',
                      borderRadius: '6px',
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: 'var(--danger)',
                      fontSize: '0.8rem',
                      fontWeight: 600
                    }}>
                      <span style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: 'var(--danger)',
                        boxShadow: '0 0 8px var(--danger)',
                        display: 'inline-block'
                      }} className="pulse-animation" />
                      Atrasada
                    </div>
                  ) : (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.45rem 0.65rem',
                      borderRadius: '6px',
                      background: 'rgba(16, 185, 129, 0.08)',
                      border: '1px solid rgba(16, 185, 129, 0.18)',
                      color: 'var(--success)',
                      fontSize: '0.8rem',
                      fontWeight: 600
                    }}>
                      <span style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: 'var(--success)',
                        boxShadow: '0 0 8px var(--success)',
                        display: 'inline-block'
                      }} />
                      Em Dia ({columns.find(c => c.id === card.columnId)?.title || 'Ativa'})
                    </div>
                  )}
                </div>

                <div className="date-field readonly">
                  <label className="date-label">Data de Criação</label>
                  <div className="date-display">{parseDateForDisplay(card.createdAt)}</div>
                </div>

                <div className="date-field">
                  <label className="date-label"><Calendar size={14} color="var(--accent)"/> Previsão de Início</label>
                  <input 
                    type="date" 
                    className="modal-input" 
                    defaultValue={parseDateForInput(card.plannedAt)}
                    onChange={(e) => handleDateChange('plannedAt', e.target.value)}
                    disabled={!isEditable}
                  />
                </div>

                <div className="date-field">
                  <label className="date-label"><Clock size={14} color="var(--danger)"/> Prazo Final</label>
                  <input 
                    type="date" 
                    className="modal-input" 
                    defaultValue={parseDateForInput(card.deadlineAt)}
                    onChange={(e) => handleDateChange('deadlineAt', e.target.value)}
                    disabled={!isEditable}
                  />
                </div>

                <div className="date-field" style={{ marginTop: '1rem' }}>
                  <label className="date-label"><Clock size={14} color="var(--accent)"/> Estimativa de Tempo</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input 
                      type="number" 
                      className="modal-input" 
                      placeholder="Ex: 12"
                      style={{ flex: 1, padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}
                      value={estimateHoursState ?? ''}
                      onChange={e => {
                        const val = e.target.value === '' ? null : parseFloat(e.target.value);
                        setEstimateHoursState(val);
                      }}
                      min="0"
                      step="0.5"
                      disabled={!isEditable}
                    />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>h</span>
                  </div>
                  {estimateHoursState !== null && estimateHoursState > 0 && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--success)', marginTop: '0.2rem', fontWeight: 500 }}>
                      Equivale a: {formatEstimate(estimateHoursState)}
                    </div>
                  )}
                </div>

                {/* Seção de Urgência */}
                <div className="date-field" style={{ marginTop: '1rem' }}>
                  <label className="date-label" style={{ marginBottom: '0.5rem', display: 'block' }}>Urgência da Nota</label>
                  <div style={{ display: 'flex', gap: '0.4rem', width: '100%' }}>
                    {(['low', 'medium', 'high'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => isEditable && setUrgencyState(level === urgencyState ? null : level)}
                        disabled={!isEditable}
                        style={{
                          flex: 1,
                          padding: '0.35rem 0.25rem',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: isEditable ? 'pointer' : 'default',
                          border: urgencyState === level ? '2px solid' : '1px solid var(--border)',
                          borderColor: urgencyState === level 
                            ? (level === 'low' ? '#10b981' : level === 'medium' ? '#f59e0b' : '#ef4444')
                            : 'var(--border)',
                          background: urgencyState === level 
                            ? (level === 'low' ? 'rgba(16, 185, 129, 0.15)' : level === 'medium' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)')
                            : 'rgba(255, 255, 255, 0.02)',
                          color: level === 'low' ? '#10b981' : level === 'medium' ? '#f59e0b' : '#ef4444',
                          textAlign: 'center',
                          transition: 'all 0.2s'
                        }}
                      >
                        {level === 'low' && 'Baixa'}
                        {level === 'medium' && 'Média'}
                        {level === 'high' && 'Alta'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exportar Nota em PDF */}
                <button 
                  type="button"
                  onClick={() => {
                    if (card && currentProject) {
                      exportSingleTaskToPDF(card, currentProject.name, columns);
                    }
                  }}
                  className="btn" 
                  style={{ 
                    width: '100%', 
                    marginTop: '1.5rem', 
                    color: 'var(--accent)', 
                    borderColor: 'rgba(59, 130, 246, 0.3)', 
                    justifyContent: 'center',
                    background: 'rgba(59, 130, 246, 0.05)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}
                >
                  <Printer size={16} />
                  Exportar PDF
                </button>

                {/* Ação de Excluir Nota */}
                {isEditable && (
                  isConfirmDeleteOpen ? (
                    <div style={{ 
                      display: 'flex', 
                      flexDirection: 'column', 
                      gap: '0.65rem', 
                      background: 'rgba(239, 68, 68, 0.08)', 
                      padding: '0.85rem', 
                      borderRadius: '8px', 
                      border: '1px solid rgba(239, 68, 68, 0.2)', 
                      marginTop: '1.5rem',
                      alignItems: 'center'
                    }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--danger)', fontWeight: 600 }}>Excluir esta nota permanentemente?</span>
                      <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                        <button 
                          className="btn" 
                          style={{ flex: 1, padding: '0.35rem', justifyContent: 'center', fontSize: '0.85rem' }} 
                          onClick={() => setIsConfirmDeleteOpen(false)}
                        >
                          Não
                        </button>
                        <button 
                          className="btn btn-primary danger" 
                          style={{ 
                            flex: 1, 
                            padding: '0.35rem', 
                            justifyContent: 'center', 
                            background: 'var(--danger)', 
                            borderColor: 'var(--danger)', 
                            color: '#fff',
                            fontSize: '0.85rem'
                          }} 
                          onClick={confirmDeleteCard}
                        >
                          Sim
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button 
                      onClick={() => setIsConfirmDeleteOpen(true)}
                      className="btn" 
                      style={{ 
                        width: '100%', 
                        marginTop: '1.5rem', 
                        color: 'var(--danger)', 
                        borderColor: 'rgba(239, 68, 68, 0.3)', 
                        justifyContent: 'center',
                        background: 'rgba(239, 68, 68, 0.05)'
                      }}
                    >
                      Excluir Nota
                    </button>
                  )
                )}

                {/* Seção de Ações da Nota (Salvar Nota e Cancelar) */}
                {isEditable && (
                  <div style={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    gap: '0.65rem', 
                    marginTop: '1.5rem', 
                    paddingTop: '1.25rem', 
                    borderTop: '1px solid var(--border)' 
                  }}>
                    <button 
                      type="button" 
                      className="btn btn-primary" 
                      onClick={handleSave}
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      Salvar Nota
                    </button>
                    <button 
                      type="button" 
                      className="btn" 
                      onClick={handleCloseDiscard}
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

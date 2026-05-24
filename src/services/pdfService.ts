import type { Card, Column } from './kanbanService';
import { formatEstimate } from './kanbanService';
import { format } from 'date-fns';

// Helper para formatar datas simples
const formatDate = (timestamp: any) => {
  if (!timestamp) return 'Não definida';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return format(d, 'dd/MM/yyyy');
};

// Helper para formatar data e hora completas
const formatDateTime = (timestamp: any) => {
  if (!timestamp) return '';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return format(d, 'dd/MM/yyyy HH:mm');
};

// CSS Premium para impressão/PDF
const getPdfStyles = () => `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  
  :root {
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border: #e2e8f0;
    --primary: #3b82f6;
    --primary-light: #eff6ff;
    --danger: #ef4444;
    --danger-light: #fef2f2;
    --warning: #f59e0b;
    --warning-light: #fffbeb;
    --success: #10b981;
    --success-light: #ecfdf5;
  }
  
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  
  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: var(--text-main);
    background: #ffffff;
    line-height: 1.5;
    font-size: 13px;
    padding: 20px;
  }
  
  .report-header {
    border-bottom: 2px solid var(--border);
    padding-bottom: 1.5rem;
    margin-bottom: 2rem;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }
  
  .logo-title h1 {
    font-size: 22px;
    font-weight: 700;
    color: var(--primary);
    letter-spacing: -0.025em;
  }
  
  .logo-title p {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }
  
  .report-meta {
    text-align: right;
    font-size: 11px;
    color: var(--text-muted);
  }
  
  .task-card {
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 2rem;
    margin-bottom: 2.5rem;
    background: #ffffff;
    page-break-inside: avoid;
    break-inside: avoid;
    box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05);
  }
  
  .page-break {
    page-break-after: always;
    break-after: page;
  }
  
  .task-header {
    margin-bottom: 1.5rem;
    border-bottom: 1px solid var(--border);
    padding-bottom: 1rem;
  }
  
  .task-title {
    font-size: 18px;
    font-weight: 700;
    color: #1e293b;
    line-height: 1.3;
  }
  
  .task-subtitle {
    font-size: 11px;
    color: var(--text-muted);
    margin-top: 0.35rem;
    display: flex;
    gap: 1rem;
  }
  
  .grid-info {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1.25rem;
    margin-bottom: 1.5rem;
  }
  
  @media (min-width: 600px) {
    .grid-info {
      grid-template-columns: repeat(4, 1fr);
    }
  }
  
  .info-box {
    background: #f8fafc;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.75rem;
  }
  
  .info-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    color: var(--text-muted);
    letter-spacing: 0.05em;
    margin-bottom: 0.25rem;
  }
  
  .info-value {
    font-size: 12px;
    font-weight: 500;
    color: #334155;
  }
  
  .badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    font-weight: 600;
    font-size: 11px;
  }
  
  .badge.urgency-low {
    color: var(--success);
    background: var(--success-light);
  }
  
  .badge.urgency-medium {
    color: var(--warning);
    background: var(--warning-light);
  }
  
  .badge.urgency-high {
    color: var(--danger);
    background: var(--danger-light);
  }
  
  .task-section {
    margin-bottom: 1.5rem;
  }
  
  .section-title {
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    color: #475569;
    letter-spacing: 0.05em;
    margin-bottom: 0.75rem;
    border-left: 3px solid var(--primary);
    padding-left: 0.5rem;
  }
  
  .task-description {
    background: #f8fafc;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 1rem;
    font-size: 12px;
    color: #334155;
    white-space: pre-wrap;
    word-break: break-word;
  }
  
  .checklist-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
    font-size: 12px;
  }
  
  .checkbox-icon {
    width: 14px;
    height: 14px;
    border: 1px solid var(--text-muted);
    border-radius: 3px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 9px;
    font-weight: 900;
  }
  
  .checkbox-icon.checked {
    background: var(--primary);
    border-color: var(--primary);
    color: #ffffff;
  }
  
  .checklist-text.checked {
    text-decoration: line-through;
    color: var(--text-muted);
  }
  
  .timeline-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    position: relative;
    padding-left: 1rem;
  }
  
  .timeline-line {
    position: absolute;
    left: 4px;
    top: 5px;
    bottom: 5px;
    width: 1px;
    background: var(--border);
  }
  
  .timeline-item {
    position: relative;
    font-size: 11px;
  }
  
  .timeline-dot {
    position: absolute;
    left: -15px;
    top: 5px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--text-muted);
    border: 1px solid #ffffff;
  }
  
  .timeline-meta {
    font-weight: 600;
    color: #475569;
    display: flex;
    justify-content: space-between;
  }
  
  .timeline-message {
    color: var(--text-muted);
    margin-top: 0.15rem;
  }
  
  @media print {
    body {
      padding: 0;
      font-size: 11px;
    }
    .task-card {
      border: none;
      box-shadow: none;
      padding: 0;
      margin-bottom: 0;
    }
    .task-description, .info-box {
      background: #fafafa !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .checkbox-icon.checked {
      background: var(--primary) !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  }
`;

// Helper para gerar o HTML de um único card/tarefa
const generateTaskHtml = (card: Card, columns: Column[]) => {
  const colName = columns.find(c => c.id === card.columnId)?.title || 'Desconhecida';
  
  // Badge de urgência
  let urgencyBadge = '';
  if (card.urgency) {
    const label = card.urgency === 'low' ? 'Baixa' : card.urgency === 'medium' ? 'Média' : 'Alta';
    urgencyBadge = `<span class="badge urgency-${card.urgency}">${label}</span>`;
  } else {
    urgencyBadge = '<span style="color: var(--text-muted);">Não definida</span>';
  }

  // Checklist
  let checklistHtml = '';
  if (card.checklist && card.checklist.length > 0) {
    checklistHtml = `
      <div class="task-section">
        <h4 class="section-title">Sub-tarefas</h4>
        <div>
          ${card.checklist.map(item => `
            <div class="checklist-item">
              <span class="checkbox-icon ${item.isDone ? 'checked' : ''}">
                ${item.isDone ? '✓' : ''}
              </span>
              <span class="checklist-text ${item.isDone ? 'checked' : ''}">${item.text}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // Linha do tempo / Histórico
  let timelineHtml = '';
  if (card.timeline && card.timeline.length > 0) {
    timelineHtml = `
      <div class="task-section">
        <h4 class="section-title">Linha do Tempo da Demanda</h4>
        <div class="timeline-list">
          <div class="timeline-line"></div>
          ${card.timeline.map(event => `
            <div class="timeline-item">
              <div class="timeline-dot"></div>
              <div class="timeline-meta">
                <span>${event.userEmail.split('@')[0]} (${event.userEmail})</span>
                <span style="font-weight: 400; color: var(--text-muted);">${formatDateTime(event.timestamp)}</span>
              </div>
              <div class="timeline-message">${event.message}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // Tempo estimado formatado
  const formattedEstimate = card.estimateHours 
    ? `${card.estimateHours}h (${formatEstimate(card.estimateHours)})` 
    : 'Não estimada';

  return `
    <div class="task-card">
      <div class="task-header">
        <h2 class="task-title">${card.title}</h2>
        <div class="task-subtitle">
          <span>Criada por: <strong>${card.creatorName || 'N/A'}</strong> (${card.createdByEmail || 'N/A'})</span>
          <span>Data: <strong>${formatDate(card.createdAt)}</strong></span>
        </div>
      </div>
      
      <div class="grid-info">
        <div class="info-box">
          <div class="info-label">Status / Coluna</div>
          <div class="info-value" style="font-weight: 600; color: var(--primary);">${colName}</div>
        </div>
        <div class="info-box">
          <div class="info-label">Urgência</div>
          <div class="info-value">${urgencyBadge}</div>
        </div>
        <div class="info-box">
          <div class="info-label">Tempo Estimado</div>
          <div class="info-value">${formattedEstimate}</div>
        </div>
        <div class="info-box">
          <div class="info-label">Responsável</div>
          <div class="info-value" style="font-weight: 600;">
            ${card.assigneeName ? `${card.assigneeName} (${card.assigneeEmail})` : 'Não atribuído'}
          </div>
        </div>
      </div>
      
      <div class="grid-info" style="margin-top: -0.5rem; margin-bottom: 1.5rem; grid-template-columns: repeat(2, 1fr);">
        <div class="info-box">
          <div class="info-label">Previsão de Início</div>
          <div class="info-value">${formatDate(card.plannedAt)}</div>
        </div>
        <div class="info-box">
          <div class="info-label">Prazo Final</div>
          <div class="info-value" style="${card.deadlineAt ? 'color: var(--danger); font-weight: 600;' : ''}">${formatDate(card.deadlineAt)}</div>
        </div>
      </div>

      <div class="task-section">
        <h4 class="section-title">Descrição detalhada</h4>
        <div class="task-description">${card.description || 'Sem descrição detalhada.'}</div>
      </div>

      ${checklistHtml}
      ${timelineHtml}
    </div>
  `;
};

// Exportar tarefa individual
export const exportSingleTaskToPDF = (card: Card, projectName: string, columns: Column[]) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor, permita pop-ups para exportar o PDF.');
    return;
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Relatório de Tarefa - ${card.title}</title>
      <style>${getPdfStyles()}</style>
    </head>
    <body>
      <div class="report-header">
        <div class="logo-title">
          <h1>NoteThink</h1>
          <p>Projeto: <strong>${projectName}</strong></p>
        </div>
        <div class="report-meta">
          <div>Exportado em: ${format(new Date(), 'dd/MM/yyyy HH:mm')}</div>
          <div>Tipo: Relatório de Tarefa Individual</div>
        </div>
      </div>
      
      ${generateTaskHtml(card, columns)}
      
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
            window.close();
          }, 250);
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.write(htmlContent);
  printWindow.document.close();
};

// Exportar lote de tarefas
export const exportTasksBatchToPDF = (cards: Card[], projectName: string, columns: Column[]) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor, permita pop-ups para exportar o PDF.');
    return;
  }

  const tasksContent = cards.map((card, idx) => {
    const isLast = idx === cards.length - 1;
    return `
      ${generateTaskHtml(card, columns)}
      ${!isLast ? '<div class="page-break"></div>' : ''}
    `;
  }).join('');

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Relatório de Tarefas em Lote - ${projectName}</title>
      <style>${getPdfStyles()}</style>
    </head>
    <body>
      <div class="report-header">
        <div class="logo-title">
          <h1>NoteThink</h1>
          <p>Projeto: <strong>${projectName}</strong></p>
        </div>
        <div class="report-meta">
          <div>Exportado em: ${format(new Date(), 'dd/MM/yyyy HH:mm')}</div>
          <div>Total de Tarefas: <strong>${cards.length}</strong></div>
        </div>
      </div>
      
      ${tasksContent}
      
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
            window.close();
          }, 250);
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.write(htmlContent);
  printWindow.document.close();
};

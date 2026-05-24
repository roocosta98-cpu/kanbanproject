import {
  collection,
  doc,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  writeBatch,
  runTransaction,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

// ==========================================
// 1. DEFINIÇÕES DE INTERFACES E TIPAGENS
// ==========================================

export interface Column {
  id: string;
  title: string;
  position: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  isDone: boolean;
}

export interface TimeLog {
  id: string;
  startedAt: Timestamp;
  stoppedAt: Timestamp;
  duration: number; // in seconds
  userEmail: string;
}

export interface TimelineEvent {
  id: string;
  type: 'creation' | 'timer_start' | 'timer_stop' | 'comment';
  timestamp: Timestamp;
  userEmail: string;
  message: string;
}

export interface Card {
  id: string;
  columnId: string;
  title: string;
  description: string;
  imageUrl: string | null;
  createdAt: Timestamp;
  plannedAt: Timestamp | null;
  deadlineAt: Timestamp | null;
  position: number;
  checklist: ChecklistItem[];
  timerStartedAt?: Timestamp | null;
  timeLogs?: TimeLog[];
  timeline?: TimelineEvent[];
  urgency?: 'low' | 'medium' | 'high' | null;
  creatorName?: string;
  createdByEmail?: string;
  assigneeEmail?: string | null;
  assigneeName?: string | null;
  estimateHours?: number | null;
}

export const formatEstimate = (hours: number | undefined | null): string => {
  if (hours === undefined || hours === null || hours <= 0) return '';
  if (hours < 8) {
    return `${hours}h`;
  }
  const days = Math.floor(hours / 8);
  const remaining = hours % 8;
  if (remaining === 0) {
    return `${days} ${days === 1 ? 'dia' : 'dias'}`;
  }
  return `${days} ${days === 1 ? 'dia' : 'dias'} e ${remaining}h`;
};

export type CreateCardInput = Omit<Card, 'id' | 'createdAt' | 'checklist' | 'timeLogs' | 'timeline' | 'timerStartedAt' | 'urgency'>;
export type UpdateCardInput = Partial<Omit<Card, 'id' | 'createdAt'>>;

const mapDoc = <T>(docSnap: QueryDocumentSnapshot<DocumentData>): T => {
  return { id: docSnap.id, ...docSnap.data() } as unknown as T;
};

// ==========================================
// 2. HELPERS DE REFERÊNCIA (PROJETOS COMPARTILHADOS)
// ==========================================

const getColumnsRef = (projectId: string) => collection(db, 'projects', projectId, 'columns');
const getColumnDoc = (projectId: string, colId: string) => doc(db, 'projects', projectId, 'columns', colId);

const getCardsRef = (projectId: string) => collection(db, 'projects', projectId, 'cards');
const getCardDoc = (projectId: string, cardId: string) => doc(db, 'projects', projectId, 'cards', cardId);

// ==========================================
// 3. SERVIÇOS DE COLUNAS
// ==========================================

export const getColumns = async (projectId: string): Promise<Column[]> => {
  const q = query(getColumnsRef(projectId), orderBy('position', 'asc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => mapDoc<Column>(d));
};

export const createColumn = async (projectId: string, title: string, position: number): Promise<string> => {
  const docRef = await addDoc(getColumnsRef(projectId), { title, position });
  return docRef.id;
};

export const updateColumnTitle = async (projectId: string, columnId: string, title: string): Promise<void> => {
  await updateDoc(getColumnDoc(projectId, columnId), { title });
};

export const updateColumnPosition = async (projectId: string, columnId: string, newPosition: number): Promise<void> => {
  await updateDoc(getColumnDoc(projectId, columnId), { position: newPosition });
};

export const deleteColumn = async (projectId: string, columnId: string): Promise<void> => {
  const batch = writeBatch(db);
  batch.delete(getColumnDoc(projectId, columnId));

  const q = query(getCardsRef(projectId), where('columnId', '==', columnId));
  const snapshot = await getDocs(q);
  snapshot.docs.forEach(docSnap => batch.delete(docSnap.ref));

  await batch.commit();
};

// ==========================================
// 4. SERVIÇOS DE CARDS
// ==========================================

export const getCardsByColumn = async (projectId: string, columnId: string): Promise<Card[]> => {
  const q = query(getCardsRef(projectId), where('columnId', '==', columnId), orderBy('position', 'asc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => mapDoc<Card>(d));
};

export const createCard = async (projectId: string, input: CreateCardInput): Promise<string> => {
  const docRef = await addDoc(getCardsRef(projectId), {
    ...input,
    checklist: [],
    createdAt: serverTimestamp(),
    timerStartedAt: null,
    timeLogs: [],
    urgency: null,
    timeline: [
      {
        id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
        type: 'creation',
        timestamp: Timestamp.now(),
        userEmail: 'Sistema',
        message: 'Nota criada.'
      }
    ]
  });
  return docRef.id;
};

export const updateCard = async (projectId: string, cardId: string, updates: UpdateCardInput): Promise<void> => {
  await updateDoc(getCardDoc(projectId, cardId), updates);
};

export const updateCardPosition = async (projectId: string, cardId: string, newColumnId: string, newPosition: number): Promise<void> => {
  await updateDoc(getCardDoc(projectId, cardId), { columnId: newColumnId, position: newPosition });
};

export interface CardBatchPositionUpdate {
  id: string;
  position: number;
  columnId?: string;
}

export const updateCardPositionsBatch = async (projectId: string, updates: CardBatchPositionUpdate[]): Promise<void> => {
  const batch = writeBatch(db);
  updates.forEach(({ id, position, columnId }) => {
    const ref = getCardDoc(projectId, id);
    const payload: Record<string, any> = { position };
    if (columnId) payload.columnId = columnId;
    batch.update(ref, payload);
  });
  await batch.commit();
};

export const deleteCard = async (projectId: string, cardId: string): Promise<void> => {
  await deleteDoc(getCardDoc(projectId, cardId));
};

// ==========================================
// 5. OPERAÇÕES DE CHECKLIST (TRANSAÇÕES)
// ==========================================

export const addChecklistItem = async (projectId: string, cardId: string, text: string): Promise<string> => {
  const ref = getCardDoc(projectId, cardId);
  const newItemId = self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2);

  await runTransaction(db, async (t) => {
    const docSnap = await t.get(ref);
    if (!docSnap.exists()) throw new Error('Card não encontrado');
    const checklist: ChecklistItem[] = docSnap.data().checklist || [];
    t.update(ref, { checklist: [...checklist, { id: newItemId, text, isDone: false }] });
  });
  return newItemId;
};

export const removeChecklistItem = async (projectId: string, cardId: string, itemId: string): Promise<void> => {
  const ref = getCardDoc(projectId, cardId);
  await runTransaction(db, async (t) => {
    const docSnap = await t.get(ref);
    if (!docSnap.exists()) return;
    const checklist: ChecklistItem[] = docSnap.data().checklist || [];
    t.update(ref, { checklist: checklist.filter(i => i.id !== itemId) });
  });
};

export const toggleChecklistItem = async (projectId: string, cardId: string, itemId: string, userEmail?: string): Promise<void> => {
  const ref = getCardDoc(projectId, cardId);
  await runTransaction(db, async (t) => {
    const docSnap = await t.get(ref);
    if (!docSnap.exists()) return;
    const data = docSnap.data();
    const checklist: ChecklistItem[] = data.checklist || [];
    const item = checklist.find(i => i.id === itemId);
    if (!item) return;

    const newIsDone = !item.isDone;
    const updatedChecklist = checklist.map(i => i.id === itemId ? { ...i, isDone: newIsDone } : i);
    
    const updates: Record<string, any> = { checklist: updatedChecklist };

    if (newIsDone && userEmail) {
      const timeline: TimelineEvent[] = data.timeline || [];
      const newEvent: TimelineEvent = {
        id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
        type: 'comment',
        timestamp: Timestamp.now(),
        userEmail,
        message: `Concluiu a sub-tarefa: "${item.text}"`
      };
      updates.timeline = [...timeline, newEvent];
    }

    t.update(ref, updates);
  });
};

export const updateChecklistItemText = async (projectId: string, cardId: string, itemId: string, newText: string): Promise<void> => {
  const ref = getCardDoc(projectId, cardId);
  await runTransaction(db, async (t) => {
    const docSnap = await t.get(ref);
    if (!docSnap.exists()) return;
    const checklist: ChecklistItem[] = docSnap.data().checklist || [];
    t.update(ref, { checklist: checklist.map(i => i.id === itemId ? { ...i, text: newText } : i) });
  });
};

// ==========================================
// 6. HELPER DE TAREFAS ATRASADAS (OVERDUE)
// ==========================================

export const isCardOverdue = (card: Card, columns: Column[]): boolean => {
  if (!card.deadlineAt) return false;

  const col = columns.find(c => c.id === card.columnId);
  if (!col) return false;

  const title = col.title.toLowerCase();
  const isCompleted = title.includes('concluid') || title.includes('done') || title.includes('finaliz');
  if (isCompleted) return false;

  const deadline = card.deadlineAt instanceof Timestamp 
    ? card.deadlineAt.toDate() 
    : new Date(card.deadlineAt as any);
  return new Date() > deadline;
};


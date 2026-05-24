import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, orderBy, where, doc, setDoc, Timestamp, addDoc, updateDoc, deleteDoc, writeBatch, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from './AuthContext';
import type {
  Column,
  Card,
  CreateCardInput,
  UpdateCardInput,
  CardBatchPositionUpdate,
  TimelineEvent,
  TimeLog
} from '../services/kanbanService';
import {
  createColumn,
  updateColumnTitle,
  updateColumnPosition,
  deleteColumn,
  createCard,
  updateCard,
  updateCardPosition,
  updateCardPositionsBatch,
  deleteCard,
  addChecklistItem,
  removeChecklistItem,
  toggleChecklistItem,
  updateChecklistItemText
} from '../services/kanbanService';
import type { Project, ProjectMember } from '../services/projectService';
import {
  createProject,
  shareProject,
  unshareProject,
  deleteProject,
  updateProjectName
} from '../services/projectService';

export interface AppNotification {
  id: string;
  recipientEmail: string;
  senderEmail: string;
  projectId: string;
  projectName: string;
  cardId?: string;
  cardTitle?: string;
  type: 'mention_comment' | 'mention_desc' | 'project_invite';
  message: string;
  createdAt: any;
  read: boolean;
}

interface KanbanContextType {
  // Projetos (Colaboração SaaS)
  projects: Project[];
  currentProject: Project | null;
  projectMembers: ProjectMember[];
  projectRole: 'owner' | 'editor' | 'viewer' | null;
  selectProject: (projectId: string) => void;
  createNewProject: (name: string) => Promise<string>;
  shareCurrentProject: (email: string, role: 'editor' | 'viewer') => Promise<void>;
  unshareCurrentProject: (email: string) => Promise<void>;
  removeCurrentProject: () => Promise<void>;
  editProjectName: (name: string) => Promise<void>;

  // Kanban Board
  columns: Column[];
  cards: Card[];
  allProjectsCards: { [projectId: string]: Card[] };
  allProjectsColumns: { [projectId: string]: Column[] };
  loading: boolean;
  error: Error | null;

  // Global Card Modal State
  selectedCardId: string | null;
  setSelectedCardId: (id: string | null) => void;

  // Notificações
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  clearNotification: (notificationId: string) => Promise<void>;
  sendMentionNotifications: (cardId: string, text: string, type: 'mention_comment' | 'mention_desc') => Promise<void>;

  // Actions (Colunas)
  addCol: (title: string, position: number) => Promise<string>;
  editColTitle: (columnId: string, title: string) => Promise<void>;
  moveCol: (columnId: string, newPosition: number) => Promise<void>;
  removeCol: (columnId: string) => Promise<void>;

  // Actions (Cards)
  addCard: (input: CreateCardInput) => Promise<string>;
  editCard: (cardId: string, updates: UpdateCardInput) => Promise<void>;
  moveCard: (cardId: string, newColumnId: string, newPosition: number) => Promise<void>;
  moveCardAcrossProjects: (projectId: string, cardId: string, newColumnId: string) => Promise<void>;
  moveCardsBatch: (updates: CardBatchPositionUpdate[]) => Promise<void>;
  removeCard: (cardId: string) => Promise<void>;

  // Actions (Checklist)
  addCheckItem: (cardId: string, text: string) => Promise<string>;
  removeCheckItem: (cardId: string, itemId: string) => Promise<void>;
  toggleCheckItem: (cardId: string, itemId: string) => Promise<void>;
  editCheckItemText: (cardId: string, itemId: string, newText: string) => Promise<void>;

  // Actions (Timer & Timeline)
  startTimer: (cardId: string) => Promise<void>;
  stopTimer: (cardId: string) => Promise<void>;
  addComment: (cardId: string, message: string) => Promise<void>;
}

const KanbanContext = createContext<KanbanContextType | undefined>(undefined);

export const useKanban = (): KanbanContextType => {
  const context = useContext(KanbanContext);
  if (!context) throw new Error('useKanban deve ser usado dentro do KanbanProvider.');
  return context;
};

export const KanbanProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  
  // States de Projetos
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<{[email: string]: {displayName: string; photoURL: string}}>({});

  // States do Kanban
  const [columns, setColumns] = useState<Column[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [allProjectsCards, setAllProjectsCards] = useState<{ [projectId: string]: Card[] }>({});
  const [allProjectsColumns, setAllProjectsColumns] = useState<{ [projectId: string]: Column[] }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  
  // Card Modal Global State
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // States de Notificações
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Ouvinte Real-time para Notificações do usuário logado
  useEffect(() => {
    if (!user?.email) {
      setNotifications([]);
      return;
    }

    const cleanEmail = user.email.toLowerCase();
    const qNotifications = query(
      collection(db, 'notifications'),
      where('recipientEmail', '==', cleanEmail)
    );

    const unsubNotifications = onSnapshot(qNotifications, (snapshot) => {
      const notifs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppNotification));
      // Sort in memory by createdAt descending to avoid composite index requirement
      notifs.sort((a, b) => {
        const timeA = a.createdAt?.seconds || (a.createdAt?.toMillis ? a.createdAt.toMillis() : 0);
        const timeB = b.createdAt?.seconds || (b.createdAt?.toMillis ? b.createdAt.toMillis() : 0);
        return timeB - timeA;
      });
      setNotifications(notifs);
    }, (err) => {
      console.error("Erro ao ouvir notificações:", err);
    });

    return () => unsubNotifications();
  }, [user]);

  const unreadNotificationsCount = useMemo(() => {
    return notifications.filter(n => !n.read).length;
  }, [notifications]);

  // 1. Ouvinte Real-time para todos os Projetos que o usuário tem acesso
  useEffect(() => {
    if (!user?.email) {
      setProjects([]);
      setSelectedProjectId(null);
      setLoading(false);
      return;
    }

    const cleanEmail = user.email.toLowerCase();
    let qProjects;

    if (user.role === 'super_admin') {
      // Super Admin visualiza todos os projetos do sistema
      qProjects = query(collection(db, 'projects'));
    } else if (user.role === 'org_admin' && user.organizationId) {
      // Org Admin visualiza todos os projetos criados em sua organização
      qProjects = query(
        collection(db, 'projects'),
        where('organizationId', '==', user.organizationId)
      );
    } else {
      // Usuário Comum visualiza apenas os projetos onde é membro
      qProjects = query(
        collection(db, 'projects'),
        where('memberEmails', 'array-contains', cleanEmail)
      );
    }

    const unsubscribe = onSnapshot(qProjects, (snapshot) => {
      const projList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
      setProjects(projList);

      // Auto-seleciona o primeiro projeto caso não haja nenhum selecionado ou o atual suma
      if (projList.length > 0) {
        setSelectedProjectId(prev => {
          if (!prev || !projList.some(p => p.id === prev)) {
            return projList[0].id;
          }
          return prev;
        });
      } else {
        setSelectedProjectId(null);
      }
    }, (err) => {
      console.error("Erro ao ouvir projetos:", err);
      setError(err);
    });

    return () => unsubscribe();
  }, [user?.email, user?.role, user?.organizationId]);

  // 1b. Ouvinte Real-time para Colunas e Cards de TODOS os Projetos
  useEffect(() => {
    if (projects.length === 0) {
      setAllProjectsCards({});
      setAllProjectsColumns({});
      return;
    }

    const unsubscribers: (() => void)[] = [];

    projects.forEach(project => {
      const colQuery = query(collection(db, 'projects', project.id, 'columns'), orderBy('position', 'asc'));
      const unsubCols = onSnapshot(colQuery, (snapshot) => {
        const cols = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Column));
        setAllProjectsColumns(prev => ({ ...prev, [project.id]: cols }));
      }, (err) => {
        console.error(`Erro ao ouvir colunas do projeto ${project.id}:`, err);
      });

      const cardsQuery = query(collection(db, 'projects', project.id, 'cards'), orderBy('position', 'asc'));
      const unsubCards = onSnapshot(cardsQuery, (snapshot) => {
        const cds = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Card));
        setAllProjectsCards(prev => ({ ...prev, [project.id]: cds }));
      }, (err) => {
        console.error(`Erro ao ouvir cards do projeto ${project.id}:`, err);
      });

      unsubscribers.push(unsubCols, unsubCards);
    });

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [projects]);

  // 2. Ouvinte Real-time para a subcoleção de membros do projeto selecionado
  useEffect(() => {
    if (!selectedProjectId) {
      setProjectMembers([]);
      return;
    }

    const currentProj = projects.find(p => p.id === selectedProjectId);

    const unsubMembers = onSnapshot(collection(db, 'projects', selectedProjectId, 'members'), async (snapshot) => {
      const membersList = snapshot.docs.map(doc => doc.data() as ProjectMember);
      setProjectMembers(membersList);

      // Auto-migração para projetos antigos criados antes da subcoleção de membros existir
      if (membersList.length === 0 && currentProj && currentProj.ownerEmail) {
        const ownerEmail = currentProj.ownerEmail.toLowerCase();
        try {
          console.log(`Projeto antigo detectado (${selectedProjectId}). Auto-migrando membros...`);
          // Adiciona o dono na subcoleção de membros
          await setDoc(doc(db, 'projects', selectedProjectId, 'members', ownerEmail), {
            email: ownerEmail,
            role: 'owner'
          });
          // Adiciona os outros membros como editores
          for (const email of currentProj.memberEmails) {
            const clean = email.trim().toLowerCase();
            if (clean !== ownerEmail) {
              await setDoc(doc(db, 'projects', selectedProjectId, 'members', clean), {
                email: clean,
                role: 'editor'
              });
            }
          }
        } catch (err) {
          console.error("Erro na auto-migração de membros:", err);
        }
      }
    }, (err) => {
      console.error("Erro ao ouvir membros:", err);
    });

    return () => unsubMembers();
  }, [selectedProjectId, projects]);

  // 2b. Buscar perfis (foto e nome de exibição) dos membros do projeto na coleção 'users'
  useEffect(() => {
    if (projectMembers.length === 0) {
      setMemberProfiles({});
      return;
    }

    const emails = projectMembers.map(m => m.email.toLowerCase());

    const fetchProfiles = async () => {
      const profilesMap: {[email: string]: {displayName: string; photoURL: string}} = {};

      // Primeiro popula fallbacks com iniciais para evitar telas em branco
      projectMembers.forEach(m => {
        const name = m.email.split('@')[0];
        profilesMap[m.email.toLowerCase()] = {
          displayName: name,
          photoURL: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`
        };
      });

      try {
        // Divide os e-mails em lotes de 30 (limite do 'in' do Firestore)
        const chunks: string[][] = [];
        for (let i = 0; i < emails.length; i += 30) {
          chunks.push(emails.slice(i, i + 30));
        }

        // Executa consultas paralelas para os lotes
        await Promise.all(
          chunks.map(async (chunk) => {
            const q = query(collection(db, 'users'), where('email', 'in', chunk));
            const snapshot = await getDocs(q);
            snapshot.docs.forEach(docSnap => {
              const data = docSnap.data();
              if (data.email) {
                profilesMap[data.email.toLowerCase()] = {
                  displayName: data.displayName || data.email.split('@')[0],
                  photoURL: data.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(data.displayName || data.email.split('@')[0])}`
                };
              }
            });
          })
        );

        setMemberProfiles(profilesMap);
      } catch (err) {
        console.error("Erro ao carregar perfis dos membros no Firestore:", err);
        setMemberProfiles(profilesMap); // mantém fallbacks
      }
    };

    fetchProfiles();
  }, [projectMembers]);

  // Enriquecer os membros do projeto com seus perfis (nome e foto)
  const enrichedProjectMembers = useMemo(() => {
    return projectMembers.map(member => {
      const emailLower = member.email.toLowerCase();
      const profile = memberProfiles[emailLower];
      return {
        ...member,
        displayName: profile?.displayName || member.email.split('@')[0],
        photoURL: profile?.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(member.email.split('@')[0])}`
      };
    });
  }, [projectMembers, memberProfiles]);

  // 3. Ouvinte Real-time para as Colunas e Cards do Projeto selecionado
  useEffect(() => {
    if (!selectedProjectId) {
      setColumns([]);
      setCards([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const colQuery = query(collection(db, 'projects', selectedProjectId, 'columns'), orderBy('position', 'asc'));
    const unsubCols = onSnapshot(colQuery, (snapshot) => {
      setColumns(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Column)));
    }, (err) => {
      console.error(err);
      setError(err);
    });

    const cardsQuery = query(collection(db, 'projects', selectedProjectId, 'cards'), orderBy('position', 'asc'));
    const unsubCards = onSnapshot(cardsQuery, (snapshot) => {
      setCards(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Card)));
    }, (err) => {
      console.error(err);
      setError(err);
    });

    setLoading(false);

    return () => {
      unsubCols();
      unsubCards();
    };
  }, [selectedProjectId]);

  // Computa o projeto e cargo do usuário logado
  const currentProject = useMemo(() => {
    return projects.find(p => p.id === selectedProjectId) || null;
  }, [projects, selectedProjectId]);

  const projectRole = useMemo(() => {
    if (!currentProject || !user) return null;
    
    // Se for Super Admin, tem sempre acesso total (cargo 'owner')
    if (user.role === 'super_admin' || user.role === 'admin') return 'owner';
    
    // Se for Admin da Organização e o projeto pertence a esta organização, tem acesso total (cargo 'owner')
    if (user.role === 'org_admin' && user.organizationId && currentProject.organizationId === user.organizationId) {
      return 'owner';
    }
    
    if (!user.email || projectMembers.length === 0) return null;
    const cleanEmail = user.email.toLowerCase();
    return projectMembers.find(m => m.email === cleanEmail)?.role || null;
  }, [currentProject, user, projectMembers]);

  // Ações de Projetos
  const selectProject = useCallback((id: string) => {
    setSelectedProjectId(id);
  }, []);

  const createNewProject = useCallback((name: string) => {
    return createProject(
      name, 
      user!.email!, 
      user!.displayName || 'Usuário', 
      user!.organizationId || ''
    );
  }, [user]);

  const shareCurrentProject = useCallback(async (email: string, role: 'editor' | 'viewer') => {
    if (projectRole !== 'owner') return Promise.reject('Apenas o dono pode compartilhar o projeto');
    
    await shareProject(selectedProjectId!, email, role);

    // Envia notificação de convite ao novo membro
    try {
      await addDoc(collection(db, 'notifications'), {
        recipientEmail: email.trim().toLowerCase(),
        senderEmail: user!.email!.toLowerCase(),
        projectId: selectedProjectId!,
        projectName: currentProject?.name || 'Projeto',
        type: 'project_invite',
        message: `${user!.email} convidou você para o projeto "${currentProject?.name || 'Projeto'}" como ${role === 'editor' ? 'Editor' : 'Leitor'}`,
        createdAt: Timestamp.now(),
        read: false
      });
    } catch (err) {
      console.error("Erro ao criar notificação de convite:", err);
    }
  }, [selectedProjectId, projectRole, user, currentProject]);

  const unshareCurrentProject = useCallback((email: string) => {
    if (projectRole !== 'owner') return Promise.reject('Apenas o dono pode gerenciar compartilhamento');
    return unshareProject(selectedProjectId!, email);
  }, [selectedProjectId, projectRole]);

  const removeCurrentProject = useCallback(() => {
    if (projectRole !== 'owner') return Promise.reject('Apenas o dono do projeto pode excluí-lo');
    return deleteProject(selectedProjectId!);
  }, [selectedProjectId, projectRole]);

  const editProjectName = useCallback((newName: string) => {
    if (projectRole !== 'owner') return Promise.reject('Apenas o dono do projeto pode renomeá-lo');
    return updateProjectName(selectedProjectId!, newName);
  }, [selectedProjectId, projectRole]);

  // Ações de Notificações
  const markNotificationAsRead = useCallback(async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      console.error("Erro ao marcar notificação como lida:", err);
    }
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    try {
      const batch = writeBatch(db);
      notifications.forEach(n => {
        if (!n.read) {
          batch.update(doc(db, 'notifications', n.id), { read: true });
        }
      });
      await batch.commit();
    } catch (err) {
      console.error("Erro ao marcar todas as notificações como lidas:", err);
    }
  }, [notifications]);

  const clearNotification = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (err) {
      console.error("Erro ao deletar notificação:", err);
    }
  }, []);

  const sendMentionNotifications = useCallback(async (
    cardId: string,
    text: string,
    type: 'mention_comment' | 'mention_desc'
  ) => {
    if (!user || !user.email || !selectedProjectId || !currentProject) return;
    if (!text.includes('@')) return;

    const senderEmail = user.email.toLowerCase();
    const card = cards.find(c => c.id === cardId);
    const cardTitle = card?.title || 'Nota';

    projectMembers.forEach(async (member) => {
      const memberEmail = member.email.toLowerCase();
      const username = memberEmail.split('@')[0];

      // Ignora auto-menção
      if (memberEmail === senderEmail) return;

      const mentionRegex = new RegExp(`@${username}\\b`, 'i');
      if (mentionRegex.test(text)) {
        const message = type === 'mention_comment'
          ? `${user.email} mencionou você em um comentário na nota "${cardTitle}"`
          : `${user.email} mencionou você na descrição da nota "${cardTitle}"`;

        try {
          await addDoc(collection(db, 'notifications'), {
            recipientEmail: memberEmail,
            senderEmail,
            projectId: selectedProjectId,
            projectName: currentProject.name,
            cardId,
            cardTitle,
            type,
            message,
            createdAt: Timestamp.now(),
            read: false
          });
        } catch (err) {
          console.error("Erro ao criar notificação de menção:", err);
        }
      }
    });
  }, [user, selectedProjectId, currentProject, projectMembers, cards]);

  // Ações de Segurança e Wrapper para o Kanban (bloqueiam se for 'viewer')
  const addCol = useCallback((t: string, p: number) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return createColumn(selectedProjectId!, t, p);
  }, [selectedProjectId, projectRole]);

  const editColTitle = useCallback((c: string, t: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return updateColumnTitle(selectedProjectId!, c, t);
  }, [selectedProjectId, projectRole]);

  const moveCol = useCallback((c: string, p: number) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return updateColumnPosition(selectedProjectId!, c, p);
  }, [selectedProjectId, projectRole]);

  const removeCol = useCallback((c: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return deleteColumn(selectedProjectId!, c);
  }, [selectedProjectId, projectRole]);

  const addCard = useCallback((i: CreateCardInput) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    const cardInput = {
      ...i,
      createdByEmail: user?.email || '',
      creatorName: user?.displayName || 'Usuário'
    };
    return createCard(selectedProjectId!, cardInput);
  }, [selectedProjectId, projectRole, user]);

  const editCard = useCallback(async (c: string, u: UpdateCardInput) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    
    const card = cards.find(card => card.id === c);

    // Check if title is being changed and log to timeline
    if (u.title !== undefined && card && u.title !== card.title) {
      const now = Timestamp.now();
      const newEvent: TimelineEvent = {
        id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
        type: 'comment',
        timestamp: now,
        userEmail: user?.email || 'Usuário',
        message: `Alterou o nome da tarefa para: "${u.title}"`
      };
      u.timeline = [...(u.timeline || card.timeline || []), newEvent];
    }

    // Check if assignee is being changed and send notification
    if (u.assigneeEmail !== undefined) {
      const newAssignee = u.assigneeEmail ? u.assigneeEmail.trim().toLowerCase() : null;
      const oldAssignee = card?.assigneeEmail ? card.assigneeEmail.trim().toLowerCase() : null;
      
      // If the assignee email actually changed and it's not assigning to oneself
      if (newAssignee && newAssignee !== oldAssignee && newAssignee !== user?.email?.toLowerCase()) {
        try {
          const cardTitle = u.title || card?.title || 'Nota';
          await addDoc(collection(db, 'notifications'), {
            recipientEmail: newAssignee,
            senderEmail: user!.email!.toLowerCase(),
            projectId: selectedProjectId!,
            projectName: currentProject?.name || 'Projeto',
            cardId: c,
            cardTitle,
            type: 'card_assign',
            message: `${user!.email} atribuiu você na nota "${cardTitle}"`,
            createdAt: Timestamp.now(),
            read: false
          });
        } catch (err) {
          console.error("Erro ao enviar notificação de atribuição:", err);
        }
      }
    }

    return updateCard(selectedProjectId!, c, u);
  }, [selectedProjectId, projectRole, cards, user, currentProject]);

  const moveCard = useCallback((c: string, col: string, p: number) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return updateCardPosition(selectedProjectId!, c, col, p);
  }, [selectedProjectId, projectRole]);

  const moveCardsBatch = useCallback((u: CardBatchPositionUpdate[]) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return updateCardPositionsBatch(selectedProjectId!, u);
  }, [selectedProjectId, projectRole]);

  const removeCard = useCallback((c: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return deleteCard(selectedProjectId!, c);
  }, [selectedProjectId, projectRole]);

  const addCheckItem = useCallback((c: string, t: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return addChecklistItem(selectedProjectId!, c, t);
  }, [selectedProjectId, projectRole]);

  const removeCheckItem = useCallback((c: string, i: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return removeChecklistItem(selectedProjectId!, c, i);
  }, [selectedProjectId, projectRole]);

  const toggleCheckItem = useCallback((c: string, i: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return toggleChecklistItem(selectedProjectId!, c, i, user?.email || 'Usuário');
  }, [selectedProjectId, projectRole, user]);

  const editCheckItemText = useCallback((c: string, i: string, t: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    return updateChecklistItemText(selectedProjectId!, c, i, t);
  }, [selectedProjectId, projectRole]);

  const startTimer = useCallback(async (cardId: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    const card = cards.find(c => c.id === cardId);
    if (!card) return;
    
    const now = Timestamp.now();
    const newEvent: TimelineEvent = {
      id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
      type: 'timer_start',
      timestamp: now,
      userEmail: user?.email || 'Usuário',
      message: 'Iniciou o relógio.'
    };

    return editCard(cardId, {
      timerStartedAt: now,
      timeline: [...(card.timeline || []), newEvent]
    });
  }, [cards, editCard, projectRole, user]);

  const stopTimer = useCallback(async (cardId: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    const card = cards.find(c => c.id === cardId);
    if (!card || !card.timerStartedAt) return;

    const now = Timestamp.now();
    const startSec = card.timerStartedAt.seconds;
    const duration = Math.max(0, now.seconds - startSec);

    const newLog: TimeLog = {
      id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
      startedAt: card.timerStartedAt,
      stoppedAt: now,
      duration,
      userEmail: user?.email || 'Usuário'
    };

    const formatDuration = (sec: number) => {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      return `${h}h ${m}m ${s}s`;
    };

    const newEvent: TimelineEvent = {
      id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
      type: 'timer_stop',
      timestamp: now,
      userEmail: user?.email || 'Usuário',
      message: `Parou o relógio. Duração da sessão: ${formatDuration(duration)}`
    };

    return editCard(cardId, {
      timerStartedAt: null,
      timeLogs: [...(card.timeLogs || []), newLog],
      timeline: [...(card.timeline || []), newEvent]
    });
  }, [cards, editCard, projectRole, user]);

  const addComment = useCallback(async (cardId: string, message: string) => {
    if (projectRole === 'viewer') return Promise.reject('Sem permissão de edição.');
    const card = cards.find(c => c.id === cardId);
    if (!card) return;

    const newEvent: TimelineEvent = {
      id: self.crypto?.randomUUID ? self.crypto.randomUUID() : Math.random().toString(36).substring(2),
      type: 'comment',
      timestamp: Timestamp.now(),
      userEmail: user?.email || 'Usuário',
      message
    };

    await editCard(cardId, {
      timeline: [...(card.timeline || []), newEvent]
    });

    // Envia notificações de menção se houver
    await sendMentionNotifications(cardId, message, 'mention_comment');
  }, [cards, editCard, projectRole, user, sendMentionNotifications]);

  const moveCardAcrossProjects = useCallback(async (projId: string, cId: string, newColId: string) => {
    try {
      const cardRef = doc(db, 'projects', projId, 'cards', cId);
      await updateDoc(cardRef, { columnId: newColId });
    } catch (err) {
      console.error("Erro ao mover card entre colunas do projeto:", err);
      throw err;
    }
  }, []);

  const contextValue = useMemo(() => ({
    projects, currentProject, projectMembers: enrichedProjectMembers, projectRole, selectProject, createNewProject, shareCurrentProject, unshareCurrentProject, removeCurrentProject, editProjectName,
    columns, cards, allProjectsCards, allProjectsColumns, loading, error,
    selectedCardId, setSelectedCardId,
    notifications, unreadNotificationsCount, markNotificationAsRead, markAllNotificationsAsRead, clearNotification, sendMentionNotifications,
    addCol, editColTitle, moveCol, removeCol,
    addCard, editCard, moveCard, moveCardAcrossProjects, moveCardsBatch, removeCard,
    addCheckItem, removeCheckItem, toggleCheckItem, editCheckItemText,
    startTimer, stopTimer, addComment
  }), [
    projects, currentProject, enrichedProjectMembers, projectRole, selectProject, createNewProject, shareCurrentProject, unshareCurrentProject, removeCurrentProject, editProjectName,
    columns, cards, allProjectsCards, allProjectsColumns, loading, error,
    selectedCardId,
    notifications, unreadNotificationsCount, markNotificationAsRead, markAllNotificationsAsRead, clearNotification, sendMentionNotifications,
    addCol, editColTitle, moveCol, removeCol,
    addCard, editCard, moveCard, moveCardAcrossProjects, moveCardsBatch, removeCard,
    addCheckItem, removeCheckItem, toggleCheckItem, editCheckItemText,
    startTimer, stopTimer, addComment
  ]);

  return (
    <KanbanContext.Provider value={contextValue}>
      {children}
    </KanbanContext.Provider>
  );
};

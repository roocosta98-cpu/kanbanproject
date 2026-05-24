import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  arrayUnion,
  arrayRemove
} from 'firebase/firestore';
import { db } from '../firebase/config';

export interface Project {
  id: string;
  name: string;
  ownerEmail: string;
  memberEmails: string[];
  createdAt: any;
  creatorName?: string;
  organizationId?: string | null;
}

export interface ProjectMember {
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  displayName?: string;
  photoURL?: string;
}

// 1. Criar novo Projeto com Colunas Default
export const createProject = async (
  name: string, 
  ownerEmail: string,
  creatorName?: string,
  organizationId?: string
): Promise<string> => {
  try {
    const cleanEmail = ownerEmail.trim().toLowerCase();
    
    const batch = writeBatch(db);
    
    // Cria o documento do projeto
    const projectRef = doc(collection(db, 'projects'));
    batch.set(projectRef, {
      name: name.trim(),
      ownerEmail: cleanEmail,
      memberEmails: [cleanEmail],
      createdAt: serverTimestamp(),
      createdByEmail: cleanEmail,
      creatorName: creatorName || 'Dono',
      organizationId: organizationId || null
    });

    // Cria o primeiro membro (Dono) na subcoleção members
    const memberRef = doc(db, 'projects', projectRef.id, 'members', cleanEmail);
    batch.set(memberRef, {
      email: cleanEmail,
      role: 'owner'
    });

    // Cria as colunas padrão: Pendente, A fazer, Concluído, Impedido
    const defaultColumns = ['Pendente', 'A fazer', 'Concluído', 'Impedido'];
    defaultColumns.forEach((colTitle, index) => {
      const colRef = doc(collection(db, 'projects', projectRef.id, 'columns'));
      batch.set(colRef, {
        title: colTitle,
        position: index
      });
    });

    // Executa o lote atomicamente
    await batch.commit();

    return projectRef.id;
  } catch (error) {
    console.error('Erro ao criar projeto:', error);
    throw error;
  }
};


// 2. Compartilhar acesso a um projeto (cria na subcoleção members e adiciona na lista geral)
export const shareProject = async (
  projectId: string,
  email: string,
  role: 'editor' | 'viewer'
): Promise<void> => {
  try {
    const cleanEmail = email.trim().toLowerCase();
    
    // Adiciona o e-mail à lista de controle rápido de e-mails para consulta
    await setDoc(doc(db, 'projects', projectId), {
      memberEmails: arrayUnion(cleanEmail)
    }, { merge: true });

    // Define o cargo do membro na subcoleção
    await setDoc(doc(db, 'projects', projectId, 'members', cleanEmail), {
      email: cleanEmail,
      role
    });
  } catch (error) {
    console.error('Erro ao compartilhar projeto:', error);
    throw error;
  }
};

// 3. Revogar acesso a um projeto
export const unshareProject = async (projectId: string, email: string): Promise<void> => {
  try {
    const cleanEmail = email.trim().toLowerCase();
    
    // Remove o e-mail da lista rápida
    await setDoc(doc(db, 'projects', projectId), {
      memberEmails: arrayRemove(cleanEmail)
    }, { merge: true });

    // Deleta o registro do membro
    await deleteDoc(doc(db, 'projects', projectId, 'members', cleanEmail));
  } catch (error) {
    console.error('Erro ao remover compartilhamento:', error);
    throw error;
  }
};

// Deletar Projeto completo
export const deleteProject = async (projectId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    console.error('Erro ao deletar projeto:', error);
    throw error;
  }
};

// Atualizar Nome do Projeto
export const updateProjectName = async (projectId: string, newName: string): Promise<void> => {
  try {
    await setDoc(doc(db, 'projects', projectId), {
      name: newName.trim()
    }, { merge: true });
  } catch (error) {
    console.error('Erro ao atualizar nome do projeto:', error);
    throw error;
  }
};

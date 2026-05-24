import { collection, getDocs, doc, setDoc, deleteDoc, query, orderBy, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

export interface InvitedUser {
  email: string;
  role: 'super_admin' | 'org_admin' | 'org_user' | 'admin' | 'user'; // legacy role compatibility included
  name?: string;
  organizationId?: string | null;
  organizationName?: string | null;
  invitedAt?: any;
}

export interface Organization {
  id: string;
  name: string;
  createdBy: string;
  createdAt: any;
}

// 1. Buscar todos os usuários do sistema (Super Admin)
export const getInvitedUsers = async (): Promise<InvitedUser[]> => {
  try {
    const [usersSnapshot, invitedSnapshot] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'invited_users'))
    ]);

    const list: InvitedUser[] = [];
    const seenEmails = new Set<string>();

    usersSnapshot.docs.forEach(doc => {
      const data = doc.data();
      const email = (data.email || '').trim().toLowerCase();
      if (email) {
        seenEmails.add(email);
        list.push({
          email,
          role: data.role || 'org_user',
          name: data.displayName || '',
          organizationId: data.organizationId || null,
          organizationName: data.organizationName || null,
          invitedAt: data.lastLogin || null
        });
      }
    });

    invitedSnapshot.docs.forEach(doc => {
      const email = doc.id.trim().toLowerCase();
      if (!seenEmails.has(email)) {
        const data = doc.data();
        list.push({
          email,
          role: data.role || 'org_user',
          name: data.name || '',
          organizationId: data.organizationId || null,
          organizationName: data.organizationName || null,
          invitedAt: data.invitedAt || null
        });
      }
    });

    return list.sort((a, b) => {
      const tA = a.invitedAt?.seconds || (a.invitedAt instanceof Date ? a.invitedAt.getTime() : 0);
      const tB = b.invitedAt?.seconds || (b.invitedAt instanceof Date ? b.invitedAt.getTime() : 0);
      return tB - tA;
    });
  } catch (error) {
    console.error('Erro ao buscar lista unificada de usuários:', error);
    throw error;
  }
};

// 2. Buscar usuários filtrados por Organização (Org Admin)
export const getInvitedUsersByOrg = async (organizationId: string): Promise<InvitedUser[]> => {
  try {
    const qUsers = query(collection(db, 'users'), where('organizationId', '==', organizationId));
    const qInvited = query(collection(db, 'invited_users'), where('organizationId', '==', organizationId));
    
    const [usersSnapshot, invitedSnapshot] = await Promise.all([
      getDocs(qUsers),
      getDocs(qInvited)
    ]);

    const list: InvitedUser[] = [];
    const seenEmails = new Set<string>();

    usersSnapshot.docs.forEach(doc => {
      const data = doc.data();
      const email = (data.email || '').trim().toLowerCase();
      if (email) {
        seenEmails.add(email);
        list.push({
          email,
          role: data.role || 'org_user',
          name: data.displayName || '',
          organizationId: data.organizationId || null,
          organizationName: data.organizationName || null,
          invitedAt: data.lastLogin || null
        });
      }
    });

    invitedSnapshot.docs.forEach(doc => {
      const email = doc.id.trim().toLowerCase();
      if (!seenEmails.has(email)) {
        const data = doc.data();
        list.push({
          email,
          role: data.role || 'org_user',
          name: data.name || '',
          organizationId: data.organizationId || null,
          organizationName: data.organizationName || null,
          invitedAt: data.invitedAt || null
        });
      }
    });

    return list.sort((a, b) => {
      const tA = a.invitedAt?.seconds || (a.invitedAt instanceof Date ? a.invitedAt.getTime() : 0);
      const tB = b.invitedAt?.seconds || (b.invitedAt instanceof Date ? b.invitedAt.getTime() : 0);
      return tB - tA;
    });
  } catch (error) {
    console.error('Erro ao buscar lista unificada de usuários da organização:', error);
    throw error;
  }
};

// 3. Convidar/Criar um usuário para uma Organização
export const inviteUserToOrg = async (
  email: string,
  role: 'org_admin' | 'org_user',
  organizationId: string,
  organizationName: string,
  name?: string
): Promise<void> => {
  try {
    const emailKey = email.trim().toLowerCase();
    await setDoc(doc(db, 'invited_users', emailKey), {
      email: emailKey,
      role,
      name: name?.trim() || '',
      organizationId,
      organizationName,
      invitedAt: new Date()
    });
  } catch (error) {
    console.error('Erro ao convidar usuário para organização:', error);
    throw error;
  }
};

// 4. Buscar Organizações (Super Admin)
export const getOrganizations = async (): Promise<Organization[]> => {
  try {
    const q = query(collection(db, 'organizations'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Organization));
  } catch (error) {
    console.error('Erro ao buscar organizações:', error);
    throw error;
  }
};

// 5. Criar nova Organização
export const createOrganization = async (name: string, creatorEmail: string): Promise<string> => {
  try {
    const orgRef = doc(collection(db, 'organizations'));
    await setDoc(orgRef, {
      id: orgRef.id,
      name: name.trim(),
      createdBy: creatorEmail.trim().toLowerCase(),
      createdAt: serverTimestamp()
    });
    return orgRef.id;
  } catch (error) {
    console.error('Erro ao criar organização:', error);
    throw error;
  }
};

// 6. Remover o acesso (desconvidar) de um e-mail
export const removeInvitation = async (email: string): Promise<void> => {
  try {
    const emailKey = email.trim().toLowerCase();
    await deleteDoc(doc(db, 'invited_users', emailKey));
  } catch (error) {
    console.error('Erro ao remover permissão do e-mail:', error);
    throw error;
  }
};

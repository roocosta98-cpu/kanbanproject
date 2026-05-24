import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, updateDoc } from 'firebase/firestore';
import { storage, db } from '../firebase/config';

/**
 * Faz o upload de uma imagem de capa para um Card específico no Firebase Storage.
 * Restringe o arquivo a imagens de no máximo 5MB para alinhar com as regras de segurança.
 *
 * @param cardId ID do card ao qual a imagem pertence
 * @param file O arquivo de imagem a ser enviado (normalmente obtido de um input file)
 * @returns Promise<string> A URL de download pública para a imagem do card
 */
export const uploadCardCover = async (cardId: string, file: File): Promise<string> => {
  try {
    // 1. Validação local do tamanho (5MB) antes de iniciar a transmissão
    const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 Megabytes
    if (file.size > MAX_SIZE_BYTES) {
      throw new Error('O arquivo de imagem excede o limite máximo permitido de 5MB.');
    }

    // 2. Validação local do tipo MIME
    if (!file.type.startsWith('image/')) {
      throw new Error('Formato de arquivo inválido. Apenas imagens (image/*) são permitidas.');
    }

    // 3. Montagem do caminho do arquivo no Storage
    const fileExtension = file.name.split('.').pop() || 'jpg';
    const uniqueFileName = `cover_${Date.now()}.${fileExtension}`;
    const storagePath = `card_covers/${cardId}/${uniqueFileName}`;
    
    // Referência para o arquivo no bucket
    const storageRef = ref(storage, storagePath);

    // 4. Executa o upload dos bytes do arquivo
    const snapshot = await uploadBytes(storageRef, file);

    // 5. Obtém a URL de download pública e permanente
    const downloadUrl = await getDownloadURL(snapshot.ref);

    // 6. Atualiza a propriedade "imageUrl" no documento do Card correspondente
    const cardDocRef = doc(db, 'cards', cardId);
    await updateDoc(cardDocRef, {
      imageUrl: downloadUrl
    });

    return downloadUrl;
  } catch (error) {
    console.error(`Erro no uploadCardCover do card ${cardId}:`, error);
    throw error;
  }
};

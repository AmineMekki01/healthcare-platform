import { apiFetchAuth } from '@/lib/apiClient';

export type ChatSummary = {
  id: string;
  title: string;
  created_at?: string;
  updated_at?: string;
  message_count?: number;
  last_message?: string | null;
  last_message_date?: string;
};

export type ChatMessage = {
  id?: string;
  chat_id?: string;
  user_id?: string;
  role?: 'user' | 'assistant' | string;
  content: string;
  created_at?: string;
};

export type ChatDocument = {
  id: string;
  filename: string;
  file_size?: number;
  storage_type?: string;
  token_count?: number;
  created_at?: string;
};

export type PatientSearchResult = {
  patient_id: string;
  full_name: string;
  age?: number;
  sex?: string;
};

type SendMessageParams = {
  content: string;
  chatId: string;
  patientId?: string | null;
  patientMentions?: string[];
};

const qs = (params: Record<string, string | number | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

const toUploadableFile = (file: any) => {
  if (!file) return null;

  if (typeof File !== 'undefined' && file instanceof File) {
    return file;
  }

  if (typeof File !== 'undefined' && file?.file instanceof File) {
    return file.file;
  }

  const uri = file?.uri;
  if (!uri) return null;

  const name = file?.name || uri.split('/').pop() || 'upload';
  const type = file?.mimeType || file?.type || 'application/octet-stream';

  return { uri, name, type };
};

export const chatbotService = {
  async getUserChats(): Promise<ChatSummary[]> {
    return (await apiFetchAuth('/api/v1/chatbot/chats')) as any;
  },

  async createChat(title: string): Promise<any> {
    return apiFetchAuth('/api/v1/chatbot/chats', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  async deleteChat(chatId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/chatbot/chats/${encodeURIComponent(chatId)}`, {
      method: 'DELETE',
    });
  },

  async getChatMessages(chatId: string): Promise<ChatMessage[]> {
    const chat = (await apiFetchAuth(`/api/v1/chatbot/chats/${encodeURIComponent(chatId)}`)) as any;
    const msgs = (chat?.messages || []) as ChatMessage[];
    return msgs.map((m) => ({ ...m, role: m.role || 'assistant' }));
  },

  async sendMessage(params: SendMessageParams): Promise<ChatMessage> {
    const patientMentions = Array.from(
      new Set(
        (params.patientMentions || [])
          .map((id) => String(id || '').trim())
          .filter((id) => id.length > 0)
      )
    );

    const body = {
      chat_id: params.chatId,
      content: params.content,
      role: 'user',
      patient_mentions: patientMentions,
      ...(params.patientId ? { patient_id: params.patientId } : {}),
    };

    return (await apiFetchAuth('/api/v1/chatbot/agent-response', {
      method: 'POST',
      body: JSON.stringify(body),
    })) as any;
  },

  async deleteMessage(messageId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/chatbot/message/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    });
  },

  async searchPatients(params: { query: string; limit?: number }): Promise<PatientSearchResult[]> {
    const data = (await apiFetchAuth(
      `/api/v1/chatbot/patients/search${qs({ search: params.query, limit: params.limit ?? 5 })}`
    )) as any;

    return (data?.patients || []) as PatientSearchResult[];
  },

  async getChatDocuments(chatId: string): Promise<ChatDocument[]> {
    const data = (await apiFetchAuth(`/api/v1/chatbot/chats/${encodeURIComponent(chatId)}/documents`)) as any;

    const docs = (data?.documents || []) as any[];
    return docs.map((doc) => ({
      id: String(doc.id),
      filename: String(doc.filename),
      file_size: doc.file_size,
      storage_type: doc.storage_type,
      token_count: doc.token_count,
      created_at: doc.created_at,
    }));
  },

  async uploadDocuments(chatId: string, files: any[]): Promise<any[]> {
    const results: any[] = [];

    for (const file of files) {
      const formData = new FormData();
      const uploadable = toUploadableFile(file);
      if (!uploadable) continue;

      formData.append('file', uploadable as any);

      const res = await apiFetchAuth(`/api/v1/chatbot/chats/${encodeURIComponent(chatId)}/documents`, {
        method: 'POST',
        body: formData as any,
      });

      results.push(res);
    }

    return results;
  },

  async deleteDocument(chatId: string, documentId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/chatbot/chats/${encodeURIComponent(chatId)}/documents/${encodeURIComponent(documentId)}`, {
      method: 'DELETE',
    });
  },

  formatFileSize(bytes?: number): string {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  },
};

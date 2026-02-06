import { apiFetchAuth } from '@/lib/apiClient';
import { getApiBaseUrl } from '@/lib/config';
import type { UserType } from '@/shared/auth';

export type ChatItem = {
  id: string;
  senderUserId: string;
  recipientUserId: string;
  firstNameSender?: string;
  lastNameSender?: string;
  firstNameRecipient: string;
  firstNameRecipientAr?: string;
  lastNameRecipient: string;
  lastNameRecipientAr?: string;
  updatedAt: string;
  latestMessageContent?: string | null;
  latestMessageTime?: string | null;
  recipientImageUrl?: string;
  recipientUserType?: string;
  unreadMessagesCount?: number;
};

export type ChatMessage = {
  id?: string;
  chatId: string;
  senderId: string;
  content?: string | null;
  key?: string | null;
  createdAt: string;
};

export type ChatSearchUser = {
  userId: string;
  firstName: string;
  firstNameAr?: string;
  lastName: string;
  lastNameAr?: string;
  userType: string;
  profile_photo_url?: string;
};

type UploadImageResponse = {
  presigned_url?: string;
  key?: string;
  s3_key?: string;
};

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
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

export const chatService = {
  getWsUrl(params: { token: string }) {
    const base = getApiBaseUrl();
    const wsBase = base.startsWith('https://') ? base.replace('https://', 'wss://') : base.replace('http://', 'ws://');
    return `${wsBase}/ws${qs({ token: params.token })}`;
  },

  async getChats(): Promise<ChatItem[]> {
    const data = (await apiFetchAuth('/api/v1/chats')) as any;
    return Array.isArray(data) ? (data as ChatItem[]) : [];
  },

  async getMessages(params: { chatId: string }): Promise<ChatMessage[]> {
    const data = (await apiFetchAuth(`/api/v1/chats/${encodeURIComponent(params.chatId)}/messages`)) as any;
    const messages = Array.isArray(data?.messages) ? data.messages : Array.isArray(data) ? data : [];
    return (messages as any[]).map((m) => ({
      id: m.id,
      chatId: String(m.chatId || m.chat_id || params.chatId),
      senderId: String(m.senderId || m.sender_id || ''),
      content: m.content ?? null,
      key: m.key ?? null,
      createdAt: String(m.createdAt || m.created_at || ''),
    }));
  },

  async sendMessage(params: { chatId: string; recipientId: string; content: string; key?: string | null }) {
    await apiFetchAuth('/api/v1/chats/send-message', {
      method: 'POST',
      body: JSON.stringify({
        chatId: params.chatId,
        recipientId: params.recipientId,
        content: params.content,
        key: params.key ?? null,
      }),
    });
  },

  async uploadImage(params: { file: any }) {
    const uploadable = toUploadableFile(params.file);
    if (!uploadable) {
      throw new Error('Invalid image');
    }

    const formData = new FormData();
    formData.append('file', uploadable as any);

    const res = (await apiFetchAuth('/api/v1/chats/upload-image', {
      method: 'POST',
      body: formData as any,
    })) as UploadImageResponse;

    const url = res?.presigned_url || '';
    const key = res?.s3_key || res?.key || '';

    return { presignedUrl: url, key };
  },

  async searchUsers(params: { name: string; userId: string; userType: UserType | string }): Promise<ChatSearchUser[]> {
    const name = String(params.name || '').trim();
    if (!name) return [];
    const data = (await apiFetchAuth(
      `/api/v1/chats/search/${encodeURIComponent(name)}/${encodeURIComponent(params.userId)}${qs({ userType: params.userType })}`
    )) as any;
    const users = Array.isArray(data?.users) ? data.users : Array.isArray(data) ? data : [];
    return users as ChatSearchUser[];
  },

  async findOrCreateChat(params: {
    currentUserId: string;
    selectedUserId: string;
    currentUserType: UserType | string;
    selectedUserType: string;
  }): Promise<ChatItem[]> {
    const data = (await apiFetchAuth(
      `/api/v1/chats/find-or-create${qs({
        currentUserId: params.currentUserId,
        selectedUserId: params.selectedUserId,
        currentUserType: params.currentUserType,
        selectedUserType: params.selectedUserType,
      })}`
    )) as any;

    const chats = Array.isArray(data?.chats) ? data.chats : Array.isArray(data) ? data : [];
    return chats as ChatItem[];
  },
};

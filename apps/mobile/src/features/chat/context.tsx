import React from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/shared/auth';
import { tokenStorage } from '@/shared/auth/tokenStorage';
import { chatService, type ChatItem, type ChatMessage } from './service';

type ChatContextValue = {
  chats: ChatItem[];
  messagesByChatId: Record<string, ChatMessage[]>;
  socketConnected: boolean;
  refreshingChats: boolean;
  loadingMessagesByChatId: Record<string, boolean>;
  refreshChats: () => Promise<void>;
  loadMessages: (chatId: string) => Promise<void>;
  sendTextMessage: (params: { chatId: string; recipientId: string; content: string }) => Promise<void>;
  sendImageMessage: (params: { chatId: string; recipientId: string; file: any }) => Promise<void>;
  setWsEnabled: (enabled: boolean) => void;
};

const ChatContext = React.createContext<ChatContextValue | null>(null);

const sortChatsByLatest = (items: ChatItem[]) => {
  return [...items].sort((a, b) => {
    const timeA = new Date(String(a.latestMessageTime || a.updatedAt || 0)).getTime();
    const timeB = new Date(String(b.latestMessageTime || b.updatedAt || 0)).getTime();
    return timeB - timeA;
  });
};

const normalizeWsPayload = (raw: any): ChatMessage | null => {
  if (!raw || typeof raw !== 'object') return null;
  const chatId = String(raw.chatId || raw.chat_id || '');
  const senderId = String(raw.senderId || raw.sender_id || '');
  const content = raw.content ?? null;
  const createdAt = String(raw.createdAt || raw.created_at || new Date().toISOString());
  if (!chatId || !senderId) return null;
  return { chatId, senderId, content, createdAt };
};

export function ChatProvider(props: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.userId || '';

  const [chats, setChats] = React.useState<ChatItem[]>([]);
  const [messagesByChatId, setMessagesByChatId] = React.useState<Record<string, ChatMessage[]>>({});
  const [loadingMessagesByChatId, setLoadingMessagesByChatId] = React.useState<Record<string, boolean>>({});
  const [refreshingChats, setRefreshingChats] = React.useState(false);
  const [socketConnected, setSocketConnected] = React.useState(false);
  const [wsEnabled, setWsEnabled] = React.useState(false);

  const wsRef = React.useRef<WebSocket | null>(null);
  const pingRef = React.useRef<any>(null);
  const messagesByChatIdRef = React.useRef(messagesByChatId);
  messagesByChatIdRef.current = messagesByChatId;

  const refreshChats = React.useCallback(async () => {
    if (!userId) return;
    setRefreshingChats(true);
    try {
      const items = await chatService.getChats();
      setChats(sortChatsByLatest(items));
    } finally {
      setRefreshingChats(false);
    }
  }, [userId]);

  const loadMessages = React.useCallback(async (chatId: string) => {
    const id = String(chatId || '').trim();
    if (!id) return;

    setLoadingMessagesByChatId((prev) => ({ ...prev, [id]: true }));
    try {
      const msgs = await chatService.getMessages({ chatId: id });
      setMessagesByChatId((prev) => ({ ...prev, [id]: Array.isArray(msgs) ? msgs : [] }));
    } finally {
      setLoadingMessagesByChatId((prev) => ({ ...prev, [id]: false }));
    }
  }, []);

  const upsertIncomingMessage = React.useCallback((msg: ChatMessage) => {
    setMessagesByChatId((prev) => {
      const current = Array.isArray(prev[msg.chatId]) ? prev[msg.chatId] : [];
      const exists = current.some(
        (x) => x.senderId === msg.senderId && String(x.createdAt) === String(msg.createdAt) && String(x.content || '') === String(msg.content || '')
      );
      if (exists) {
        return prev;
      }
      return { ...prev, [msg.chatId]: [...current, msg] };
    });

    setChats((prev) => {
      const updated = prev.map((c) => {
        if (c.id !== msg.chatId) return c;
        return {
          ...c,
          latestMessageContent: msg.content ?? null,
          latestMessageTime: msg.createdAt,
          updatedAt: msg.createdAt,
        };
      });
      return sortChatsByLatest(updated);
    });
  }, []);

  const sendTextMessage = React.useCallback(
    async (params: { chatId: string; recipientId: string; content: string }) => {
      const chatId = String(params.chatId || '').trim();
      const recipientId = String(params.recipientId || '').trim();
      const content = String(params.content || '').trim();
      if (!chatId || !recipientId || !content) return;

      const optimistic: ChatMessage = {
        chatId,
        senderId: userId,
        content,
        createdAt: new Date().toISOString(),
      };
      upsertIncomingMessage(optimistic);

      await chatService.sendMessage({ chatId, recipientId, content, key: null });
    },
    [upsertIncomingMessage, userId]
  );

  const sendImageMessage = React.useCallback(
    async (params: { chatId: string; recipientId: string; file: any }) => {
      const chatId = String(params.chatId || '').trim();
      const recipientId = String(params.recipientId || '').trim();
      if (!chatId || !recipientId) return;

      const upload = await chatService.uploadImage({ file: params.file });
      if (!upload.presignedUrl) {
        throw new Error('Upload failed');
      }

      const optimistic: ChatMessage = {
        chatId,
        senderId: userId,
        content: upload.presignedUrl,
        key: upload.key,
        createdAt: new Date().toISOString(),
      };
      upsertIncomingMessage(optimistic);

      await chatService.sendMessage({ chatId, recipientId, content: upload.presignedUrl, key: upload.key || null });
    },
    [upsertIncomingMessage, userId]
  );

  React.useEffect(() => {
    refreshChats();
  }, [refreshChats]);

  React.useEffect(() => {
    if (!userId || !wsEnabled) return;

    let ws: WebSocket | null = null;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoff = 1000;
    const MAX_BACKOFF = 30000;

    const connect = async () => {
      const token = await tokenStorage.getAccessToken();
      if (cancelled || !token) {
        return;
      }

      const url = chatService.getWsUrl();


      if (Platform.OS === 'web') {
        ws = new WebSocket(url, ['bearer', token]);
      } else {
        const WSConstructor: any = WebSocket;
        ws = new WSConstructor(url, undefined, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
      const socket = ws;
      if (!socket) {
        return;
      }

      wsRef.current = socket;
      setSocketConnected(false);

      socket.onopen = () => {
        setSocketConnected(true);
        backoff = 1000;

        refreshChats();
        const loadedIds = Object.keys(messagesByChatIdRef.current);
        loadedIds.forEach((id) => loadMessages(id));

        if (pingRef.current) {
          clearInterval(pingRef.current);
        }
        pingRef.current = setInterval(() => {
          try {
            socket.send(JSON.stringify({ type: 'ping' }));
          } catch {
          }
        }, 30000);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data || '{}'));
          const msg = normalizeWsPayload(data);
          if (msg) {
            upsertIncomingMessage(msg);
            return;
          }
          if (data?.type === 'new_message') {
            const mapped = normalizeWsPayload({
              chatId: data.chatId || data.chat_id,
              senderId: data.senderId || data.sender_id,
              content: data.content,
              createdAt: data.createdAt || data.created_at,
            });
            if (mapped) upsertIncomingMessage(mapped);
          }
        } catch {
          console.error('Failed to parse WebSocket message', event.data);
        }
      };

      socket.onclose = (event) => {
        setSocketConnected(false);
        if (!cancelled) {
          reconnectTimer = setTimeout(() => {
            backoff = Math.min(backoff * 2, MAX_BACKOFF);
            connect();
          }, backoff);
        }
      };

      socket.onerror = (event) => {
        setSocketConnected(false);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        ws?.close();
      } catch {
      }
      wsRef.current = null;
      setSocketConnected(false);
      if (pingRef.current) {
        clearInterval(pingRef.current);
        pingRef.current = null;
      }
    };
  }, [upsertIncomingMessage, userId, refreshChats, loadMessages, wsEnabled]);

  const value = React.useMemo<ChatContextValue>(
    () => ({
      chats,
      messagesByChatId,
      socketConnected,
      refreshingChats,
      loadingMessagesByChatId,
      refreshChats,
      loadMessages,
      sendTextMessage,
      sendImageMessage,
      setWsEnabled,
    }),
    [
      chats,
      loadingMessagesByChatId,
      messagesByChatId,
      refreshChats,
      refreshingChats,
      sendImageMessage,
      sendTextMessage,
      socketConnected,
      loadMessages,
    ]
  );

  return <ChatContext.Provider value={value}>{props.children}</ChatContext.Provider>;
}

export const useChat = () => {
  const ctx = React.useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within ChatProvider');
  }
  return ctx;
};

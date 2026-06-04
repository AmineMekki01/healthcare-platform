import React from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { chatService, type ChatItem, type ChatSearchUser, useChat } from '@/features/chat';
import { ChatThread } from './ChatThreadScreen';

const isLikelyImageUrl = (raw: string | null | undefined) => {
  const s = String(raw || '').trim();
  if (!s) return false;
  return s.startsWith('http://') || s.startsWith('https://');
};

const truncate = (raw: string | null | undefined, max = 60) => {
  const s = String(raw || '').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
};

const userTypeLabel = (t: string) => {
  const s = String(t || '').trim().toLowerCase();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const userTypeColor = (t: string) => {
  const s = String(t || '').trim().toLowerCase();
  if (s === 'doctor') return { bg: 'bg-hc-primary/10', text: 'text-hc-primary' };
  if (s === 'patient') return { bg: 'bg-hc-success/10', text: 'text-hc-success' };
  return { bg: 'bg-hc-muted/10', text: 'text-hc-muted' };
};

const smartTime = (raw: string | null | undefined, locale: string | undefined) => {
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const isToday = d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();

  try {
    if (isToday) {
      return new Intl.DateTimeFormat(locale || undefined, { hour: '2-digit', minute: '2-digit' }).format(d);
    }
    return new Intl.DateTimeFormat(locale || undefined, { month: 'short', day: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
};

export default function MessagesListScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const { chats, refreshChats, refreshingChats, socketConnected, setWsEnabled } = useChat();

  const userId = user?.userId || '';

  React.useEffect(() => {
    setWsEnabled(true);
    return () => setWsEnabled(false);
  }, [setWsEnabled]);

  const [query, setQuery] = React.useState('');
  const [searching, setSearching] = React.useState(false);
  const [results, setResults] = React.useState<ChatSearchUser[]>([]);
  const [searchError, setSearchError] = React.useState('');
  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const doSearch = React.useCallback(
    async (text: string) => {
      const q = String(text || '').trim();
      if (!q) {
        setResults([]);
        setSearchError('');
        return;
      }
      if (!userId) return;

      setSearching(true);
      setSearchError('');
      try {
        const users = await chatService.searchUsers({ name: q });
        setResults(Array.isArray(users) ? users : []);
      } catch (e: any) {
        setSearchError(String(e?.message || t('chatbot.errorGeneric')));
      } finally {
        setSearching(false);
      }
    },
    [t, userId]
  );

  React.useEffect(() => {
    const handle = setTimeout(() => {
      doSearch(query);
    }, 350);
    return () => clearTimeout(handle);
  }, [doSearch, query]);

  const isWeb = Platform.OS === 'web';
  const [selectedChatIdWeb, setSelectedChatIdWeb] = React.useState<string>('');
  const [sidebarOpen, setSidebarOpen] = React.useState(true);

  const openChat = React.useCallback(
    (chat: ChatItem) => {
      if (isWeb) {
        setSelectedChatIdWeb(chat.id);
        return;
      }
      router.push(`/messages/${chat.id}` as any);
    },
    [isWeb, router]
  );

  const handleSelectUser = React.useCallback(
    async (u: ChatSearchUser) => {
      if (!userId) return;
      try {
        const created = await chatService.findOrCreateChat({
          selectedUserId: u.userId,
        });
        await refreshChats();
        const chat = Array.isArray(created) ? created[0] : null;
        if (chat?.id) {
          setQuery('');
          setResults([]);
          openChat(chat);
        }
      } catch (e: any) {
        setSearchError(String(e?.message || t('chatbot.errorGeneric')));
      }
    },
    [openChat, refreshChats, t, userId]
  );

  const ChatRow = React.useCallback(
    (c: ChatItem, selected?: boolean) => {
      const nameEn = `${c.firstNameRecipient || ''} ${c.lastNameRecipient || ''}`.trim();
      const nameAr = `${c.firstNameRecipientAr || c.firstNameRecipient || ''} ${c.lastNameRecipientAr || c.lastNameRecipient || ''}`.trim();
      const name = (isArabic ? nameAr : nameEn) || nameEn || nameAr || t('profile.unknown');

      const last = c.latestMessageContent || '';
      const lastText = isLikelyImageUrl(last) ? t('messages.photo') : truncate(last, 48);
      const ts = smartTime(c.latestMessageTime || c.updatedAt, i18n.language);
      const typeLabel = userTypeLabel(c.recipientUserType || '');
      const typeColors = userTypeColor(c.recipientUserType || '');
      const unread = (c.unreadMessagesCount || 0) > 0;

      return (
        <Pressable
          key={c.id}
          className={
            selected
              ? 'mt-2 flex-row items-center gap-3 rounded-2xl border border-hc-primary/30 bg-hc-primary/5 px-3 py-3'
              : 'mt-2 flex-row items-center gap-3 rounded-2xl bg-white px-3 py-3'
          }
          onPress={() => openChat(c)}
        >
          {c.recipientImageUrl ? (
            <Image source={{ uri: c.recipientImageUrl }} style={{ width: 44, height: 44, borderRadius: 22 }} />
          ) : (
            <View className="h-11 w-11 items-center justify-center rounded-full bg-hc-primary/10">
              <FontAwesome name="user" size={18} color="#312E81" />
            </View>
          )}

          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-extrabold text-hc-text" numberOfLines={1}>
                {name}
              </Text>
              {typeLabel ? (
                <View className={`rounded-md px-1.5 py-0.5 ${typeColors.bg}`}>
                  <Text className={`text-[10px] font-extrabold ${typeColors.text}`}>{typeLabel}</Text>
                </View>
              ) : null}
            </View>
            <Text className="mt-1 text-xs text-hc-muted" numberOfLines={1}>
              {lastText}
            </Text>
          </View>

          <View className="items-end gap-1">
            <Text className="text-[10px] font-semibold text-hc-muted">{ts}</Text>
            {unread ? (
              <View className="h-5 min-w-[20px] items-center justify-center rounded-full bg-hc-primary px-1.5">
                <Text className="text-[10px] font-extrabold text-white">{c.unreadMessagesCount}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      );
    },
    [isArabic, openChat, t]
  );

  const SearchRow = React.useCallback(
    (u: ChatSearchUser) => {
      const name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      const typeLabel = userTypeLabel(u.userType);
      const typeColors = userTypeColor(u.userType);
      return (
        <Pressable
          key={`${u.userType}-${u.userId}`}
          className="mt-2 flex-row items-center gap-3 rounded-2xl bg-white px-3 py-3"
          onPress={() => handleSelectUser(u)}
        >
          {u.profile_photo_url ? (
            <Image source={{ uri: u.profile_photo_url }} style={{ width: 40, height: 40, borderRadius: 20 }} />
          ) : (
            <View className="h-10 w-10 items-center justify-center rounded-full bg-hc-primary/10">
              <FontAwesome name="user" size={16} color="#312E81" />
            </View>
          )}
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-extrabold text-hc-text" numberOfLines={1}>
                {name || t('profile.unknown')}
              </Text>
              {typeLabel ? (
                <View className={`rounded-md px-1.5 py-0.5 ${typeColors.bg}`}>
                  <Text className={`text-[10px] font-extrabold ${typeColors.text}`}>{typeLabel}</Text>
                </View>
              ) : null}
            </View>
            {u.patientCode ? (
              <Text className="mt-1 text-[11px] font-semibold text-hc-muted">{u.patientCode}</Text>
            ) : null}
          </View>
          <FontAwesome name="chevron-right" size={14} color="#6B7280" />
        </Pressable>
      );
    },
    [handleSelectUser, t]
  );

  const ChatList = React.useCallback(
    () => (
      <View className="px-5 pt-10">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-2xl font-extrabold text-hc-text">{t('messages.title')}</Text>
            <View className="mt-1 flex-row items-center gap-2">
              <View className={socketConnected ? 'h-2 w-2 rounded-full bg-hc-success' : 'h-2 w-2 rounded-full bg-hc-muted'} />
              <Text className="text-sm font-semibold text-hc-muted">{socketConnected ? t('messages.status.online') : t('messages.status.offline')}</Text>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={refreshChats} disabled={refreshingChats}>
              <FontAwesome name="refresh" size={16} color="#1F2937" />
            </Pressable>
          </View>
        </View>

        <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white p-4">
          <View className="flex-row items-center gap-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
            <FontAwesome name="search" size={14} color="#6B7280" />
            <TextInput
              className="flex-1 text-base text-hc-text"
              placeholder={t('messages.search.placeholder')}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
          </View>

          {searching ? <Text className="mt-2 text-sm text-hc-muted">{t('messages.search.searching')}</Text> : null}
          {searchError ? <Text className="mt-2 text-sm font-semibold text-hc-error">{searchError}</Text> : null}

          {results.length > 0 ? <View className="mt-3">{results.map(SearchRow)}</View> : null}
        </View>

        <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white p-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-extrabold text-hc-text">{t('messages.chats.title')}</Text>
            <Text className="text-xs font-bold text-hc-muted">{String(chats.length)}</Text>
          </View>
          {chats.length === 0 ? <Text className="mt-2 text-sm text-hc-muted">{t('messages.chats.empty')}</Text> : null}
          {chats.map((c) => {
            const selected = isWeb && String(selectedChatIdWeb || '') === String(c.id);
            return ChatRow(c, selected);
          })}
        </View>
      </View>
    ),
    [ChatRow, SearchRow, chats.length, isWeb, query, refreshingChats, refreshChats, results, searching, searchError, selectedChatIdWeb, socketConnected, t]
  );

  return (
    <View className="flex-1 bg-hc-surface">
      {isWeb ? (
        <View className="flex-1 items-center bg-hc-surface">
          <View className="flex h-full w-full max-w-[1400px] flex-row">
            {sidebarOpen ? (
              <View className="w-[380px] border-r border-hc-border bg-hc-surface">
                <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
                  <ChatList />
                </ScrollView>
              </View>
            ) : null}

            <View className="flex-1 bg-hc-surface">
              {selectedChatIdWeb ? (
                <View className="mx-auto h-full w-full max-w-5xl">
                  <ChatThread
                    chatId={selectedChatIdWeb}
                    onBack={() => setSelectedChatIdWeb('')}
                    showBackButton={false}
                    onToggleSidebar={() => setSidebarOpen((v) => !v)}
                  />
                </View>
              ) : (
                <View className="flex-1 items-center justify-center px-6">
                  <View className="rounded-3xl border border-hc-border bg-white px-6 py-6">
                    <View className="h-14 w-14 items-center justify-center rounded-full bg-hc-primary/10">
                      <FontAwesome name="comments" size={24} color="#312E81" />
                    </View>
                    <Text className="mt-3 text-center text-base font-extrabold text-hc-text">{t('messages.chats.title')}</Text>
                    <Text className="mt-2 text-center text-sm font-semibold text-hc-muted">{t('messages.newChat')}</Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>
      ) : (
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
          <ChatList />
        </ScrollView>
      )}
    </View>
  );
}

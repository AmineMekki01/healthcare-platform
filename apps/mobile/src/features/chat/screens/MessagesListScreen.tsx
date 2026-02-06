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

const formatTime = (raw: string | null | undefined, locale: string | undefined) => {
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  try {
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
  const userType = user?.userType || '';

  React.useEffect(() => {
    setWsEnabled(true);
    return () => setWsEnabled(false);
  }, [setWsEnabled]);

  const [query, setQuery] = React.useState('');
  const [searching, setSearching] = React.useState(false);
  const [results, setResults] = React.useState<ChatSearchUser[]>([]);
  const [searchError, setSearchError] = React.useState('');

  const doSearch = React.useCallback(
    async (text: string) => {
      const q = String(text || '').trim();
      if (!q) {
        setResults([]);
        setSearchError('');
        return;
      }
      if (!userId || !userType) return;

      setSearching(true);
      setSearchError('');
      try {
        const users = await chatService.searchUsers({ name: q, userId, userType });
        setResults(Array.isArray(users) ? users : []);
      } catch (e: any) {
        setSearchError(String(e?.message || t('chatbot.errorGeneric')));
      } finally {
        setSearching(false);
      }
    },
    [t, userId, userType]
  );

  React.useEffect(() => {
    const handle = setTimeout(() => {
      doSearch(query);
    }, 350);
    return () => clearTimeout(handle);
  }, [doSearch, query]);

  const isWeb = Platform.OS === 'web';
  const [selectedChatIdWeb, setSelectedChatIdWeb] = React.useState<string>('');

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
      if (!userId || !userType) return;
      try {
        const created = await chatService.findOrCreateChat({
          currentUserId: userId,
          selectedUserId: u.userId,
          currentUserType: userType,
          selectedUserType: u.userType,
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
    [openChat, refreshChats, t, userId, userType]
  );

  return (
    <View className="flex-1 bg-hc-surface">
      {isWeb ? (
        <View className="flex-1 flex-row">
          <View className="w-[380px] border-r border-hc-border bg-hc-surface">
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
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

                <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white">
                  <View className="p-4">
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

                    {results.length > 0 ? (
                      <View className="mt-3">
                        {results.map((u) => {
                          const name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
                          return (
                            <Pressable
                              key={`${u.userType}-${u.userId}`}
                              className="mt-2 flex-row items-center justify-between rounded-2xl bg-white px-3 py-3"
                              onPress={() => handleSelectUser(u)}
                            >
                              <View className="flex-1">
                                <Text className="text-base font-extrabold text-hc-text">{name || t('profile.unknown')}</Text>
                                <Text className="mt-1 text-xs font-bold text-hc-muted">{String(u.userType || '').toUpperCase()}</Text>
                              </View>
                              <FontAwesome name="chevron-right" size={14} color="#6B7280" />
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                </View>

                <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white">
                  <View className="px-4 py-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-extrabold text-hc-text">{t('messages.chats.title')}</Text>
                      <Text className="text-xs font-bold text-hc-muted">{String(chats.length)}</Text>
                    </View>
                    {chats.length === 0 ? <Text className="text-sm text-hc-muted">{t('messages.chats.empty')}</Text> : null}

                    {chats.map((c) => {
                      const nameEn = `${c.firstNameRecipient || ''} ${c.lastNameRecipient || ''}`.trim();
                      const nameAr = `${c.firstNameRecipientAr || c.firstNameRecipient || ''} ${c.lastNameRecipientAr || c.lastNameRecipient || ''}`.trim();
                      const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');
                      const name = (isArabic ? nameAr : nameEn) || nameEn || nameAr || t('profile.unknown');

                      const last = c.latestMessageContent || '';
                      const lastText = isLikelyImageUrl(last) ? t('messages.photo') : truncate(last, 52);
                      const ts = formatTime(c.latestMessageTime || c.updatedAt, i18n.language);
                      const selected = String(selectedChatIdWeb || '') === String(c.id);

                      return (
                        <Pressable
                          key={c.id}
                          className={
                            selected
                              ? 'mt-3 flex-row items-center gap-3 rounded-3xl bg-white px-4 py-3 border border-hc-border'
                              : 'mt-3 flex-row items-center gap-3 rounded-3xl bg-hc-surface px-4 py-3'
                          }
                          onPress={() => openChat(c)}
                        >
                          {c.recipientImageUrl ? (
                            <Image source={{ uri: c.recipientImageUrl }} style={{ width: 48, height: 48, borderRadius: 18 }} />
                          ) : (
                            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white">
                              <FontAwesome name="user" size={18} color="#6B7280" />
                            </View>
                          )}
                          <View className="flex-1">
                            <View className="flex-row items-center justify-between">
                              <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                                {name}
                              </Text>
                              <Text className="text-xs font-semibold text-hc-muted">{ts}</Text>
                            </View>
                            <Text className="mt-1 text-sm text-hc-muted" numberOfLines={1}>
                              {lastText}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>
            </ScrollView>
          </View>

          <View className="flex-1">
            {selectedChatIdWeb ? (
              <ChatThread chatId={selectedChatIdWeb} onBack={() => setSelectedChatIdWeb('')} showBackButton={false} />
            ) : (
              <View className="flex-1 items-center justify-center bg-hc-surface px-6">
                <View className="rounded-3xl border border-hc-border bg-white px-6 py-6">
                  <Text className="text-center text-base font-extrabold text-hc-text">{t('messages.chats.title')}</Text>
                  <Text className="mt-2 text-center text-sm font-semibold text-hc-muted">{t('messages.newChat')}</Text>
                </View>
              </View>
            )}
          </View>
        </View>
      ) : (
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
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

            <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white">
              <View className="p-4">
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

                {results.length > 0 ? (
                  <View className="mt-3">
                    {results.map((u) => {
                      const name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
                      return (
                        <Pressable
                          key={`${u.userType}-${u.userId}`}
                          className="mt-2 flex-row items-center justify-between rounded-2xl bg-white px-3 py-3"
                          onPress={() => handleSelectUser(u)}
                        >
                          <View className="flex-1">
                            <Text className="text-base font-extrabold text-hc-text">{name || t('profile.unknown')}</Text>
                            <Text className="mt-1 text-xs font-bold text-hc-muted">{String(u.userType || '').toUpperCase()}</Text>
                          </View>
                          <FontAwesome name="chevron-right" size={14} color="#6B7280" />
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            </View>

            <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white">
              <View className="px-4 py-4">
                <View className="flex-row items-center justify-between">
                  <Text className="text-base font-extrabold text-hc-text">{t('messages.chats.title')}</Text>
                  <Text className="text-xs font-bold text-hc-muted">{String(chats.length)}</Text>
                </View>
                {chats.length === 0 ? <Text className="text-sm text-hc-muted">{t('messages.chats.empty')}</Text> : null}

                {chats.map((c) => {
                  const nameEn = `${c.firstNameRecipient || ''} ${c.lastNameRecipient || ''}`.trim();
                  const nameAr = `${c.firstNameRecipientAr || c.firstNameRecipient || ''} ${c.lastNameRecipientAr || c.lastNameRecipient || ''}`.trim();
                  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');
                  const name = (isArabic ? nameAr : nameEn) || nameEn || nameAr || t('profile.unknown');

                  const last = c.latestMessageContent || '';
                  const lastText = isLikelyImageUrl(last) ? t('messages.photo') : truncate(last, 52);
                  const ts = formatTime(c.latestMessageTime || c.updatedAt, i18n.language);

                  return (
                    <Pressable
                      key={c.id}
                      className="mt-3 flex-row items-center gap-3 rounded-3xl bg-hc-surface px-4 py-3"
                      onPress={() => openChat(c)}
                    >
                      {c.recipientImageUrl ? (
                        <Image source={{ uri: c.recipientImageUrl }} style={{ width: 48, height: 48, borderRadius: 18 }} />
                      ) : (
                        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white">
                          <FontAwesome name="user" size={18} color="#6B7280" />
                        </View>
                      )}
                      <View className="flex-1">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                            {name}
                          </Text>
                          <Text className="text-xs font-semibold text-hc-muted">{ts}</Text>
                        </View>
                        <Text className="mt-1 text-sm text-hc-muted" numberOfLines={1}>
                          {lastText}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

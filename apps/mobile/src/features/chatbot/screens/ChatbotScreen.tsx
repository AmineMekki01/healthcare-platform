import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as DocumentPicker from 'expo-document-picker';
import Markdown from 'react-native-markdown-display';

import { useAuth } from '@/shared/auth';
import { chatbotService, ChatDocument, ChatMessage, ChatSummary, PatientSearchResult } from '@/features/chatbot';

export default function ChatbotScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const userId = user?.userId || '';
  const userType = String(user?.userType || '').trim().toLowerCase();
  const isAuthenticated = Boolean(userId);
  const isDoctor = userType === 'doctor';

  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [selection, setSelection] = useState<{ start: number; end: number }>({ start: 0, end: 0 });

  const [mentionedPatients, setMentionedPatients] = useState<Map<string, PatientSearchResult>>(new Map());
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionResults, setMentionResults] = useState<PatientSearchResult[]>([]);
  const [mentionVisible, setMentionVisible] = useState(false);
  const [mentionLoading, setMentionLoading] = useState(false);

  const [documents, setDocuments] = useState<ChatDocument[]>([]);

  const [loadingChats, setLoadingChats] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);

  const [chatsModalOpen, setChatsModalOpen] = useState(false);
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [newChatTitle, setNewChatTitle] = useState('');
  const [docsModalOpen, setDocsModalOpen] = useState(false);

  const messagesListRef = useRef<FlatList<ChatMessage> | null>(null);

  const canUseChatbot = isAuthenticated && isDoctor;

  const selectedPatientId = useMemo(() => {
    const first = Array.from(mentionedPatients.values())[0];
    return first?.patient_id || null;
  }, [mentionedPatients]);

  const selectedChatTitle = useMemo(() => {
    if (!selectedChatId) return null;
    const match = chats.find((c) => c.id === selectedChatId);
    return match?.title || null;
  }, [chats, selectedChatId]);

  const fetchChats = useCallback(async () => {
    if (!canUseChatbot) return;

    try {
      setLoadingChats(true);
      const data = await chatbotService.getUserChats(userId);
      setChats(Array.isArray(data) ? data : []);
    } catch {
      Alert.alert(t('chatbot.errorGeneric'));
    } finally {
      setLoadingChats(false);
    }
  }, [canUseChatbot, t, userId]);

  const fetchMessages = useCallback(
    async (chatId: string) => {
      if (!canUseChatbot) return;

      try {
        setLoadingMessages(true);
        const data = await chatbotService.getChatMessages(chatId, userId);
        setMessages(data);
      } catch {
        Alert.alert(t('chatbot.errorGeneric'));
      } finally {
        setLoadingMessages(false);
      }
    },
    [canUseChatbot, t, userId]
  );

  const fetchDocuments = useCallback(
    async (chatId: string) => {
      if (!canUseChatbot) return;
      try {
        const docs = await chatbotService.getChatDocuments(chatId, userId);
        setDocuments(docs);
      } catch {
        setDocuments([]);
      }
    },
    [canUseChatbot, userId]
  );

  useEffect(() => {
    fetchChats();
  }, [fetchChats]);

  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      setDocuments([]);
      return;
    }

    fetchMessages(selectedChatId);
    fetchDocuments(selectedChatId);
  }, [fetchDocuments, fetchMessages, selectedChatId]);

  const updateMentionState = useCallback(
    (value: string, cursor: number) => {
      const beforeCursor = value.slice(0, cursor);
      const atIndex = beforeCursor.lastIndexOf('@');

      if (atIndex === -1) {
        setMentionQuery(null);
        setMentionVisible(false);
        return;
      }

      const prevChar = atIndex > 0 ? beforeCursor[atIndex - 1] : ' ';
      if (atIndex !== 0 && !/\s/.test(prevChar)) {
        setMentionQuery(null);
        setMentionVisible(false);
        return;
      }

      const textAfterAt = beforeCursor.slice(atIndex + 1);
      const isActive = textAfterAt.length > 0 && !/\s$/.test(textAfterAt);

      if (!isActive) {
        setMentionQuery(null);
        setMentionVisible(false);
        return;
      }

      setMentionQuery(textAfterAt);
      setMentionVisible(true);
    },
    []
  );

  useEffect(() => {
    updateMentionState(input, selection.start);
  }, [input, selection.start, updateMentionState]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const normalizedQuery = String(mentionQuery || '').trim();
      if (!canUseChatbot || !mentionVisible || normalizedQuery.length === 0) {
        if (!cancelled) {
          setMentionResults([]);
          setMentionLoading(false);
        }
        return;
      }

      try {
        if (!cancelled) setMentionLoading(true);
        const data = await chatbotService.searchPatients({ userId, query: normalizedQuery, limit: 5 });
        if (!cancelled) setMentionResults(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setMentionResults([]);
      } finally {
        if (!cancelled) setMentionLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [canUseChatbot, mentionQuery, mentionVisible, userId]);

  const onSelectPatient = useCallback(
    (patient: PatientSearchResult) => {
      const cursor = selection.start;
      const beforeCursor = input.slice(0, cursor);
      const afterCursor = input.slice(cursor);

      const match = beforeCursor.match(/@([^@]*)$/);
      if (!match || typeof match.index !== 'number') {
        return;
      }

      const beforeMention = beforeCursor.slice(0, match.index);
      const nextRaw = beforeMention + afterCursor;
      const next = nextRaw.replace(/\s{2,}/g, ' ');
      const newCursorPos = beforeMention.length;

      setInput(next);
      setSelection({ start: newCursorPos, end: newCursorPos });
      setMentionVisible(false);
      setMentionQuery(null);

      setMentionedPatients((prev) => {
        const updated = new Map(prev);
        updated.set(patient.full_name, patient);
        return updated;
      });
    },
    [input, selection.start]
  );

  const removeMention = useCallback((name: string) => {
    setMentionedPatients((prev) => {
      const updated = new Map(prev);
      updated.delete(name);
      return updated;
    });
  }, []);

  const renderContentWithMentions = useCallback(
    (content: string, opts: { baseClassName: string; mentionClassName: string }) => {
      const mentionRegex = /@([^\s@]+(?:\s+[^\s@]+)*)/g;
      const children: React.ReactNode[] = [];
      let lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = mentionRegex.exec(content)) !== null) {
        if (match.index > lastIndex) {
          children.push(content.slice(lastIndex, match.index));
        }
        const mentionText = match[0];
        children.push(
          <Text key={`m-${match.index}-${mentionText}`} className={opts.mentionClassName}>
            {mentionText}
          </Text>
        );
        lastIndex = match.index + mentionText.length;
      }

      if (lastIndex < content.length) {
        children.push(content.slice(lastIndex));
      }

      return <Text className={opts.baseClassName}>{children}</Text>;
    },
    []
  );

  const openChat = useCallback(
    async (chatId: string) => {
      setSelectedChatId(chatId);
      setChatsModalOpen(false);
      await fetchMessages(chatId);
      await fetchDocuments(chatId);
    },
    [fetchDocuments, fetchMessages]
  );

  const createChat = useCallback(async () => {
    if (!canUseChatbot) return;
    const title = newChatTitle.trim();
    if (!title) return;

    try {
      const newChat = await chatbotService.createChat(userId, title);
      setChats((prev) => [
        ...prev,
        {
          id: String(newChat?.id ?? ''),
          title: String(newChat?.title ?? title),
          created_at: newChat?.created_at,
          updated_at: newChat?.updated_at,
          message_count: 0,
          last_message: null,
        },
      ]);

      setNewChatTitle('');
      setNewChatModalOpen(false);
      if (newChat?.id) {
        openChat(String(newChat.id));
      }
    } catch {
      Alert.alert(t('chatbot.errorGeneric'));
    }
  }, [canUseChatbot, newChatTitle, openChat, t, userId]);

  const confirmDestructive = useCallback(
    (title: string, message: string | undefined, onConfirm: () => void) => {
      if (Platform.OS === 'web') {
        const confirmFn = (globalThis as any)?.confirm as ((msg: string) => boolean) | undefined;
        const msg = message ? `${title}\n\n${message}` : title;
        const ok = typeof confirmFn === 'function' ? confirmFn(msg) : false;
        if (ok) onConfirm();
        return;
      }

      Alert.alert(title, message, [
        { text: t('chatbot.cancel'), style: 'cancel' },
        { text: t('chatbot.delete'), style: 'destructive', onPress: onConfirm },
      ]);
    },
    [t]
  );

  const confirmDeleteChat = useCallback(
    (chat: ChatSummary) => {
      confirmDestructive(t('chatbot.confirmDeleteChatTitle'), chat.title, () => {
        (async () => {
          try {
            await chatbotService.deleteChat(chat.id, userId);
            setChats((prev) => prev.filter((c) => c.id !== chat.id));
            if (selectedChatId === chat.id) {
              setSelectedChatId(null);
            }
          } catch (e) {
            Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
          }
        })();
      });
    },
    [confirmDestructive, selectedChatId, t, userId]
  );

  const confirmDeleteMessage = useCallback(
    (msg: ChatMessage) => {
      if (!msg.id) return;
      confirmDestructive(t('chatbot.confirmDeleteMessageTitle'), undefined, () => {
        (async () => {
          try {
            await chatbotService.deleteMessage(msg.id as string, userId);
            setMessages((prev) => prev.filter((m) => m.id !== msg.id));
          } catch (e) {
            Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
          }
        })();
      });
    },
    [confirmDestructive, t, userId]
  );

  const confirmDeleteDocument = useCallback(
    (doc: ChatDocument) => {
      if (!selectedChatId) return;
      confirmDestructive(t('chatbot.confirmDeleteDocumentTitle'), doc.filename, () => {
        (async () => {
          try {
            await chatbotService.deleteDocument(selectedChatId, doc.id, userId);
            await fetchDocuments(selectedChatId);
          } catch (e) {
            Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
          }
        })();
      });
    },
    [confirmDestructive, fetchDocuments, selectedChatId, t, userId]
  );

  const onPickDocuments = useCallback(async () => {
    if (!selectedChatId) return;

    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
    });

    if (result.canceled) return;

    const assets = result.assets || [];
    if (assets.length === 0) return;

    try {
      await chatbotService.uploadDocuments(selectedChatId, userId, assets);
      await fetchDocuments(selectedChatId);
    } catch {
      Alert.alert(t('chatbot.errorGeneric'));
    }
  }, [fetchDocuments, selectedChatId, t, userId]);

  const onSend = useCallback(async () => {
    if (!selectedChatId) {
      setChatsModalOpen(true);
      return;
    }
    const content = input.trim();
    if (!content) return;
    if (!canUseChatbot) return;

    const userMessage: ChatMessage = {
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setMentionedPatients(new Map());
    setMentionVisible(false);
    setMentionQuery(null);

    try {
      setSending(true);
      const aiMessage = await chatbotService.sendMessage({
        content,
        chatId: selectedChatId,
        userId,
        patientId: selectedPatientId,
      });

      setMessages((prev) => {
        const kept = prev.filter((m) => m !== userMessage);
        return [...kept, userMessage, { ...aiMessage, role: aiMessage.role || 'assistant' }];
      });

      fetchChats();
    } catch {
      Alert.alert(t('chatbot.errorGeneric'));
      setMessages((prev) => prev.filter((m) => m !== userMessage));
    } finally {
      setSending(false);
    }
  }, [canUseChatbot, fetchChats, input, selectedChatId, selectedPatientId, t, userId]);

  return (
    <View className="flex-1 bg-hc-surface px-5 pt-12">
      <View className="rounded-3xl border border-hc-border bg-hc-bg px-4 py-3 shadow-sm">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-2xl font-extrabold text-hc-text">{t('chatbot.title')}</Text>
            {selectedChatTitle ? <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>{selectedChatTitle}</Text> : null}
          </View>
          {canUseChatbot ? (
            <View className="flex-row gap-2">
              {selectedChatId ? (
                <Pressable className="rounded-xl bg-hc-surface px-4 py-3" onPress={() => setDocsModalOpen(true)}>
                  <Text className="font-bold text-hc-text">{t('chatbot.documents')}</Text>
                </Pressable>
              ) : null}
              <Pressable className="rounded-xl bg-hc-surface px-4 py-3" onPress={() => setChatsModalOpen(true)}>
                <Text className="font-bold text-hc-text">{t('chatbot.chats')}</Text>
              </Pressable>
              <Pressable className="rounded-xl bg-hc-primary px-4 py-3" onPress={() => setNewChatModalOpen(true)}>
                <Text className="font-bold text-white">{t('chatbot.newChat')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>

      {!canUseChatbot ? (
        <View className="mt-5 flex-1 items-center justify-center rounded-3xl border border-hc-border bg-hc-bg p-6 shadow-sm">
          <Text className="text-hc-muted">
            {isAuthenticated
              ? t('chatbot.doctorsOnly', { defaultValue: 'This feature is only available for doctors.' })
              : t('auth.signIn')}
          </Text>
        </View>
      ) : !selectedChatId ? (
        <View className="mt-5 flex-1 items-center justify-center rounded-3xl border border-hc-border bg-hc-bg p-6 shadow-sm">
          <Text className="text-hc-muted">{t('chatbot.selectChat')}</Text>
        </View>
      ) : (
        <View className="mt-5 flex-1 overflow-hidden rounded-3xl border border-hc-border bg-hc-bg shadow-sm">

          <FlatList
            ref={(r) => {
              messagesListRef.current = r;
            }}
            data={messages}
            keyExtractor={(item, idx) => String(item.id || `${idx}-${item.created_at || ''}`)}
            contentContainerStyle={{ padding: 16 }}
            onContentSizeChange={() => {
              if (messagesListRef.current && messages.length > 0) {
                messagesListRef.current.scrollToEnd({ animated: true });
              }
            }}
            ListEmptyComponent={
              <Text className="text-hc-muted">{loadingMessages ? t('auth.signingIn') : t('chatbot.placeholder')}</Text>
            }
            renderItem={({ item }) => {
              const role = item.role || 'assistant';
              const isUser = role === 'user';

              return (
                <View className={isUser ? 'mb-3 items-end' : 'mb-3 items-start'}>
                  <View
                    className={
                      isUser
                        ? 'max-w-[90%] rounded-3xl rounded-br-lg bg-hc-primary px-4 py-3'
                        : 'max-w-[90%] rounded-3xl rounded-bl-lg border border-hc-border bg-hc-bg px-4 py-3'
                    }
                  >
                    {isUser ? (
                      renderContentWithMentions(item.content, {
                        baseClassName: 'text-white',
                        mentionClassName: 'font-extrabold text-amber-200',
                      })
                    ) : (
                      <Markdown>
                        {item.content}
                      </Markdown>
                    )}
                  </View>
                  {item.id ? (
                    <Pressable className="mt-1" onPress={() => confirmDeleteMessage(item)}>
                      <Text className="text-xs font-semibold text-hc-error">{t('chatbot.delete')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            }}
          />

          <View className="border-t border-hc-border bg-hc-surface p-4">
            {mentionedPatients.size > 0 ? (
              <View className="mb-3 flex-row flex-wrap gap-2">
                {Array.from(mentionedPatients.keys()).map((name) => (
                  <View key={name} className="flex-row items-center gap-2 rounded-full border border-hc-border bg-hc-bg px-3 py-2 shadow-sm">
                    <Text className="font-extrabold text-hc-text">@{name}</Text>
                    <Pressable onPress={() => removeMention(name)}>
                      <Text className="font-extrabold text-hc-muted">×</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            <View className="flex-row items-center gap-3">
              <TextInput
                className="flex-1 rounded-2xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                value={input}
                onChangeText={(value) => {
                  setInput(value);
                }}
                onSelectionChange={(e) => {
                  const next = e.nativeEvent.selection;
                  setSelection(next);
                }}
                placeholder={t('chatbot.placeholder')}
              />
              <Pressable
                className={sending ? 'rounded-2xl bg-hc-border px-5 py-3' : 'rounded-2xl bg-hc-primary px-5 py-3'}
                onPress={onSend}
                disabled={sending}
              >
                <Text className={sending ? 'font-bold text-white opacity-70' : 'font-bold text-white'}>{t('chatbot.send')}</Text>
              </Pressable>
            </View>

            {mentionVisible ? (
              <View className="mt-3 overflow-hidden rounded-2xl border border-hc-border bg-hc-bg shadow-sm">
                {mentionLoading ? (
                  <Text className="px-4 py-3 text-sm text-hc-muted">{t('auth.signingIn', { defaultValue: 'Loading...' })}</Text>
                ) : mentionResults.length > 0 ? (
                  mentionResults.map((p, idx) => (
                    <Pressable
                      key={p.patient_id}
                      className={idx < mentionResults.length - 1 ? 'border-b border-hc-border px-4 py-3' : 'px-4 py-3'}
                      onPress={() => onSelectPatient(p)}
                    >
                      <Text className="font-semibold text-hc-text">{p.full_name}</Text>
                      <Text className="text-xs text-hc-muted">
                        {p.age ? `Age: ${p.age}` : ''}
                        {p.age && p.sex ? ' · ' : ''}
                        {p.sex ? `Sex: ${p.sex}` : ''}
                      </Text>
                    </Pressable>
                  ))
                ) : (
                  <Text className="px-4 py-3 text-sm text-hc-muted">
                    {t('chatbot.noPatientsFound', { defaultValue: 'No patients found.' })}
                  </Text>
                )}
              </View>
            ) : null}
          </View>
        </View>
      )}

      <Modal visible={chatsModalOpen} animationType="slide" onRequestClose={() => setChatsModalOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between">
            <Text className="text-2xl font-extrabold text-hc-text">{t('chatbot.chats')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setChatsModalOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>

          <View className="mt-4 flex-row gap-2">
            <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={() => setNewChatModalOpen(true)}>
              <Text className="text-center font-bold text-white">{t('chatbot.newChat')}</Text>
            </Pressable>
            <Pressable
              className={loadingChats ? 'rounded-xl bg-hc-border px-4 py-3' : 'rounded-xl bg-hc-primary px-4 py-3'}
              onPress={fetchChats}
              disabled={loadingChats}
            >
              <Text className="text-center font-bold text-white">↻</Text>
            </Pressable>
          </View>

          <View className="mt-4 flex-1 rounded-3xl border border-hc-border bg-hc-bg shadow-sm">
            <FlatList
              data={[...chats].sort((a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime())}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 12 }}
              ListEmptyComponent={<Text className="p-4 text-hc-muted">{loadingChats ? '...' : t('chatbot.selectChat')}</Text>}
              renderItem={({ item }) => (
                <View
                  className={
                    selectedChatId === item.id
                      ? 'mb-2 flex-row items-center justify-between rounded-2xl bg-hc-primary px-4 py-3'
                      : 'mb-2 flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3'
                  }
                >
                  <Pressable className="flex-1 pr-3" onPress={() => openChat(item.id)}>
                    <Text className={selectedChatId === item.id ? 'font-semibold text-white' : 'font-semibold text-hc-text'}>
                      {item.title}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => confirmDeleteChat(item)}>
                    <Text className={selectedChatId === item.id ? 'font-bold text-white' : 'font-bold text-hc-error'}>×</Text>
                  </Pressable>
                </View>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={newChatModalOpen} transparent animationType="fade" onRequestClose={() => setNewChatModalOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full rounded-2xl bg-hc-bg p-5">
            <Text className="text-lg font-extrabold text-hc-text">{t('chatbot.newChat')}</Text>
            <TextInput
              className="mt-4 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              placeholder={t('chatbot.chatTitlePlaceholder')}
              value={newChatTitle}
              onChangeText={setNewChatTitle}
              autoFocus
            />
            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-hc-surface px-4 py-3" onPress={() => setNewChatModalOpen(false)}>
                <Text className="text-center font-bold text-hc-text">{t('chatbot.cancel')}</Text>
              </Pressable>
              <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={createChat}>
                <Text className="text-center font-bold text-white">{t('chatbot.create')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={docsModalOpen} animationType="slide" onRequestClose={() => setDocsModalOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between">
            <Text className="text-2xl font-extrabold text-hc-text">{t('chatbot.documents')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setDocsModalOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>

          <View className="mt-4 flex-row gap-2">
            <Pressable
              className={!selectedChatId ? 'flex-1 rounded-xl bg-hc-border px-4 py-3' : 'flex-1 rounded-xl bg-hc-primary px-4 py-3'}
              onPress={onPickDocuments}
              disabled={!selectedChatId}
            >
              <Text className="text-center font-bold text-white">{t('chatbot.upload')}</Text>
            </Pressable>
          </View>

          <View className="mt-4 flex-1 rounded-3xl border border-hc-border bg-hc-bg shadow-sm">
            <FlatList
              data={documents}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 12 }}
              ListEmptyComponent={<Text className="p-4 text-hc-muted">{t('chatbot.noDocuments')}</Text>}
              renderItem={({ item }) => (
                <View className="mb-2 rounded-2xl bg-hc-surface px-4 py-3">
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 pr-3">
                      <Text className="font-semibold text-hc-text" numberOfLines={1}>
                        {item.filename}
                      </Text>
                      <Text className="mt-1 text-xs text-hc-muted">
                        {chatbotService.formatFileSize(item.file_size)}
                        {item.token_count ? ` · ${item.token_count} tokens` : ''}
                      </Text>
                    </View>
                    <Pressable onPress={() => confirmDeleteDocument(item)}>
                      <Text className="font-bold text-hc-error">×</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

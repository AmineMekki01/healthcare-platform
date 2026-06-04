import React from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { useChat } from '@/features/chat';

const isLikelyImageUrl = (raw: string | null | undefined) => {
  const s = String(raw || '').trim();
  if (!s) return false;
  return s.startsWith('http://') || s.startsWith('https://');
};

const formatClock = (raw: string | null | undefined, locale: string | undefined) => {
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale || undefined, { hour: '2-digit', minute: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(11, 16);
  }
};

export function ChatThread({
  chatId,
  onBack,
  showBackButton = true,
  onToggleSidebar,
}: {
  chatId: string;
  onBack?: () => void;
  showBackButton?: boolean;
  onToggleSidebar?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { chats, messagesByChatId, loadMessages, loadingMessagesByChatId, sendTextMessage, sendImageMessage, socketConnected } = useChat();
  const me = user?.userId || '';

  const chat = React.useMemo(() => chats.find((c) => c.id === chatId) || null, [chats, chatId]);

  const messages = messagesByChatId[chatId] || [];
  const loading = !!loadingMessagesByChatId[chatId];

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');
  const recipientNameEn = `${chat?.firstNameRecipient || ''} ${chat?.lastNameRecipient || ''}`.trim();
  const recipientNameAr = `${chat?.firstNameRecipientAr || chat?.firstNameRecipient || ''} ${chat?.lastNameRecipientAr || chat?.lastNameRecipient || ''}`.trim();
  const recipientName = (isArabic ? recipientNameAr : recipientNameEn) || recipientNameEn || recipientNameAr || t('profile.unknown');

  const recipientId = chat?.recipientUserId || '';

  const [text, setText] = React.useState('');
  const [imageAsset, setImageAsset] = React.useState<any>(null);
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    if (!chatId) return;
    loadMessages(chatId);
  }, [chatId, loadMessages]);

  const handlePickImage = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['image/*'], multiple: false, copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = (result.assets || [])[0];
      if (!asset) return;
      setImageAsset(asset);
    } catch {
      setError(t('messages.errors.pickImageFailed'));
    }
  };

  const handleSend = async () => {
    if (!chatId || !recipientId || !me) return;

    const content = String(text || '').trim();
    if (!content && !imageAsset) return;

    setSending(true);
    setError('');
    try {
      if (imageAsset) {
        await sendImageMessage({ chatId, recipientId, file: imageAsset });
        setImageAsset(null);
      }
      if (content) {
        await sendTextMessage({ chatId, recipientId, content });
        setText('');
      }
    } catch (e: any) {
      setError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setSending(false);
    }
  };

  const handleBack = React.useCallback(() => {
    onBack?.();
  }, [onBack]);

  return (
    <View className="flex-1 bg-hc-surface">
      {/* Header */}
      <View className="border-b border-hc-border bg-white px-5 pb-4 pt-10">
        <View className="flex-row items-center gap-3">
          {onToggleSidebar ? (
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-hc-surface" onPress={onToggleSidebar}>
              <FontAwesome name="bars" size={18} color="#1F2937" />
            </Pressable>
          ) : showBackButton ? (
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-hc-surface" onPress={handleBack}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
          ) : (
            <View className="h-11 w-11" />
          )}

          {chat?.recipientImageUrl ? (
            <Image source={{ uri: chat.recipientImageUrl }} style={{ width: 44, height: 44, borderRadius: 22 }} />
          ) : (
            <View className="h-11 w-11 items-center justify-center rounded-full bg-hc-primary/10">
              <FontAwesome name="user" size={18} color="#312E81" />
            </View>
          )}

          <View className="flex-1">
            <Text className="text-lg font-extrabold text-hc-text" numberOfLines={1}>
              {recipientName}
            </Text>
            <View className="mt-1 flex-row items-center gap-2">
              <View className={socketConnected ? 'h-2 w-2 rounded-full bg-hc-success' : 'h-2 w-2 rounded-full bg-hc-muted'} />
              <Text className="text-xs font-semibold text-hc-muted">{socketConnected ? t('messages.status.online') : t('messages.status.offline')}</Text>
            </View>
          </View>
        </View>

        {error ? (
          <View className="mt-3 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
            <Text className="font-semibold text-hc-error">{error}</Text>
          </View>
        ) : null}
      </View>

      {/* Messages */}
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 }}>
        {loading ? <Text className="mt-2 text-center font-semibold text-hc-muted">{t('messages.loading')}</Text> : null}

        {messages.map((m, idx) => {
          const mine = String(m.senderId) === String(me);
          const content = m.content ?? '';
          const ts = formatClock(m.createdAt, i18n.language);
          const isImage = isLikelyImageUrl(content);

          const prev = messages[idx - 1];
          const next = messages[idx + 1];
          const prevMine = prev ? String(prev.senderId) === String(me) : null;
          const nextMine = next ? String(next.senderId) === String(me) : null;

          const gap = prevMine === mine ? 'mt-1' : 'mt-3';
          const cornerMine = isImage ? 'rounded-2xl' : nextMine === mine ? 'rounded-2xl rounded-br-sm' : prevMine === mine ? 'rounded-2xl rounded-tr-sm' : 'rounded-2xl';
          const cornerTheirs = isImage ? 'rounded-2xl' : nextMine === mine ? 'rounded-2xl rounded-bl-sm' : prevMine === mine ? 'rounded-2xl rounded-tl-sm' : 'rounded-2xl';
          const bubbleClass = mine ? `bg-hc-primary ${cornerMine}` : `bg-white border border-hc-border/60 ${cornerTheirs}`;
          const textClass = mine ? 'text-white' : 'text-hc-text';

          return (
            <View key={`${m.createdAt}-${idx}`} className={`${gap} ${mine ? 'items-end' : 'items-start'}`}>
              <View className={`max-w-[78%] px-4 py-2.5 shadow-sm ${bubbleClass}` as any}>
                {isImage ? (
                  <Image source={{ uri: String(content) }} style={{ width: 200, height: 200, borderRadius: 14 }} />
                ) : (
                  <Text className={`text-[15px] leading-[22px] ${textClass}` as any}>{String(content)}</Text>
                )}
              </View>
              {ts ? (
                <Text className="mt-1 text-[10px] font-semibold text-hc-muted">{ts}</Text>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      {/* Input */}
      <View className="border-t border-hc-border bg-white px-4 py-3">
        {imageAsset?.uri ? (
          <View className="mb-3 flex-row items-center gap-3 rounded-2xl bg-hc-surface px-3 py-2">
            <Image source={{ uri: imageAsset.uri }} style={{ width: 48, height: 48, borderRadius: 12 }} />
            <Text className="flex-1 text-sm font-semibold text-hc-text" numberOfLines={1}>{t('messages.imageReady')}</Text>
            <Pressable className="h-9 w-9 items-center justify-center rounded-xl bg-white" onPress={() => setImageAsset(null)}>
              <FontAwesome name="close" size={16} color="#6B7280" />
            </Pressable>
          </View>
        ) : null}

        <View className="flex-row items-end gap-2">
          <View className="flex-1 flex-row items-end rounded-full border border-hc-border bg-hc-surface px-4 py-2">
            <TextInput
              className="flex-1 text-base text-hc-text"
              placeholder={t('messages.input.placeholder')}
              value={text}
              onChangeText={setText}
              multiline
              style={{ minHeight: 40, maxHeight: 120 }}
            />
            <Pressable className="ml-2 h-10 w-10 items-center justify-center rounded-full bg-white" onPress={handlePickImage} disabled={sending}>
              <FontAwesome name="paperclip" size={16} color="#6B7280" />
            </Pressable>
          </View>

          <Pressable
            className={sending ? 'h-12 w-12 items-center justify-center rounded-full bg-hc-primary/50' : 'h-12 w-12 items-center justify-center rounded-full bg-hc-primary'}
            onPress={handleSend}
            disabled={sending || (!text.trim() && !imageAsset)}
          >
            <FontAwesome name="send" size={16} color="#ffffff" />
          </Pressable>
        </View>

        {Platform.OS === 'web' ? <View className="h-2" /> : null}
      </View>
    </View>
  );
}

export default function ChatThreadScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ chatId?: string }>();
  const chatId = String(params.chatId || '').trim();

  const handleBack = React.useCallback(() => {
    router.replace('/messages' as any);
  }, [router]);

  return <ChatThread chatId={chatId} onBack={handleBack} showBackButton />;
}

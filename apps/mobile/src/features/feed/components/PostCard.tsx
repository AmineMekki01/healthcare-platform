import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useMemo } from 'react';
import { Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FeedPost } from '../types';

const normalizeSpecialtyKey = (raw: string) => {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'general') return 'generalPractice';
  return v;
};

const stripHtml = (html: string) => {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const extractFirstImageUrl = (html: string) => {
  const srcMatch = String(html || '').match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
  const url = srcMatch?.[1] ? String(srcMatch[1]).trim() : '';
  return url || null;
};

const formatTimestamp = (value: string, locale: string | undefined) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString(locale, { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toISOString().slice(0, 10);
  }
};

export type PostCardProps = {
  post: FeedPost;
  style?: any;
  onPress: () => void;
  onLike: () => void;
  onComment: () => void;
};

export function PostCard({ post, style, onPress, onLike, onComment }: PostCardProps) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const isCompact = width < 420;
  console.log("post", post);
  const isRtl = i18n.language === 'ar';
  const author = isRtl ? String(post.doctorFirstNameAr + " " + post.doctorLastNameAr) : post.doctorName;
  const title = String(post.title || '').trim() || t('feed.post.titleFallback', { defaultValue: 'Untitled' });
  const createdAt = formatTimestamp(String(post.createdAt || ''), i18n.language || undefined);

  const rawContent = String(post.content || '');
  const specialtyLabel = post.specialty
    ? t(`medical.specialties.${normalizeSpecialtyKey(post.specialty)}`, { defaultValue: String(post.specialty) })
    : '';
  const thumbnailUrl = useMemo(() => {
    const direct = String(post.imageUrl || '').trim();
    if (direct) return direct;
    return extractFirstImageUrl(rawContent);
  }, [post, rawContent]);
  const snippet = useMemo(() => {
    const contentText = stripHtml(rawContent);
    if (!contentText) return '';
    return contentText.length > 170 ? `${contentText.slice(0, 170)}…` : contentText;
  }, [rawContent]);

  const likesCount = typeof post.likesCount === 'number' ? post.likesCount : 0;
  const commentsCount = typeof post.commentsCount === 'number' ? post.commentsCount : 0;
  const isLiked = Boolean(post.isLiked);

  return (
    <View style={[style, { minHeight: isCompact ? 0 : 350 }]} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <Pressable onPress={onPress} className="flex-1">
        <View className="flex-1">
          <View className="flex-row items-center gap-3 border-b border-slate-100 px-4 py-3">
            {post.doctorAvatar ? (
              <Image source={{ uri: post.doctorAvatar }} style={{ width: 38, height: 38, borderRadius: 14, backgroundColor: '#E5E7EB' }} />
            ) : (
              <View className="h-10 w-10 items-center justify-center rounded-2xl bg-slate-200">
                <FontAwesome name="user-md" size={16} color="#0F172A" />
              </View>
            )}
            <View className="flex-1 min-w-0">
              <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1}>
                {author}{specialtyLabel ? ` - ${specialtyLabel}` : ''}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-slate-500" numberOfLines={1}>
                {createdAt || ''}
              </Text>
            </View>
          </View>

          <View className="flex-1 px-4 py-4">
            <Text className="text-base font-extrabold text-slate-900" numberOfLines={3}>
              {title}
            </Text>

            <View style={{ flexDirection: isCompact ? 'column' : 'row' }} className={isCompact ? 'mt-3 gap-3' : 'mt-2 flex-1 gap-3'}>
              <View className="flex-1 min-w-0">
                {snippet ? (
                  <Text className="text-sm font-semibold text-slate-600" numberOfLines={6}>
                    {snippet}
                  </Text>
                ) : null}

                <View className="mt-3 flex-row flex-wrap items-center gap-2">
                  {(post.keywords || []).slice(0, 5).map((k) => (
                    <View key={k} className="rounded-full bg-slate-100 px-3 py-1">
                      <Text className="text-xs font-bold text-slate-700">{String(k)}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <View className={isCompact ? 'h-[180px] w-full overflow-hidden rounded-2xl bg-slate-100 items-center justify-center' : 'h-[180px] w-[180px] overflow-hidden rounded-2xl bg-slate-100 items-center justify-center'}>
                {thumbnailUrl ? (
                  <Image source={{ uri: thumbnailUrl }} style={{ width: '100%', height: 180 }} resizeMode="cover" />
                ) : (
                  <View className="items-center justify-center">
                    <FontAwesome name="image" size={18} color="#64748B" />
                    <Text className="mt-1 text-[10px] font-bold text-slate-500">{t('feed.post.noImage', { defaultValue: 'No image' })}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      </Pressable>

      <View className="border-t border-slate-100 px-4 py-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-5">
            <Pressable onPress={onLike} className="flex-row items-center gap-2">
              <FontAwesome name={isLiked ? 'heart' : 'heart-o'} size={16} color={isLiked ? '#DC2626' : '#0F172A'} />
              <Text className="text-xs font-bold text-slate-700">{likesCount}</Text>
            </Pressable>

            <Pressable onPress={onComment} className="flex-row items-center gap-2">
              <FontAwesome name="comment-o" size={16} color="#0F172A" />
              <Text className="text-xs font-bold text-slate-700">{commentsCount}</Text>
            </Pressable>

            <Pressable className="flex-row items-center gap-2">
              <FontAwesome name="share" size={16} color="#0F172A" />
            </Pressable>
          </View>

          <Pressable className="h-8 w-8 items-center justify-center rounded-xl bg-slate-100">
            <FontAwesome name="bookmark-o" size={14} color="#0F172A" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

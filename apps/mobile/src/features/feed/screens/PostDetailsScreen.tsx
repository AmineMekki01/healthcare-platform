import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { feedService } from '../api/service';
import type { FeedComment, FeedPost } from '../types';
import { getApiBaseUrl } from '@/lib/config';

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
    return d.toLocaleString(locale, { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  } catch {
    return d.toISOString().slice(0, 10);
  }
};

const CommentRow = ({ comment }: { comment: FeedComment }) => {
  const { t, i18n } = useTranslation();
  const name = String(comment.userName || '').trim() || t('feed.comments.userFallback', { defaultValue: 'User' });
  const when = formatTimestamp(String(comment.createdAt || ''), i18n.language || undefined);

  return (
    <View className="mb-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <View className="flex-row items-center gap-3">
        {comment.userAvatar ? (
          <Image source={{ uri: comment.userAvatar }} style={{ width: 36, height: 36, borderRadius: 14, backgroundColor: '#E5E7EB' }} />
        ) : (
          <View className="h-9 w-9 items-center justify-center rounded-2xl bg-slate-200">
            <FontAwesome name="user" size={14} color="#0F172A" />
          </View>
        )}
        <View className="flex-1 min-w-0">
          <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1}>
            {name}
          </Text>
          <Text className="mt-0.5 text-xs font-semibold text-slate-500" numberOfLines={1}>
            {when}
          </Text>
        </View>
      </View>
      <Text className="mt-2 text-sm font-semibold text-slate-700">{String(comment.content || '')}</Text>
    </View>
  );
};

export default function PostDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const postId = useMemo(() => String((params as any)?.postId || '').trim(), [params]);

  const { t, i18n } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [post, setPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const loadPost = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await feedService.getPostById(postId);
      setPost(data || null);
    } catch (e: any) {
      setPost(null);
      setError(String(e?.message || t('feed.errors.loadPostFailed', { defaultValue: 'Failed to load post' })));
    } finally {
      setLoading(false);
    }
  }, [postId, t]);

  const loadComments = useCallback(async () => {
    if (!postId) return;
    setCommentsLoading(true);
    try {
      const data = await feedService.getComments(postId);
      setComments(Array.isArray(data) ? data : []);
    } catch {
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    loadPost();
    loadComments();
  }, [loadComments, loadPost]);

  const toggleLike = useCallback(async () => {
    if (!post) return;
    const id = String(post.postId || '').trim();
    if (!id) return;

    const liked = Boolean(post.isLiked);
    const likesCount = typeof post.likesCount === 'number' ? post.likesCount : 0;

    setPost({
      ...post,
      isLiked: !liked,
      likesCount: liked ? Math.max(0, likesCount - 1) : likesCount + 1,
    });

    try {
      if (liked) await feedService.unlikePost(id);
      else await feedService.likePost(id);
    } catch {
      await loadPost();
    }
  }, [loadPost, post]);

  const submitComment = useCallback(async () => {
    if (!postId) return;
    const content = commentText.trim();
    if (!content) return;

    setSendingComment(true);
    try {
      const c = await feedService.addComment(postId, { content });
      setCommentText('');
      setComments((prev) => [...prev, c]);
      setPost((prev) => {
        if (!prev) return prev;
        const n = typeof prev.commentsCount === 'number' ? prev.commentsCount : 0;
        return { ...prev, commentsCount: n + 1 };
      });
    } catch {
      await loadComments();
    } finally {
      setSendingComment(false);
    }
  }, [commentText, loadComments, postId]);

  const author = String(post?.doctorName || '').trim() || t('feed.post.authorFallback', { defaultValue: 'Doctor' });
  const when = post?.createdAt ? formatTimestamp(String(post.createdAt), i18n.language || undefined) : '';
  const rawContent = post?.content ? String(post.content) : '';
  const contentText = rawContent ? stripHtml(rawContent) : '';
  const imageUrl = useMemo(() => {
    const direct = String(post?.imageUrl || '').trim();
    if (direct) return direct;
    return rawContent ? extractFirstImageUrl(rawContent) : null;
  }, [post?.imageUrl, rawContent]);

  const resolvedImageUrl = useMemo(() => {
    const raw = String(imageUrl || '').trim();
    if (!raw) return '';

    try {
      const parsed = new URL(raw);
      const hostname = String(parsed.hostname || '').toLowerCase();
      if (hostname !== 'localhost' && hostname !== '127.0.0.1') return raw;

      const api = new URL(getApiBaseUrl());
      parsed.protocol = api.protocol;
      parsed.host = api.host;
      return parsed.toString();
    } catch {
      return raw;
    }
  }, [imageUrl]);
  const likesCount = typeof post?.likesCount === 'number' ? post?.likesCount : 0;
  const commentsCount = typeof post?.commentsCount === 'number' ? post?.commentsCount : comments.length;
  const isLiked = Boolean(post?.isLiked);

  const specialtyLabel = post?.specialty
    ? t(`medical.specialties.${normalizeSpecialtyKey(post.specialty)}`, { defaultValue: String(post.specialty) })
    : '';

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#0F172A" />
            </Pressable>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={loadPost}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6">
              <ActivityIndicator />
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('feed.loading', { defaultValue: 'Loading…' })}</Text>
            </View>
          ) : null}

          {!loading && post ? (
            <>
              <View className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <View className="flex-row items-center gap-3 border-b border-slate-100 px-4 py-3">
                  {post.doctorAvatar ? (
                    <Image source={{ uri: post.doctorAvatar }} style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: '#E5E7EB' }} />
                  ) : (
                    <View className="h-11 w-11 items-center justify-center rounded-2xl bg-slate-200">
                      <FontAwesome name="user-md" size={16} color="#0F172A" />
                    </View>
                  )}
                  <View className="flex-1 min-w-0">
                    <Text className="text-base font-extrabold text-slate-900" numberOfLines={1}>
                      {author}
                    </Text>
                    <Text className="mt-0.5 text-xs font-semibold text-slate-500" numberOfLines={1}>
                      {when}
                    </Text>
                  </View>
                </View>

                <View className="px-4 py-4">
                  <Text className="text-xl font-extrabold text-slate-900">{String(post.title || '')}</Text>
                  {resolvedImageUrl ? (
                    <View className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                      <Image source={{ uri: resolvedImageUrl }} style={{ width: '100%', height: 500, backgroundColor: '#E5E7EB' }} resizeMode="cover" />
                    </View>
                  ) : null}
                  {contentText ? <Text className="mt-3 text-sm font-semibold text-slate-700">{contentText}</Text> : null}

                  <View className="mt-4 flex-row flex-wrap items-center gap-2">
                    {specialtyLabel ? (
                      <View className="rounded-full bg-indigo-50 px-3 py-1">
                        <Text className="text-xs font-extrabold text-indigo-700">{specialtyLabel}</Text>
                      </View>
                    ) : null}
                    {(post.keywords || []).map((k) => (
                      <View key={k} className="rounded-full bg-slate-100 px-3 py-1">
                        <Text className="text-xs font-bold text-slate-700">{String(k)}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View className="flex-row items-center justify-between border-t border-slate-100 px-4 py-3">
                  <View className="flex-row items-center gap-4">
                    <Text className="text-xs font-bold text-slate-500">{t('feed.post.likesCount', { defaultValue: '{{count}} likes', count: likesCount })}</Text>
                    <Text className="text-xs font-bold text-slate-500">{t('feed.post.commentsCount', { defaultValue: '{{count}} comments', count: commentsCount })}</Text>
                  </View>
                  <Pressable className={isLiked ? 'rounded-xl bg-indigo-600 px-3 py-2' : 'rounded-xl bg-slate-100 px-3 py-2'} onPress={toggleLike}>
                    <View className="flex-row items-center gap-2">
                      <FontAwesome name="thumbs-up" size={14} color={isLiked ? '#FFFFFF' : '#0F172A'} />
                      <Text className={isLiked ? 'text-xs font-extrabold text-white' : 'text-xs font-extrabold text-slate-900'}>
                        {isLiked
                          ? t('feed.post.actions.unlike', { defaultValue: 'Unlike' })
                          : t('feed.post.actions.like', { defaultValue: 'Like' })}
                      </Text>
                    </View>
                  </Pressable>
                </View>
              </View>

              <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                <Text className="text-base font-extrabold text-slate-900">{t('feed.comments.title', { defaultValue: 'Comments' })}</Text>

                <View className="mt-3 flex-row items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <TextInput
                    className="flex-1 text-base"
                    placeholder={t('feed.comments.placeholder', { defaultValue: 'Write a comment' })}
                    value={commentText}
                    onChangeText={setCommentText}
                    multiline
                  />
                  <Pressable
                    className={sendingComment || !commentText.trim() ? 'h-10 w-10 items-center justify-center rounded-xl bg-slate-200' : 'h-10 w-10 items-center justify-center rounded-xl bg-indigo-600'}
                    disabled={sendingComment || !commentText.trim()}
                    onPress={submitComment}
                  >
                    <FontAwesome name="send" size={14} color={sendingComment || !commentText.trim() ? '#64748B' : '#FFFFFF'} />
                  </Pressable>
                </View>

                <View className="mt-4">
                  {commentsLoading ? (
                    <View className="py-4">
                      <ActivityIndicator />
                    </View>
                  ) : comments.length === 0 ? (
                    <Text className="text-sm font-semibold text-slate-500">{t('feed.comments.empty', { defaultValue: 'No comments yet.' })}</Text>
                  ) : (
                    comments.map((c) => <CommentRow key={c.commentId} comment={c} />)
                  )}
                </View>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

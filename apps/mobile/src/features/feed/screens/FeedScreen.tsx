import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feedService } from '../api/service';
import type { FeedPost } from '../types';
import { useAuth } from '@/shared/auth';
import { PostCard } from '../components/PostCard';

const specialtyOptions = (tRoot: (key: string, opts?: any) => string) => {
  return [
    { value: '', label: tRoot('feed.filters.all', { defaultValue: 'All' }) },
    { value: 'cardiology', label: tRoot('medical.specialties.cardiology', { defaultValue: 'Cardiology' }) },
    { value: 'neurology', label: tRoot('medical.specialties.neurology', { defaultValue: 'Neurology' }) },
    { value: 'pediatrics', label: tRoot('medical.specialties.pediatrics', { defaultValue: 'Pediatrics' }) },
    { value: 'radiology', label: tRoot('medical.specialties.radiology', { defaultValue: 'Radiology' }) },
    { value: 'dermatology', label: tRoot('medical.specialties.dermatology', { defaultValue: 'Dermatology' }) },
    { value: 'oncology', label: tRoot('medical.specialties.oncology', { defaultValue: 'Oncology' }) },
    { value: 'psychiatry', label: tRoot('medical.specialties.psychiatry', { defaultValue: 'Psychiatry' }) },
    { value: 'orthopedics', label: tRoot('medical.specialties.orthopedics', { defaultValue: 'Orthopedics' }) },
    { value: 'general', label: tRoot('medical.specialties.generalPractice', { defaultValue: 'General practice' }) },
  ];
};

export default function FeedScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const canCreate = user?.userType === 'doctor';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [specialty, setSpecialty] = useState<string>('');
  const [specialtyOpen, setSpecialtyOpen] = useState(false);

  const options = useMemo(() => specialtyOptions(t), [t]);
  const specialtyLabel = useMemo(() => {
    const match = options.find((o) => o.value === specialty);
    return match?.label || t('feed.filters.all', { defaultValue: 'All' });
  }, [options, specialty, t]);

  const trendingTopics = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      (p.keywords || []).forEach((k) => {
        const kk = String(k || '').trim();
        if (!kk) return;
        counts.set(kk, (counts.get(kk) || 0) + 1);
      });
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k)
      .slice(0, 10);
  }, [posts]);

  const gridGap = 16;
  const containerPadding = 20;
  const maxContentWidth = 1200;
  const sidebarWidth = 320;
  const sidebarGap = 20;
  const showSidebar = Platform.OS === 'web' && width >= 1024;
  const outerMaxWidth = showSidebar ? maxContentWidth + sidebarGap + sidebarWidth : maxContentWidth;
  const scrollBottomPadding = (insets?.bottom || 0) + 110;
  const isNative = Platform.OS !== 'web';

  const loadFeed = useCallback(
    async (params?: { specialty?: string; search?: string }) => {
      setLoading(true);
      setError(null);
      try {
        const data = await feedService.getFeed(params);
        setPosts(Array.isArray(data) ? data : []);
      } catch (e: any) {
        setPosts([]);
        setError(String(e?.message || t('feed.errors.loadFailed', { defaultValue: 'Failed to load feed' })));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    const handle = setTimeout(() => {
      loadFeed({ specialty: specialty || undefined, search: searchQuery.trim() || undefined });
    }, 350);
    return () => clearTimeout(handle);
  }, [loadFeed, searchQuery, specialty]);

  const openPost = useCallback(
    (postId: string) => {
      const id = String(postId || '').trim();
      if (!id) return;
      router.push(`/feed/posts/${encodeURIComponent(id)}` as any);
    },
    [router]
  );

  const toggleLike = useCallback(
    async (post: FeedPost) => {
      const postId = String(post.postId || '').trim();
      if (!postId) return;

      setPosts((prev) =>
        prev.map((p) => {
          if (p.postId !== postId) return p;
          const liked = Boolean(p.isLiked);
          const likesCount = typeof p.likesCount === 'number' ? p.likesCount : 0;
          return {
            ...p,
            isLiked: !liked,
            likesCount: liked ? Math.max(0, likesCount - 1) : likesCount + 1,
          };
        })
      );

      try {
        if (post.isLiked) {
          await feedService.unlikePost(postId);
        } else {
          await feedService.likePost(postId);
        }
      } catch {
        loadFeed({ specialty: specialty || undefined, search: searchQuery.trim() || undefined });
      }
    },
    [loadFeed, searchQuery, specialty]
  );

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: scrollBottomPadding }}>
        <View style={{ width: '100%', maxWidth: outerMaxWidth, alignSelf: 'center', paddingHorizontal: containerPadding, paddingTop: 28 }}>
          <View style={{ flexDirection: showSidebar ? 'row' : 'column', alignItems: showSidebar ? 'flex-start' : 'stretch' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View className="flex-row items-center justify-between">
                <Text className="text-2xl font-extrabold text-slate-900">{t('feed.title', { defaultValue: 'Feed' })}</Text>

                {canCreate ? (
                  <View className="flex-row items-center gap-3">
                    <Pressable
                      className={canCreate ? 'flex-row items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2' : 'flex-row items-center gap-2 rounded-xl bg-slate-300 px-4 py-2'}
                      disabled={!canCreate}
                      onPress={() => router.push('/feed/create' as any)}
                    >
                      <FontAwesome name="plus" size={14} color="#FFFFFF" />
                      <Text className="text-sm font-extrabold text-white">{t('feed.create.button', { defaultValue: 'Create Post' })}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <View className="mt-4 flex-row flex-wrap items-center gap-3">
                <View className="flex-1 min-w-[220px] flex-row items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <FontAwesome name="search" size={14} color="#64748B" />
                  <TextInput
                    className="flex-1 text-base"
                    placeholder={t('feed.search.placeholder', { defaultValue: 'Search by keyword' })}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                </View>

                <Pressable
                  className="flex-row items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3"
                  onPress={() => setSpecialtyOpen(true)}
                >
                  <View className="flex-row items-center gap-2">
                    <FontAwesome name="filter" size={14} color="#0F172A" />
                    <Text className="text-sm font-extrabold text-slate-900">{t('feed.filter.category', { defaultValue: 'Filter' })}</Text>
                  </View>
                  <Text className="text-sm font-extrabold text-slate-900">{specialtyLabel}</Text>
                  <FontAwesome name="chevron-down" size={12} color="#64748B" />
                </Pressable>

                <Pressable
                  className="h-12 w-12 items-center justify-center rounded-2xl bg-white border border-slate-200"
                  onPress={() => loadFeed({ specialty: specialty || undefined, search: searchQuery.trim() || undefined })}
                >
                  <FontAwesome name="refresh" size={18} color="#0F172A" />
                </Pressable>
              </View>

              <View className={isNative ? 'mt-5' : 'mt-5 flex-row flex-wrap items-start justify-between gap-4'}>
                <View className="flex-1 min-w-[260px]">
                  <Text className="text-sm font-extrabold text-slate-900">{t('feed.trending.title', { defaultValue: 'Trending Topics' })}</Text>
                  {trendingTopics.length > 0 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3">
                      <View className="flex-row items-center gap-2">
                        {trendingTopics.map((k) => (
                          <Pressable
                            key={k}
                            className="rounded-full bg-slate-100 px-3 py-2"
                            onPress={() => {
                              setSearchQuery(k);
                            }}
                          >
                            <Text className="text-xs font-bold text-slate-700">{k}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </ScrollView>
                  ) : (
                    <Text className="mt-3 text-xs font-semibold text-slate-500">{t('feed.trending.empty', { defaultValue: 'No trending topics yet.' })}</Text>
                  )}
                </View>

                <View className={isNative ? 'mt-4 w-full' : 'min-w-[200px]'}>
                  <Text className="text-sm font-extrabold text-slate-900">{t('feed.filter.title', { defaultValue: 'Filter by Category' })}</Text>
                  <Pressable className="mt-3 flex-row items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3" onPress={() => setSpecialtyOpen(true)}>
                    <Text className="text-sm font-extrabold text-slate-900">{specialtyLabel}</Text>
                    <FontAwesome name="chevron-down" size={12} color="#64748B" />
                  </Pressable>
                </View>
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

              {!loading && posts.length === 0 ? (
                <View className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-6">
                  <Text className="text-center text-sm font-semibold text-slate-600">{t('feed.noPosts', { defaultValue: 'No posts yet.' })}</Text>
                </View>
              ) : null}

              <View className="mt-6">
                {posts.map((p) => {
                  return (
                    <PostCard
                      key={p.postId}
                      post={p}
                      style={{
                        width: '100%',
                        marginBottom: gridGap,
                      }}
                      onPress={() => openPost(p.postId)}
                      onComment={() => openPost(p.postId)}
                      onLike={() => toggleLike(p)}
                    />
                  );
                })}
              </View>
            </View>

            {showSidebar ? (
              <View style={{ width: sidebarWidth, marginLeft: sidebarGap }}>
                <View className="rounded-2xl border border-slate-200 bg-white p-4">
                  <Text className="text-sm font-extrabold text-slate-900">{t('feed.ads.title', { defaultValue: 'Ads' })}</Text>
                  <View className="mt-3 rounded-2xl bg-slate-50 border border-slate-200 px-4 py-4">
                    <Text className="text-xs font-semibold text-slate-600">{t('feed.ads.sponsored', { defaultValue: 'Sponsored' })}</Text>
                    <Text className="mt-1 text-sm font-extrabold text-slate-900">{t('feed.ads.card1.title', { defaultValue: 'Your ad here' })}</Text>
                    <Text className="mt-1 text-xs font-semibold text-slate-500">{t('feed.ads.card1.subtitle', { defaultValue: 'You can advertise here.' })}</Text>
                  </View>
                  <View className="mt-3 rounded-2xl bg-slate-50 border border-slate-200 px-4 py-4">
                    <Text className="text-xs font-semibold text-slate-600">{t('feed.ads.sponsored', { defaultValue: 'Sponsored' })}</Text>
                    <Text className="mt-1 text-sm font-extrabold text-slate-900">{t('feed.ads.card2.title', { defaultValue: 'Health insurance' })}</Text>
                    <Text className="mt-1 text-xs font-semibold text-slate-500">{t('feed.ads.card2.subtitle', { defaultValue: 'Find a plan that fits you.' })}</Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <Modal visible={specialtyOpen} transparent animationType="fade" onRequestClose={() => setSpecialtyOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('feed.filter.label', { defaultValue: 'Filter by specialty' })}</Text>
            <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {options.map((opt) => {
                  const active = opt.value === specialty;
                  return (
                    <Pressable
                      key={opt.value || 'all'}
                      className={active ? 'mb-2 rounded-xl bg-indigo-600 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                      onPress={() => {
                        setSpecialty(opt.value);
                        setSpecialtyOpen(false);
                      }}
                    >
                      <Text className={active ? 'font-bold text-white' : 'font-bold text-slate-900'}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-200 px-4 py-3" onPress={() => setSpecialtyOpen(false)}>
                <Text className="text-center font-bold text-slate-900">{t('common.cancel', { defaultValue: 'Cancel' })}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as DocumentPicker from 'expo-document-picker';

import { feedService } from '../api/service';
import { useAuth } from '@/shared/auth';

const specialtyOptions = (tRoot: (key: string, opts?: any) => string) => {
  return [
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

export default function CreatePostScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const { t } = useTranslation();

  const canCreate = user?.userType === 'doctor';

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [specialty, setSpecialty] = useState<string>('');
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordText, setKeywordText] = useState('');
  const [imageAsset, setImageAsset] = useState<any | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [specialtyOpen, setSpecialtyOpen] = useState(false);

  const options = useMemo(() => specialtyOptions(t), [t]);
  const specialtyLabel = useMemo(
    () => options.find((o) => o.value === specialty)?.label || t('feed.create.placeholders.specialty', { defaultValue: 'Select specialty' }),
    [options, specialty, t]
  );

  const canSubmit = Boolean(title.trim() && content.trim() && specialty && keywords.length > 0 && !saving && canCreate);

  const pickImage = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'image/*',
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled) return;
    const a = (result.assets || [])[0];
    if (!a?.uri) return;
    setImageAsset(a);
  }, []);

  const clearImage = useCallback(() => {
    setImageAsset(null);
  }, []);

  const addKeyword = useCallback(() => {
    const k = keywordText.trim();
    if (!k) return;
    if (keywords.some((x) => x.toLowerCase() === k.toLowerCase())) {
      setKeywordText('');
      return;
    }
    setKeywords((prev) => [...prev, k]);
    setKeywordText('');
  }, [keywordText, keywords]);

  const removeKeyword = useCallback((k: string) => {
    setKeywords((prev) => prev.filter((x) => x !== k));
  }, []);

  const submit = useCallback(async () => {
    if (!canCreate) {
      setError(t('feed.create.errors.onlyDoctors', { defaultValue: 'Only doctors can create posts' }));
      return;
    }

    const t0 = title.trim();
    const c0 = content.trim();
    if (!t0 || !c0 || !specialty) {
      setError(t('feed.create.errors.requiredFields', { defaultValue: 'Title, content, and specialty are required' }));
      return;
    }
    if (keywords.length === 0) {
      setError(t('feed.create.errors.keywordRequired', { defaultValue: 'Please add at least one keyword' }));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const created = await feedService.createPost({
        title: t0,
        content: c0,
        specialty,
        keywords,
      });

      const postId = String((created as any)?.postId || '').trim();
      if (imageAsset?.uri && postId) {
        const uploaded = await feedService.uploadPostImage(postId, imageAsset);
        const url = String(uploaded?.url || '').trim();
        if (url) {
          await feedService.updatePost(postId, {
            title: t0,
            specialty,
            keywords,
            content: `<img src="${url}" alt="post-image" />\n\n${c0}`,
          });
        }
      }

      router.back();
    } catch (e: any) {
      setError(String(e?.message || t('feed.errors.createFailed', { defaultValue: 'Failed to create post' })));
    } finally {
      setSaving(false);
    }
  }, [canCreate, content, imageAsset, keywords, router, specialty, t, title]);

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-lg font-extrabold text-slate-900">{t('feed.create.title', { defaultValue: 'Create post' })}</Text>
            <View className="h-10 w-10" />
          </View>

          {!canCreate ? (
            <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <Text className="font-semibold text-amber-800">{t('feed.create.onlyDoctorsBanner', { defaultValue: 'Only doctors can create posts.' })}</Text>
            </View>
          ) : null}

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          <View className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-xs font-extrabold text-slate-500">{t('feed.create.fields.coverImage', { defaultValue: 'Cover image (optional)' })}</Text>
            <View className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {imageAsset?.uri ? (
                <Image source={{ uri: imageAsset.uri }} style={{ width: '100%', height: 180, backgroundColor: '#E5E7EB' }} resizeMode="cover" />
              ) : (
                <View className="h-[180px] items-center justify-center">
                  <FontAwesome name="image" size={22} color="#64748B" />
                  <Text className="mt-2 text-xs font-semibold text-slate-500">{t('feed.create.image.none', { defaultValue: 'No image selected' })}</Text>
                </View>
              )}
            </View>

            <View className="mt-3 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-100 px-4 py-3" onPress={pickImage} disabled={saving}>
                <View className="flex-row items-center justify-center gap-2">
                  <FontAwesome name="upload" size={14} color="#0F172A" />
                  <Text className="text-center text-sm font-extrabold text-slate-900">
                    {imageAsset?.uri
                      ? t('feed.create.image.change', { defaultValue: 'Change image' })
                      : t('feed.create.image.add', { defaultValue: 'Add image' })}
                  </Text>
                </View>
              </Pressable>
              <Pressable className="rounded-xl bg-slate-200 px-4 py-3" onPress={clearImage} disabled={!imageAsset?.uri || saving}>
                <View className="flex-row items-center justify-center gap-2">
                  <FontAwesome name="trash" size={14} color={!imageAsset?.uri || saving ? '#94A3B8' : '#0F172A'} />
                  <Text className={!imageAsset?.uri || saving ? 'text-center text-sm font-extrabold text-slate-400' : 'text-center text-sm font-extrabold text-slate-900'}>
                    {t('feed.create.image.remove', { defaultValue: 'Remove' })}
                  </Text>
                </View>
              </Pressable>
            </View>

            <Text className="text-xs font-extrabold text-slate-500">{t('feed.create.fields.title', { defaultValue: 'Title' })}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
              value={title}
              onChangeText={setTitle}
              placeholder={t('feed.create.placeholders.title', { defaultValue: 'Post title' })}
            />

            <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('feed.create.fields.specialty', { defaultValue: 'Specialty' })}</Text>
            <Pressable className="mt-2 rounded-xl border border-slate-200 bg-white px-4 py-3" onPress={() => setSpecialtyOpen(true)}>
              <View className="flex-row items-center justify-between">
                <Text className={specialty ? 'text-base font-extrabold text-slate-900' : 'text-base font-semibold text-slate-500'}>
                  {specialtyLabel}
                </Text>
                <FontAwesome name="chevron-down" size={14} color="#64748B" />
              </View>
            </Pressable>

            <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('feed.create.fields.keywords', { defaultValue: 'Keywords' })}</Text>
            <View className="mt-2 flex-row items-center gap-2">
              <TextInput
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
                value={keywordText}
                onChangeText={setKeywordText}
                placeholder={t('feed.create.placeholders.keyword', { defaultValue: 'Add a keyword' })}
                onSubmitEditing={addKeyword}
                returnKeyType="done"
              />
              <Pressable className={keywordText.trim() ? 'h-12 w-12 items-center justify-center rounded-xl bg-indigo-600' : 'h-12 w-12 items-center justify-center rounded-xl bg-slate-200'} onPress={addKeyword} disabled={!keywordText.trim()}>
                <FontAwesome name="plus" size={16} color={keywordText.trim() ? '#FFFFFF' : '#64748B'} />
              </Pressable>
            </View>

            {keywords.length > 0 ? (
              <View className="mt-3 flex-row flex-wrap gap-2">
                {keywords.map((k) => (
                  <Pressable key={k} className="flex-row items-center gap-2 rounded-full bg-slate-100 px-3 py-2" onPress={() => removeKeyword(k)}>
                    <Text className="text-xs font-bold text-slate-800">{k}</Text>
                    <FontAwesome name="times" size={12} color="#0F172A" />
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text className="mt-2 text-xs font-semibold text-slate-500">{t('feed.create.hints.keywordsRequired', { defaultValue: 'Add at least one keyword.' })}</Text>
            )}

            <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('feed.create.fields.content', { defaultValue: 'Content' })}</Text>
            <TextInput
              className="mt-2 min-h-[140px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
              value={content}
              onChangeText={setContent}
              placeholder={t('feed.create.placeholders.content', { defaultValue: 'Write your post...' })}
              multiline
              textAlignVertical="top"
            />

            <Pressable
              className={canSubmit ? 'mt-5 rounded-2xl bg-indigo-600 px-4 py-4' : 'mt-5 rounded-2xl bg-slate-300 px-4 py-4'}
              disabled={!canSubmit}
              onPress={submit}
            >
              <View className="flex-row items-center justify-center gap-2">
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <FontAwesome name="send" size={16} color="#FFFFFF" />}
                <Text className="text-center text-base font-extrabold text-white">{t('feed.create.submit', { defaultValue: 'Publish' })}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <Modal visible={specialtyOpen} transparent animationType="fade" onRequestClose={() => setSpecialtyOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('feed.create.modal.specialtyTitle', { defaultValue: 'Select specialty' })}</Text>
            <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {options.map((opt) => {
                  const active = opt.value === specialty;
                  return (
                    <Pressable
                      key={opt.value}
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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, I18nManager, Image, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useTranslation } from 'react-i18next';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { useAuth } from '@/shared/auth';
import { recordsService, type ClinicalCategory, type EligibleUser, type MedicalRecordConsent, type RecordHistoryEntry, type RecordItem } from '@/features/records';
import { bytesToDataUri, arrayBufferToBase64 } from '@/features/records/utils/binary';

const CLINICAL_BODY_PARTS: Array<{ value: string; labelKey: string }> = [
  { value: 'HEAD', labelKey: 'records.bodyParts.head' },
  { value: 'NECK', labelKey: 'records.bodyParts.neck' },
  { value: 'CHEST', labelKey: 'records.bodyParts.chest' },
  { value: 'ABDOMEN', labelKey: 'records.bodyParts.abdomen' },
  { value: 'PELVIS', labelKey: 'records.bodyParts.pelvis' },
  { value: 'SPINE', labelKey: 'records.bodyParts.spine' },
  { value: 'ARM', labelKey: 'records.bodyParts.arm' },
  { value: 'HAND', labelKey: 'records.bodyParts.hand' },
  { value: 'LEG', labelKey: 'records.bodyParts.leg' },
  { value: 'FOOT', labelKey: 'records.bodyParts.foot' },
  { value: 'BRAIN', labelKey: 'records.bodyParts.brain' },
  { value: 'HEART', labelKey: 'records.bodyParts.heart' },
  { value: 'LUNGS', labelKey: 'records.bodyParts.lungs' },
  { value: 'KIDNEY', labelKey: 'records.bodyParts.kidney' },
  { value: 'LIVER', labelKey: 'records.bodyParts.liver' },
  { value: 'KNEE', labelKey: 'records.bodyParts.knee' },
  { value: 'SHOULDER', labelKey: 'records.bodyParts.shoulder' },
  { value: 'HIP', labelKey: 'records.bodyParts.hip' },
  { value: 'ANKLE', labelKey: 'records.bodyParts.ankle' },
  { value: 'WRIST', labelKey: 'records.bodyParts.wrist' },
  { value: 'FULL_BODY', labelKey: 'records.bodyParts.fullBody' },
  { value: 'OTHER', labelKey: 'records.bodyParts.other' },
];

type Section = 'personal' | 'shared' | 'clinical';
type SharedTab = 'withMe' | 'byMe';

export default function RecordsScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const isRTL = I18nManager.isRTL;
  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const userType = user?.userType || 'patient';

  const getEligibleUserDisplayName = useCallback(
    (p: EligibleUser | null | undefined) => {
      if (!p) return '';
      const base = String(p.name || '').trim();
      const ar = String(p.nameAr || '').trim();
      return isArabic ? (ar || base) : base;
    },
    [isArabic]
  );

  const [section, setSection] = useState<Section>('personal');
  const [sharedTab, setSharedTab] = useState<SharedTab>('withMe');
  const [items, setItems] = useState<RecordItem[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [listSearch, setListSearch] = useState('');

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<RecordItem | null>(null);
  const [renameName, setRenameName] = useState('');

  const [shareOpen, setShareOpen] = useState(false);
  const [shareRecipients, setShareRecipients] = useState<Array<{ id: string; label: string }>>([]);
  const [shareSearch, setShareSearch] = useState('');
  const [shareRecipientId, setShareRecipientId] = useState<string>('');

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<RecordItem | null>(null);
  const [historyEntries, setHistoryEntries] = useState<RecordHistoryEntry[]>([]);

  const [clinicalCategories, setClinicalCategories] = useState<ClinicalCategory[]>([]);
  const [clinicalBrowseCategory, setClinicalBrowseCategory] = useState<string>('');
  const [clinicalCategoryOpen, setClinicalCategoryOpen] = useState(false);
  const [clinicalUploadOpen, setClinicalUploadOpen] = useState(false);
  const [clinicalEligiblePatients, setClinicalEligiblePatients] = useState<EligibleUser[]>([]);
  const [clinicalBrowseMode, setClinicalBrowseMode] = useState<'patient' | 'me'>('patient');
  const [clinicalBrowsePatientId, setClinicalBrowsePatientId] = useState<string>('');
  const [clinicalPatientOpen, setClinicalPatientOpen] = useState(false);
  const [clinicalPatientSearch, setClinicalPatientSearch] = useState('');

  const [clinicalUploadPatientId, setClinicalUploadPatientId] = useState<string>('');
  const [clinicalUploadCategory, setClinicalUploadCategory] = useState<string>('');
  const [clinicalUploadFiles, setClinicalUploadFiles] = useState<any[]>([]);
  const [clinicalUploadReportFile, setClinicalUploadReportFile] = useState<any | null>(null);
  const [clinicalUploadSending, setClinicalUploadSending] = useState(false);

  const [dicomViewerOpen, setDicomViewerOpen] = useState(false);
  const [dicomTargetItem, setDicomTargetItem] = useState<RecordItem | null>(null);
  const [dicomStudyFiles, setDicomStudyFiles] = useState<RecordItem[]>([]);
  const [dicomImageFiles, setDicomImageFiles] = useState<RecordItem[]>([]);
  const [dicomReportFile, setDicomReportFile] = useState<RecordItem | null>(null);
  const [dicomContrast, setDicomContrast] = useState(100);
  const [dicomBrightness, setDicomBrightness] = useState(100);
  const [dicomSlice, setDicomSlice] = useState(1);
  const [dicomZoom, setDicomZoom] = useState(100);
  const [dicomImageUrl, setDicomImageUrl] = useState<string | null>(null);
  const [dicomImageLoading, setDicomImageLoading] = useState(false);
  const [dicomPreloading, setDicomPreloading] = useState(false);
  const dicomImageCache = useRef<Map<string, string>>(new Map());
  const [dicomPanX, setDicomPanX] = useState(0);
  const [dicomPanY, setDicomPanY] = useState(0);
  const panStart = useRef({ x: 0, y: 0 });
  const [expandedStudies, setExpandedStudies] = useState<Set<string>>(new Set());

  const panResponder = useMemo(() => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => dicomZoom > 100,
      onMoveShouldSetPanResponder: () => dicomZoom > 100,
      onPanResponderGrant: () => {
        panStart.current = { x: dicomPanX, y: dicomPanY };
      },
      onPanResponderMove: (_evt, gestureState) => {
        const scale = dicomZoom / 100;
        const maxOffset = 100 * (scale - 1);
        const newX = Math.max(-maxOffset, Math.min(maxOffset, panStart.current.x + gestureState.dx));
        const newY = Math.max(-maxOffset, Math.min(maxOffset, panStart.current.y + gestureState.dy));
        setDicomPanX(newX);
        setDicomPanY(newY);
      },
      onPanResponderRelease: () => {},
    });
  }, [dicomZoom, dicomPanX, dicomPanY]);

  useEffect(() => {
    if (!dicomViewerOpen || !dicomTargetItem) {
      setDicomImageUrl(null);
      setDicomImageLoading(false);
      setDicomPreloading(false);
      setDicomPanX(0);
      setDicomPanY(0);
      dicomImageCache.current.clear();
      return;
    }

    let cancelled = false;

    const loadActiveImage = async () => {
      const activeFile = dicomImageFiles[dicomSlice - 1] || dicomTargetItem;
      if (!activeFile) return;

      const isDCM = activeFile.extension?.toLowerCase() === 'dcm' || activeFile.name.toLowerCase().endsWith('.dcm');
      const cacheKey = `${activeFile.folder_id}:${dicomBrightness}:${dicomContrast}`;
      const cached = dicomImageCache.current.get(cacheKey);
      if (cached) {
        setDicomImageUrl(cached);
        setDicomImageLoading(false);
        return;
      }

      setDicomImageLoading(true);

      try {
        if (isDCM) {
          const { bytes } = await recordsService.downloadDicomPreviewBinary(activeFile.folder_id, {
            brightness: dicomBrightness,
            contrast: dicomContrast,
          });
          if (cancelled) return;
          const dataUri = bytesToDataUri(bytes, 'image/png');
          dicomImageCache.current.set(cacheKey, dataUri);
          if (!cancelled) {
            setDicomImageUrl(dataUri);
          }
        } else {
          const res = await recordsService.downloadFileBinary(activeFile.folder_id);
          if (cancelled) return;
          const dataUri = bytesToDataUri(res.bytes, 'application/octet-stream');
          dicomImageCache.current.set(cacheKey, dataUri);
          if (!cancelled) {
            setDicomImageUrl(dataUri);
          }
        }
      } catch (e) {
        if (!cancelled) {
          console.warn('Failed to load clinical image url', e);
          setDicomImageUrl(null);
        }
      } finally {
        if (!cancelled) {
          setDicomImageLoading(false);
        }
      }
    };

    loadActiveImage();

    return () => {
      cancelled = true;
    };
  }, [dicomViewerOpen, dicomSlice, dicomTargetItem, dicomImageFiles, dicomBrightness, dicomContrast]);

  // Keyboard navigation for slices (web-only, native uses on-screen controls)
  useEffect(() => {
    if (!dicomViewerOpen || dicomImageFiles.length <= 1 || dicomPreloading) return;
    if (Platform.OS !== 'web') return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        setDicomSlice((prev) => Math.min(dicomImageFiles.length, prev + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setDicomSlice((prev) => Math.max(1, prev - 1));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [dicomViewerOpen, dicomImageFiles.length, dicomPreloading]);

  // Reset pan when zoom returns to 100% or slice changes
  useEffect(() => {
    if (dicomZoom <= 100) {
      setDicomPanX(0);
      setDicomPanY(0);
    }
  }, [dicomZoom, dicomSlice]);

  // Preload ALL study slices once when viewer opens at default brightness/contrast (100:100)
  useEffect(() => {
    if (!dicomViewerOpen || dicomImageFiles.length <= 1) return;

    let cancelled = false;
    const CONCURRENCY = 3;

    const preloadAll = async () => {
      const uncached: RecordItem[] = [];
      for (const file of dicomImageFiles) {
        const cacheKey = `${file.folder_id}:100:100`;
        if (!dicomImageCache.current.has(cacheKey)) {
          uncached.push(file);
        }
      }

      if (uncached.length === 0) return;
      if (!cancelled) setDicomPreloading(true);

      for (let i = 0; i < uncached.length; i += CONCURRENCY) {
        if (cancelled) return;
        const batch = uncached.slice(i, i + CONCURRENCY);
        await Promise.all(
          batch.map(async (file) => {
            if (cancelled) return;
            const cacheKey = `${file.folder_id}:100:100`;
            if (dicomImageCache.current.has(cacheKey)) return;
            try {
              const { bytes } = await recordsService.downloadDicomPreviewBinary(file.folder_id);
              if (cancelled) return;
              dicomImageCache.current.set(cacheKey, bytesToDataUri(bytes, 'image/png'));
            } catch {
              // ignore preload errors
            }
          })
        );
      }

      if (!cancelled) setDicomPreloading(false);
    };

    preloadAll();
    return () => {
      cancelled = true;
    };
  }, [dicomViewerOpen, dicomImageFiles]);

  // Background preload: when brightness/contrast changes, preload all OTHER slices with new params
  useEffect(() => {
    if (!dicomViewerOpen || dicomImageFiles.length <= 1) return;

    let cancelled = false;
    const CONCURRENCY = 3;

    const preloadWithParams = async () => {
      const uncached: RecordItem[] = [];
      for (const file of dicomImageFiles) {
        const cacheKey = `${file.folder_id}:${dicomBrightness}:${dicomContrast}`;
        if (!dicomImageCache.current.has(cacheKey)) {
          uncached.push(file);
        }
      }

      if (uncached.length === 0) return;

      for (let i = 0; i < uncached.length; i += CONCURRENCY) {
        if (cancelled) return;
        const batch = uncached.slice(i, i + CONCURRENCY);
        await Promise.all(
          batch.map(async (file) => {
            if (cancelled) return;
            const cacheKey = `${file.folder_id}:${dicomBrightness}:${dicomContrast}`;
            if (dicomImageCache.current.has(cacheKey)) return;
            try {
              const { bytes } = await recordsService.downloadDicomPreviewBinary(file.folder_id, {
                brightness: dicomBrightness,
                contrast: dicomContrast,
              });
              if (cancelled) return;
              dicomImageCache.current.set(cacheKey, bytesToDataUri(bytes, 'image/png'));
            } catch {
              // ignore preload errors
            }
          })
        );
      }
    };

    preloadWithParams();
    return () => {
      cancelled = true;
    };
  }, [dicomViewerOpen, dicomImageFiles, dicomBrightness, dicomContrast]);

  const [clinicalFolderName, setClinicalFolderName] = useState<string>('');
  const [clinicalStudyDate, setClinicalStudyDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [clinicalBodyPart, setClinicalBodyPart] = useState<string>('');
  const [clinicalBodyPartOpen, setClinicalBodyPartOpen] = useState(false);

  const [consentOpen, setConsentOpen] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [consentDoctors, setConsentDoctors] = useState<EligibleUser[]>([]);
  const [consentMy, setConsentMy] = useState<MedicalRecordConsent[]>([]);
  const [consentRequests, setConsentRequests] = useState<any[]>([]);
  const [consentEligiblePatients, setConsentEligiblePatients] = useState<EligibleUser[]>([]);
  const [consentSearch, setConsentSearch] = useState('');
  const [consentSavingDoctorId, setConsentSavingDoctorId] = useState<string>('');
  const [consentSavingPatientId, setConsentSavingPatientId] = useState<string>('');

  const canUseRecords = Boolean(user?.userId);

  const isSharedWithMe = section === 'shared' && sharedTab === 'withMe';
  const isSharedByMe = section === 'shared' && sharedTab === 'byMe';
  const isClinical = section === 'clinical';

  const title = useMemo(() => {
    if (section === 'clinical') return t('records.clinical');
    if (section === 'shared') return sharedTab === 'byMe' ? t('records.sharedByMe') : t('records.sharedWithMe');
    return t('records.myUploads');
  }, [section, sharedTab, t]);

  const formatShortDate = useCallback((raw?: string) => {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString(i18n.language || undefined);
    } catch {
      return d.toISOString().slice(0, 10);
    }
  }, [i18n.language]);

  const clinicalBrowseCategoryLabel = useMemo(() => {
    const match = clinicalCategories.find((c) => c.value === clinicalBrowseCategory);
    const value = match?.value || clinicalBrowseCategory;
    const fallback = match?.label || clinicalBrowseCategory;
    return t(`records.clinicalCategories.${value}` as any, { defaultValue: fallback });
  }, [clinicalBrowseCategory, clinicalCategories, t]);

  const clinicalUploadCategoryLabel = useMemo(() => {
    const match = clinicalCategories.find((c) => c.value === clinicalUploadCategory);
    const value = match?.value || clinicalUploadCategory;
    const fallback = match?.label || clinicalUploadCategory;
    return t(`records.clinicalCategories.${value}` as any, { defaultValue: fallback });
  }, [clinicalCategories, clinicalUploadCategory, t]);

  const clinicalUploadRequiresBodyPart = useMemo(() => {
    return (
      clinicalUploadCategory === 'IMAGING_CT' ||
      clinicalUploadCategory === 'IMAGING_XRAY' ||
      clinicalUploadCategory === 'IMAGING_US' ||
      clinicalUploadCategory === 'IMAGING_MRI' ||
      clinicalUploadCategory === 'IMAGING_PET'
    );
  }, [clinicalUploadCategory]);

  const clinicalBodyPartLabel = useMemo(() => {
    const match = CLINICAL_BODY_PARTS.find((bp) => bp.value === clinicalBodyPart);
    return match?.labelKey ? t(match.labelKey) : '';
  }, [clinicalBodyPart, t]);

  const computedClinicalFolderName = useMemo(() => {
    const d = (clinicalStudyDate || '').trim() || new Date().toISOString().split('T')[0];
    const catLabel = clinicalUploadCategory
      ? t(`records.clinicalCategories.${clinicalUploadCategory}`, { defaultValue: clinicalUploadCategory })
      : t('records.clinical');
    const bpLabel = clinicalUploadRequiresBodyPart && clinicalBodyPart
      ? t(`records.bodyParts.${clinicalBodyPart.toLowerCase()}`, { defaultValue: clinicalBodyPart })
      : '';
    const parts = [catLabel, bpLabel].filter(Boolean);
    if (parts.length === 0) parts.push(t('records.clinical'));
    return `${parts.join(' · ')} (${d})`;
  }, [clinicalBodyPart, clinicalStudyDate, clinicalUploadCategory, clinicalUploadRequiresBodyPart, t]);

  const clinicalBrowsePatientLabel = useMemo(() => {
    if (userType === 'doctor' && clinicalBrowseMode === 'me') return t('records.me');
    const match = clinicalEligiblePatients.find((p) => p.id === clinicalBrowsePatientId);
    return getEligibleUserDisplayName(match);
  }, [clinicalBrowseMode, clinicalBrowsePatientId, clinicalEligiblePatients, getEligibleUserDisplayName, t, userType]);

  const confirmDestructive = useCallback(
    (titleText: string, message: string | undefined, onConfirm: () => void) => {
      if (Platform.OS === 'web') {
        const confirmFn = (globalThis as any)?.confirm as ((msg: string) => boolean) | undefined;
        const msg = message ? `${titleText}\n\n${message}` : titleText;
        const ok = typeof confirmFn === 'function' ? confirmFn(msg) : false;
        if (ok) onConfirm();
        return;
      }

      Alert.alert(titleText, message, [
        { text: t('chatbot.cancel'), style: 'cancel' },
        { text: t('chatbot.delete'), style: 'destructive', onPress: onConfirm },
      ]);
    },
    [t]
  );

  const sanitizeFilename = useCallback((raw: string) => {
    const name = (raw || '').trim() || 'download';
    return name.replace(/[\\/:*?"<>|]+/g, '_');
  }, []);

  const arrayBufferToBase64 = useCallback((buf: ArrayBuffer) => {
    const bytes = new Uint8Array(buf);
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b1 = bytes[i];
      const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;

      const e1 = b1 >> 2;
      const e2 = ((b1 & 3) << 4) | (b2 >> 4);
      const e3 = ((b2 & 15) << 2) | (b3 >> 6);
      const e4 = b3 & 63;

      out += chars[e1];
      out += chars[e2];
      out += i + 1 < bytes.length ? chars[e3] : '=';
      out += i + 2 < bytes.length ? chars[e4] : '=';
    }
    return out;
  }, []);

  const ensureCacheDir = useCallback(async () => {
    const base = ((FileSystem as any).cacheDirectory || (FileSystem as any).documentDirectory || '') as string;
    const dir = `${base}records/`;
    if (!base) throw new Error(t('chatbot.errorGeneric'));
    try {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    } catch {
    }
    return dir;
  }, [t]);

  const shareLocalFile = useCallback(
    async (uri: string) => {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert(t('chatbot.errorGeneric'));
        return;
      }
      await Sharing.shareAsync(uri);
    },
    [t]
  );

  const downloadAndShareSingle = useCallback(
    async (fileId: string) => {
      const res = await recordsService.downloadFileBinary(fileId);
      const dir = await ensureCacheDir();
      const filename = sanitizeFilename(res.filename || `file_${fileId}`);
      const uri = `${dir}${filename}`;
      const base64 = arrayBufferToBase64(res.bytes);
      const enc = ((FileSystem as any).EncodingType?.Base64 || 'base64') as any;
      await FileSystem.writeAsStringAsync(uri, base64, { encoding: enc });
      await shareLocalFile(uri);
    },
    [ensureCacheDir, sanitizeFilename, shareLocalFile]
  );

  const downloadAndShareZip = useCallback(
    async (fileIds: string[]) => {
      const res = await recordsService.downloadMultipleFilesBinary({ fileIds });
      const dir = await ensureCacheDir();
      const filename = sanitizeFilename(res.filename || `selected_files_${fileIds.length}.zip`);
      const uri = `${dir}${filename.endsWith('.zip') ? filename : `${filename}.zip`}`;
      const base64 = arrayBufferToBase64(res.bytes);
      const enc = ((FileSystem as any).EncodingType?.Base64 || 'base64') as any;
      await FileSystem.writeAsStringAsync(uri, base64, { encoding: enc });
      await shareLocalFile(uri);
    },
    [arrayBufferToBase64, ensureCacheDir, sanitizeFilename, shareLocalFile]
  );

  const fetchData = useCallback(async () => {
    if (!canUseRecords) return;

    setLoading(true);
    try {
      if (section === 'clinical') {
        const cats = await recordsService.getClinicalCategories(userType);
        setClinicalCategories(cats);
        const catToUse = clinicalBrowseCategory || cats[0]?.value || '';
        setClinicalBrowseCategory(catToUse);

        if (userType === 'doctor' || userType === 'receptionist') {
          const users = await recordsService.getEligiblePatients();
          setClinicalEligiblePatients(users);
        }

		if (userType === 'receptionist') {
			setItems([]);
			setBreadcrumbs([]);
			return;
		}

        const patientToView =
          userType === 'patient'
            ? user?.userId
            : userType === 'doctor' && clinicalBrowseMode === 'me'
              ? user?.userId
              : clinicalBrowsePatientId;
        if (!patientToView) {
          setItems([]);
          setBreadcrumbs([]);
          return;
        }

        const data = await recordsService.getMedicalRecordsByCategory({
          userId: patientToView,
          userType,
          category: catToUse || undefined,
          patientId: patientToView,
        });
        setItems(Array.isArray(data) ? data : []);

        setBreadcrumbs([]);
        return;
      }

      if (isSharedByMe) {
        const data = await recordsService.fetchSharedByMe();
        setItems(Array.isArray(data) ? data : []);
        setBreadcrumbs([]);
        return;
      }

      if (isSharedWithMe && !currentFolderId) {
        const data = await recordsService.fetchSharedWithMe();
        setItems(Array.isArray(data) ? data : []);
        setBreadcrumbs([]);
        return;
      }

      const data = await recordsService.fetchFolders({ parentId: currentFolderId, sharedWithMe: isSharedWithMe });
      setItems(Array.isArray(data) ? data : []);

      if (currentFolderId) {
        const bc = await recordsService.fetchBreadcrumbs(currentFolderId);
        setBreadcrumbs(Array.isArray(bc) ? bc : []);
      } else {
        setBreadcrumbs([]);
      }
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    } finally {
      setLoading(false);
    }
  }, [canUseRecords, clinicalBrowseCategory, clinicalBrowseMode, clinicalBrowsePatientId, currentFolderId, isSharedByMe, isSharedWithMe, section, sharedTab, t, user?.userId, userType]);

  const refreshConsentData = useCallback(async () => {
    setConsentLoading(true);
    try {
      if (userType === 'patient') {
        const [docs, mine] = await Promise.all([recordsService.getEligibleDoctorsForConsent(), recordsService.getMyMedicalRecordConsents()]);
        setConsentDoctors(Array.isArray(docs) ? docs : []);
        setConsentMy(Array.isArray(mine) ? mine : []);
      } else if (userType === 'doctor' || userType === 'receptionist') {
        const [patients, requests] = await Promise.all([recordsService.getEligiblePatients(), recordsService.getMyMedicalRecordConsentRequests()]);
        setConsentEligiblePatients(Array.isArray(patients) ? patients : []);
        setConsentRequests(Array.isArray(requests) ? requests : []);
      }
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    } finally {
      setConsentLoading(false);
    }
  }, [t, userType]);

  const openConsentModal = useCallback(async () => {
    setConsentOpen(true);
    setConsentSearch('');
    await refreshConsentData();
  }, [refreshConsentData]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    setCurrentFolderId(null);
    setSelectedIds(new Set());
  }, [section, sharedTab]);

  useEffect(() => {
    if (section !== 'clinical') return;
    if (userType === 'doctor' && !clinicalBrowsePatientId) {
      setItems([]);
    }
  }, [clinicalBrowsePatientId, section, userType]);

  useEffect(() => {
    if (section !== 'shared') setSharedTab('withMe');
  }, [section]);

  useEffect(() => {
    if (section !== 'clinical') return;
    if (!clinicalUploadRequiresBodyPart) setClinicalBodyPart('');
  }, [clinicalUploadCategory, clinicalUploadRequiresBodyPart, section]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const goToFolder = useCallback((folderId: string) => {
    setCurrentFolderId(folderId);
  }, []);

  const goBack = useCallback(() => {
    if (!currentFolderId) return;
    if (!breadcrumbs || breadcrumbs.length === 0) {
      setCurrentFolderId(null);
      return;
    }

    const parent = breadcrumbs[breadcrumbs.length - 1];
    setCurrentFolderId(parent?.folder_id || null);
  }, [breadcrumbs, currentFolderId]);

  const onCreateFolder = useCallback(async () => {
    const name = newFolderName.trim();
    if (!name) return;

    try {
      await recordsService.createFolder({ name, parentId: currentFolderId });
      setCreateFolderOpen(false);
      setNewFolderName('');
      await fetchData();
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [currentFolderId, fetchData, newFolderName, t]);

  const onUploadFile = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
    });

    if (result.canceled) return;
    const assets = result.assets || [];
    if (assets.length === 0) return;

    try {
      for (const a of assets) {
        await recordsService.uploadFile({ file: a, parentFolderId: currentFolderId });
      }
      await fetchData();
      Alert.alert(t('records.uploadSuccess'));
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [currentFolderId, fetchData, t]);

  const onDeleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;

    confirmDestructive(t('records.confirmDeleteTitle'), t('records.selectedCount', { count: selectedIds.size }), () => {
      (async () => {
        try {
          for (const id of Array.from(selectedIds)) {
            await recordsService.deleteItem(id);
          }
          clearSelection();
          await fetchData();
        } catch (e) {
          Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
        }
      })();
    });
  }, [clearSelection, confirmDestructive, fetchData, selectedIds, t]);

  const onRenameSingle = useCallback(
    (item: RecordItem) => {
      if (item.shared_by_id && userType !== 'doctor') {
        Alert.alert(t('records.readOnlyShared'));
        return;
      }
      if (Platform.OS === 'web') {
        const promptFn = (globalThis as any)?.prompt as ((msg: string, def?: string) => string | null) | undefined;
        const next = typeof promptFn === 'function' ? promptFn(t('records.renamePrompt'), item.name) : null;
        if (!next || !next.trim()) return;
        (async () => {
          try {
            await recordsService.renameItem({ id: item.folder_id, name: next.trim() });
            await fetchData();
          } catch (e) {
            Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
          }
        })();
        return;
      }

      setRenameTarget(item);
      setRenameName(item.name || '');
      setRenameOpen(true);
    },
    [fetchData, t, userType]
  );

  const onRenameSelected = useCallback(() => {
    if (selectedIds.size !== 1) return;
    const id = Array.from(selectedIds)[0];
    const item = items.find((x) => x.folder_id === id) || null;
    if (!item) return;
    onRenameSingle(item);
  }, [items, onRenameSingle, selectedIds]);

  const onConfirmRename = useCallback(async () => {
    if (!renameTarget) return;
    const next = renameName.trim();
    if (!next) return;

    try {
      await recordsService.renameItem({ id: renameTarget.folder_id, name: next });
      setRenameOpen(false);
      setRenameTarget(null);
      setRenameName('');
      await fetchData();
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [fetchData, renameName, renameTarget, t]);

  const openShareModal = useCallback(() => {
    if (selectedIds.size === 0) return;
    if (section !== 'personal') return;

    (async () => {
      try {
        setShareSearch('');
        setShareRecipientId('');

        if (userType === 'doctor') {
          const patients = await recordsService.getEligiblePatients();
          setShareRecipients(patients.map((p) => ({ id: p.id, label: getEligibleUserDisplayName(p) })));
        } else {
          const doctors = await recordsService.listDoctors();
          setShareRecipients(
            doctors.map((d) => ({ id: d.doctorId, label: `${d.firstName} ${d.lastName}${d.specialtyCode ? ` · ${d.specialtyCode}` : ''}` }))
          );
        }

        setShareOpen(true);
      } catch (e) {
        Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
      }
    })();
  }, [getEligibleUserDisplayName, section, selectedIds.size, t, userType]);

  const onConfirmShare = useCallback(async () => {
    if (!shareRecipientId) return;
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    try {
      await recordsService.shareItems({ itemIds: ids, sharedWithId: shareRecipientId });
      setShareOpen(false);
      setShareRecipientId('');
      clearSelection();
      Alert.alert(t('records.share'));
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [clearSelection, selectedIds, shareRecipientId, t]);

  const openHistory = useCallback(async () => {
    if (selectedIds.size !== 1) return;
    const id = Array.from(selectedIds)[0];
    const item = items.find((x) => x.folder_id === id) || null;
    if (!item) return;

    try {
      const entries = await recordsService.getItemHistory(id);
      setHistoryEntries(Array.isArray(entries) ? entries : []);
      setHistoryTarget(item);
      setHistoryOpen(true);
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [downloadAndShareSingle, downloadAndShareZip, items, selectedIds, t]);

  const onOpenItem = useCallback(
    async (item: RecordItem) => {
      if (item.file_type === 'folder') {
        if (isClinical || isSharedByMe) {
          setSection('personal');
          setCurrentFolderId(item.folder_id);
          return;
        }
        goToFolder(item.folder_id);
        return;
      }

      const isDICOM = item.extension === 'dcm' || item.name.toLowerCase().endsWith('.dcm');
      const isImagingStudy = isDICOM || Boolean(item.study_id);

      if (isImagingStudy) {
        const studyId = item.study_id;
        const studyFiles = studyId ? items.filter((x) => x.study_id === studyId) : [item];
        const images = studyFiles.filter((x) => !x.is_study_report);
        const report = studyFiles.find((x) => x.is_study_report) || null;

        setDicomTargetItem(item);
        setDicomStudyFiles(studyFiles);
        setDicomImageFiles(images);
        setDicomReportFile(report);
        setDicomContrast(100);
        setDicomBrightness(100);
        setDicomSlice(1);
        setDicomZoom(100);
        setDicomViewerOpen(true);
        return;
      }

      try {
        if (Platform.OS === 'web') {
          const res = await recordsService.getDownloadUrl(item.folder_id);
          if (typeof window !== 'undefined') {
            window.open(res.url, '_blank');
          }
          return;
        }
        await downloadAndShareSingle(item.folder_id);
      } catch (e) {
        Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
      }
    },
    [downloadAndShareSingle, goToFolder, isClinical, isSharedByMe, items, t]
  );

  const renderBreadcrumbs = useMemo(() => {
    if (!currentFolderId) return null;

    const chain = [...breadcrumbs];
    return (
      <View className="mt-3 flex-row flex-wrap gap-2">
        <Pressable className="rounded-full bg-hc-surface px-3 py-2" onPress={() => setCurrentFolderId(null)}>
          <Text className="font-semibold text-hc-text">{t('records.root')}</Text>
        </Pressable>
        {chain.map((b) => (
          <Pressable key={b.folder_id} className="rounded-full bg-hc-surface px-3 py-2" onPress={() => setCurrentFolderId(b.folder_id)}>
            <Text className="font-semibold text-hc-text">{b.name}</Text>
          </Pressable>
        ))}
      </View>
    );
  }, [breadcrumbs, currentFolderId, t]);

  const actionsDisabled = isSharedWithMe && !currentFolderId;
  const allowMutations = section === 'personal' && !actionsDisabled;

  const selectionEnabled =
    section === 'personal' ||
    section === 'clinical' ||
    isSharedByMe ||
    (isSharedWithMe && userType === 'doctor');

  const showSelectionActions = selectionEnabled && selectedIds.size > 0;

  const shareAllowed = section === 'personal' && selectedIds.size > 0;
  const renameAllowed = selectionEnabled && selectedIds.size === 1 && section !== 'clinical';
  const historyAllowed = selectionEnabled && selectedIds.size === 1;
  const downloadAllowed = selectionEnabled && selectedIds.size > 0;

  const downloadSelected = useCallback(async () => {
    if (selectedIds.size === 0) return;

    const selectedItems = Array.from(selectedIds)
      .map((id) => items.find((x) => x.folder_id === id))
      .filter(Boolean) as RecordItem[];

    const hasFolder = selectedItems.some((x) => x.file_type === 'folder');
    if (hasFolder) {
      Alert.alert(t('records.cannotDownloadFolders'));
      return;
    }

    if (Platform.OS !== 'web') {
      try {
        const fileIds = selectedItems.map((x) => x.folder_id);
        if (fileIds.length === 1) {
          await downloadAndShareSingle(fileIds[0]);
        } else {
          await downloadAndShareZip(fileIds);
        }
      } catch (e) {
        Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
      }
      return;
    }

    try {
      const res = await recordsService.downloadMultipleFiles({ fileIds: Array.from(selectedIds) });
      const url = window.URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [items, selectedIds, t]);

  return (
    <View className="flex-1 bg-hc-surface px-5 pt-12">
      <View className="rounded-3xl border border-hc-border bg-white px-4 py-3 shadow-sm">
        <View className="flex-row items-center justify-between">
          <Text className="text-2xl font-extrabold text-hc-text">{t('records.title')}</Text>
          <Pressable className="rounded-xl bg-hc-surface px-4 py-3" onPress={fetchData}>
            <Text className="font-bold text-hc-text">{loading ? '…' : '↻'}</Text>
          </Pressable>
        </View>
        <Text className="mt-1 text-xs font-semibold text-hc-muted">{title}</Text>
      </View>

      <View className="mt-4 overflow-hidden rounded-2xl bg-hc-surface p-1">
        <View className="flex-row">
          <Pressable
            className={section === 'personal' ? 'flex-1 rounded-xl bg-[#312E81] px-4 py-3 shadow-sm' : 'flex-1 rounded-xl bg-gray-100 px-4 py-3'}
            onPress={() => setSection('personal')}
          >
            <Text className={section === 'personal' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-gray-500'}>
              {t('records.myUploads')}
            </Text>
          </Pressable>
          <Pressable
            className={section === 'shared' ? 'flex-1 rounded-xl bg-[#312E81] px-4 py-3' : 'flex-1 rounded-xl bg-gray-100 px-4 py-3'}
            onPress={() => setSection('shared')}
          >
            <Text className={section === 'shared' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-gray-500'}>
              {t('records.sharedTabTitle')}
            </Text>
          </Pressable>
          <Pressable
            className={section === 'clinical' ? 'flex-1 rounded-xl bg-[#312E81] px-4 py-3' : 'flex-1 rounded-xl bg-gray-100 px-4 py-3'}
            onPress={() => setSection('clinical')}
          >
            <Text className={section === 'clinical' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-gray-500'}>
              {t('records.clinical')}
            </Text>
          </Pressable>
        </View>
      </View>

      {section === 'shared' ? (
        <View className="mt-3 overflow-hidden rounded-2xl bg-hc-surface p-1">
          <View className="flex-row">
            <Pressable
              className={sharedTab === 'withMe' ? 'flex-1 rounded-xl bg-[#312E81] px-4 py-3' : 'flex-1 rounded-xl bg-gray-100 px-4 py-3'}
              onPress={() => setSharedTab('withMe')}
            >
              <Text className={sharedTab === 'withMe' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-gray-500'}>
                {t('records.sharedWithMe')}
              </Text>
            </Pressable>
            <Pressable
              className={sharedTab === 'byMe' ? 'flex-1 rounded-xl bg-[#312E81] px-4 py-3' : 'flex-1 rounded-xl bg-gray-100 px-4 py-3'}
              onPress={() => setSharedTab('byMe')}
            >
              <Text className={sharedTab === 'byMe' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-gray-500'}>
                {t('records.sharedByMe')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {renderBreadcrumbs}

      <TextInput
        className="mt-3 rounded-2xl border border-hc-border bg-white px-4 py-3 text-base shadow-sm"
        placeholder={t('records.searchPlaceholder')}
        value={listSearch}
        onChangeText={setListSearch}
        style={{ textAlign: isRTL ? 'right' : 'left' }}
      />

      {showSelectionActions ? (
        <View className="mt-3 flex-row flex-wrap items-center gap-2 rounded-2xl border border-hc-border bg-white px-4 py-3 shadow-sm">
          <View className="rounded-xl bg-hc-surface px-3 py-2">
            <Text className="font-bold text-hc-text">{t('records.selectedCount', { count: selectedIds.size })}</Text>
          </View>
          <Pressable className="rounded-xl bg-hc-surface px-3 py-2" onPress={clearSelection}>
            <Text className="font-bold text-hc-text">{t('records.clearSelection')}</Text>
          </Pressable>
          {section !== 'clinical' ? (
            <Pressable className="rounded-xl bg-red-600 px-3 py-2" onPress={onDeleteSelected}>
              <Text className="font-bold text-white">{t('chatbot.delete')}</Text>
            </Pressable>
          ) : null}
          {downloadAllowed ? (
            <Pressable className="rounded-xl bg-hc-primary px-3 py-2" onPress={downloadSelected}>
              <Text className="font-bold text-white">{t('records.download')}</Text>
            </Pressable>
          ) : null}
          {renameAllowed ? (
            <Pressable className="rounded-xl bg-hc-primary px-3 py-2" onPress={onRenameSelected}>
              <Text className="font-bold text-white">{t('records.rename')}</Text>
            </Pressable>
          ) : null}
          {shareAllowed ? (
            <Pressable className="rounded-xl bg-hc-primary px-3 py-2" onPress={openShareModal}>
              <Text className="font-bold text-white">{t('records.share')}</Text>
            </Pressable>
          ) : null}
          {downloadAllowed ? (
            <Pressable className="rounded-xl bg-hc-primary px-3 py-2" onPress={downloadSelected}>
              <Text className="font-bold text-white">{t('records.download')}</Text>
            </Pressable>
          ) : null}
          {historyAllowed ? (
            <Pressable className="rounded-xl bg-hc-primary px-3 py-2" onPress={openHistory}>
              <Text className="font-bold text-white">{t('records.history')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {!isClinical ? (
        <View className="mt-4 flex-row gap-2">
        <Pressable
          className={!currentFolderId ? 'rounded-xl bg-hc-border px-4 py-3' : 'rounded-xl bg-hc-primary px-4 py-3'}
          onPress={goBack}
          disabled={!currentFolderId}
        >
          <Text className={!currentFolderId ? 'font-bold text-hc-muted' : 'font-bold text-white'}>{t('records.back')}</Text>
        </Pressable>

        <Pressable
          className={allowMutations ? 'flex-1 rounded-xl bg-hc-surface px-4 py-3' : 'flex-1 rounded-xl bg-hc-border px-4 py-3'}
          onPress={() => setCreateFolderOpen(true)}
          disabled={!allowMutations}
        >
          <Text className={allowMutations ? 'text-center font-bold text-hc-text' : 'text-center font-bold text-hc-muted'}>{t('records.newFolder')}</Text>
        </Pressable>

        <Pressable
          className={allowMutations ? 'rounded-xl bg-hc-primary px-4 py-3' : 'rounded-xl bg-hc-border px-4 py-3'}
          onPress={onUploadFile}
          disabled={!allowMutations}
        >
          <Text className="font-bold text-white">{t('records.upload')}</Text>
        </Pressable>
        </View>
      ) : (
        <View className="mt-4 overflow-hidden rounded-2xl border border-hc-border bg-white px-4 py-4">
          {userType === 'doctor' ? (
            <View className="mb-3 overflow-hidden rounded-2xl bg-hc-surface p-1">
              <View className="flex-row">
                <Pressable
                  className={clinicalBrowseMode === 'me' ? 'flex-1 rounded-xl bg-white px-4 py-2' : 'flex-1 rounded-xl px-4 py-2'}
                  onPress={() => setClinicalBrowseMode('me')}
                >
                  <Text className={clinicalBrowseMode === 'me' ? 'text-center font-extrabold text-hc-text' : 'text-center font-bold text-hc-muted'}>{t('records.me')}</Text>
                </Pressable>
                <Pressable
                  className={clinicalBrowseMode === 'patient' ? 'flex-1 rounded-xl bg-white px-4 py-2' : 'flex-1 rounded-xl px-4 py-2'}
                  onPress={() => setClinicalBrowseMode('patient')}
                >
                  <Text className={clinicalBrowseMode === 'patient' ? 'text-center font-extrabold text-hc-text' : 'text-center font-bold text-hc-muted'}>{t('records.patient')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <Text className="text-sm font-semibold text-hc-muted">{t('records.chooseCategoryHint')}</Text>

          {userType === 'doctor' && clinicalBrowseMode === 'patient' && !clinicalBrowsePatientId ? (
            <View className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
              <Text className="text-base font-extrabold text-hc-text">{t('records.choosePatientHint')}</Text>
              <Text className="mt-1 text-sm font-semibold text-hc-muted">{t('records.choosePatientHintBody')}</Text>
              <Pressable className="mt-3 self-start rounded-xl bg-hc-primary px-4 py-3" onPress={() => setClinicalPatientOpen(true)}>
                <Text className="font-bold text-white">{t('records.selectPatient')}</Text>
              </Pressable>
            </View>
          ) : null}

          <View className="mt-3 flex-row gap-2">
          {userType === 'doctor' ? (
            clinicalBrowseMode === 'patient' ? (
              <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={() => setClinicalPatientOpen(true)}>
                <Text className="text-center font-bold text-white">
                  {clinicalBrowsePatientLabel ? clinicalBrowsePatientLabel : t('records.selectPatient')}
                </Text>
              </Pressable>
            ) : (
              <View className="flex-1 rounded-xl bg-hc-surface px-4 py-3">
                <Text className="text-center font-extrabold text-hc-text">{t('records.me')}</Text>
              </View>
            )
          ) : null}
          <Pressable className="rounded-xl bg-hc-primary px-4 py-3" onPress={openConsentModal}>
            <Text className="font-bold text-white">{t('records.consent.title')}</Text>
          </Pressable>
          {(userType === 'doctor' || userType === 'receptionist') ? (
            <Pressable
              className="rounded-xl bg-hc-primary px-4 py-3"
              onPress={() => {
                const targetPatientId = userType === 'doctor' && clinicalBrowseMode === 'me' ? user?.userId || '' : clinicalBrowsePatientId;
                setClinicalUploadPatientId(targetPatientId);
                setClinicalUploadCategory(clinicalBrowseCategory);
                setClinicalUploadFiles([]);
                setClinicalUploadReportFile(null);
                setClinicalUploadOpen(true);
              }}
            >
              <Text className="font-bold text-white">{t('records.uploadClinical')}</Text>
            </Pressable>
          ) : null}
          </View>

          {clinicalCategories.length > 0 ? (
            <View className="mt-3">
              <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={clinicalCategories}
                keyExtractor={(c) => c.value}
                contentContainerStyle={{ paddingRight: 12 }}
                renderItem={({ item }) => {
                  const active = clinicalBrowseCategory === item.value;
                  const categoryLabel = t(`records.clinicalCategories.${item.value}` as any, { defaultValue: item.label });
                  return (
                    <Pressable
                      className={active ? 'mr-2 rounded-full bg-hc-primary px-3 py-2' : 'mr-2 rounded-full bg-hc-surface px-3 py-2'}
                      onPress={() => {
                        setClinicalBrowseCategory(item.value);
                      }}
                    >
                      <Text className={active ? 'font-bold text-white' : 'font-bold text-hc-text'}>{categoryLabel}</Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : null}
        </View>
      )}

      <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
        <FlatList
          data={(() => {
            const filtered = items.filter((it) => {
              const q = listSearch.trim().toLowerCase();
              if (!q) return true;
              const hay = `${it.name || ''} ${(it.shared_by_name || '')} ${(it.shared_with_name || '')}`.toLowerCase();
              return hay.includes(q);
            });
            const studyMap = new Map<string, RecordItem[]>();
            for (const it of filtered) {
              if (it.study_id) {
                const arr = studyMap.get(it.study_id) || [];
                arr.push(it);
                studyMap.set(it.study_id, arr);
              }
            }
            const seen = new Set<string>();
            const out: RecordItem[] = [];
            for (const it of filtered) {
              if (!it.study_id) {
                out.push(it);
                continue;
              }
              const studyItems = studyMap.get(it.study_id)!;
              if (studyItems.length === 1) {
                out.push(it);
                continue;
              }
              if (seen.has(it.study_id)) continue;
              seen.add(it.study_id);
              out.push({ ...studyItems[0], name: studyItems[0].name });
            }
            return out;
          })()}
          keyExtractor={(item) => item.folder_id}
          contentContainerStyle={{ padding: 12 }}
          ListEmptyComponent={<Text className="p-4 text-hc-muted">{loading ? t('records.loading') : t('records.empty')}</Text>}
          renderItem={({ item }) => {
            const allItems = items;
            const studyItems = item.study_id ? allItems.filter((x) => x.study_id === item.study_id) : [];
            const isStudyGroup = studyItems.length > 1;
            const isSharedItem = Boolean(item.shared_by_id);

            if (isStudyGroup) {
              const studyExpanded = expandedStudies.has(item.study_id!);
              const allSelected = studyItems.every((x) => selectedIds.has(x.folder_id));
              const someSelected = studyItems.some((x) => selectedIds.has(x.folder_id)) && !allSelected;
              const bodyPart = item.body_part || '';
              const bodyPartTranslated = bodyPart ? t(`records.bodyParts.${bodyPart.toLowerCase()}` as any, { defaultValue: bodyPart }) : '';
              const categoryLabel = item.category ? t(`records.clinicalCategories.${item.category}` as any, { defaultValue: item.category }) : '';
              const fallbackStudyName = [categoryLabel, bodyPartTranslated].filter(Boolean).join(' · ') || t('records.imagingStudy', { defaultValue: 'Imaging Study' });
              const studyName = item.folder_name || fallbackStudyName;
              const totalSize = studyItems.reduce((sum, x) => sum + (x.size || 0), 0);
              const when = formatShortDate(item.study_date || item.updated_at || item.created_at);
              const subtitle = isSharedWithMe
                ? `${t('records.sharedBy')} ${item.shared_by_name || ''}`
                : isSharedByMe
                  ? `${t('records.sharedWith')}: ${item.shared_with_name || ''}`
                  : isSharedItem
                    ? `${t('records.sharedBy')} ${item.shared_by_name || ''}`
                    : `${recordsService.formatFileSize(totalSize)}${when ? ' · ' + when : ''}`;

              return (
                <View className={allSelected ? 'mb-2 rounded-2xl border border-hc-primary bg-hc-surface px-4 py-3' : 'mb-2 rounded-2xl border border-hc-border bg-white px-4 py-3'}>
                  <View className="flex-row items-center gap-3">
                    {selectionEnabled ? (
                      <Pressable className="h-8 w-8 items-center justify-center" onPress={() => {
                        if (allSelected) {
                          studyItems.forEach((x) => selectedIds.delete(x.folder_id));
                        } else {
                          studyItems.forEach((x) => selectedIds.add(x.folder_id));
                        }
                        setSelectedIds(new Set(selectedIds));
                      }}>
                        <FontAwesome name={allSelected ? 'check-circle' : someSelected ? 'dot-circle-o' : 'circle-thin'} size={22} color={allSelected || someSelected ? '#312E81' : '#6B7280'} />
                      </Pressable>
                    ) : (
                      <View className="h-8 w-8" />
                    )}

                    <View className="h-10 w-10 items-center justify-center rounded-xl bg-indigo-50">
                      <FontAwesome name="folder-open" size={18} color="#312E81" />
                    </View>

                    <View className="flex-1">
                      <Pressable onPress={() => onOpenItem(item)}>
                        <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                          {studyName}
                        </Text>
                        <View className="mt-1 flex-row items-center gap-2">
                          <View className="rounded-full bg-indigo-50 px-2 py-1">
                            <Text className="text-xs font-extrabold text-indigo-700">{studyItems.length} slices</Text>
                          </View>
                          {studyItems.some((x) => x.is_study_report) ? (
                            <View className="rounded-full bg-emerald-50 px-2 py-1">
                              <Text className="text-xs font-extrabold text-emerald-700">{t('records.hasReport', { defaultValue: 'Report' })}</Text>
                            </View>
                          ) : null}
                          {subtitle ? <Text className="text-xs font-semibold text-hc-muted" numberOfLines={1}>{subtitle}</Text> : null}
                        </View>
                      </Pressable>
                    </View>

                    <Pressable className="h-9 w-9 items-center justify-center rounded-xl bg-hc-surface" onPress={() => {
                      setExpandedStudies((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.study_id!)) next.delete(item.study_id!);
                        else next.add(item.study_id!);
                        return next;
                      });
                    }}>
                      <FontAwesome name={studyExpanded ? 'chevron-up' : 'chevron-down'} size={16} color="#1F2937" />
                    </Pressable>
                  </View>

                  {studyExpanded ? (
                    <View className="mt-2 border-t border-hc-border pt-2">
                      {studyItems.map((slice) => {
                        const sliceSelected = selectedIds.has(slice.folder_id);
                        const sliceIsClinical = String(slice.folder_type || '').toUpperCase() === 'CLINICAL' || Boolean(slice.category);
                        const sliceBadge = sliceIsClinical ? t('records.badges.clinical') : t('records.badges.personal');
                        return (
                          <View key={slice.folder_id} className={sliceSelected ? 'mb-1 rounded-xl border border-hc-primary bg-hc-surface px-3 py-2' : 'mb-1 rounded-xl border border-hc-border bg-white px-3 py-2'}>
                            <View className="flex-row items-center gap-2">
                              {selectionEnabled ? (
                                <Pressable className="h-8 w-8 items-center justify-center" onPress={() => toggleSelect(slice.folder_id)}>
                                  <FontAwesome name={sliceSelected ? 'check-circle' : 'circle-thin'} size={20} color={sliceSelected ? '#312E81' : '#6B7280'} />
                                </Pressable>
                              ) : (
                                <View className="h-8 w-8" />
                              )}
                              <FontAwesome name="file" size={14} color="#334155" />
                              <Pressable className="flex-1" onPress={() => onOpenItem(slice)}>
                                <Text className="text-sm font-bold text-hc-text" numberOfLines={1}>{slice.name}</Text>
                                <View className="mt-0.5 flex-row items-center gap-2">
                                  <View className={sliceIsClinical ? 'rounded-full bg-blue-50 px-2 py-0.5' : 'rounded-full bg-hc-surface px-2 py-0.5'}>
                                    <Text className={sliceIsClinical ? 'text-[10px] font-extrabold text-blue-700' : 'text-[10px] font-extrabold text-hc-text'}>{sliceBadge}</Text>
                                  </View>
                                  <Text className="text-[10px] font-semibold text-hc-muted">{recordsService.formatFileSize(slice.size || 0)}</Text>
                                </View>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            }

            const isFolder = item.file_type === 'folder';
            const selected = selectionEnabled ? selectedIds.has(item.folder_id) : false;
            const isClinicalItem = String(item.folder_type || '').toUpperCase() === 'CLINICAL' || Boolean(item.category);
            const badgeLabel = isClinicalItem ? t('records.badges.clinical') : t('records.badges.personal');
            const metaParts: string[] = [];
            if (!isFolder && item.size) metaParts.push(recordsService.formatFileSize(item.size));
            const when = formatShortDate(item.updated_at || item.created_at);
            if (when) metaParts.push(when);
            const meta = metaParts.join(' · ');

            const subtitle = isSharedWithMe
              ? `${t('records.sharedBy')} ${item.shared_by_name || ''}`
              : isSharedByMe
                ? `${t('records.sharedWith')}: ${item.shared_with_name || ''}`
                : isSharedItem
                  ? `${t('records.sharedBy')} ${item.shared_by_name || ''}`
                  : meta;

            return (
              <View className={selected ? 'mb-2 rounded-2xl border border-hc-primary bg-hc-surface px-4 py-3' : 'mb-2 rounded-2xl border border-hc-border bg-white px-4 py-3'}>
                <View className="flex-row items-center gap-3">
                  {selectionEnabled ? (
                    <Pressable className="h-8 w-8 items-center justify-center" onPress={() => toggleSelect(item.folder_id)}>
                      <FontAwesome name={selected ? 'check-circle' : 'circle-thin'} size={22} color={selected ? '#312E81' : '#6B7280'} />
                    </Pressable>
                  ) : (
                    <View className="h-8 w-8" />
                  )}

                  <View className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface">
                    <FontAwesome name={isFolder ? 'folder' : 'file'} size={18} color={isFolder ? '#312E81' : '#1F2937'} />
                  </View>

                  <View className="flex-1">
                    <Pressable onPress={() => (selectionEnabled && selectedIds.size > 0 ? toggleSelect(item.folder_id) : onOpenItem(item))}>
                      <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                        {item.name}
                      </Text>
                      <View className="mt-1 flex-row items-center gap-2">
                        <View className={isClinicalItem ? 'rounded-full bg-blue-50 px-2 py-1' : 'rounded-full bg-hc-surface px-2 py-1'}>
                          <Text className={isClinicalItem ? 'text-xs font-extrabold text-blue-700' : 'text-xs font-extrabold text-hc-text'}>{badgeLabel}</Text>
                        </View>
                        {subtitle ? <Text className="text-xs font-semibold text-hc-muted" numberOfLines={1}>{subtitle}</Text> : null}
                      </View>
                    </Pressable>
                  </View>

                  {selectionEnabled && selectedIds.size === 0 && (section === 'personal' || (isSharedWithMe && userType === 'doctor')) ? (
                    <View className="flex-row items-center gap-3">
                      <Pressable className="h-9 w-9 items-center justify-center rounded-xl bg-hc-surface" onPress={() => onRenameSingle(item)}>
                        <FontAwesome name="pencil" size={16} color={item.shared_by_id && userType !== 'doctor' ? '#6B7280' : '#1F2937'} />
                      </Pressable>
                      <Pressable
                        className="h-9 w-9 items-center justify-center rounded-xl bg-red-50"
                        onPress={() =>
                          confirmDestructive(t('records.confirmDeleteTitle'), item.name, () => {
                            (async () => {
                              try {
                                await recordsService.deleteItem(item.folder_id);
                                await fetchData();
                              } catch (e) {
                                Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
                              }
                            })();
                          })
                        }
                      >
                        <FontAwesome name="trash" size={16} color="#dc2626" />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      </View>

      <Modal visible={clinicalCategoryOpen} animationType="slide" onRequestClose={() => setClinicalCategoryOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between">
            <Text className="text-2xl font-extrabold text-hc-text">{t('records.selectCategory')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setClinicalCategoryOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>
          <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
            <FlatList
              data={clinicalCategories}
              keyExtractor={(c) => c.value}
              contentContainerStyle={{ padding: 12 }}
              renderItem={({ item }) => (
                (() => {
                  const categoryLabel = t(`records.clinicalCategories.${item.value}` as any, { defaultValue: item.label });
                  return (
                <Pressable
                  className={clinicalBrowseCategory === item.value ? 'mb-2 rounded-xl bg-hc-primary px-4 py-3' : 'mb-2 rounded-xl bg-hc-surface px-4 py-3'}
                  onPress={() => {
                    setClinicalBrowseCategory(item.value);
                    setClinicalCategoryOpen(false);
                  }}
                >
                  <Text className={clinicalBrowseCategory === item.value ? 'font-bold text-white' : 'font-bold text-hc-text'}>{categoryLabel}</Text>
                </Pressable>
                  );
                })()
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalBodyPartOpen} animationType="slide" onRequestClose={() => setClinicalBodyPartOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Text className="text-2xl font-extrabold text-hc-text">{t('records.bodyPart.title')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setClinicalBodyPartOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>

          <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
            <FlatList
              data={CLINICAL_BODY_PARTS}
              keyExtractor={(bp) => bp.value}
              contentContainerStyle={{ padding: 12 }}
              renderItem={({ item }) => (
                <Pressable
                  className={clinicalBodyPart === item.value ? 'mb-2 rounded-xl bg-hc-primary px-4 py-3' : 'mb-2 rounded-xl bg-hc-surface px-4 py-3'}
                  onPress={() => {
                    setClinicalBodyPart(item.value);
                    setClinicalBodyPartOpen(false);
                  }}
                >
                  <Text className={clinicalBodyPart === item.value ? 'font-bold text-white' : 'font-bold text-hc-text'}>{t(item.labelKey)}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalPatientOpen} animationType="slide" onRequestClose={() => setClinicalPatientOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between">
            <Text className="text-2xl font-extrabold text-hc-text">{t('records.selectPatient')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setClinicalPatientOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>

          <TextInput
            className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
            placeholder={t('records.selectPatient')}
            value={clinicalPatientSearch}
            onChangeText={setClinicalPatientSearch}
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          />

          <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
            <FlatList
              data={clinicalEligiblePatients.filter((p) =>
                getEligibleUserDisplayName(p).toLowerCase().includes(clinicalPatientSearch.trim().toLowerCase())
              )}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ padding: 12 }}
              renderItem={({ item }) => (
                <Pressable
                  className={clinicalBrowsePatientId === item.id ? 'mb-2 rounded-xl bg-hc-primary px-4 py-3' : 'mb-2 rounded-xl bg-hc-surface px-4 py-3'}
                  onPress={() => {
                    setClinicalBrowsePatientId(item.id);
                    setClinicalPatientOpen(false);
                  }}
                >
                  <Text className={clinicalBrowsePatientId === item.id ? 'font-bold text-white' : 'font-bold text-hc-text'}>
                    {getEligibleUserDisplayName(item)}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={createFolderOpen} transparent animationType="fade" onRequestClose={() => setCreateFolderOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-hc-text">{t('records.newFolder')}</Text>
            <TextInput
              className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
              placeholder={t('records.folderName')}
              value={newFolderName}
              onChangeText={setNewFolderName}
              autoFocus
            />
            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-hc-surface px-4 py-3" onPress={() => setCreateFolderOpen(false)}>
                <Text className="text-center font-bold text-hc-text">{t('chatbot.cancel')}</Text>
              </Pressable>
              <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={onCreateFolder}>
                <Text className="text-center font-bold text-white">{t('chatbot.create')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-hc-text">{t('records.rename')}</Text>
            <TextInput
              className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
              placeholder={t('records.renamePrompt')}
              value={renameName}
              onChangeText={setRenameName}
              autoFocus
            />
            <View className="mt-4 flex-row gap-3">
              <Pressable
                className="flex-1 rounded-xl bg-hc-surface px-4 py-3"
                onPress={() => {
                  setRenameOpen(false);
                  setRenameTarget(null);
                  setRenameName('');
                }}
              >
                <Text className="text-center font-bold text-hc-text">{t('chatbot.cancel')}</Text>
              </Pressable>
              <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={onConfirmRename}>
                <Text className="text-center font-bold text-white">{t('records.rename')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={shareOpen} animationType="slide" onRequestClose={() => setShareOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between">
            <Text className="text-2xl font-extrabold text-hc-text">{t('records.selectRecipient')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setShareOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>

          <TextInput
            className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
            placeholder={t('records.selectRecipient')}
            value={shareSearch}
            onChangeText={setShareSearch}
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          />

          <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
            <FlatList
              data={shareRecipients.filter((r) => r.label.toLowerCase().includes(shareSearch.trim().toLowerCase()))}
              keyExtractor={(r) => r.id}
              contentContainerStyle={{ padding: 12 }}
              renderItem={({ item }) => (
                <Pressable
                  className={shareRecipientId === item.id ? 'mb-2 rounded-xl bg-hc-primary px-4 py-3' : 'mb-2 rounded-xl bg-hc-surface px-4 py-3'}
                  onPress={() => setShareRecipientId(item.id)}
                >
                  <Text className={shareRecipientId === item.id ? 'font-bold text-white' : 'font-bold text-hc-text'}>{item.label}</Text>
                </Pressable>
              )}
            />
          </View>

          <View className="mt-4 flex-row gap-3">
            <Pressable className="flex-1 rounded-xl bg-hc-surface px-4 py-3" onPress={() => setShareOpen(false)}>
              <Text className="text-center font-bold text-hc-text">{t('chatbot.cancel')}</Text>
            </Pressable>
            <Pressable
              className={!shareRecipientId ? 'flex-1 rounded-xl bg-hc-border px-4 py-3' : 'flex-1 rounded-xl bg-hc-primary px-4 py-3'}
              disabled={!shareRecipientId}
              onPress={onConfirmShare}
            >
              <Text className="text-center font-bold text-white">{t('records.share')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={historyOpen} animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between">
            <Text className="text-2xl font-extrabold text-hc-text">{t('records.history')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setHistoryOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>
          <Text className="mt-2 text-base font-semibold text-hc-text">{historyTarget?.name || ''}</Text>

          <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
            <FlatList
              data={historyEntries}
              keyExtractor={(e) => e.id}
              contentContainerStyle={{ padding: 12 }}
              ListEmptyComponent={<Text className="p-4 text-hc-muted">{t('records.empty')}</Text>}
              renderItem={({ item }) => (
                <View className="mb-2 rounded-xl bg-hc-surface px-4 py-3">
                  <Text className="font-bold text-hc-text">{item.action_type}</Text>
                  <Text className="mt-1 text-xs text-hc-muted">
                    {(item.performed_by_name || item.performed_by_id || '') + (item.created_at ? ` · ${new Date(item.created_at).toLocaleString()}` : '')}
                  </Text>
                  {item.old_value || item.new_value ? (
                    <Text className="mt-1 text-xs text-hc-muted">{String(item.old_value || '')}{item.new_value ? ` → ${item.new_value}` : ''}</Text>
                  ) : null}
                </View>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalUploadOpen} animationType="slide" onRequestClose={() => setClinicalUploadOpen(false)}>
        <View className="flex-1 bg-hc-surface">
          <ScrollView className="flex-1 px-5 pt-12" contentContainerStyle={{ paddingBottom: 24 }}>
            <View className="flex-row items-center justify-between">
              <Text className="text-2xl font-extrabold text-hc-text">{t('records.uploadClinical')}</Text>
              <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setClinicalUploadOpen(false)}>
                <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>

            <Text className="mt-4 font-semibold text-hc-muted">{t('records.selectPatient')}</Text>
            <View className="mt-2 overflow-hidden rounded-2xl border border-hc-border bg-white">
              <FlatList
                data={clinicalEligiblePatients}
                keyExtractor={(p) => p.id}
                contentContainerStyle={{ padding: 12 }}
                renderItem={({ item }) => (
                  <Pressable
                    className={clinicalUploadPatientId === item.id ? 'mb-2 rounded-xl bg-hc-primary px-4 py-3' : 'mb-2 rounded-xl bg-hc-surface px-4 py-3'}
                    onPress={() => setClinicalUploadPatientId(item.id)}
                  >
                    <Text className={clinicalUploadPatientId === item.id ? 'font-bold text-white' : 'font-bold text-hc-text'}>
                      {getEligibleUserDisplayName(item)}
                    </Text>
                  </Pressable>
                )}
              />
            </View>

            <Text className="mt-4 font-semibold text-hc-muted">{t('records.selectCategory')}</Text>
            <View className="mt-2 overflow-hidden rounded-2xl border border-hc-border bg-white">
              <FlatList
                data={clinicalCategories}
                keyExtractor={(c) => c.value}
                contentContainerStyle={{ padding: 12 }}
                renderItem={({ item }) => (
                  (() => {
                    const categoryLabel = t(`records.clinicalCategories.${item.value}` as any, { defaultValue: item.label });
                    return (
                  <Pressable
                    className={clinicalUploadCategory === item.value ? 'mb-2 rounded-xl bg-hc-primary px-4 py-3' : 'mb-2 rounded-xl bg-hc-surface px-4 py-3'}
                    onPress={() => setClinicalUploadCategory(item.value)}
                  >
                    <Text className={clinicalUploadCategory === item.value ? 'font-bold text-white' : 'font-bold text-hc-text'}>{categoryLabel}</Text>
                  </Pressable>
                    );
                  })()
                )}
              />
            </View>

            <TextInput
              className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
              placeholder={t('records.folderName')}
              value={clinicalFolderName}
              onChangeText={setClinicalFolderName}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <Text className="mt-4 font-semibold text-hc-muted">{t('records.studyDate')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
              placeholder={t('records.studyDatePlaceholder')}
              value={clinicalStudyDate}
              onChangeText={setClinicalStudyDate}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            {clinicalUploadRequiresBodyPart ? (
              <View>
                <Text className="mt-4 font-semibold text-hc-muted">{t('records.bodyPart.title')}</Text>
                <Pressable className="mt-2 rounded-xl bg-hc-surface px-4 py-3" onPress={() => setClinicalBodyPartOpen(true)}>
                  <Text className="font-bold text-hc-text">{clinicalBodyPartLabel || t('records.bodyPart.select')}</Text>
                </Pressable>
              </View>
            ) : null}

            <View className="mt-4 rounded-2xl border border-hc-border bg-white px-4 py-3">
              <Text className="text-xs font-bold text-hc-muted">{t('records.folderPreview')}</Text>
              <Text className="mt-1 font-extrabold text-hc-text" numberOfLines={1}>
                {(clinicalFolderName || '').trim() || computedClinicalFolderName}
              </Text>
            </View>

            <View className="mt-4 rounded-2xl border border-hc-border bg-white px-4 py-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-xs font-bold text-hc-muted">
                  {clinicalUploadRequiresBodyPart
                    ? t('records.scanImages', { defaultValue: 'Scan / DICOM Images' })
                    : t('records.selectedDocuments')}
                </Text>
                <Pressable
                  className="rounded-xl bg-hc-primary px-4 py-3"
                  onPress={async () => {
                    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
                    if (result.canceled) return;
                    const assets = result.assets || [];
                    if (assets.length === 0) return;
                    setClinicalUploadFiles(assets);
                  }}
                >
                  <Text className="font-bold text-white">{t('records.chooseFiles')}</Text>
                </Pressable>
              </View>

              {clinicalUploadFiles.length === 0 ? (
                <Text className="mt-2 text-sm font-semibold text-hc-muted">{t('records.noFilesSelected')}</Text>
              ) : (
                <View className="mt-2">
                  {clinicalUploadFiles.slice(0, 6).map((f: any, idx: number) => (
                    <Text key={String((f as any)?.uri || (f as any)?.name || idx)} className="text-sm font-semibold text-hc-text" numberOfLines={1}>
                      {String((f as any)?.name || (f as any)?.uri || t('records.fileFallback'))}
                    </Text>
                  ))}
                  {clinicalUploadFiles.length > 6 ? (
                    <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('records.moreFiles', { count: clinicalUploadFiles.length - 6 })}</Text>
                  ) : null}

                  <Pressable className="mt-3 self-start rounded-xl bg-hc-surface px-3 py-2" onPress={() => setClinicalUploadFiles([])}>
                    <Text className="font-bold text-hc-text">{t('records.clearFiles')}</Text>
                  </Pressable>
                </View>
              )}
            </View>

            {clinicalUploadRequiresBodyPart ? (
              <View className="mt-4 rounded-2xl border border-hc-border bg-white px-4 py-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-bold text-hc-muted">
                    {t('records.optionalReport', { defaultValue: 'Optional Clinical Report' })}
                  </Text>
                  <Pressable
                    className="rounded-xl bg-hc-primary px-4 py-3"
                    onPress={async () => {
                      const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true });
                      if (result.canceled) return;
                      const assets = result.assets || [];
                      if (assets.length === 0) return;
                      setClinicalUploadReportFile(assets[0]);
                    }}
                  >
                    <Text className="font-bold text-white">{t('records.chooseReport', { defaultValue: 'Choose Report' })}</Text>
                  </Pressable>
                </View>

                {clinicalUploadReportFile ? (
                  <View className="mt-2">
                    <Text className="text-sm font-semibold text-hc-text" numberOfLines={1}>
                      {String(clinicalUploadReportFile.name || clinicalUploadReportFile.uri)}
                    </Text>
                    <Pressable className="mt-3 self-start rounded-xl bg-hc-surface px-3 py-2" onPress={() => setClinicalUploadReportFile(null)}>
                      <Text className="font-bold text-hc-text">{t('records.clearFiles')}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text className="mt-2 text-sm font-semibold text-hc-muted">{t('records.noFilesSelected')}</Text>
                )}
              </View>
            ) : null}

            <Pressable
              className={!clinicalUploadPatientId || !clinicalUploadCategory || clinicalUploadFiles.length === 0 || (clinicalUploadRequiresBodyPart && !clinicalBodyPart) || clinicalUploadSending ? 'mt-4 rounded-xl bg-hc-border px-4 py-3' : 'mt-4 rounded-xl bg-hc-primary px-4 py-3'}
              disabled={!clinicalUploadPatientId || !clinicalUploadCategory || clinicalUploadFiles.length === 0 || (clinicalUploadRequiresBodyPart && !clinicalBodyPart) || clinicalUploadSending}
              onPress={async () => {
                setClinicalUploadSending(true);
                try {
                  const folderName = (clinicalFolderName || '').trim() || computedClinicalFolderName;
                  await recordsService.uploadClinicalDocument({
                    files: clinicalUploadFiles,
                    reportFile: clinicalUploadReportFile,
                    patientId: clinicalUploadPatientId,
                    category: clinicalUploadCategory,
                    folderName,
                    bodyPart: clinicalUploadRequiresBodyPart ? (clinicalBodyPart || null) : null,
                    studyDate: (clinicalStudyDate || '').trim() || null,
                  });

                  setClinicalUploadOpen(false);
                  setClinicalUploadFiles([]);
                  setClinicalUploadReportFile(null);
                  setClinicalFolderName('');
                  setClinicalUploadPatientId('');
                  setClinicalUploadCategory('');
                  setClinicalBodyPart('');
                  setClinicalStudyDate(new Date().toISOString().split('T')[0]);
                  Alert.alert(t('records.uploadClinicalSuccess'));
                } catch (e) {
                  Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
                } finally {
                  setClinicalUploadSending(false);
                }
              }}
            >
              <Text className="text-center font-bold text-white">{clinicalUploadSending ? t('records.sending') : t('records.uploadAndShare')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={consentOpen} animationType="slide" onRequestClose={() => setConsentOpen(false)}>
        <View className="flex-1 bg-hc-surface px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Text className="text-2xl font-extrabold text-hc-text">{t('records.consent.title')}</Text>
            <Pressable className="rounded-lg bg-hc-primary px-3 py-2" onPress={() => setConsentOpen(false)}>
              <Text className="font-semibold text-white">{t('chatbot.cancel')}</Text>
            </Pressable>
          </View>

          {userType === 'patient' ? (
            <>
              <TextInput
                className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
                placeholder={t('records.consent.searchPlaceholder')}
                value={consentSearch}
                onChangeText={setConsentSearch}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />

              <ScrollView className="mt-4 flex-1" showsVerticalScrollIndicator={false}>
                {/* Pending Requests */}
                {(() => {
                  const pending = (consentMy || []).filter((c) => c.status === 'pending');
                  if (pending.length === 0) return null;
                  return (
                    <View className="mb-4">
                      <Text className="mb-2 text-base font-extrabold text-hc-text">{t('records.consent.pendingRequests', { defaultValue: 'Pending Requests' })}</Text>
                      <View className="rounded-2xl border border-hc-border bg-white p-3">
                        {pending.map((item) => {
                          const saving = consentSavingDoctorId === item.doctorId;
                          return (
                            <View key={item.doctorId} className="mb-2 flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3">
                              <View className="flex-1 pr-4">
                                <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>{item.doctor}</Text>
                                {item.email ? <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>{item.email}</Text> : null}
                              </View>
                              <View className="flex-row gap-2">
                                <Pressable className="rounded-xl bg-red-50 px-3 py-2" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.doctorId); try { await recordsService.respondToMedicalRecordConsentRequest(item.doctorId, 'deny'); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                  <Text className="font-bold text-red-700">{t('records.consent.deny', { defaultValue: 'Deny' })}</Text>
                                </Pressable>
                                <Pressable className="rounded-xl bg-hc-primary px-3 py-2" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.doctorId); try { await recordsService.respondToMedicalRecordConsentRequest(item.doctorId, 'approve'); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                  <Text className="font-bold text-white">{t('records.consent.approve', { defaultValue: 'Approve' })}</Text>
                                </Pressable>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  );
                })()}

                {/* Active Access */}
                {(() => {
                  const active = (consentMy || []).filter((c) => c.status === 'granted');
                  if (active.length === 0) return null;
                  return (
                    <View className="mb-4">
                      <Text className="mb-2 text-base font-extrabold text-hc-text">{t('records.consent.activeAccess', { defaultValue: 'Active Access' })}</Text>
                      <View className="rounded-2xl border border-hc-border bg-white p-3">
                        {active.map((item) => {
                          const saving = consentSavingDoctorId === item.doctorId;
                          return (
                            <View key={item.doctorId} className="mb-2 flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3">
                              <View className="flex-1 pr-4">
                                <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>{item.doctor}</Text>
                                {item.email ? <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>{item.email}</Text> : null}
                              </View>
                              <Pressable className="rounded-xl bg-red-50 px-4 py-3" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.doctorId); try { await recordsService.revokeMedicalRecordConsent(item.doctorId); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                <Text className="font-bold text-red-700">{saving ? t('records.consent.saving') : t('records.consent.revoke')}</Text>
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  );
                })()}

                {/* Grant to New Doctor */}
                <View className="mb-4">
                  <Text className="mb-2 text-base font-extrabold text-hc-text">{t('records.consent.grantAccess', { defaultValue: 'Grant Access' })}</Text>
                  <View className="rounded-2xl border border-hc-border bg-white p-3">
                    {(consentDoctors.filter((d) => {
                      const q = consentSearch.trim().toLowerCase();
                      if (!q) return true;
                      return d.name.toLowerCase().includes(q) || (d.email || '').toLowerCase().includes(q);
                    })).length === 0 ? (
                      <Text className="p-4 text-hc-muted">{consentLoading ? t('records.loading') : t('records.empty')}</Text>
                    ) : (
                      consentDoctors.filter((d) => {
                        const q = consentSearch.trim().toLowerCase();
                        if (!q) return true;
                        return d.name.toLowerCase().includes(q) || (d.email || '').toLowerCase().includes(q);
                      }).map((item) => {
                        const already = (consentMy || []).find((c) => c.doctorId === item.id);
                        const has = already?.status === 'granted' || already?.status === 'pending';
                        const saving = consentSavingDoctorId === item.id;
                        if (has) return null;
                        return (
                          <View key={item.id} className="mb-2 flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3">
                            <View className="flex-1 pr-4">
                              <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>{item.name}</Text>
                              {item.email ? <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>{item.email}</Text> : null}
                            </View>
                            <Pressable className="rounded-xl bg-hc-primary px-4 py-3" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.id); try { await recordsService.grantMedicalRecordConsent(item.id); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                              <Text className="font-bold text-white">{saving ? t('records.consent.saving') : t('records.consent.grant')}</Text>
                            </Pressable>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>
              </ScrollView>
            </>
          ) : (
            /* Doctor / Receptionist view */
            <>
              <TextInput
                className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
                placeholder={t('records.consent.searchPlaceholder')}
                value={consentSearch}
                onChangeText={setConsentSearch}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />

              <ScrollView className="mt-4 flex-1" showsVerticalScrollIndicator={false}>
                {/* Patients with access status */}
                <View className="mb-4">
                  <Text className="mb-2 text-base font-extrabold text-hc-text">{t('records.consent.accessStatus', { defaultValue: 'Access Status' })}</Text>
                  <View className="rounded-2xl border border-hc-border bg-white p-3">
                    {consentRequests.length === 0 && consentEligiblePatients.length === 0 ? (
                      <Text className="p-4 text-hc-muted">{consentLoading ? t('records.loading') : t('records.empty')}</Text>
                    ) : (
                      (() => {
                        const allPatients = consentEligiblePatients.filter((p) => {
                          const q = consentSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (p.name || '').toLowerCase().includes(q);
                        });
                        return allPatients.map((patient) => {
                          const req = (consentRequests || []).find((r) => r.patientId === patient.id);
                          const status = req?.status || 'none';
                          const saving = consentSavingPatientId === patient.id;
                          const canRequest = status === 'none' || status === 'revoked' || status === 'denied';
                          return (
                            <View key={patient.id} className="mb-2 flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3">
                              <View className="flex-1 pr-4">
                                <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>{getEligibleUserDisplayName(patient)}</Text>
                                {patient.email ? <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>{patient.email}</Text> : null}
                                <Text className="mt-0.5 text-xs font-semibold" style={{ color: status === 'granted' ? '#10B981' : status === 'pending' ? '#F59E0B' : status === 'denied' ? '#EF4444' : '#6B7280' }}>
                                  {t(`records.consent.status.${status}`, { defaultValue: status })}
                                </Text>
                              </View>
                              {canRequest ? (
                                <Pressable className="rounded-xl bg-hc-primary px-4 py-3" disabled={saving} onPress={async () => { setConsentSavingPatientId(patient.id); try { await recordsService.requestMedicalRecordConsent(patient.id); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingPatientId(''); } }}>
                                  <Text className="font-bold text-white">{saving ? t('records.consent.saving') : t('records.consent.requestAccess', { defaultValue: 'Request' })}</Text>
                                </Pressable>
                              ) : null}
                            </View>
                          );
                        });
                      })()
                    )}
                  </View>
                </View>
              </ScrollView>
            </>
          )}

          <View className="mt-4 flex-row gap-3">
            <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={refreshConsentData}>
              <Text className="text-center font-bold text-white">{t('records.refresh')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={dicomViewerOpen} animationType="slide" onRequestClose={() => setDicomViewerOpen(false)}>
        <View className="flex-1 bg-black px-5 pt-12">
          {/* Header */}
          <View className="flex-row items-center justify-between border-b border-zinc-800 pb-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <View className="flex-1">
              <Text className="text-xl font-extrabold text-white">
                {dicomTargetItem?.category
                  ? `${t(`records.clinicalCategories.${dicomTargetItem.category}` as any, { defaultValue: String(dicomTargetItem.category).replace('IMAGING_', '') })} ${t('records.scan', { defaultValue: 'SCAN' })}`
                  : t('records.diagnosticImaging', { defaultValue: 'DIAGNOSTIC IMAGING' })}
              </Text>
              <Text className="mt-0.5 text-xs font-semibold text-zinc-400">
                {dicomTargetItem?.doctor_name ? `${t('records.doctor')}: ${dicomTargetItem.doctor_name}` : ''}
              </Text>
            </View>
            <Pressable className="rounded-xl bg-zinc-800 px-4 py-2" onPress={() => setDicomViewerOpen(false)}>
              <Text className="font-bold text-white">{t('chatbot.close', { defaultValue: 'Close' })}</Text>
            </Pressable>
          </View>

          {/* Metadata Grid */}
          <View className="mt-3 flex-row flex-wrap gap-2 rounded-xl bg-zinc-900 p-3">
            <View style={{ width: '48%' }}>
              <Text className="text-[10px] font-bold text-zinc-500 uppercase">{t('records.patient', { defaultValue: 'Patient' })}</Text>
              <Text className="text-xs font-bold text-zinc-300" numberOfLines={1}>
                {(() => {
                  const match = clinicalEligiblePatients.find((p) => p.id === dicomTargetItem?.patient_id);
                  if (match) return getEligibleUserDisplayName(match);
                  return user?.userType === 'patient' ? t('records.me', { defaultValue: 'Me' }) : t('records.patient', { defaultValue: 'Patient' });
                })()}
              </Text>
            </View>
            <View style={{ width: '48%' }}>
              <Text className="text-[10px] font-bold text-zinc-500 uppercase">{t('records.studyDate', { defaultValue: 'Study Date' })}</Text>
              <Text className="text-xs font-bold text-zinc-300">
                {dicomTargetItem?.study_date ? new Date(dicomTargetItem.study_date).toLocaleDateString() : '—'}
              </Text>
            </View>
            <View style={{ width: '48%' }}>
              <Text className="text-[10px] font-bold text-zinc-500 uppercase">{t('records.bodyPart.title', { defaultValue: 'Body Part' })}</Text>
              <Text className="text-xs font-bold text-emerald-500">
                {dicomTargetItem?.body_part
                  ? t(`records.bodyParts.${dicomTargetItem.body_part.toLowerCase()}` as any, { defaultValue: dicomTargetItem.body_part })
                  : t('records.unspecified', { defaultValue: 'UNSPECIFIED' })}
              </Text>
            </View>
            <View style={{ width: '48%' }}>
              <Text className="text-[10px] font-bold text-zinc-500 uppercase">{t('records.fileCount', { defaultValue: 'Scan Slices' })}</Text>
              <Text className="text-xs font-bold text-zinc-300">
                {dicomImageFiles.length || 1}
              </Text>
            </View>
          </View>

          {/* Slicing Canvas / Simulator View */}
          <View className="relative mt-4 flex-1 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
            {/* HUD Scan Overlays */}
            <View className="absolute right-4 top-4 z-10 items-end">
              <Text className="font-mono text-[10px] text-zinc-500">L</Text>
              <Text className="font-mono text-xs text-zinc-400 font-bold">{t('records.zoomLabel', { defaultValue: 'Zoom' })}: {dicomZoom}%</Text>
            </View>
            <View className="absolute bottom-4 left-4 z-10">
              <Text className="font-mono text-xs text-zinc-400 font-bold">{t('records.sliceLabel', { defaultValue: 'Slice' })}: {dicomSlice} / {dicomImageFiles.length || 1}</Text>
            </View>

            {/* Preloading overlay */}
            {dicomPreloading && (
              <View className="absolute inset-0 z-20 items-center justify-center bg-zinc-950/90">
                <ActivityIndicator size="large" color="#10b981" />
                <Text className="mt-3 text-sm font-bold text-emerald-400">
                  {t('records.loadingSlices', { defaultValue: 'Loading slices…' })}
                </Text>
              </View>
            )}

            {/* Diagnostic Scanner View */}
            <View
              className="items-center justify-center overflow-hidden"
              style={{
                width: 250,
                height: 250,
                position: 'relative',
              }}
              {...(!dicomPreloading && dicomZoom > 100 ? panResponder.panHandlers : {})}
            >
              {/* MRI/CT Scanner Simulation Glow / Scanner Circular Border */}
              <View className="absolute h-[256px] w-[256px] rounded-full border border-dashed border-zinc-800" />

              {dicomImageLoading ? (
                <ActivityIndicator size="large" color="#10b981" />
              ) : dicomImageUrl ? (
                <View
                  className="h-[210px] w-[210px] rounded-full overflow-hidden items-center justify-center bg-black border border-zinc-800 relative"
                  style={{
                    transform: [
                      { translateX: dicomPanX },
                      { translateY: dicomPanY },
                      { scale: dicomZoom / 100 },
                    ],
                  }}
                >
                  <Image
                    source={{ uri: dicomImageUrl }}
                    className="h-full w-full opacity-90"
                    resizeMode="cover"
                  />
                </View>
              ) : (
                <FontAwesome name="stethoscope" size={100} color="#065f46" style={{ opacity: 0.15 }} />
              )}

              {/* Simulator Slice text crosshairs overlay */}
              <View className="absolute h-full w-0.5 bg-zinc-900 opacity-20" />
              <View className="absolute w-full h-0.5 bg-zinc-900 opacity-20" />
            </View>

            {/* Crosshair Scanner HUD center circle */}
            <View className="absolute h-10 w-10 rounded-full border border-emerald-500/10 pointer-events-none" />
          </View>

          {/* Adjustments & Interactive Controls Grid */}
          <View className="mt-4 gap-3 bg-zinc-900/60 p-4 rounded-2xl">
            {/* Slice Selection Scroller if multiple scan files are present */}
            {dicomImageFiles.length > 1 ? (
              <View>
                <View className="flex-row justify-between mb-1">
                  <Text className="text-xs font-bold text-zinc-400 uppercase">{t('records.scrollingSlice', { defaultValue: 'Study Slice' })}</Text>
                  <Text className="text-xs font-bold text-emerald-500 font-mono">{dicomSlice} / {dicomImageFiles.length}</Text>
                </View>
                <View className="flex-row items-center gap-3">
                  <Pressable
                    className="h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 active:bg-zinc-700"
                    onPress={() => { if (dicomPreloading) return; setDicomSlice((prev) => Math.max(1, prev - 1)); }}
                  >
                    <FontAwesome name="minus" size={12} color="#fff" />
                  </Pressable>
                  <View className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden relative justify-center">
                    <View 
                      className="h-2 bg-emerald-500 rounded-full" 
                      style={{ width: `${(dicomSlice / dicomImageFiles.length) * 100}%` }} 
                    />
                  </View>
                  <Pressable
                    className="h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 active:bg-zinc-700"
                    onPress={() => { if (dicomPreloading) return; setDicomSlice((prev) => Math.min(dicomImageFiles.length, prev + 1)); }}
                  >
                    <FontAwesome name="plus" size={12} color="#fff" />
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* Brightness, Contrast & Zoom Sliders */}
            <View className="flex-row gap-4">
              <View className="flex-1">
                <Text className="text-[10px] font-bold text-zinc-500 uppercase mb-1">{t('records.brightness', { defaultValue: 'Brightness' })}</Text>
                <View className="flex-row items-center justify-between bg-zinc-800/80 px-2 py-1.5 rounded-xl">
                  <Pressable onPress={() => setDicomBrightness((prev) => Math.max(20, prev - 10))}><FontAwesome name="sun-o" size={12} color="#94a3b8" /></Pressable>
                  <Text className="font-mono text-[10px] text-zinc-300">{dicomBrightness}%</Text>
                  <Pressable onPress={() => setDicomBrightness((prev) => Math.min(300, prev + 10))}><FontAwesome name="sun-o" size={12} color="#fff" /></Pressable>
                </View>
              </View>

              <View className="flex-1">
                <Text className="text-[10px] font-bold text-zinc-500 uppercase mb-1">{t('records.contrast', { defaultValue: 'Contrast' })}</Text>
                <View className="flex-row items-center justify-between bg-zinc-800/80 px-2 py-1.5 rounded-xl">
                  <Pressable onPress={() => setDicomContrast((prev) => Math.max(20, prev - 10))}><FontAwesome name="adjust" size={12} color="#94a3b8" /></Pressable>
                  <Text className="font-mono text-[10px] text-zinc-300">{dicomContrast}%</Text>
                  <Pressable onPress={() => setDicomContrast((prev) => Math.min(300, prev + 10))}><FontAwesome name="adjust" size={12} color="#fff" /></Pressable>
                </View>
              </View>

              <View className="flex-1">
                <Text className="text-[10px] font-bold text-zinc-500 uppercase mb-1">{t('records.zoom', { defaultValue: 'Zoom' })}</Text>
                <View className="flex-row items-center justify-between bg-zinc-800/80 px-2 py-1.5 rounded-xl">
                  <Pressable onPress={() => setDicomZoom((prev) => Math.max(25, prev - 25))}><FontAwesome name="search-minus" size={12} color="#94a3b8" /></Pressable>
                  <Text className="font-mono text-[10px] text-zinc-300">{dicomZoom}%</Text>
                  <Pressable onPress={() => setDicomZoom((prev) => Math.min(400, prev + 25))}><FontAwesome name="search-plus" size={12} color="#fff" /></Pressable>
                </View>
              </View>
            </View>
          </View>

          {/* Quick Study Actions (View Report / Download DCM) */}
          <View className="mt-4 gap-3 border-t border-zinc-800 pt-4 pb-6">
            {dicomReportFile ? (
              <Pressable
                className="flex-row items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 active:bg-emerald-500"
                onPress={async () => {
                  if (!dicomReportFile) return;
                  try {
                    if (Platform.OS === 'web') {
                      const res = await recordsService.getDownloadUrl(dicomReportFile.folder_id);
                      if (typeof window !== 'undefined') window.open(res.url, '_blank');
                    } else {
                      await downloadAndShareSingle(dicomReportFile.folder_id);
                    }
                  } catch (e) {
                    Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
                  }
                }}
              >
                <FontAwesome name="file-text" size={16} color="#fff" />
                <Text className="font-bold text-white text-sm">
                  {t('records.showStudyReport', { defaultValue: 'Show Attached Clinical Report' })}
                </Text>
              </Pressable>
            ) : (
              <View className="rounded-2xl border border-zinc-800 border-dashed py-3 px-4 items-center">
                <Text className="text-zinc-500 text-xs font-semibold">
                  {t('records.noStudyReport', { defaultValue: 'No attached report for this study' })}
                </Text>
              </View>
            )}

            <Pressable
              className="flex-row items-center justify-center gap-2 rounded-2xl bg-zinc-800 py-3 active:bg-zinc-700"
              onPress={async () => {
                const ids = dicomStudyFiles.map((f) => f.folder_id);
                if (ids.length === 0) return;
                try {
                  if (Platform.OS === 'web') {
                    const res = await recordsService.downloadMultipleFilesBinary({ fileIds: ids, folderName: dicomTargetItem?.name || 'study' });
                    const blob = new Blob([res.bytes], { type: 'application/zip' });
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = res.filename || 'study.zip';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    window.setTimeout(() => window.URL.revokeObjectURL(url), 30_000);
                  } else {
                    await downloadAndShareZip(ids);
                  }
                } catch (e) {
                  Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
                }
              }}
            >
              <FontAwesome name="download" size={14} color="#fff" />
              <Text className="font-bold text-white text-xs">
                {t('records.downloadStudy', { defaultValue: 'Download Study Files (.ZIP)' })}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

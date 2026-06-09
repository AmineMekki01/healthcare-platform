import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, I18nManager, Image, Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useTranslation } from 'react-i18next';
import * as DocumentPicker from 'expo-document-picker';

import { useAuth } from '@/shared/auth';
import { ApiError } from '@/lib/apiClient';
import { recordsService, type ClinicalCategory, type EligibleUser, type MedicalRecordConsent, type RecordHistoryEntry, type RecordItem } from '@/features/records';
import { bytesToDataUri } from '@/features/records/utils/binary';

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

type SortBy = 'newest' | 'oldest' | 'nameAsc' | 'nameDesc';

type Group = {
  key: string;
  label: string;
  items: RecordItem[];
};

export default function RecordsWebScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();

  const isRTL = I18nManager.isRTL;
  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const uploadModalMaxHeight = useMemo(() => Math.min(760, Math.max(520, (windowHeight || 800) - 40)), [windowHeight]);
  const panelMaxHeight = useMemo(() => Math.max(560, (windowHeight || 800) - 240), [windowHeight]);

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
  const [sortBy, setSortBy] = useState<SortBy>('newest');
  const [sortOpen, setSortOpen] = useState(false);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [shareOpen, setShareOpen] = useState(false);
  const [shareRecipients, setShareRecipients] = useState<Array<{ id: string; label: string }>>([]);
  const [shareSearch, setShareSearch] = useState('');
  const [shareRecipientId, setShareRecipientId] = useState<string>('');

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<RecordItem | null>(null);
  const [historyEntries, setHistoryEntries] = useState<RecordHistoryEntry[]>([]);

  const [clinicalCategories, setClinicalCategories] = useState<ClinicalCategory[]>([]);
  const [clinicalBrowseCategory, setClinicalBrowseCategory] = useState<string>('');
  const [clinicalEligiblePatients, setClinicalEligiblePatients] = useState<EligibleUser[]>([]);
  const [clinicalBrowseMode, setClinicalBrowseMode] = useState<'patient' | 'me'>('patient');
  const [clinicalBrowsePatientId, setClinicalBrowsePatientId] = useState<string>('');
  const [clinicalCategoryOpen, setClinicalCategoryOpen] = useState(false);
  const [clinicalPatientOpen, setClinicalPatientOpen] = useState(false);
  const [clinicalPatientSearch, setClinicalPatientSearch] = useState('');
  const [clinicalUploadOpen, setClinicalUploadOpen] = useState(false);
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
  const dragState = useRef({ dragging: false, startX: 0, startY: 0, panX: 0, panY: 0 });
  const [expandedStudies, setExpandedStudies] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!dicomViewerOpen || !dicomTargetItem) {
      setDicomImageUrl(null);
      setDicomImageLoading(false);
      setDicomPreloading(false);
      dicomImageCache.current.clear();
      return;
    }

    let cancelled = false;

    const loadActiveImage = async () => {
      const activeFile = dicomImageFiles[dicomSlice - 1] || dicomTargetItem;
      if (!activeFile) return;

      const isDCM = activeFile.extension?.toLowerCase() === 'dcm' || activeFile.name.toLowerCase().endsWith('.dcm');
      const cacheKey = activeFile.folder_id;
      const cached = dicomImageCache.current.get(cacheKey);
      if (cached) {
        setDicomImageUrl(cached);
        setDicomImageLoading(false);
        return;
      }

      setDicomImageLoading(true);

      try {
        if (isDCM) {
          const { bytes } = await recordsService.downloadDicomPreviewBinary(activeFile.folder_id);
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
  }, [dicomViewerOpen, dicomSlice, dicomTargetItem, dicomImageFiles]);

  // Reset pan when zoom returns to 100% or slice changes
  useEffect(() => {
    if (dicomZoom <= 100) {
      setDicomPanX(0);
      setDicomPanY(0);
    }
  }, [dicomZoom, dicomSlice]);

  useEffect(() => {
    if (!dicomViewerOpen || dicomZoom <= 100) return;

    const onMove = (e: MouseEvent) => {
      if (!dragState.current.dragging) return;
      const dx = e.clientX - dragState.current.startX;
      const dy = e.clientY - dragState.current.startY;
      const scale = dicomZoom / 100;
      const maxOffset = 100 * (scale - 1);
      setDicomPanX((prev) => Math.max(-maxOffset, Math.min(maxOffset, dragState.current.panX + dx)));
      setDicomPanY((prev) => Math.max(-maxOffset, Math.min(maxOffset, dragState.current.panY + dy)));
    };

    const onUp = () => {
      dragState.current.dragging = false;
      document.body.style.cursor = '';
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [dicomViewerOpen, dicomZoom]);

  // Keyboard navigation for slices
  useEffect(() => {
    if (!dicomViewerOpen || dicomImageFiles.length <= 1 || dicomPreloading) return;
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

  // Preload ALL study slices once when viewer opens (throttled concurrency, NOT on slice change)
  useEffect(() => {
    if (!dicomViewerOpen || dicomImageFiles.length <= 1) return;

    let cancelled = false;
    const CONCURRENCY = 3;

    const preloadAll = async () => {
      const uncached: RecordItem[] = [];
      for (const file of dicomImageFiles) {
        if (!dicomImageCache.current.has(file.folder_id)) {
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
            if (dicomImageCache.current.has(file.folder_id)) return;
            try {
              const { bytes } = await recordsService.downloadDicomPreviewBinary(file.folder_id);
              if (cancelled) return;
              dicomImageCache.current.set(file.folder_id, bytesToDataUri(bytes, 'image/png'));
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
  const [clinicalFolderName, setClinicalFolderName] = useState<string>('');
  const [clinicalStudyDate, setClinicalStudyDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [clinicalBodyPart, setClinicalBodyPart] = useState<string>('');
  const [clinicalBodyPartOpen, setClinicalBodyPartOpen] = useState(false);
  const [clinicalAccessError, setClinicalAccessError] = useState<null | { kind: 'consent' | 'forbidden' | 'other'; message: string }>(null);
  const [clinicalAccessHelpOpen, setClinicalAccessHelpOpen] = useState(false);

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

  const sortLabel = useMemo(() => {
    if (sortBy === 'oldest') return t('records.sortBy.oldest');
    if (sortBy === 'nameAsc') return t('records.sortBy.nameAsc');
    if (sortBy === 'nameDesc') return t('records.sortBy.nameDesc');
    return t('records.sortBy.newest');
  }, [sortBy, t]);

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
    return match ? t(match.labelKey) : '';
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

  const clinicalNeedsPatient = useMemo(() => {
    return section === 'clinical' && userType === 'doctor' && clinicalBrowseMode === 'patient' && !clinicalBrowsePatientId;
  }, [clinicalBrowseMode, clinicalBrowsePatientId, section, userType]);

  const selectionEnabled =
    section === 'personal' ||
    section === 'clinical' ||
    isSharedByMe ||
    (isSharedWithMe && userType === 'doctor');

  const showDateColumn = (windowWidth || 0) >= 1120;
  const showSizeColumn = (windowWidth || 0) >= 940;
  const showSharedColumn = (isSharedWithMe || isSharedByMe) && (windowWidth || 0) >= 980;
  const showDocumentMetaLine = (windowWidth || 0) >= 1100;
  const isCompactTable = (windowWidth || 0) < 1280;
  const showPatientSidebar = (windowWidth || 0) >= 1100;
  const typeColumnWidth = isCompactTable ? 96 : 112;
  const dateColumnWidth = isCompactTable ? 116 : 144;
  const sizeColumnWidth = isCompactTable ? 88 : 112;
  const sharedColumnWidth = isCompactTable ? 160 : 224;
  const canEditDeleteItems = section === 'personal' || (isSharedWithMe && userType === 'doctor');
  const actionsColumnWidth = canEditDeleteItems ? (isCompactTable ? 116 : 132) : 48;

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const toggleSelect = useCallback(
    (id: string) => {
      if (!selectionEnabled) return;
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [selectionEnabled]
  );

  const fetchData = useCallback(async () => {
    if (!canUseRecords) return;

    setLoading(true);
    try {
      if (section === 'clinical') {
        setClinicalAccessError(null);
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
      if (section === 'clinical' && e instanceof ApiError && e.status === 403) {
        const msg = String(e.message || t('records.forbidden'));
        const kind: 'consent' | 'forbidden' | 'other' = msg.toLowerCase().includes('consent') ? 'consent' : msg.toLowerCase().includes('forbidden') ? 'forbidden' : 'other';
        setClinicalAccessError({ kind, message: msg });
        setItems([]);
        setBreadcrumbs([]);
        return;
      }

      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    } finally {
      setLoading(false);
    }
  }, [canUseRecords, clinicalBrowseCategory, clinicalBrowseMode, clinicalBrowsePatientId, currentFolderId, isSharedByMe, isSharedWithMe, section, t, user?.userId, userType]);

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
    setClinicalAccessError(null);
  }, [clinicalBrowseCategory, clinicalBrowseMode, clinicalBrowsePatientId, section]);

  useEffect(() => {
    if (!clinicalUploadRequiresBodyPart) setClinicalBodyPart('');
  }, [clinicalUploadCategory, clinicalUploadRequiresBodyPart]);

  useEffect(() => {
    if (section !== 'shared') setSharedTab('withMe');
  }, [section]);

  const filteredItems = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => {
      const hay = `${it.name || ''} ${(it.shared_by_name || '')} ${(it.shared_with_name || '')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, listSearch]);

  const sortedItems = useMemo(() => {
    const arr = [...filteredItems];

    const getDateMs = (it: RecordItem) => {
      const raw = String((it as any)?.study_date || (it as any)?.updated_at || (it as any)?.created_at || '').trim();
      if (!raw) return 0;
      const d = new Date(raw);
      const ms = d.getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };

    const getName = (it: RecordItem) => String(it?.name || '').toLowerCase();

    arr.sort((a, b) => {
      const aFolder = a.file_type === 'folder';
      const bFolder = b.file_type === 'folder';
      if (aFolder !== bFolder) return aFolder ? -1 : 1;

      if (sortBy === 'nameAsc') return getName(a).localeCompare(getName(b));
      if (sortBy === 'nameDesc') return getName(b).localeCompare(getName(a));

      const da = getDateMs(a);
      const db = getDateMs(b);
      if (sortBy === 'oldest') return da - db;
      return db - da;
    });

    return arr;
  }, [filteredItems, sortBy]);

  const groups = useMemo<Group[]>(() => {
    if (isSharedWithMe && !currentFolderId) {
      const map = new Map<string, Group>();
      for (const it of sortedItems) {
        const key = it.shared_by_id || it.shared_by_name || 'unknown';
        const label = it.shared_by_name || key;
        const g = map.get(key) || { key, label, items: [] };
        g.items.push(it);
        map.set(key, g);
      }
      return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    }

    if (isSharedByMe) {
      const map = new Map<string, Group>();
      for (const it of sortedItems) {
        const key = it.shared_with_id || it.shared_with_name || 'unknown';
        const label = it.shared_with_name || key;
        const g = map.get(key) || { key, label, items: [] };
        g.items.push(it);
        map.set(key, g);
      }
      return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    }

    return [{ key: 'all', label: title, items: sortedItems }];
  }, [currentFolderId, isSharedByMe, isSharedWithMe, sortedItems, title]);

  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  useEffect(() => {
    setOpenGroups(new Set(groups.map((g) => g.key)));
  }, [groups]);

  const toggleGroup = useCallback((key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const onOpenItem = useCallback(
    async (item: RecordItem) => {
      if (item.file_type === 'folder') {
        if (isClinical || isSharedByMe) {
          setSection('personal');
          setCurrentFolderId(item.folder_id);
          return;
        }
        setCurrentFolderId(item.folder_id);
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
        setDicomPanX(0);
        setDicomPanY(0);
        setDicomViewerOpen(true);
        return;
      }

      try {
        const res = await recordsService.downloadFileBinary(item.folder_id);
        const blob = new Blob([res.bytes], { type: 'application/octet-stream' });
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
        window.setTimeout(() => window.URL.revokeObjectURL(url), 30_000);
      } catch (e) {
        Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
      }
    },
    [isClinical, isSharedByMe, items, t]
  );

  const onCreateFolder = useCallback(async () => {
    const next = window.prompt(t('records.folderName'), '');
    if (!next || !next.trim()) return;

    try {
      await recordsService.createFolder({ name: next.trim(), parentId: currentFolderId });
      await fetchData();
    } catch (e) {
      Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [currentFolderId, fetchData, t]);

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

  const onRenameSingle = useCallback(
    async (item: RecordItem) => {
      if (item.shared_by_id && userType !== 'doctor') {
        Alert.alert(t('records.readOnlyShared'));
        return;
      }

      const next = window.prompt(t('records.renamePrompt'), item.name);
      if (!next || !next.trim()) return;

      try {
        await recordsService.renameItem({ id: item.folder_id, name: next.trim() });
        await fetchData();
      } catch (e) {
        Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
      }
    },
    [fetchData, t, userType]
  );

  const onDeleteSingle = useCallback(
    async (item: RecordItem) => {
      const ok = window.confirm(`${t('records.confirmDeleteTitle')}\n\n${item.name || ''}`);
      if (!ok) return;

      try {
        await recordsService.deleteItem(item.folder_id);
        await fetchData();
      } catch (e) {
        Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
      }
    },
    [fetchData, t]
  );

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
          setShareRecipients(doctors.map((d) => ({ id: d.doctorId, label: `${d.firstName} ${d.lastName}${d.specialtyCode ? ` · ${d.specialtyCode}` : ''}` })));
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
  }, [items, selectedIds, t]);

  const downloadSelected = useCallback(async () => {
    if (selectedIds.size === 0) return;

    const showAlert = (message: string) => {
      try {
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          window.alert(message);
          return;
        }
      } catch {
      }
      Alert.alert(message);
    };

    const selectedItems = Array.from(selectedIds)
      .map((id) => items.find((x) => x.folder_id === id))
      .filter(Boolean) as RecordItem[];

    const fileIds = new Set<string>();
    const visitedFolders = new Set<string>();

    const collectFilesRecursively = async (folderId: string) => {
      if (!folderId) return;
      if (visitedFolders.has(folderId)) return;
      visitedFolders.add(folderId);

      const children = await recordsService.fetchFolders({ parentId: folderId, sharedWithMe: isSharedWithMe });
      if (!Array.isArray(children)) return;
      for (const child of children) {
        if (child.file_type === 'file') {
          fileIds.add(child.folder_id);
        } else if (child.file_type === 'folder') {
          await collectFilesRecursively(child.folder_id);
        }
      }
    };

    try {
      // Single folder: download directly as a ZIP (backend supports empty folders)
      if (selectedItems.length === 1 && selectedItems[0]?.file_type === 'folder') {
        const folderItem = selectedItems[0];
        const res = await recordsService.downloadFileBinary(folderItem.folder_id);
        const blob = new Blob([res.bytes], { type: 'application/zip' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename.endsWith('.zip') ? res.filename : `${res.filename}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        return;
      }

      for (const it of selectedItems) {
        if (it.file_type === 'file') {
          fileIds.add(it.folder_id);
        } else if (it.file_type === 'folder') {
          await collectFilesRecursively(it.folder_id);
        }
      }

      const ids = Array.from(fileIds);
      if (ids.length === 0) {
        showAlert(t('records.noFilesFoundInSelectedFolder'));
        return;
      }

      const folderName =
        selectedItems.length === 1 && selectedItems[0]?.file_type === 'folder'
          ? (selectedItems[0]?.name || t('records.defaultNames.folder'))
          : selectedItems.length === 1 && selectedItems[0]?.file_type === 'file'
            ? t('records.defaultNames.file')
            : t('records.defaultNames.selected');

      const res = await recordsService.downloadMultipleFiles({ fileIds: ids, folderName });
      const url = window.URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      showAlert(String((e as any)?.message || t('chatbot.errorGeneric')));
    }
  }, [items, isSharedWithMe, selectedIds, t]);

  const showSelectionActions = selectionEnabled && selectedIds.size > 0;
  const shareAllowed = section === 'personal' && selectedIds.size > 0;
  const renameAllowed = selectionEnabled && selectedIds.size === 1 && section !== 'clinical';
  const historyAllowed = selectionEnabled && selectedIds.size === 1;
  const downloadAllowed = selectionEnabled && selectedIds.size > 0;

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

  const canMutatePersonal = section === 'personal' && !(isSharedWithMe && !currentFolderId);

  return (
    <ScrollView
      className="flex-1 bg-hc-surface"
      contentContainerStyle={{ paddingHorizontal: 32, paddingVertical: 24 }}
    >
      <View className="w-full self-stretch px-0 py-4">
        <View className="flex-row items-center gap-4">
          <View className="w-64">
            <Text className="text-3xl font-extrabold text-hc-text">{t('records.title')}</Text>
          </View>

          <View className="flex-1">
            <View className="flex-row items-center gap-3 rounded-2xl border border-hc-border bg-hc-bg px-4 py-3 shadow-sm">
              <FontAwesome name="search" size={14} color="#6B7280" />
              <TextInput
                className="flex-1 text-base"
                placeholder={t('records.searchPlaceholder')}
                value={listSearch}
                onChangeText={setListSearch}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />
            </View>
          </View>

          <Pressable className="rounded-xl bg-hc-primary px-4 py-3" onPress={fetchData}>
            <Text className="font-bold text-white">{loading ? '…' : '↻'}</Text>
          </Pressable>
        </View>

        {/* Horizontal section tabs */}
        <View className="mt-3 flex-row gap-2">
          <Pressable
            className={section === 'personal' ? 'rounded-xl bg-hc-primary px-4 py-3' : 'rounded-xl bg-hc-bg px-4 py-3'}
            onPress={() => setSection('personal')}
          >
            <View className="flex-row items-center gap-2">
              <FontAwesome name="folder" size={16} color={section === 'personal' ? '#ffffff' : '#0f172a'} />
              <Text className={section === 'personal' ? 'font-extrabold text-white' : 'font-extrabold text-hc-text'}>{t('records.myUploads')}</Text>
            </View>
          </Pressable>

          <Pressable
            className={section === 'shared' ? 'rounded-xl bg-hc-primary px-4 py-3' : 'rounded-xl bg-hc-bg px-4 py-3'}
            onPress={() => setSection('shared')}
          >
            <View className="flex-row items-center gap-2">
              <FontAwesome name="users" size={16} color={section === 'shared' ? '#ffffff' : '#0f172a'} />
              <Text className={section === 'shared' ? 'font-extrabold text-white' : 'font-extrabold text-hc-text'}>{t('records.sharedTabTitle')}</Text>
            </View>
          </Pressable>

          <Pressable
            className={section === 'clinical' ? 'rounded-xl bg-hc-primary px-4 py-3' : 'rounded-xl bg-hc-bg px-4 py-3'}
            onPress={() => setSection('clinical')}
          >
            <View className="flex-row items-center gap-2">
              <FontAwesome name="stethoscope" size={16} color={section === 'clinical' ? '#ffffff' : '#0f172a'} />
              <Text className={section === 'clinical' ? 'font-extrabold text-white' : 'font-extrabold text-hc-text'}>{t('records.clinical')}</Text>
            </View>
          </Pressable>
        </View>

        {/* Compact patient selector bar for narrow screens */}
        {!showPatientSidebar && section === 'clinical' && (userType === 'doctor' || userType === 'receptionist') ? (
          <View className="mb-4 mt-4 flex-row flex-wrap items-center gap-2">
            <View className="h-px w-full bg-slate-200" />

            {userType === 'doctor' ? (
              <View className="overflow-hidden rounded-2xl bg-slate-100 p-1">
                <View className="flex-row">
                  <Pressable
                    className={clinicalBrowseMode === 'me' ? 'rounded-xl bg-white px-4 py-2' : 'rounded-xl px-4 py-2'}
                    onPress={() => setClinicalBrowseMode('me')}
                  >
                    <Text className={clinicalBrowseMode === 'me' ? 'text-center font-extrabold text-slate-900' : 'text-center font-bold text-slate-600'}>
                      {t('records.me')}
                    </Text>
                  </Pressable>
                  <Pressable
                    className={clinicalBrowseMode === 'patient' ? 'rounded-xl bg-white px-4 py-2' : 'rounded-xl px-4 py-2'}
                    onPress={() => setClinicalBrowseMode('patient')}
                  >
                    <Text className={clinicalBrowseMode === 'patient' ? 'text-center font-extrabold text-slate-900' : 'text-center font-bold text-slate-600'}>
                      {t('records.patient')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {(clinicalBrowseMode === 'patient' || userType === 'receptionist') ? (
              <>
                <View className="flex-1 flex-row items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2" style={{ minWidth: 160 }}>
                  <FontAwesome name="search" size={14} color="#64748b" />
                  <TextInput
                    className="flex-1 text-sm"
                    placeholder={t('records.selectPatient')}
                    value={clinicalPatientSearch}
                    onChangeText={setClinicalPatientSearch}
                    style={{ textAlign: isRTL ? 'right' : 'left' }}
                  />
                </View>

                <ScrollView 
                horizontal className="max-h-12" 
                contentContainerStyle={{ gap: 8 }} 
                showsHorizontalScrollIndicator={true}
                >
                  {clinicalEligiblePatients
                    .filter((p) => getEligibleUserDisplayName(p).toLowerCase().includes(clinicalPatientSearch.trim().toLowerCase()))
                    .slice(0, 20)
                    .map((p) => {
                      const active = clinicalBrowsePatientId === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          className={active ? 'rounded-full bg-[#312E81] px-3 py-2' : 'rounded-full bg-slate-100 px-3 py-2'}
                          onPress={() => {
                            setClinicalBrowsePatientId(p.id);
                            clearSelection();
                          }}
                        >
                          <Text className={active ? 'text-xs font-bold text-white' : 'text-xs font-bold text-slate-900'} numberOfLines={1}>
                            {getEligibleUserDisplayName(p)}
                          </Text>
                        </Pressable>
                      );
                    })}
                </ScrollView>
              </>
            ) : null}
            <View className="h-px w-full bg-slate-200" />

          </View>
        ) : null}

        <View className="mt-6 flex-row gap-3 self-stretch" style={{ minHeight: panelMaxHeight }}>
          {showPatientSidebar && section === 'clinical' && (userType === 'doctor' || userType === 'receptionist') ? (
            <View className="w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <View className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <Text className="text-xs font-extrabold text-slate-500">{t('records.patients')}</Text>
              </View>

              <View className="p-4">
                {userType === 'doctor' ? (
                  <View className="overflow-hidden rounded-2xl bg-slate-100 p-1">
                    <View className="flex-row">
                      <Pressable
                        className={clinicalBrowseMode === 'me' ? 'flex-1 rounded-xl bg-white px-4 py-2' : 'flex-1 rounded-xl px-4 py-2'}
                        onPress={() => setClinicalBrowseMode('me')}
                      >
                        <Text className={clinicalBrowseMode === 'me' ? 'text-center font-extrabold text-slate-900' : 'text-center font-bold text-slate-600'}>
                          {t('records.me')}
                        </Text>
                      </Pressable>
                      <Pressable
                        className={clinicalBrowseMode === 'patient' ? 'flex-1 rounded-xl bg-white px-4 py-2' : 'flex-1 rounded-xl px-4 py-2'}
                        onPress={() => setClinicalBrowseMode('patient')}
                      >
                        <Text className={clinicalBrowseMode === 'patient' ? 'text-center font-extrabold text-slate-900' : 'text-center font-bold text-slate-600'}>
                          {t('records.patient')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {clinicalBrowseMode === 'patient' || userType === 'receptionist' ? (
                  <View className="mt-4 flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                    <FontAwesome name="search" size={14} color="#64748b" />
                    <TextInput
                      className="flex-1 text-base"
                      placeholder={t('records.selectPatient')}
                      value={clinicalPatientSearch}
                      onChangeText={setClinicalPatientSearch}
                      style={{ textAlign: isRTL ? 'right' : 'left' }}
                    />
                  </View>
                ) : (
                  null
                )}

                {clinicalBrowseMode === 'patient' || userType === 'receptionist' ? (
                  <ScrollView className="mt-4 rounded-2xl border border-slate-200 bg-white" style={{ maxHeight: panelMaxHeight - 160 }}>
                    <View className="p-2">
                      {clinicalEligiblePatients.length === 0 ? (
                        <Text className="px-2 py-3 text-sm font-semibold text-slate-500">{loading ? t('auth.signingIn') : t('records.empty')}</Text>
                      ) : (
                        clinicalEligiblePatients
                          .filter((p) => getEligibleUserDisplayName(p).toLowerCase().includes(clinicalPatientSearch.trim().toLowerCase()))
                          .slice(0, 80)
                          .map((p) => {
                            const active = clinicalBrowsePatientId === p.id;
                            const initials = (getEligibleUserDisplayName(p) || '')
                              .split(' ')
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((w) => w[0])
                              .join('')
                              .toUpperCase();

                            return (
                              <Pressable
                                key={p.id}
                                className={active ? 'mb-2 rounded-xl bg-[#312E81] px-4 py-3' : 'mb-2 rounded-xl bg-white px-4 py-3'}
                                onPress={() => {
                                  setClinicalBrowsePatientId(p.id);
                                  clearSelection();
                                }}
                              >
                                <View className="flex-row items-center gap-3">
                                  <View className={active ? 'h-10 w-10 items-center justify-center rounded-full bg-white/15' : 'h-10 w-10 items-center justify-center rounded-full bg-slate-200'}>
                                    <Text className={active ? 'font-extrabold text-white' : 'font-extrabold text-slate-700'}>{initials || t('records.patientInitial')}</Text>
                                  </View>
                                  <View className="flex-1">
                                    <Text className={active ? 'font-extrabold text-white' : 'font-extrabold text-slate-900'} numberOfLines={1}>
                                      {getEligibleUserDisplayName(p)}
                                    </Text>
                                    <Text className={active ? 'mt-1 text-xs font-semibold text-slate-200' : 'mt-1 text-xs font-semibold text-slate-500'} numberOfLines={1}>
                                      {p.email || p.id}
                                    </Text>
                                  </View>
                                </View>
                              </Pressable>
                            );
                          })
                      )}
                    </View>
                  </ScrollView>
                ) : null}
              </View>
            </View>
          ) : null}

          <View className="flex-1">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.title')}</Text>
            {section === 'shared' ? (
              <View className="flex-row gap-2">
                <Pressable
                  className={sharedTab === 'withMe' ? 'rounded-xl bg-[#312E81] px-4 py-3' : 'rounded-xl bg-slate-200 px-4 py-3'}
                  onPress={() => setSharedTab('withMe')}
                >
                  <Text className={sharedTab === 'withMe' ? 'font-bold text-white' : 'font-bold text-slate-900'}>{t('records.sharedWithMe')}</Text>
                </Pressable>
                <Pressable
                  className={sharedTab === 'byMe' ? 'rounded-xl bg-[#312E81] px-4 py-3' : 'rounded-xl bg-slate-200 px-4 py-3'}
                  onPress={() => setSharedTab('byMe')}
                >
                  <Text className={sharedTab === 'byMe' ? 'font-bold text-white' : 'font-bold text-slate-900'}>{t('records.sharedByMe')}</Text>
                </Pressable>
              </View>
            ) : null}

            {section === 'clinical' ? (
              <View className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm">
                {userType === 'doctor' ? (
                  <View className="mb-4 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3">
                      <View className="h-10 w-10 items-center justify-center rounded-full bg-slate-200">
                        <Text className="font-extrabold text-slate-700">
                          {(clinicalBrowseMode === 'me' ? t('records.me') : clinicalBrowsePatientLabel || t('records.patientInitial'))
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()}
                        </Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-base font-extrabold text-slate-900" numberOfLines={1}>
                          {clinicalBrowseMode === 'me' ? t('records.me') : clinicalBrowsePatientLabel || t('records.selectPatient')}
                        </Text>
                        <Text className="mt-0.5 text-xs font-semibold text-slate-500" numberOfLines={1}>
                          {t('records.clinical')}
                        </Text>
                      </View>
                    </View>

                    {(userType === 'doctor' || userType === 'receptionist') ? (
                      <Pressable
                        className="rounded-xl bg-[#312E81] px-4 py-3"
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
                ) : null}

                <View className="flex-row flex-wrap items-center gap-2">
                  {userType === 'patient' ? (
                    <View className="rounded-xl bg-slate-100 px-4 py-3">
                      <Text className="font-bold text-slate-900">{t('records.patient')}:</Text>
                      <Text className="text-xs font-semibold text-slate-600" numberOfLines={1}>{t('records.me')}</Text>
                    </View>
                  ) : null}

                  <Pressable className="rounded-xl bg-[#312E81] px-4 py-3" onPress={openConsentModal}>
                    <Text className="font-bold text-white">{t('records.consent.title')}</Text>
                  </Pressable>

                  {userType === 'receptionist' ? (
                    <Pressable
                      className="rounded-xl bg-[#312E81] px-4 py-3"
                      onPress={() => {
                        const targetPatientId = clinicalBrowsePatientId;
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

                <Text className="mt-3 text-sm font-semibold text-slate-600">{t('records.chooseCategoryHint')}</Text>

                <View className="mt-3 flex-row flex-wrap gap-2">
                  {clinicalCategories.slice(0, 12).map((c) => {
                    const categoryLabel = t(`records.clinicalCategories.${c.value}` as any, { defaultValue: c.label });
                    return (
                    <Pressable
                      key={c.value}
                      className={clinicalBrowseCategory === c.value ? 'rounded-full bg-[#312E81] px-3 py-2' : 'rounded-full bg-slate-100 px-3 py-2'}
                      onPress={() => {
                        setClinicalBrowseCategory(c.value);
                        clearSelection();
                      }}
                    >
                      <Text className={clinicalBrowseCategory === c.value ? 'font-bold text-white' : 'font-bold text-slate-800'}>{categoryLabel}</Text>
                    </Pressable>
                    );
                  })}
                </View>

                <View className="mt-4 flex-row items-center justify-between">
                  <Pressable className="rounded-xl bg-slate-100 px-3 py-2" onPress={() => setSortOpen(true)}>
                    <Text className="font-bold text-slate-800">{t('records.sortBy.inline', { label: sortLabel })}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {!isClinical ? (
              <View className="mt-4 flex-row justify-end gap-2">
                <Pressable
                  className={canMutatePersonal ? 'rounded-xl bg-[#312E81] px-4 py-3' : 'rounded-xl bg-slate-300 px-4 py-3'}
                  onPress={onCreateFolder}
                  disabled={!canMutatePersonal}
                >
                  <Text className="font-bold text-white">{t('records.newFolder')}</Text>
                </Pressable>
                <Pressable
                  className={canMutatePersonal ? 'rounded-xl bg-[#312E81] px-4 py-3' : 'rounded-xl bg-slate-300 px-4 py-3'}
                  onPress={onUploadFile}
                  disabled={!canMutatePersonal}
                >
                  <Text className="font-bold text-white">{t('records.upload')}</Text>
                </Pressable>
              </View>
            ) : null}

            {renderBreadcrumbs}

            {showSelectionActions ? (
              <View className="mt-4 flex-row flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                <Text className="font-bold text-slate-900">{t('records.selectedCount', { count: selectedIds.size })}</Text>
                <Pressable className="rounded-xl bg-slate-200 px-3 py-2" onPress={clearSelection}>
                  <Text className="font-bold text-slate-900">{t('records.clearSelection')}</Text>
                </Pressable>
                {shareAllowed ? (
                  <Pressable className="rounded-xl bg-[#312E81] px-3 py-2" onPress={openShareModal}>
                    <Text className="font-bold text-white">{t('records.share')}</Text>
                  </Pressable>
                ) : null}
                {downloadAllowed ? (
                  <Pressable className="rounded-xl bg-[#312E81] px-3 py-2" onPress={downloadSelected}>
                    <Text className="font-bold text-white">{t('records.download')}</Text>
                  </Pressable>
                ) : null}
                {historyAllowed ? (
                  <Pressable className="rounded-xl bg-[#312E81] px-3 py-2" onPress={openHistory}>
                    <Text className="font-bold text-white">{t('records.history')}</Text>
                  </Pressable>
                ) : null}
                {renameAllowed ? (
                  <Pressable
                    className="rounded-xl bg-[#312E81] px-3 py-2"
                    onPress={() => {
                      const id = Array.from(selectedIds)[0];
                      const item = items.find((x) => x.folder_id === id);
                      if (item) onRenameSingle(item);
                    }}
                  >
                    <Text className="font-bold text-white">{t('records.rename')}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {clinicalNeedsPatient ? (
              <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
                <Text className="text-base font-extrabold text-slate-900">{t('records.choosePatientHint')}</Text>
                <Text className="mt-1 text-sm font-semibold text-slate-600">{t('records.choosePatientHintBody')}</Text>
                <Pressable className="mt-3 self-start rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalPatientOpen(true)}>
                  <Text className="font-bold text-white">{t('records.selectPatient')}</Text>
                </Pressable>
              </View>
            ) : null}

            {section === 'clinical' && userType === 'doctor' && clinicalAccessError ? (
              <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4">
                <Text className="text-base font-extrabold text-slate-900">
                  {clinicalAccessError.kind === 'consent' ? t('records.clinicalAccess.requiresConsentTitle') : t('records.clinicalAccess.deniedTitle')}
                </Text>
                <Text className="mt-1 text-sm font-semibold text-slate-700">
                  {clinicalAccessError.kind === 'consent'
                    ? t('records.clinicalAccess.requiresConsentBody')
                    : clinicalAccessError.message}
                </Text>
                {clinicalAccessError.kind === 'consent' ? (
                  <View className="mt-3 flex-row flex-wrap gap-2">
                    <Pressable className="rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalAccessHelpOpen(true)}>
                      <Text className="font-bold text-white">{t('records.clinicalAccess.howToRequestAccess')}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white" style={{ maxHeight: panelMaxHeight }}>
              <View className="flex-row border-b border-slate-200 bg-slate-50 px-4 py-3">
                <Text className="w-10 font-bold text-slate-500" />
                <Text className="flex-1 font-bold text-slate-500">{t('records.table.document')}</Text>
                <Text className="text-right font-bold text-slate-500" style={{ width: typeColumnWidth }}>{t('records.table.type')}</Text>
                {showDateColumn ? <Text className="text-right font-bold text-slate-500" style={{ width: dateColumnWidth }}>{t('records.table.date')}</Text> : null}
                {showSizeColumn ? <Text className="text-right font-bold text-slate-500" style={{ width: sizeColumnWidth }}>{t('records.table.size')}</Text> : null}
                {showSharedColumn ? <Text className="text-right font-bold text-slate-500" style={{ width: sharedColumnWidth }}>{t('records.table.shared')}</Text> : null}
                <Text className="text-right font-bold text-slate-500" style={{ width: actionsColumnWidth }}>{t('records.table.actions')}</Text>
              </View>

              <ScrollView>
                {groups.length === 0 ? (
                  <Text className="px-4 py-6 text-slate-500">{loading ? t('auth.signingIn') : t('records.empty')}</Text>
                ) : (
                  <View>
                    {groups.map((g) => {
                      const open = openGroups.has(g.key);
                      return (
                        <View key={g.key}>
                          {groups.length > 1 ? (
                            <Pressable className="flex-row items-center justify-between border-b border-slate-200 px-4 py-3" onPress={() => toggleGroup(g.key)}>
                              <Text className="font-extrabold text-slate-900">{g.label}</Text>
                              <Text className="font-bold text-slate-500">{open ? '−' : '+'} {g.items.length}</Text>
                            </Pressable>
                          ) : null}

                          {open ? (
                            <View>
                              {(() => {
                                const studyMap = new Map<string, RecordItem[]>();
                                for (const it of g.items) {
                                  if (it.study_id) {
                                    const arr = studyMap.get(it.study_id) || [];
                                    arr.push(it);
                                    studyMap.set(it.study_id, arr);
                                  }
                                }
                                const seenStudies = new Set<string>();
                                const rows: React.ReactNode[] = [];

                                for (const item of g.items) {
                                  if (!item.study_id) {
                                    // Render normal non-study item
                                    rows.push(renderItemRow(item));
                                    continue;
                                  }
                                  const studyItems = studyMap.get(item.study_id)!;
                                  if (studyItems.length === 1) {
                                    rows.push(renderItemRow(item));
                                    continue;
                                  }
                                  if (seenStudies.has(item.study_id)) continue;
                                  seenStudies.add(item.study_id);

                                  const studyExpanded = expandedStudies.has(item.study_id);
                                  const allSelected = studyItems.every((x) => selectedIds.has(x.folder_id));
                                  const someSelected = studyItems.some((x) => selectedIds.has(x.folder_id)) && !allSelected;
                                  const firstItem = studyItems[0];
                                  const dateRaw = (firstItem.study_date || firstItem.updated_at || firstItem.created_at || '') as string;
                                  let dateLabel = '';
                                  if (dateRaw) {
                                    const d = new Date(dateRaw);
                                    if (!Number.isNaN(d.getTime())) {
                                      dateLabel = d.toLocaleDateString(i18n.language, { month: 'short', day: '2-digit', year: 'numeric' });
                                    }
                                  }
                                  const bodyPart = firstItem.body_part || '';
                                  const bodyPartTranslated = bodyPart ? t(`records.bodyParts.${bodyPart.toLowerCase()}` as any, { defaultValue: bodyPart }) : '';
                                  const categoryLabel = firstItem.category ? t(`records.clinicalCategories.${firstItem.category}` as any, { defaultValue: firstItem.category }) : '';
                                  const fallbackStudyName = [categoryLabel, bodyPartTranslated].filter(Boolean).join(' · ') || t('records.imagingStudy', { defaultValue: 'Imaging Study' });
                                  const studyName = firstItem.folder_name || fallbackStudyName;
                                  const totalSize = studyItems.reduce((sum, x) => sum + (x.size || 0), 0);

                                  rows.push(
                                    <View key={`study-${item.study_id}`} className="border-b border-slate-200">
                                      <View className={allSelected ? 'flex-row bg-slate-50 px-4 py-3' : 'flex-row px-4 py-3'}>
                                        {selectionEnabled ? (
                                          <Pressable className="w-10 items-center justify-center" onPress={() => {
                                            if (allSelected) {
                                              studyItems.forEach((x) => selectedIds.delete(x.folder_id));
                                            } else {
                                              studyItems.forEach((x) => selectedIds.add(x.folder_id));
                                            }
                                            setSelectedIds(new Set(selectedIds));
                                          }}>
                                            <FontAwesome name={allSelected ? 'check-square-o' : someSelected ? 'minus-square-o' : 'square-o'} size={18} color={allSelected || someSelected ? '#0f172a' : '#94a3b8'} />
                                          </Pressable>
                                        ) : (
                                          <View className="w-10" />
                                        )}

                                        <Pressable className="flex-1" onPress={() => onOpenItem(firstItem)}>
                                          <View className="flex-row items-center gap-2">
                                            <FontAwesome name="folder-open" size={16} color="#0f172a" />
                                            <Text className="font-extrabold text-slate-900" numberOfLines={1}>
                                              {studyName}
                                            </Text>
                                            <View className="rounded-full bg-indigo-50 px-2 py-1">
                                              <Text className="text-xs font-extrabold text-indigo-700">{studyItems.length} slices</Text>
                                            </View>
                                            {studyItems.some((x) => x.is_study_report) ? (
                                              <View className="rounded-full bg-emerald-50 px-2 py-1">
                                                <Text className="text-xs font-extrabold text-emerald-700">{t('records.hasReport', { defaultValue: 'Report' })}</Text>
                                              </View>
                                            ) : null}
                                          </View>
                                          {showDocumentMetaLine ? (
                                            <View className="mt-1 flex-row items-center gap-2">
                                              <View className="rounded-full bg-blue-50 px-2 py-1">
                                                <Text className="text-xs font-extrabold text-blue-700">{t('records.badges.clinical')}</Text>
                                              </View>
                                              <Text className="text-xs font-semibold text-slate-500" numberOfLines={1}>{dateLabel}</Text>
                                            </View>
                                          ) : null}
                                        </Pressable>

                                        <Text className="text-right font-semibold text-slate-700" style={{ width: typeColumnWidth }}>{t('records.itemType.study')}</Text>
                                        {showDateColumn ? <Text className="text-right font-semibold text-slate-700" style={{ width: dateColumnWidth }} numberOfLines={1}>{dateLabel}</Text> : null}
                                        {showSizeColumn ? <Text className="text-right font-semibold text-slate-700" style={{ width: sizeColumnWidth }}>{recordsService.formatFileSize(totalSize)}</Text> : null}
                                        {showSharedColumn ? (
                                          <Text className="text-right font-semibold text-slate-600" style={{ width: sharedColumnWidth }} numberOfLines={1}>
                                            {isSharedWithMe ? (firstItem.shared_by_name || '') : isSharedByMe ? (firstItem.shared_with_name || '') : ''}
                                          </Text>
                                        ) : null}

                                        <View className={isCompactTable ? 'flex-row justify-end gap-2' : 'flex-row justify-end gap-3'} style={{ width: actionsColumnWidth }}>
                                          <Pressable className={isCompactTable ? 'h-8 w-8 items-center justify-center rounded-xl bg-slate-100' : 'h-9 w-9 items-center justify-center rounded-xl bg-slate-100'} onPress={() => onOpenItem(firstItem)}>
                                            <FontAwesome name="external-link" size={14} color="#0f172a" />
                                          </Pressable>
                                          <Pressable className={isCompactTable ? 'h-8 w-8 items-center justify-center rounded-xl bg-slate-100' : 'h-9 w-9 items-center justify-center rounded-xl bg-slate-100'} onPress={() => {
                                            setExpandedStudies((prev) => {
                                              const next = new Set(prev);
                                              if (next.has(item.study_id!)) next.delete(item.study_id!);
                                              else next.add(item.study_id!);
                                              return next;
                                            });
                                          }}>
                                            <FontAwesome name={studyExpanded ? 'chevron-up' : 'chevron-down'} size={14} color="#0f172a" />
                                          </Pressable>
                                        </View>
                                      </View>

                                      {studyExpanded ? (
                                        <View className="border-t border-slate-100 bg-slate-50">
                                          {studyItems.map((slice) => renderItemRow(slice, true))}
                                        </View>
                                      ) : null}
                                    </View>
                                  );
                                }
                                return rows;

                                function renderItemRow(item: RecordItem, isNested?: boolean) {
                                  const isFolder = item.file_type === 'folder';
                                  const selected = selectedIds.has(item.folder_id);
                                  const isClinicalItem =
                                    String((item as any)?.folder_type || '').toUpperCase() === 'CLINICAL' || Boolean((item as any)?.category);
                                  const badgeLabel = isClinicalItem ? t('records.badges.clinical') : t('records.badges.personal');
                                  const dateRaw = (item.study_date || item.updated_at || item.created_at || '') as string;
                                  let dateLabel = '';
                                  if (dateRaw) {
                                    const d = new Date(dateRaw);
                                    if (!Number.isNaN(d.getTime())) {
                                      dateLabel = d.toLocaleDateString(i18n.language, { month: 'short', day: '2-digit', year: 'numeric' });
                                    }
                                  }
                                  const subtitle = isSharedWithMe
                                    ? `${t('records.sharedBy')} ${item.shared_by_name || ''}`
                                    : isSharedByMe
                                      ? `${t('records.sharedWith')} ${item.shared_with_name || ''}`
                                      : item.shared_by_id
                                        ? `${t('records.sharedBy')} ${item.shared_by_name || ''}`
                                        : '';

                                  return (
                                    <View key={item.folder_id} className={selected ? 'flex-row border-b border-slate-100 bg-slate-50 px-4 py-3' : `flex-row border-b border-slate-100 px-4 py-3 ${isNested ? 'pl-10' : ''}`}>
                                      <Pressable className="w-10 items-center justify-center" onPress={() => toggleSelect(item.folder_id)}>
                                        <FontAwesome name={selected ? 'check-square-o' : 'square-o'} size={18} color={selected ? '#0f172a' : '#94a3b8'} />
                                      </Pressable>

                                      <Pressable className="flex-1" onPress={() => onOpenItem(item)}>
                                        <View className="flex-row items-center gap-2">
                                          <FontAwesome name={isFolder ? 'folder' : 'file'} size={16} color={isFolder ? '#0f172a' : '#334155'} />
                                          <Text className="font-extrabold text-slate-900" numberOfLines={1}>
                                            {item.name}
                                          </Text>
                                        </View>
                                        {showDocumentMetaLine ? (
                                          <View className="mt-1 flex-row items-center gap-2">
                                            <View className={isClinicalItem ? 'rounded-full bg-blue-50 px-2 py-1' : 'rounded-full bg-slate-100 px-2 py-1'}>
                                              <Text className={isClinicalItem ? 'text-xs font-extrabold text-blue-700' : 'text-xs font-extrabold text-slate-700'}>{badgeLabel}</Text>
                                            </View>
                                            {subtitle ? <Text className="text-xs font-semibold text-slate-500" numberOfLines={1}>{subtitle}</Text> : null}
                                          </View>
                                        ) : null}
                                      </Pressable>

                                      <Text className="text-right font-semibold text-slate-700" style={{ width: typeColumnWidth }}>{isFolder ? t('records.itemType.folder') : t('records.itemType.file')}</Text>
                                      {showDateColumn ? <Text className="text-right font-semibold text-slate-700" style={{ width: dateColumnWidth }} numberOfLines={1}>{dateLabel}</Text> : null}
                                      {showSizeColumn ? <Text className="text-right font-semibold text-slate-700" style={{ width: sizeColumnWidth }}>{isFolder ? '' : recordsService.formatFileSize(item.size)}</Text> : null}
                                      {showSharedColumn ? (
                                        <Text className="text-right font-semibold text-slate-600" style={{ width: sharedColumnWidth }} numberOfLines={1}>
                                          {isSharedWithMe ? (item.shared_by_name || '') : isSharedByMe ? (item.shared_with_name || '') : ''}
                                        </Text>
                                      ) : null}

                                      <View className={isCompactTable ? 'flex-row justify-end gap-2' : 'flex-row justify-end gap-3'} style={{ width: actionsColumnWidth }}>
                                        <Pressable className={isCompactTable ? 'h-8 w-8 items-center justify-center rounded-xl bg-slate-100' : 'h-9 w-9 items-center justify-center rounded-xl bg-slate-100'} onPress={() => onOpenItem(item)}>
                                          <FontAwesome name="external-link" size={14} color="#0f172a" />
                                        </Pressable>
                                        {canEditDeleteItems ? (
                                          <Pressable className={isCompactTable ? 'h-8 w-8 items-center justify-center rounded-xl bg-slate-100' : 'h-9 w-9 items-center justify-center rounded-xl bg-slate-100'} onPress={() => onRenameSingle(item)}>
                                            <FontAwesome name="pencil" size={14} color="#0f172a" />
                                          </Pressable>
                                        ) : null}
                                        {canEditDeleteItems ? (
                                          <Pressable className={isCompactTable ? 'h-8 w-8 items-center justify-center rounded-xl bg-red-50' : 'h-9 w-9 items-center justify-center rounded-xl bg-red-50'} onPress={() => onDeleteSingle(item)}>
                                            <FontAwesome name="trash" size={14} color="#dc2626" />
                                          </Pressable>
                                        ) : null}
                                      </View>
                                    </View>
                                  );
                                }
                              })()}
                            </View>
                          ) : null}
                      </View>
                    );
                  })}
                  </View>
                )}
              </ScrollView>
            </View>
          </View>
        </View>
      </View>

      <Modal visible={sortOpen} transparent animationType="fade" onRequestClose={() => setSortOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.sortBy.title')}</Text>

            <View className="mt-4">
              {(
                [
                  { value: 'newest' as const, label: t('records.sortBy.newest') },
                  { value: 'oldest' as const, label: t('records.sortBy.oldest') },
                  { value: 'nameAsc' as const, label: t('records.sortBy.nameAsc') },
                  { value: 'nameDesc' as const, label: t('records.sortBy.nameDesc') },
                ]
              ).map((opt) => (
                <Pressable
                  key={opt.value}
                  className={sortBy === opt.value ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                  onPress={() => {
                    setSortBy(opt.value);
                    setSortOpen(false);
                  }}
                >
                  <Text className={sortBy === opt.value ? 'font-bold text-white' : 'font-bold text-slate-900'}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>

            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-200 px-4 py-3" onPress={() => setSortOpen(false)}>
                <Text className="text-center font-bold text-slate-900">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={shareOpen} transparent animationType="fade" onRequestClose={() => setShareOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.selectRecipient')}</Text>
            <TextInput
              className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
              placeholder={t('records.selectRecipient')}
              value={shareSearch}
              onChangeText={setShareSearch}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <ScrollView className="mt-4 max-h-80 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {shareRecipients
                  .filter((r) => r.label.toLowerCase().includes(shareSearch.trim().toLowerCase()))
                  .slice(0, 40)
                  .map((r) => (
                    <Pressable
                      key={r.id}
                      className={shareRecipientId === r.id ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                      onPress={() => setShareRecipientId(r.id)}
                    >
                      <Text className={shareRecipientId === r.id ? 'font-bold text-white' : 'font-bold text-slate-900'}>{r.label}</Text>
                    </Pressable>
                  ))}
              </View>
            </ScrollView>

            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-200 px-4 py-3" onPress={() => setShareOpen(false)}>
                <Text className="text-center font-bold text-slate-900">{t('chatbot.cancel')}</Text>
              </Pressable>
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={onConfirmShare}>
                <Text className="text-center font-bold text-white">{t('records.share')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={historyOpen} transparent animationType="fade" onRequestClose={() => setHistoryOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.history')}</Text>
            {historyTarget ? <Text className="mt-2 text-slate-600">{historyTarget.name}</Text> : null}

            <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {historyEntries.length === 0 ? (
                  <Text className="text-slate-500">{t('records.empty')}</Text>
                ) : (
                  historyEntries.map((e) => (
                    <View key={e.id} className="mb-3 rounded-xl bg-slate-100 px-4 py-3">
                      <Text className="font-bold text-slate-900">{e.action_type}</Text>
                      <Text className="mt-1 text-xs text-slate-600">
                        {(e.performed_by_name || e.performed_by_type) + (e.created_at ? ` · ${e.created_at}` : '')}
                      </Text>
                      {(e.old_value || e.new_value) ? (
                        <Text className="mt-1 text-xs text-slate-600">{(e.old_value || '') + (e.new_value ? ` → ${e.new_value}` : '')}</Text>
                      ) : null}
                    </View>
                  ))
                )}
              </View>
            </ScrollView>

            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={() => setHistoryOpen(false)}>
                <Text className="text-center font-bold text-white">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalCategoryOpen} transparent animationType="fade" onRequestClose={() => setClinicalCategoryOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.selectCategory')}</Text>
            <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {clinicalCategories.map((c) => {
                  const categoryLabel = t(`records.clinicalCategories.${c.value}` as any, { defaultValue: c.label });
                  return (
                  <Pressable
                    key={c.value}
                    className={clinicalBrowseCategory === c.value ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                    onPress={() => {
                      setClinicalBrowseCategory(c.value);
                      setClinicalCategoryOpen(false);
                    }}
                  >
                    <Text className={clinicalBrowseCategory === c.value ? 'font-bold text-white' : 'font-bold text-slate-900'}>{categoryLabel}</Text>
                  </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalCategoryOpen(false)}>
                <Text className="text-center font-bold text-white">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalPatientOpen} transparent animationType="fade" onRequestClose={() => setClinicalPatientOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.selectPatient')}</Text>
            <TextInput
              className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
              placeholder={t('records.selectPatient')}
              value={clinicalPatientSearch}
              onChangeText={setClinicalPatientSearch}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />
            <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {clinicalEligiblePatients
                  .filter((p) => getEligibleUserDisplayName(p).toLowerCase().includes(clinicalPatientSearch.trim().toLowerCase()))
                  .slice(0, 80)
                  .map((p) => (
                    <Pressable
                      key={p.id}
                      className={clinicalBrowsePatientId === p.id ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                      onPress={() => {
                        setClinicalBrowsePatientId(p.id);
                        setClinicalPatientOpen(false);
                      }}
                    >
                      <Text className={clinicalBrowsePatientId === p.id ? 'font-bold text-white' : 'font-bold text-slate-900'}>{getEligibleUserDisplayName(p)}</Text>
                    </Pressable>
                  ))}
              </View>
            </ScrollView>
            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalPatientOpen(false)}>
                <Text className="text-center font-bold text-white">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalUploadOpen} transparent animationType="fade" onRequestClose={() => setClinicalUploadOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white" style={{ maxHeight: uploadModalMaxHeight }}>
            <ScrollView className="p-5" contentContainerStyle={{ paddingBottom: 24 }}>
              <View className="flex-row items-center justify-between">
                <Text className="text-lg font-extrabold text-slate-900">{t('records.uploadClinical')}</Text>
                <Pressable className="rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalUploadOpen(false)}>
                  <Text className="font-bold text-white">{t('chatbot.cancel')}</Text>
                </Pressable>
              </View>

              <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('records.selectPatient')}</Text>
              <ScrollView className="mt-2 max-h-56 rounded-2xl border border-slate-200 bg-white">
                <View className="p-2">
                  {clinicalEligiblePatients.length === 0 ? (
                    <Text className="px-2 py-3 text-sm font-semibold text-slate-500">{loading ? t('auth.signingIn') : t('records.empty')}</Text>
                  ) : (
                    clinicalEligiblePatients.map((p) => (
                      <Pressable
                        key={p.id}
                        className={clinicalUploadPatientId === p.id ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                        onPress={() => setClinicalUploadPatientId(p.id)}
                      >
                        <Text className={clinicalUploadPatientId === p.id ? 'font-bold text-white' : 'font-bold text-slate-900'}>{getEligibleUserDisplayName(p)}</Text>
                      </Pressable>
                    ))
                  )}
                </View>
              </ScrollView>

              <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('records.selectCategory')}</Text>
              <ScrollView className="mt-2 max-h-56 rounded-2xl border border-slate-200 bg-white">
                <View className="p-2">
                  {clinicalCategories.length === 0 ? (
                    <Text className="px-2 py-3 text-sm font-semibold text-slate-500">{loading ? t('auth.signingIn') : t('records.empty')}</Text>
                  ) : (
                    clinicalCategories.map((c) => {
                      const categoryLabel = t(`records.clinicalCategories.${c.value}` as any, { defaultValue: c.label });
                      return (
                      <Pressable
                        key={c.value}
                        className={clinicalUploadCategory === c.value ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                        onPress={() => setClinicalUploadCategory(c.value)}
                      >
                        <Text className={clinicalUploadCategory === c.value ? 'font-bold text-white' : 'font-bold text-slate-900'}>{categoryLabel}</Text>
                      </Pressable>
                      );
                    })
                  )}
                </View>
              </ScrollView>

              <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('records.studyDate')}</Text>
              <TextInput
                className="mt-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
                placeholder={t('records.studyDatePlaceholder')}
                value={clinicalStudyDate}
                onChangeText={setClinicalStudyDate}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />

              {clinicalUploadRequiresBodyPart ? (
                <View>
                  <Text className="mt-4 text-xs font-extrabold text-slate-500">{t('records.bodyPart.title')}</Text>
                  <Pressable className="mt-2 rounded-xl bg-slate-100 px-4 py-3" onPress={() => setClinicalBodyPartOpen(true)}>
                    <Text className="font-bold text-slate-900">{clinicalBodyPartLabel || t('records.bodyPart.select')}</Text>
                  </Pressable>
                </View>
              ) : null}

              <TextInput
                className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
                placeholder={t('records.folderName')}
                value={clinicalFolderName}
                onChangeText={setClinicalFolderName}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />

              <View className="mt-2 rounded-xl bg-slate-50 px-4 py-3">
                <Text className="text-xs font-semibold text-slate-600">{t('records.folderPreview')}</Text>
                <Text className="mt-1 font-extrabold text-slate-900" numberOfLines={1}>
                  {(clinicalFolderName || '').trim() || computedClinicalFolderName}
                </Text>
              </View>

              <View className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-4">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-extrabold text-slate-500">
                    {clinicalUploadRequiresBodyPart
                      ? t('records.scanImages', { defaultValue: 'Scan / DICOM Images' })
                      : t('records.selectedDocuments')}
                  </Text>
                  <Pressable
                    className="rounded-xl bg-slate-900 px-4 py-3"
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
                  <Text className="mt-2 text-sm font-semibold text-slate-500">{t('records.noFilesSelected')}</Text>
                ) : (
                  <View className="mt-2">
                    {clinicalUploadFiles.slice(0, 6).map((f: any, idx: number) => (
                      <Text key={String((f as any)?.uri || (f as any)?.name || idx)} className="text-sm font-semibold text-slate-700" numberOfLines={1}>
                        {String((f as any)?.name || (f as any)?.uri || t('records.defaultNames.file'))}
                      </Text>
                    ))}
                    {clinicalUploadFiles.length > 6 ? (
                      <Text className="mt-1 text-xs font-semibold text-slate-500">{t('records.moreCount', { count: clinicalUploadFiles.length - 6 })}</Text>
                    ) : null}

                    <Pressable className="mt-3 self-start rounded-xl bg-slate-200 px-3 py-2" onPress={() => setClinicalUploadFiles([])}>
                      <Text className="font-bold text-slate-900">{t('records.clearFiles')}</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {clinicalUploadRequiresBodyPart ? (
                <View className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-4">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-extrabold text-slate-500">
                      {t('records.optionalReport', { defaultValue: 'Optional Clinical Report' })}
                    </Text>
                    <Pressable
                      className="rounded-xl bg-slate-900 px-4 py-3"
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
                      <Text className="text-sm font-semibold text-slate-700" numberOfLines={1}>
                        {String(clinicalUploadReportFile.name || clinicalUploadReportFile.uri)}
                      </Text>
                      <Pressable className="mt-3 self-start rounded-xl bg-slate-200 px-3 py-2" onPress={() => setClinicalUploadReportFile(null)}>
                        <Text className="font-bold text-slate-900">{t('records.clearFiles')}</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text className="mt-2 text-sm font-semibold text-slate-500">{t('records.noFilesSelected')}</Text>
                  )}
                </View>
              ) : null}

              <Pressable
                className={!clinicalUploadPatientId || !clinicalUploadCategory || clinicalUploadFiles.length === 0 || (clinicalUploadRequiresBodyPart && !clinicalBodyPart) || clinicalUploadSending ? 'mt-4 rounded-xl bg-slate-300 px-4 py-3' : 'mt-4 rounded-xl bg-slate-900 px-4 py-3'}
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
        </View>
      </Modal>

      <Modal visible={clinicalBodyPartOpen} transparent animationType="fade" onRequestClose={() => setClinicalBodyPartOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.bodyPart.title')}</Text>
            <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
              <View className="p-3">
                {CLINICAL_BODY_PARTS.map((bp) => (
                  <Pressable
                    key={bp.value}
                    className={clinicalBodyPart === bp.value ? 'mb-2 rounded-xl bg-slate-900 px-4 py-3' : 'mb-2 rounded-xl bg-slate-100 px-4 py-3'}
                    onPress={() => {
                      setClinicalBodyPart(bp.value);
                      setClinicalBodyPartOpen(false);
                    }}
                  >
                    <Text className={clinicalBodyPart === bp.value ? 'font-bold text-white' : 'font-bold text-slate-900'}>{t(bp.labelKey)}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalBodyPartOpen(false)}>
                <Text className="text-center font-bold text-white">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={clinicalAccessHelpOpen} transparent animationType="fade" onRequestClose={() => setClinicalAccessHelpOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('records.consent.help.title')}</Text>

            <Text className="mt-3 text-sm font-semibold text-slate-700">
              {t('records.consent.help.intro')}
            </Text>
            <View className="mt-2 rounded-xl bg-slate-100 px-4 py-3">
              <Text className="text-sm font-semibold text-slate-800">{t('records.consent.help.path')}</Text>
            </View>

            <Text className="mt-3 text-sm font-semibold text-slate-700">
              {t('records.consent.help.outro')}
            </Text>

            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={() => setClinicalAccessHelpOpen(false)}>
                <Text className="text-center font-bold text-white">{t('records.ok')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={consentOpen} transparent animationType="fade" onRequestClose={() => setConsentOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-2xl rounded-2xl bg-white p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-extrabold text-slate-900">{t('records.consent.title')}</Text>
              <Pressable className="rounded-xl bg-slate-200 px-4 py-3" onPress={() => setConsentOpen(false)}>
                <Text className="font-bold text-slate-900">{t('chatbot.cancel')}</Text>
              </Pressable>
            </View>

            {userType === 'patient' ? (
              <>
                <TextInput
                  className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
                  placeholder={t('records.consent.searchPlaceholder')}
                  value={consentSearch}
                  onChangeText={setConsentSearch}
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                />

                <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
                  <View className="p-3">
                    {/* Pending Requests */}
                    {(() => {
                      const pending = (consentMy || []).filter((c) => c.status === 'pending');
                      if (pending.length === 0) return null;
                      return (
                        <View className="mb-4">
                          <Text className="mb-2 text-sm font-extrabold text-slate-900">{t('records.consent.pendingRequests', { defaultValue: 'Pending Requests' })}</Text>
                          {pending.map((item) => {
                            const saving = consentSavingDoctorId === item.doctorId;
                            return (
                              <View key={item.doctorId} className="mb-2 flex-row items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                                <View className="flex-1 pr-4">
                                  <Text className="font-extrabold text-slate-900" numberOfLines={1}>{item.doctor}</Text>
                                  {item.email ? <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1}>{item.email}</Text> : null}
                                </View>
                                <View className="flex-row gap-2">
                                  <Pressable className="rounded-xl bg-red-50 px-3 py-2" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.doctorId); try { await recordsService.respondToMedicalRecordConsentRequest(item.doctorId, 'deny'); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                    <Text className="font-bold text-red-700">{t('records.consent.deny', { defaultValue: 'Deny' })}</Text>
                                  </Pressable>
                                  <Pressable className="rounded-xl bg-slate-900 px-3 py-2" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.doctorId); try { await recordsService.respondToMedicalRecordConsentRequest(item.doctorId, 'approve'); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                    <Text className="font-bold text-white">{t('records.consent.approve', { defaultValue: 'Approve' })}</Text>
                                  </Pressable>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      );
                    })()}

                    {/* Active Access */}
                    {(() => {
                      const active = (consentMy || []).filter((c) => c.status === 'granted');
                      if (active.length === 0) return null;
                      return (
                        <View className="mb-4">
                          <Text className="mb-2 text-sm font-extrabold text-slate-900">{t('records.consent.activeAccess', { defaultValue: 'Active Access' })}</Text>
                          {active.map((item) => {
                            const saving = consentSavingDoctorId === item.doctorId;
                            return (
                              <View key={item.doctorId} className="mb-2 flex-row items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                                <View className="flex-1 pr-4">
                                  <Text className="font-extrabold text-slate-900" numberOfLines={1}>{item.doctor}</Text>
                                  {item.email ? <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1}>{item.email}</Text> : null}
                                </View>
                                <Pressable className="rounded-xl bg-red-50 px-4 py-3" disabled={saving} onPress={async () => { setConsentSavingDoctorId(item.doctorId); try { await recordsService.revokeMedicalRecordConsent(item.doctorId); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                  <Text className="font-bold text-red-700">{saving ? t('records.consent.saving') : t('records.consent.revoke')}</Text>
                                </Pressable>
                              </View>
                            );
                          })}
                        </View>
                      );
                    })()}

                    {/* Grant to New Doctor */}
                    <View className="mb-4">
                      <Text className="mb-2 text-sm font-extrabold text-slate-900">{t('records.consent.grantAccess', { defaultValue: 'Grant Access' })}</Text>
                      {(() => {
                        const q = consentSearch.trim().toLowerCase();
                        const rows = (consentDoctors || []).filter((d) => !q || d.name.toLowerCase().includes(q) || (d.email || '').toLowerCase().includes(q));
                        if (rows.length === 0) {
                          return <Text className="px-2 py-3 text-sm font-semibold text-slate-500">{consentLoading ? t('auth.signingIn') : t('records.empty')}</Text>;
                        }
                        return rows.map((d) => {
                          const already = (consentMy || []).find((c) => c.doctorId === d.id);
                          const has = already?.status === 'granted' || already?.status === 'pending';
                          if (has) return null;
                          const saving = consentSavingDoctorId === d.id;
                          return (
                            <View key={d.id} className="mb-2 flex-row items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                              <View className="flex-1 pr-4">
                                <Text className="font-extrabold text-slate-900" numberOfLines={1}>{d.name}</Text>
                                {d.email ? <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1}>{d.email}</Text> : null}
                              </View>
                              <Pressable className="rounded-xl bg-slate-900 px-4 py-3" disabled={saving} onPress={async () => { setConsentSavingDoctorId(d.id); try { await recordsService.grantMedicalRecordConsent(d.id); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingDoctorId(''); } }}>
                                <Text className="font-bold text-white">{saving ? t('records.consent.saving') : t('records.consent.grant')}</Text>
                              </Pressable>
                            </View>
                          );
                        });
                      })()}
                    </View>
                  </View>
                </ScrollView>
              </>
            ) : (
              /* Doctor / Receptionist view */
              <>
                <TextInput
                  className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base"
                  placeholder={t('records.consent.searchPlaceholder')}
                  value={consentSearch}
                  onChangeText={setConsentSearch}
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                />

                <ScrollView className="mt-4 max-h-96 rounded-2xl border border-slate-200 bg-white">
                  <View className="p-3">
                    <Text className="mb-2 text-sm font-extrabold text-slate-900">{t('records.consent.accessStatus', { defaultValue: 'Access Status' })}</Text>
                    {(() => {
                      const allPatients = consentEligiblePatients.filter((p) => {
                        const q = consentSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (p.name || '').toLowerCase().includes(q);
                      });
                      if (allPatients.length === 0) {
                        return <Text className="px-2 py-3 text-sm font-semibold text-slate-500">{consentLoading ? t('auth.signingIn') : t('records.empty')}</Text>;
                      }
                      return allPatients.map((patient) => {
                        const req = (consentRequests || []).find((r) => r.patientId === patient.id);
                        const status = req?.status || 'none';
                        const saving = consentSavingPatientId === patient.id;
                        const canRequest = status === 'none' || status === 'revoked' || status === 'denied';
                        return (
                          <View key={patient.id} className="mb-2 flex-row items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                            <View className="flex-1 pr-4">
                              <Text className="font-extrabold text-slate-900" numberOfLines={1}>{getEligibleUserDisplayName(patient)}</Text>
                              {patient.email ? <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1}>{patient.email}</Text> : null}
                              <Text className="mt-0.5 text-xs font-semibold" style={{ color: status === 'granted' ? '#10B981' : status === 'pending' ? '#F59E0B' : status === 'denied' ? '#EF4444' : '#6B7280' }}>
                                {t(`records.consent.status.${status}`, { defaultValue: status })}
                              </Text>
                            </View>
                            {canRequest ? (
                              <Pressable className="rounded-xl bg-slate-900 px-4 py-3" disabled={saving} onPress={async () => { setConsentSavingPatientId(patient.id); try { await recordsService.requestMedicalRecordConsent(patient.id); await refreshConsentData(); } catch (e) { Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric'))); } finally { setConsentSavingPatientId(''); } }}>
                                <Text className="font-bold text-white">{saving ? t('records.consent.saving') : t('records.consent.requestAccess', { defaultValue: 'Request' })}</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        );
                      });
                    })()}
                  </View>
                </ScrollView>
              </>
            )}

            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-slate-900 px-4 py-3" onPress={refreshConsentData}>
                <Text className="text-center font-bold text-white">{t('records.consent.refresh')}</Text>
              </Pressable>
            </View>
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
            <div
              className="flex items-center justify-center"
              style={{
                width: 250,
                height: 250,
                position: 'relative',
                cursor: dicomZoom > 100 && !dicomPreloading ? 'grab' : 'default',
              }}
              onWheel={(e) => {
                e.preventDefault();
                if (dicomPreloading || dicomImageFiles.length <= 1) return;
                if (e.deltaY > 0) {
                  setDicomSlice((prev) => Math.min(dicomImageFiles.length, prev + 1));
                } else {
                  setDicomSlice((prev) => Math.max(1, prev - 1));
                }
              }}
              onMouseDown={(e) => {
                if (dicomPreloading || dicomZoom <= 100) return;
                dragState.current = {
                  dragging: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  panX: dicomPanX,
                  panY: dicomPanY,
                };
                document.body.style.cursor = 'grabbing';
              }}
            >
              {dicomImageLoading ? (
                <ActivityIndicator size="large" color="#10b981" />
              ) : dicomImageUrl ? (
                <div
                  className="items-center justify-center relative"
                  style={{
                    width: 210,
                    height: 210,
                    transform: `translate(${dicomPanX}px, ${dicomPanY}px) scale(${dicomZoom / 100})`,
                  }}
                >
                  <img
                    src={dicomImageUrl}
                    className="h-full w-full opacity-90"
                    draggable={false}
                    style={{
                      objectFit: 'cover',
                      filter: `brightness(${dicomBrightness / 100}) contrast(${dicomContrast / 100})`,
                      userSelect: 'none',
                    }}
                  />
                </div>
              ) : (
                <FontAwesome name="stethoscope" size={100} color="#065f46" style={{ opacity: 0.15 }} />
              )}
            </div>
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
                    onPress={() => setDicomSlice((prev) => Math.max(1, prev - 1))}
                  >
                    <FontAwesome name="minus" size={12} color="#fff" />
                  </Pressable>
                  <div
                    className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden relative flex items-center cursor-pointer"
                    onClick={(e) => {
                      const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                      const x = e.clientX - rect.left;
                      const pct = Math.max(0, Math.min(1, x / rect.width));
                      const newSlice = Math.max(1, Math.min(dicomImageFiles.length, Math.round(pct * dicomImageFiles.length)));
                      setDicomSlice(newSlice);
                    }}
                  >
                    <div
                      className="h-2 bg-emerald-500 rounded-full"
                      style={{ width: `${(dicomSlice / dicomImageFiles.length) * 100}%` }}
                    />
                  </div>
                  <Pressable 
                    className="h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 active:bg-zinc-700" 
                    onPress={() => setDicomSlice((prev) => Math.min(dicomImageFiles.length, prev + 1))}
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
                    const res = await recordsService.downloadFileBinary(dicomReportFile.folder_id);
                    const mime = res.filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream';
                    const blob = new Blob([res.bytes], { type: mime });
                    const url = window.URL.createObjectURL(blob);
                    window.open(url, '_blank');
                    window.setTimeout(() => window.URL.revokeObjectURL(url), 30_000);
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
    </ScrollView>
  );
}

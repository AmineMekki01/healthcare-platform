import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, I18nManager, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useTranslation } from 'react-i18next';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { useAuth } from '@/shared/auth';
import { recordsService, type ClinicalCategory, type EligibleUser, type MedicalRecordConsent, type RecordHistoryEntry, type RecordItem } from '@/features/records';

const CLINICAL_BODY_PARTS: Array<{ value: string; labelKey: string }> = [
  { value: 'HEAD', labelKey: 'records.bodyParts.head' },
  { value: 'NECK', labelKey: 'records.bodyParts.neck' },
  { value: 'CHEST', labelKey: 'records.bodyParts.chest' },
  { value: 'ABDOMEN', labelKey: 'records.bodyParts.abdomen' },
  { value: 'PELVIS', labelKey: 'records.bodyParts.pelvis' },
  { value: 'SPINE', labelKey: 'records.bodyParts.spine' },
  { value: 'ARM', labelKey: 'recorfds.bodyParts.arm' },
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
  const [clinicalUploadSending, setClinicalUploadSending] = useState(false);

  const [clinicalFolderName, setClinicalFolderName] = useState<string>('');
  const [clinicalStudyDate, setClinicalStudyDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [clinicalBodyPart, setClinicalBodyPart] = useState<string>('');
  const [clinicalBodyPartOpen, setClinicalBodyPartOpen] = useState(false);

  const [consentOpen, setConsentOpen] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [consentDoctors, setConsentDoctors] = useState<EligibleUser[]>([]);
  const [consentMy, setConsentMy] = useState<MedicalRecordConsent[]>([]);
  const [consentSearch, setConsentSearch] = useState('');
  const [consentSavingDoctorId, setConsentSavingDoctorId] = useState<string>('');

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
    const catRaw = (clinicalUploadCategory || 'clinical');
    const cat = catRaw.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const bp = clinicalUploadRequiresBodyPart && clinicalBodyPart ? `_${clinicalBodyPart}` : '';
    return `clinical_${d}_${cat}${bp}`;
  }, [clinicalBodyPart, clinicalStudyDate, clinicalUploadCategory, clinicalUploadRequiresBodyPart]);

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
      const res = await recordsService.getDownloadUrl(fileId);
      const dir = await ensureCacheDir();
      const filename = sanitizeFilename(res.filename || `file_${fileId}`);
      const uri = `${dir}${filename}`;
      const dl = await FileSystem.downloadAsync(res.url, uri);
      await shareLocalFile((dl as any)?.uri || uri);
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
    if (userType !== 'patient') return;
    setConsentLoading(true);
    try {
      const [docs, mine] = await Promise.all([recordsService.getEligibleDoctorsForConsent(), recordsService.getMyMedicalRecordConsents()]);
      setConsentDoctors(Array.isArray(docs) ? docs : []);
      setConsentMy(Array.isArray(mine) ? mine : []);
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
    [downloadAndShareSingle, goToFolder, isClinical, isSharedByMe, t]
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
    isSharedByMe ||
    (isSharedWithMe && userType === 'doctor');

  const showSelectionActions = selectionEnabled && selectedIds.size > 0;

  const shareAllowed = section === 'personal' && selectedIds.size > 0;
  const renameAllowed = selectionEnabled && selectedIds.size === 1;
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
          <Pressable className="rounded-xl bg-red-600 px-3 py-2" onPress={onDeleteSelected}>
            <Text className="font-bold text-white">{t('chatbot.delete')}</Text>
          </Pressable>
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
          {userType === 'patient' ? (
            <Pressable className="rounded-xl bg-hc-primary px-4 py-3" onPress={openConsentModal}>
              <Text className="font-bold text-white">{t('records.consent.title')}</Text>
            </Pressable>
          ) : null}
          {(userType === 'doctor' || userType === 'receptionist') ? (
            <Pressable
              className="rounded-xl bg-hc-primary px-4 py-3"
              onPress={() => {
                const targetPatientId = userType === 'doctor' && clinicalBrowseMode === 'me' ? user?.userId || '' : clinicalBrowsePatientId;
                setClinicalUploadPatientId(targetPatientId);
                setClinicalUploadCategory(clinicalBrowseCategory);
                setClinicalUploadFiles([]);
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
          data={items.filter((it) => {
            const q = listSearch.trim().toLowerCase();
            if (!q) return true;
            const hay = `${it.name || ''} ${(it.shared_by_name || '')} ${(it.shared_with_name || '')}`.toLowerCase();
            return hay.includes(q);
          })}
          keyExtractor={(item) => item.folder_id}
          contentContainerStyle={{ padding: 12 }}
          ListEmptyComponent={<Text className="p-4 text-hc-muted">{loading ? t('records.loading') : t('records.empty')}</Text>}
          renderItem={({ item }) => {
            const isFolder = item.file_type === 'folder';
            const isSharedItem = Boolean(item.shared_by_id);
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
                <Text className="text-xs font-bold text-hc-muted">{t('records.selectedDocuments')}</Text>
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

            <Pressable
              className={!clinicalUploadPatientId || !clinicalUploadCategory || clinicalUploadFiles.length === 0 || (clinicalUploadRequiresBodyPart && !clinicalBodyPart) || clinicalUploadSending ? 'mt-4 rounded-xl bg-hc-border px-4 py-3' : 'mt-4 rounded-xl bg-hc-primary px-4 py-3'}
              disabled={!clinicalUploadPatientId || !clinicalUploadCategory || clinicalUploadFiles.length === 0 || (clinicalUploadRequiresBodyPart && !clinicalBodyPart) || clinicalUploadSending}
              onPress={async () => {
                setClinicalUploadSending(true);
                try {
                  const folderName = (clinicalFolderName || '').trim() || computedClinicalFolderName;
                  for (const a of clinicalUploadFiles) {
                    await recordsService.uploadClinicalDocument({
                      file: a,
                      patientId: clinicalUploadPatientId,
                      category: clinicalUploadCategory,
                      folderName,
                      bodyPart: clinicalUploadRequiresBodyPart ? (clinicalBodyPart || null) : null,
                      studyDate: (clinicalStudyDate || '').trim() || null,
                    });
                  }

                  setClinicalUploadOpen(false);
                  setClinicalUploadFiles([]);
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

          <TextInput
            className="mt-4 rounded-xl border border-hc-border bg-white px-4 py-3 text-base"
            placeholder={t('records.consent.searchPlaceholder')}
            value={consentSearch}
            onChangeText={setConsentSearch}
            style={{ textAlign: isRTL ? 'right' : 'left' }}
          />

          <View className="mt-4 flex-1 overflow-hidden rounded-2xl border border-hc-border bg-white">
            <FlatList
              data={consentDoctors.filter((d) => {
                const q = consentSearch.trim().toLowerCase();
                if (!q) return true;
                return d.name.toLowerCase().includes(q) || (d.email || '').toLowerCase().includes(q);
              })}
              keyExtractor={(d) => d.id}
              contentContainerStyle={{ padding: 12 }}
              ListEmptyComponent={<Text className="p-4 text-hc-muted">{consentLoading ? t('records.loading') : t('records.empty')}</Text>}
              renderItem={({ item }) => {
                const granted = new Set((consentMy || []).map((c) => c.doctorId));
                const has = granted.has(item.id);
                const saving = consentSavingDoctorId === item.id;

                return (
                  <View className="mb-2 flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3">
                    <View className="flex-1 pr-4">
                      <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>{item.name}</Text>
                      {item.email ? <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>{item.email}</Text> : null}
                    </View>

                    <Pressable
                      className={has ? 'rounded-xl bg-red-50 px-4 py-3' : 'rounded-xl bg-hc-primary px-4 py-3'}
                      disabled={saving}
                      onPress={async () => {
                        setConsentSavingDoctorId(item.id);
                        try {
                          if (has) await recordsService.revokeMedicalRecordConsent(item.id);
                          else await recordsService.grantMedicalRecordConsent(item.id);
                          await refreshConsentData();
                        } catch (e) {
                          Alert.alert(String((e as any)?.message || t('chatbot.errorGeneric')));
                        } finally {
                          setConsentSavingDoctorId('');
                        }
                      }}
                    >
                      <Text className={has ? 'font-bold text-red-700' : 'font-bold text-white'}>
                        {saving ? t('records.consent.saving') : has ? t('records.consent.revoke') : t('records.consent.grant')}
                      </Text>
                    </Pressable>
                  </View>
                );
              }}
            />
          </View>

          <View className="mt-4 flex-row gap-3">
            <Pressable className="flex-1 rounded-xl bg-hc-primary px-4 py-3" onPress={refreshConsentData}>
              <Text className="text-center font-bold text-white">{t('records.refresh')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

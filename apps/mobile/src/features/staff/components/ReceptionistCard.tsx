import FontAwesome from '@expo/vector-icons/FontAwesome';
import React from 'react';
import { I18nManager, Image, Platform, Pressable, Text, View } from 'react-native';

type ChipTone = 'neutral' | 'success' | 'warning' | 'danger';

type ActionTone = 'primary' | 'secondary' | 'danger';

export type ReceptionistCardChip = {
  label: string;
  tone?: ChipTone;
};

export type ReceptionistCardAction = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: ActionTone;
};

export type ReceptionistCardData = {
  name: string;
  avatarUrl?: string | null;
  subtitle?: string | null;
  meta?: string | null;
};

const chipClass = (tone: ChipTone) => {
  switch (tone) {
    case 'success':
      return { wrap: 'rounded-full bg-emerald-50 px-3 py-1.5', text: 'text-xs font-bold text-emerald-700' };
    case 'warning':
      return { wrap: 'rounded-full bg-amber-50 px-3 py-1.5', text: 'text-xs font-bold text-amber-900' };
    case 'danger':
      return { wrap: 'rounded-full bg-rose-50 px-3 py-1.5', text: 'text-xs font-bold text-rose-700' };
    default:
      return { wrap: 'rounded-full bg-slate-100 px-3 py-1.5', text: 'text-xs font-bold text-slate-700' };
  }
};

const actionClass = (tone: ActionTone, disabled: boolean) => {
  if (disabled) {
    return { wrap: 'rounded-xl bg-slate-300 px-4 py-3', text: 'font-extrabold text-slate-600' };
  }
  if (tone === 'danger') {
    return { wrap: 'rounded-xl bg-rose-600 px-4 py-3', text: 'font-extrabold text-white' };
  }
  if (tone === 'secondary') {
    return { wrap: 'rounded-xl bg-white border border-slate-200 px-4 py-3', text: 'font-extrabold text-slate-900' };
  }
  return { wrap: 'rounded-xl bg-indigo-600 px-4 py-3', text: 'font-extrabold text-white' };
};

const cardShadowStyle =
  Platform.OS === 'web'
    ? { boxShadow: '0px 6px 10px rgba(15, 23, 42, 0.06)' }
    : { shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 2 };

export function ReceptionistCard(props: {
  data: ReceptionistCardData;
  chips?: ReceptionistCardChip[];
  actions?: ReceptionistCardAction[];
  onPress?: () => void;
}) {
  const { data, chips, actions, onPress } = props;
  const isRTL = I18nManager.isRTL;
  const avatarUrl = String(data.avatarUrl || '').trim();
  const subtitle = String(data.subtitle || '').trim();
  const meta = String(data.meta || '').trim();

  const content = (
    <View className="flex-row items-center gap-4 px-4 py-4" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
      {avatarUrl ? (
        <Image source={{ uri: avatarUrl }} style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: '#E5E7EB' }} />
      ) : (
        <View className="h-14 w-14 items-center justify-center rounded-3xl bg-slate-200">
          <FontAwesome name="user" size={18} color="#0F172A" />
        </View>
      )}

      <View className="flex-1 min-w-0" style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
        <Text className="text-base font-extrabold text-slate-900" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
          {data.name}
        </Text>
        {subtitle ? (
          <Text className="mt-1 text-xs font-semibold text-slate-500" numberOfLines={2} style={{ textAlign: isRTL ? 'right' : 'left' }}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text className="mt-1 text-xs font-semibold text-slate-500" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
            {meta}
          </Text>
        ) : null}

        {chips && chips.length > 0 ? (
          <View className="mt-2 flex-row flex-wrap items-center gap-2" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            {chips.map((c, idx) => {
              const tone = c.tone || 'neutral';
              const cls = chipClass(tone);
              return (
                <View key={`${c.label}-${idx}`} className={cls.wrap}>
                  <Text className={cls.text} numberOfLines={1}>
                    {c.label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>

      {actions && actions.length > 0 ? (
        <View className="flex-col gap-2">
          {actions.slice(0, 2).map((a) => {
            const disabled = Boolean(a.disabled);
            const tone = a.tone || 'primary';
            const cls = actionClass(tone, disabled);
            return (
              <Pressable
                key={a.label}
                className={cls.wrap}
                onPress={(e: any) => {
                  if (typeof e?.stopPropagation === 'function') {
                    e.stopPropagation();
                  }
                  a.onPress();
                }}
                disabled={disabled}
              >
                <Text className={cls.text}>{a.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white"
        onPress={onPress}
        style={cardShadowStyle}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white"
      style={cardShadowStyle}
    >
      {content}
    </View>
  );
}

import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as DocumentPicker from 'expo-document-picker';

interface AvatarPickerProps {
  uri?: string | null;
  onPick: (file: { uri: string; name: string; type: string }) => void;
  onClear: () => void;
  label?: string;
  hint?: string;
}

export default function AvatarPicker({ uri, onPick, onClear, label, hint }: AvatarPickerProps) {
  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: 'image/*',
      multiple: false,
      copyToCacheDirectory: true,
    });
    if (res.canceled) return;
    const asset = res.assets?.[0];
    if (!asset?.uri) return;
    onPick({ uri: asset.uri, name: asset.name || 'profile.jpg', type: asset.mimeType || 'image/jpeg' });
  };

  return (
    <View className="items-center">
      {label ? <Text className="mb-3 self-start text-sm font-extrabold text-hc-text">{label}</Text> : null}
      <View className="relative">
        <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-hc-surface">
          {uri ? (
            <Image source={{ uri }} className="h-24 w-24" />
          ) : (
            <FontAwesome name="user" size={36} color="#9CA3AF" />
          )}
        </View>
        <Pressable
          onPress={pick}
          className="absolute -bottom-1 -right-1 h-8 w-8 items-center justify-center rounded-full bg-hc-primary"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <FontAwesome name="camera" size={14} color="#fff" />
        </Pressable>
      </View>

      <View className="mt-3 flex-row items-center gap-3">
        <Pressable className="rounded-xl bg-hc-primary px-4 py-2" onPress={pick}>
          <Text className="text-sm font-extrabold text-white">{uri ? 'Change' : 'Add photo'}</Text>
        </Pressable>
        {uri ? (
          <Pressable className="rounded-xl bg-hc-surface px-4 py-2" onPress={onClear}>
            <Text className="text-sm font-extrabold text-hc-text">Remove</Text>
          </Pressable>
        ) : null}
      </View>

      {hint ? <Text className="mt-2 text-center text-xs font-semibold text-hc-muted">{hint}</Text> : null}
    </View>
  );
}

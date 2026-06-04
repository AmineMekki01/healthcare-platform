import React from 'react';
import { Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';

interface ErrorBannerProps {
  message?: string | null;
}

export default function ErrorBanner({ message }: ErrorBannerProps) {
  if (!message) return null;
  return (
    <View className="flex-row items-center gap-2 rounded-2xl bg-hc-errorBg px-4 py-3">
      <FontAwesome name="exclamation-circle" size={16} color="#EF4444" />
      <Text className="flex-1 text-sm font-semibold text-hc-error">{message}</Text>
    </View>
  );
}

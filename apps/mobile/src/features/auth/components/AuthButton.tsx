import React from 'react';
import { Pressable, Text, ActivityIndicator } from 'react-native';

interface AuthButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary';
}

export default function AuthButton({ title, onPress, disabled, loading, variant = 'primary' }: AuthButtonProps) {
  const isActive = !disabled && !loading;

  const bgClass = variant === 'primary'
    ? isActive ? 'bg-hc-primary' : 'bg-hc-border'
    : isActive ? 'bg-hc-surface' : 'bg-hc-border';

  const textClass = variant === 'primary'
    ? 'text-white'
    : 'text-hc-text';

  return (
    <Pressable
      className={`mt-6 rounded-2xl px-4 py-4 ${bgClass}`}
      onPress={onPress}
      disabled={!isActive}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#fff' : '#1F2937'} />
      ) : (
        <Text className={`text-center text-base font-extrabold ${textClass}`}>{title}</Text>
      )}
    </Pressable>
  );
}

import React from 'react';
import { Platform, View, Text } from 'react-native';

const shadowStyle =
  Platform.OS === 'web'
    ? { boxShadow: '0px 8px 14px rgba(0, 0, 0, 0.06)' }
    : { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } };

interface FormSectionProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}

export default function FormSection({ title, subtitle, children, className = '' }: FormSectionProps) {
  return (
    <View className={`rounded-3xl bg-hc-surface p-5 ${className}`} style={shadowStyle}>
      {title ? <Text className="text-base font-extrabold text-hc-text">{title}</Text> : null}
      {subtitle ? <Text className="mt-1 text-xs font-semibold text-hc-muted">{subtitle}</Text> : null}
      <View className={title || subtitle ? 'mt-4' : ''}>{children}</View>
    </View>
  );
}

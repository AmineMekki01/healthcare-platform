import React, { useState } from 'react';
import { TextInput, Text, View, type TextInputProps } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';

interface AuthInputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string | null;
  icon?: string;
}

export default function AuthInput({ label, error, icon, ...rest }: AuthInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View>
      <Text className="mb-2 text-sm font-semibold text-hc-muted">{label}</Text>
      <View
        className={`flex-row items-center rounded-2xl border bg-white px-4 ${
          error ? 'border-hc-error' : focused ? 'border-hc-primarySoft' : 'border-hc-border'
        }`}
      >
        {icon ? (
          <FontAwesome
            name={icon as any}
            size={16}
            color={error ? '#EF4444' : focused ? '#4F46E5' : '#6B7280'}
            style={{ marginRight: 10 }}
          />
        ) : null}
        <TextInput
          className="flex-1 py-3 text-base text-hc-text"
          placeholderTextColor="#9CA3AF"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...rest}
        />
      </View>
      {error ? <Text className="mt-1.5 text-xs font-semibold text-hc-error">{error}</Text> : null}
    </View>
  );
}

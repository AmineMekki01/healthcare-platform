import React, { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';

interface PasswordInputProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string | null;
  placeholder?: string;
  showStrength?: boolean;
}

export default function PasswordInput({
  label,
  value,
  onChangeText,
  error,
  placeholder = '••••••••',
  showStrength = false,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);

  const strength = (() => {
    if (!showStrength || value.length === 0) return null;
    let score = 0;
    if (value.length >= 8) score++;
    if (/[A-Z]/.test(value)) score++;
    if (/[0-9]/.test(value)) score++;
    if (/[^A-Za-z0-9]/.test(value)) score++;
    return score;
  })();

  const strengthLabels = ['Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['bg-hc-error', 'bg-hc-warning', 'bg-hc-success', 'bg-hc-success'];

  return (
    <View>
      <Text className="mb-2 text-sm font-semibold text-hc-muted">{label}</Text>
      <View
        className={`flex-row items-center rounded-2xl border bg-white px-4 ${
          error ? 'border-hc-error' : focused ? 'border-hc-primarySoft' : 'border-hc-border'
        }`}
      >
        <FontAwesome
          name="lock"
          size={16}
          color={error ? '#EF4444' : focused ? '#4F46E5' : '#6B7280'}
          style={{ marginRight: 10 }}
        />
        <TextInput
          className="flex-1 py-3 text-base text-hc-text"
          placeholderTextColor="#9CA3AF"
          secureTextEntry={!visible}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...rest}
        />
        <Pressable onPress={() => setVisible((v) => !v)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <FontAwesome name={visible ? 'eye-slash' : 'eye'} size={16} color="#6B7280" />
        </Pressable>
      </View>

      {error ? <Text className="mt-1.5 text-xs font-semibold text-hc-error">{error}</Text> : null}

      {showStrength && strength !== null && value.length > 0 ? (
        <View className="mt-2">
          <View className="h-1.5 w-full overflow-hidden rounded-full bg-hc-border">
            <View
              className={`h-full rounded-full ${strengthColors[strength - 1] || 'bg-hc-border'}`}
              style={{ width: `${(strength / 4) * 100}%` }}
            />
          </View>
          <Text className="mt-1 text-xs font-semibold text-hc-muted">
            {strengthLabels[strength - 1] || ''}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

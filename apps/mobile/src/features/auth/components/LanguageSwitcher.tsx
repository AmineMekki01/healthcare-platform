import React from 'react';
import { Pressable, Text, View } from 'react-native';

interface LanguageSwitcherProps {
  activeLanguage: string;
  onChange: (lang: string) => void;
}

const languages = [
  { code: 'en', label: 'EN' },
  { code: 'fr', label: 'FR' },
  { code: 'ar', label: 'AR' },
];

export default function LanguageSwitcher({ activeLanguage, onChange }: LanguageSwitcherProps) {
  return (
    <View className="flex-row gap-2">
      {languages.map((lang) => {
        const active = activeLanguage === lang.code;
        return (
          <Pressable
            key={lang.code}
            className={`rounded-xl px-3 py-2 ${active ? 'bg-hc-text' : 'bg-hc-surface'}`}
            onPress={() => onChange(lang.code)}
          >
            <Text className={`text-xs font-extrabold ${active ? 'text-white' : 'text-hc-text'}`}>
              {lang.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

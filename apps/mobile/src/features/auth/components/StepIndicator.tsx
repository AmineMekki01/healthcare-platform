import React from 'react';
import { View } from 'react-native';

interface StepIndicatorProps {
  total: number;
  current: number;
}

export default function StepIndicator({ total, current }: StepIndicatorProps) {
  return (
    <View className="flex-row items-center justify-center gap-2">
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          className={`h-2 rounded-full ${
            i <= current ? 'w-6 bg-hc-primary' : 'w-2 bg-hc-border'
          }`}
        />
      ))}
    </View>
  );
}

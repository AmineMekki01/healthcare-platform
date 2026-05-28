import React from 'react';
import { Text, View } from 'react-native';

import type { SearchMapProps } from './SearchMap.types';

export default function SearchMap(props: SearchMapProps) {
  const [MapComponent, setMapComponent] = React.useState<React.ComponentType<SearchMapProps> | null>(null);

  React.useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (typeof window === 'undefined') return;
      const mod = require('./SearchMap.web.client');
      if (mounted) {
        setMapComponent(() => mod.default);
      }
    };

    void load();

    return () => {
      mounted = false;
    };
  }, []);

  if (!MapComponent) {
    return (
      <View className="overflow-hidden rounded-2xl border border-hc-border bg-white">
        <View className="bg-hc-surface px-4 py-3">
          <Text className="text-base font-extrabold text-hc-text">Doctors on map</Text>
          <Text className="mt-1 text-sm font-semibold text-hc-muted">Loading map…</Text>
        </View>
        <View style={{ height: 430 }} />
      </View>
    );
  }

  return <MapComponent {...props} />;
}

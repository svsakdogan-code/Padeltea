import React, { useRef } from 'react';
import { View, Text, Pressable, Animated } from 'react-native';
import type { Country } from '../constants/countries';

export type CountryWheelPickerProps = {
  data: Country[];
  onSelect: (code: string) => void;
  language: string;
};

export default function CountryWheelPicker({ data, onSelect, language }: CountryWheelPickerProps) {
  const ITEM_HEIGHT = 42;
  const scrollY = useRef(new Animated.Value(0)).current;

  return (
    <View style={{ height: 210, width: '100%', alignSelf: 'center', overflow: 'hidden', marginVertical: 5 }}>
      <View
        style={{
          position: 'absolute',
          top: 84,
          height: 42,
          width: '100%',
          borderTopWidth: 1,
          borderBottomWidth: 1,
          borderColor: '#00d4ff',
          backgroundColor: 'rgba(0, 212, 255, 0.05)',
          borderRadius: 8,
        }}
        pointerEvents="none"
      />
      <Animated.FlatList
        data={data}
        keyExtractor={(item) => item.code}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        bounces={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
        contentContainerStyle={{ paddingVertical: 84 }}
        renderItem={({ item, index }) => {
          const inputRange = [
            (index - 2) * ITEM_HEIGHT,
            (index - 1) * ITEM_HEIGHT,
            index * ITEM_HEIGHT,
            (index + 1) * ITEM_HEIGHT,
            (index + 2) * ITEM_HEIGHT,
          ];
          const scale = scrollY.interpolate({
            inputRange,
            outputRange: [0.8, 0.9, 1.1, 0.9, 0.8],
            extrapolate: 'clamp',
          });
          const opacity = scrollY.interpolate({
            inputRange,
            outputRange: [0.3, 0.6, 1, 0.6, 0.3],
            extrapolate: 'clamp',
          });

          const displayName = item.name[language as keyof typeof item.name] || item.name.en;

          return (
            <Animated.View
              style={{
                height: ITEM_HEIGHT,
                flexDirection: 'row',
                alignItems: 'center',
                transform: [{ scale }],
                opacity,
                paddingHorizontal: 10,
              }}
            >
              <Pressable
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }}
                onPress={() => onSelect(item.code)}
              >
                <Text style={{ fontSize: 24 }}>{item.flag}</Text>
                <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '700' }}>{displayName}</Text>
              </Pressable>
            </Animated.View>
          );
        }}
      />
    </View>
  );
}

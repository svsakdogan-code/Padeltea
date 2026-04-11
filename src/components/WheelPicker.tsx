import React, { useRef } from 'react';
import { View, Text, Pressable, Animated, Image, ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COUNTRIES } from '../constants/countries';

export type WheelPickerItem = {
  name: string;
  isMe?: boolean;
  isFriend?: boolean;
  aiAvatarUrl?: string;
  avatarUrl?: string;
  gender?: string;
  country?: string;
};

export type WheelPickerProps = {
  data: WheelPickerItem[];
  onSelect: (name: string) => void;
  onDelete: (name: string) => void;
  noDataText: string;
};

const janeImg: ImageSourcePropType = require('../../assets/jane.png');
const jhonImg: ImageSourcePropType = require('../../assets/jhon.png');

export default function WheelPicker({ data, onSelect, onDelete, noDataText }: WheelPickerProps) {
  const ITEM_HEIGHT = 42;
  const scrollY = useRef(new Animated.Value(0)).current;

  if (data.length === 0) {
    return (
      <View style={{ height: ITEM_HEIGHT * 3, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#888', fontSize: 14 }}>{noDataText}</Text>
      </View>
    );
  }

  return (
    <View
      style={{
        height: ITEM_HEIGHT * 3,
        width: '85%',
        alignSelf: 'center',
        overflow: 'hidden',
        marginVertical: 5,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: ITEM_HEIGHT,
          height: ITEM_HEIGHT,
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
        keyExtractor={(item) => item.name}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        bounces={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
        contentContainerStyle={{ paddingVertical: ITEM_HEIGHT }}
        renderItem={({ item, index }) => {
          const inputRange = [(index - 1) * ITEM_HEIGHT, index * ITEM_HEIGHT, (index + 1) * ITEM_HEIGHT];
          const scale = scrollY.interpolate({
            inputRange,
            outputRange: [0.8, 1.15, 0.8],
            extrapolate: 'clamp',
          });
          const opacity = scrollY.interpolate({
            inputRange,
            outputRange: [0.3, 1, 0.3],
            extrapolate: 'clamp',
          });

          const isMe = item.isMe;
          const isFriend = item.isFriend;
          const textColor = isMe ? '#ccff00' : '#ffffff';
          const shadowColor = isMe ? '#ccff00' : '#00d4ff';

          const avatarSource: ImageSourcePropType = item.aiAvatarUrl
            ? { uri: item.aiAvatarUrl }
            : item.avatarUrl
              ? { uri: item.avatarUrl }
              : item.gender === 'F'
                ? janeImg
                : jhonImg;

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
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}
                onPress={() => onSelect(item.name)}
              >
                <Image
                  source={avatarSource}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: shadowColor,
                  }}
                />
                <Text
                  style={{
                    color: textColor,
                    fontSize: 18,
                    fontWeight: '900',
                    textShadowColor: shadowColor,
                    textShadowOffset: { width: 0, height: 0 },
                    textShadowRadius: 6,
                  }}
                >
                  {item.name}
                </Text>
                <Text style={{ fontSize: 14 }}>
                  {COUNTRIES.find((c) => c.code === (item.country || 'TR'))?.flag || '🏳️'}
                </Text>
              </Pressable>

              {!isFriend && !isMe && (
                <Pressable
                  style={{ position: 'absolute', right: 45, padding: 8 }}
                  onPress={() => onDelete(item.name)}
                  hitSlop={15}
                >
                  <Ionicons name="trash-outline" size={20} color="#ff3366" />
                </Pressable>
              )}
            </Animated.View>
          );
        }}
      />
    </View>
  );
}

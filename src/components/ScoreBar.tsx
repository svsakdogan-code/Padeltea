import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { SCORE_BAR_BOX_SIZE } from '../constants/matchConstants';

export type ScoreBarProps = {
  count: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  bordered?: boolean;
  showNumber?: boolean;
  isRightSide?: boolean;
};

export default function ScoreBar({ count, color, style, bordered, showNumber, isRightSide }: ScoreBarProps) {
  const boxStyle = [styles.box, { backgroundColor: color }, bordered && styles.boxBordered];
  return (
    <View style={[styles.row, style]}>
      {Array.from({ length: count }).map((_, i) => {
        const isTargetCircle = isRightSide ? i === 0 : i === count - 1;
        return (
          <View key={i} style={boxStyle}>
            {showNumber && isTargetCircle && (
              <Text
                style={{
                  color: '#ffffff',
                  fontWeight: '900',
                  fontSize: 20,
                  textShadowColor: 'rgba(0, 0, 0, 0.8)',
                  textShadowOffset: { width: 1, height: 1 },
                  textShadowRadius: 2,
                  elevation: 2,
                }}
              >
                {count}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    width: SCORE_BAR_BOX_SIZE.width,
    height: SCORE_BAR_BOX_SIZE.height,
    borderRadius: SCORE_BAR_BOX_SIZE.width / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boxBordered: { borderWidth: 2, borderColor: '#ffffff' },
});

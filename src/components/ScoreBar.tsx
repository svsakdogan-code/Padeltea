import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SCORE_BAR_BOX_SIZE } from '../constants/matchConstants';

export const ScoreBar = ({ count, color, style, bordered, showNumber, isRightSide }: any) => {
  const boxStyle = [ scoreBarStyles.box, { backgroundColor: color }, bordered && scoreBarStyles.boxBordered ];
  return (
    <View style={[scoreBarStyles.row, style]}>
      {Array.from({ length: count }).map((_, i) => {
        const isTargetCircle = isRightSide ? i === 0 : i === count - 1;
        return (
          <View key={i} style={boxStyle}>
            {showNumber && isTargetCircle && (
              <Text style={{
                color: '#ffffff',
                fontWeight: '900',
                fontSize: 20,
                textShadowColor: 'rgba(0, 0, 0, 0.8)',
                textShadowOffset: { width: 1, height: 1 },
                textShadowRadius: 2,
                elevation: 2
              }}>{count}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
};

const scoreBarStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: SCORE_BAR_BOX_SIZE.width, height: SCORE_BAR_BOX_SIZE.height, borderRadius: SCORE_BAR_BOX_SIZE.width / 2, justifyContent: 'center', alignItems: 'center' },
  boxBordered: { borderWidth: 2, borderColor: '#ffffff' },
});

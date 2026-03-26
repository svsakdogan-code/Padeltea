// components/AnimatedSplash.tsx
import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, Dimensions, Easing, Text, Image, TouchableOpacity } from 'react-native';

const { width, height } = Dimensions.get('window');

const racketLeftImg = require('../../assets/splash-parts/racket-left.png');
const racketRightImg = require('../../assets/splash-parts/racket-right.png');
const ballImg = require('../../assets/splash-parts/ball.png');
const fieldBgImg = require('../../assets/splash-parts/field.png');

// Koordinatlar için küçük bir sözlük (Interface)
interface Coordinate {
  x: number;
  y: number;
}

const getRandomBouncePoint = (): Coordinate => {
  const minX = -80; const maxX = 80;
  const minY = -120; const maxY = 120;
  return {
    x: Math.random() * (maxX - minX) + minX,
    y: Math.random() * (maxY - minY) + minY,
  };
};

const leftPositions: Coordinate[] = [
  { x: -160, y: -100 },
  { x: -70,  y: 100 }, 
  { x: -160, y: 100 },  
  { x: -70,  y: -100 }, 
];

const rightPositions: Coordinate[] = [
  { x: 160, y: 100 },   
  { x: 70,  y: -100 },  
  { x: 70,  y: 100 },   
  { x: 160, y: -100 },  
];

// Bileşenin dışarıdan alacağı özellikleri (Propları) tanımlıyoruz
interface AnimatedSplashProps {
  onAnimationFinish?: () => void;
  onHit?: () => void;
}

const AnimatedSplash: React.FC<AnimatedSplashProps> = ({ onAnimationFinish, onHit }) => {
  const racketLeftPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const racketRightPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  
  const racketLeftAnim = useRef(new Animated.Value(0)).current;
  const racketRightAnim = useRef(new Animated.Value(0)).current;
  
  const ballAnimX = useRef(new Animated.Value(0)).current;
  const ballAnimY = useRef(new Animated.Value(0)).current;
  const containerOpacity = useRef(new Animated.Value(1)).current;

  const racketLeftShake = useRef(new Animated.Value(0)).current;
  const racketRightShake = useRef(new Animated.Value(0)).current;
  const racketLeftSpin = useRef(new Animated.Value(0)).current;
  const racketRightSpin = useRef(new Animated.Value(0)).current;

  // TypeScript'e bu dizinin sadece 'Timeout' ID'leri tutacağını söylüyoruz
  const timeoutsRef = useRef<NodeJS.Timeout[]>([]);
  const skippedRef = useRef<boolean>(false);

  const handleSkip = () => {
    if (skippedRef.current) return;
    skippedRef.current = true;
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    onAnimationFinish?.();
  };

  useEffect(() => {
    const totalHits = 8; 
    const bounceDuration = 350; 
    const hitDuration = 450; 
    
    timeoutsRef.current = [];

    const createShake = (shakeAnim: Animated.Value) => Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 30, useNativeDriver: true }),
    ]);

    let bouncingBallSequence: Animated.CompositeAnimation[] = [];
    
    let leftIndex = 0;
    let rightIndex = 0;

    for (let i = 0; i < totalHits; i++) {
      const isGoingLeft = i % 2 === 0; 
      
      let target: Coordinate, shakeAnimTarget: Animated.Value, currentRacketPos: Animated.ValueXY;

      if (isGoingLeft) {
        target = leftPositions[leftIndex % 4];
        shakeAnimTarget = racketLeftShake;
        currentRacketPos = racketLeftPos;
        leftIndex++;
      } else {
        target = rightPositions[rightIndex % 4];
        shakeAnimTarget = racketRightShake;
        currentRacketPos = racketRightPos;
        rightIndex++;
      }

      const p1 = getRandomBouncePoint();
      const p2 = getRandomBouncePoint();

      const moveRacketToTarget = Animated.parallel([
        Animated.timing(currentRacketPos.x, { toValue: target.x, duration: bounceDuration * 2, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
        Animated.timing(currentRacketPos.y, { toValue: target.y, duration: bounceDuration * 2, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
      ]);

      const exactHitTime = 1500 + (i * 1300) + 1150; 
      
      const timer = setTimeout(() => {
        if (onHit) onHit();
      }, exactHitTime);
      timeoutsRef.current.push(timer);

      const singleHitSequence = Animated.sequence([
        Animated.parallel([
            moveRacketToTarget, 
            Animated.sequence([ 
              Animated.parallel([
                  Animated.timing(ballAnimX, { toValue: p1.x, duration: bounceDuration, useNativeDriver: true, easing: Easing.linear }),
                  Animated.timing(ballAnimY, { toValue: p1.y, duration: bounceDuration, useNativeDriver: true, easing: Easing.linear }),
              ]),
              Animated.parallel([
                  Animated.timing(ballAnimX, { toValue: p2.x, duration: bounceDuration, useNativeDriver: true, easing: Easing.linear }),
                  Animated.timing(ballAnimY, { toValue: p2.y, duration: bounceDuration, useNativeDriver: true, easing: Easing.linear }),
              ]),
            ])
        ]),
        Animated.parallel([
            Animated.timing(ballAnimX, { toValue: target.x, duration: hitDuration, useNativeDriver: true, easing: Easing.out(Easing.cubic) }),
            Animated.timing(ballAnimY, { toValue: target.y, duration: hitDuration, useNativeDriver: true, easing: Easing.out(Easing.cubic) }),
        ]),
        createShake(shakeAnimTarget)
      ]);
      
      bouncingBallSequence.push(singleHitSequence);
    }

    Animated.sequence([
      Animated.parallel([
        Animated.timing(racketLeftPos.x, { toValue: leftPositions[0].x, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketLeftPos.y, { toValue: leftPositions[0].y, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketRightPos.x, { toValue: rightPositions[0].x, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketRightPos.y, { toValue: rightPositions[0].y, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketLeftAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(racketRightAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
      ]),
      Animated.sequence(bouncingBallSequence),
      Animated.parallel([
          Animated.timing(ballAnimX, { toValue: 0, duration: 600, useNativeDriver: true }),
          Animated.timing(ballAnimY, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(racketLeftPos.x, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketLeftPos.y, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketRightPos.x, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketRightPos.y, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketLeftSpin, { toValue: 1, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketRightSpin, { toValue: 1, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
      ]),
      Animated.delay(400),
      Animated.timing(containerOpacity, {
        toValue: 0, duration: 500, useNativeDriver: true,
      }),
    ]).start(() => {
      if (skippedRef.current) return;
      if (onAnimationFinish) onAnimationFinish();
    });

    return () => {
      timeoutsRef.current.forEach(clearTimeout);
      timeoutsRef.current = [];
    };
  }, []);

  const leftRacketStyle: any = {
    transform: [
      { translateX: racketLeftPos.x }, 
      { translateY: racketLeftPos.y }, 
      { rotate: racketLeftSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-720deg'] }) }, 
      { rotate: racketLeftAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-40deg'] }) }, 
      { rotate: racketLeftShake.interpolate({ inputRange: [-1, 1], outputRange: ['-15deg', '15deg'] }) }, 
    ],
  };

  const rightRacketStyle: any = {
    transform: [
      { translateX: racketRightPos.x }, 
      { translateY: racketRightPos.y }, 
      { rotate: racketRightSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '720deg'] }) }, 
      { rotate: racketRightAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '40deg'] }) }, 
      { rotate: racketRightShake.interpolate({ inputRange: [-1, 1], outputRange: ['-15deg', '15deg'] }) }, 
    ],
  };

  const ballStyle: any = {
    transform: [{ translateX: ballAnimX }, { translateY: ballAnimY }],
  };

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
      <Image source={fieldBgImg} style={styles.backgroundImage} resizeMode="cover" />
      <TouchableOpacity
        style={styles.skipButton}
        onPress={handleSkip}
        activeOpacity={0.7}
        accessibilityLabel="Animasyonu geç"
      >
        <Text style={styles.skipButtonText}>Geç</Text>
      </TouchableOpacity>
      <View style={styles.centerContent}>
        <View style={styles.logoContainer}>
          <Animated.Image source={racketLeftImg} style={[styles.racket, leftRacketStyle]} resizeMode="contain" />
          <Animated.Image source={racketRightImg} style={[styles.racket, rightRacketStyle]} resizeMode="contain" />
          <Animated.Image source={ballImg} style={[styles.ball, ballStyle]} resizeMode="contain" />
        </View>
        <Text style={styles.loadingText}>LOADING</Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute', top: 0, left: 0, width: width, height: height,
    backgroundColor: '#000000',
    justifyContent: 'center', alignItems: 'center', zIndex: 9999,
  },
  skipButton: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10000,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  skipButtonText: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  backgroundImage: {
    position: 'absolute', top: 0, left: 0, width: width, height: height, opacity: 0.85,
  },
  centerContent: { alignItems: 'center', justifyContent: 'center' },
  logoContainer: {
    width: '100%', height: 300, justifyContent: 'center', alignItems: 'center', marginBottom: 30,
  },
  loadingText: {
    color: '#ffffff', fontSize: 16, fontWeight: 'bold', letterSpacing: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.8)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4,
  },
  racket: { position: 'absolute', width: 110, height: 160 },
  ball: { position: 'absolute', width: 35, height: 35, zIndex: 10 },
});

export default AnimatedSplash;
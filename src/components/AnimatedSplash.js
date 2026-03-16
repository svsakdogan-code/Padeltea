// components/AnimatedSplash.js
import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, Dimensions, Easing, Text, Image, TouchableOpacity } from 'react-native';

const { width, height } = Dimensions.get('window');

const racketLeftImg = require('../../assets/splash-parts/racket-left.png');
const racketRightImg = require('../../assets/splash-parts/racket-right.png');
const ballImg = require('../../assets/splash-parts/ball.png');
const fieldBgImg = require('../../assets/splash-parts/field.png');

const getRandomBouncePoint = () => {
  const minX = -80; const maxX = 80;
  const minY = -120; const maxY = 120;
  return {
    x: Math.random() * (maxX - minX) + minX,
    y: Math.random() * (maxY - minY) + minY,
  };
};

// Görseldeki numaralara göre koordinat rotaları (Merkezden uzaklıklar)
const leftPositions = [
  { x: -160, y: -100 }, // 1: Sol Üst
  { x: -70,  y: 100 },  // 2: Orta Alt
  { x: -160, y: 100 },  // 3: Sol Alt
  { x: -70,  y: -100 }, // 4: Orta Üst
];

const rightPositions = [
  { x: 160, y: 100 },   // 1: Sağ Alt
  { x: 70,  y: -100 },  // 2: Orta Üst
  { x: 70,  y: 100 },   // 3: Orta Alt
  { x: 160, y: -100 },  // 4: Sağ Üst
];

const AnimatedSplash = ({ onAnimationFinish, onHit }) => {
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

  // Geç butonu: timeout'ları temizleyip onFinish tetiklemek için ref
  const timeoutsRef = useRef([]);
  const skippedRef = useRef(false);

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

    const createShake = (shakeAnim) => Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -1, duration: 30, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 30, useNativeDriver: true }),
    ]);

    let bouncingBallSequence = [];
    
    let leftIndex = 0;
    let rightIndex = 0;

    for (let i = 0; i < totalHits; i++) {
      const isGoingLeft = i % 2 === 0; 
      
      let target, shakeAnimTarget, currentRacketPos;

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

      // ----- KESİN ÇÖZÜM: SES ZAMANLAYICISI -----
      // Animasyon açılışı 1500ms sürüyor. 
      // Her bir vuruş döngüsü tam 1300ms sürüyor (700ms zıplama + 450ms gidiş + 150ms titreme).
      // Vuruş tam olarak zıplama ve gidiş bittikten sonra (700+450 = 1150. milisaniyede) gerçekleşiyor.
      const exactHitTime = 1500 + (i * 1300) + 1150; 
      
      const timer = setTimeout(() => {
        if (onHit) onHit();
      }, exactHitTime);
      timeoutsRef.current.push(timer);
      // ------------------------------------------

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
        // Top raketin yeni hedefine vurur
        Animated.parallel([
            Animated.timing(ballAnimX, { toValue: target.x, duration: hitDuration, useNativeDriver: true, easing: Easing.out(Easing.cubic) }),
            Animated.timing(ballAnimY, { toValue: target.y, duration: hitDuration, useNativeDriver: true, easing: Easing.out(Easing.cubic) }),
        ]),
        // Vuruş anında raket titrer (Ses yukarıdaki setTimeout ile bu anda çıkacak)
        createShake(shakeAnimTarget)
      ]);
      
      bouncingBallSequence.push(singleHitSequence);
    }

    Animated.sequence([
      // FAZ 1: AÇILMA
      Animated.parallel([
        Animated.timing(racketLeftPos.x, { toValue: leftPositions[0].x, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketLeftPos.y, { toValue: leftPositions[0].y, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketRightPos.x, { toValue: rightPositions[0].x, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketRightPos.y, { toValue: rightPositions[0].y, duration: 1500, useNativeDriver: true, easing: Easing.out(Easing.back(1.5)) }),
        Animated.timing(racketLeftAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(racketRightAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
      ]),

      // FAZ 2: RASTGELE ZIPLAYAN VE POZİSYON DEĞİŞTİREN RAKETLER
      Animated.sequence(bouncingBallSequence),

      // FAZ 3: TOP ORTAYA DÖNER
      Animated.parallel([
          Animated.timing(ballAnimX, { toValue: 0, duration: 600, useNativeDriver: true }),
          Animated.timing(ballAnimY, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),

      // FAZ 4: DÖNE DÖNE KAPANMA
      Animated.parallel([
        Animated.timing(racketLeftPos.x, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketLeftPos.y, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketRightPos.x, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketRightPos.y, { toValue: 0, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketLeftSpin, { toValue: 1, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
        Animated.timing(racketRightSpin, { toValue: 1, duration: 1200, useNativeDriver: true, easing: Easing.inOut(Easing.cubic) }),
      ]),

      // FAZ 5: BEKLE VE GİZLE
      Animated.delay(400),
      Animated.timing(containerOpacity, {
        toValue: 0, duration: 500, useNativeDriver: true,
      }),
    ]).start(() => {
      if (onAnimationFinish) onAnimationFinish();
    });

    // Temizlik: Eğer kullanıcı animasyon bitmeden uygulamayı kapatırsa sesleri durdur
    return () => {
      timeoutsRef.current.forEach(clearTimeout);
      timeoutsRef.current = [];
    };
  }, []);

  const leftRacketStyle = {
    transform: [
      { translateX: racketLeftPos.x }, 
      { translateY: racketLeftPos.y }, 
      { rotate: racketLeftSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-720deg'] }) }, 
      { rotate: racketLeftAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-40deg'] }) }, 
      { rotate: racketLeftShake.interpolate({ inputRange: [-1, 1], outputRange: ['-15deg', '15deg'] }) }, 
    ],
  };

  const rightRacketStyle = {
    transform: [
      { translateX: racketRightPos.x }, 
      { translateY: racketRightPos.y }, 
      { rotate: racketRightSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '720deg'] }) }, 
      { rotate: racketRightAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '40deg'] }) }, 
      { rotate: racketRightShake.interpolate({ inputRange: [-1, 1], outputRange: ['-15deg', '15deg'] }) }, 
    ],
  };

  const ballStyle = {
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
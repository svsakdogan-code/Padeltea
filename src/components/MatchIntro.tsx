import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions, Image, Pressable, Modal, ScrollView, ImageSourcePropType } from 'react-native';
import * as Speech from 'expo-speech'; 
import * as Haptics from 'expo-haptics';
import { createAudioPlayer } from 'expo-audio';
import {
  disposeAudioPlayer,
  playSoundEffect,
  type ManagedAudioPlayer,
} from '../utils/expoAudioHelpers';
// @ts-ignore
import { Ionicons } from '@expo/vector-icons';
import { getLevelBadgeTheme } from './UserDetailModal';
// @ts-ignore
import { LEVEL_ASSESSMENT_I18N } from '../i18n/levelAssessment';

const { width, height } = Dimensions.get('window');

const INTRO_TEXTS: Record<string, any> = {
  tr: { skip: 'Geç', intro1: "İşte başlayacak büyük mücadelenin oyuncuları!", intro2: "Karşınızda ", opponents: "Rakipleri ", teamSuffix: " takımı!", from: " temsilcisi " },
  en: { skip: 'Skip', intro1: "Here are the players of the great struggle about to begin!", intro2: "Introducing team ", opponents: "Their opponents, team ", teamSuffix: "!", from: " representing " },
  es: { skip: 'Saltar', intro1: "¡Aquí están los jugadores del gran duelo que está por comenzar!", intro2: "Presentando al equipo ", opponents: "Sus oponentes, el equipo ", teamSuffix: "!", from: " representando a " }
};

const HYPE_PHRASES: Record<string, string[]> = {
  tr: [
    "Kortun tozunu attırmaya geliyor", "Rakiplerinin korkulu rüyası", "Padelin yeni efsanesi", "Bileği bükülmez savaşçı", "Raketini kılıç gibi savuran", 
    "İşte kortların gerçek patronu", "Hızına kimse yetişemez", "Duvarları delen şutların sahibi", "Sahaya şov yapmaya çıkmış olan", "Smaçlarıyla yeri göğü inleten", 
    "Rakiplerine ecel terleri döktürecek olan", "Büyük yetenek ve eşsiz güç", "Bu takımın gizli silahı", "Gözü yükseklerde olan şampiyon", "Kortun her santimini parselleyen", 
    "Vuruşları füzeyi andıran", "Enerjisiyle sahayı ateşe veren", "Acımasız volelerin ustası", "Padelin parlayan yıldızı", "Defansın geçilmez duvarı", 
    "Camların fatihi", "Taktik dehası", "Sadece kazanmak için doğmuş", "Sahaya yüreğini koyan", "Topu adeta mıknatıs gibi çeken", 
    "Klas hareketlerin mimarı", "Asla pes etmeyen gladyatör", "Rüzgar gibi esip geçen", "Rakiplerin dengesini bozan", "Kortta fırtınalar koparan", "Altın bilekli usta"
  ],
  en: [
    "Coming to sweep the court", "The absolute nightmare for opponents", "The new living legend of Padel", "The unbending warrior", "Wielding the racket like a sword", 
    "Here is the true boss of the courts", "Nobody can match this speed", "The owner of wall-breaking shots", "Ready to put on a massive show", "Shaking the ground with thunderous smashes", 
    "Ready to make opponents sweat fear", "Massive talent and unmatched power", "The ultimate secret weapon of this team", "The champion aiming for the stars", "Dominating every single inch of the court", 
    "Striking like a guided missile", "Setting the entire court on fire", "The true master of ruthless volleys", "The brightest shining star of Padel", "The impenetrable wall of defense", 
    "The absolute conqueror of the glass", "A pure tactical genius", "Born with only one purpose: to win", "Leaving their heart and soul on the court", "Drawing the ball like a powerful magnet", 
    "The grand architect of classy moves", "The gladiator who never gives up", "Passing through like a hurricane", "Destroying the balance of the rivals", "Creating storms on the court", "The master with the golden wrist"
  ],
  es: [
    "Viene a barrer la pista", "La pesadilla absoluta para los oponentes", "La nueva leyenda viva del pádel", "El guerrero inquebrantable", "Empuñando la pala como una espada", 
    "Aquí está el verdadero jefe de las pistas", "Nadie puede igualar esta velocidad", "El dueño de los tiros rompemuros", "Listo para dar un espectáculo masivo", "Haciendo temblar el suelo con remates atronadores", 
    "Listo para hacer sudar miedo a sus oponentes", "Talento masivo y poder inigualable", "El arma secreta definitiva de este equipo", "El campeón que apunta a las estrellas", "Dominando cada centímetro de la pista", 
    "Golpeando como un misil guiado", "Prendiendo fuego a toda la pista", "El verdadero maestro de las voleas despiadadas", "La estrella más brillante del pádel", "El muro impenetrable de la defensa", 
    "El conquistador absoluto de los cristales", "Un genio táctico puro", "Nacido con un solo propósito: ganar", "Dejando su corazón y alma en la pista", "Atrayendo la pelota como un poderoso imán", 
    "El gran arquitecto de movimientos con clase", "El gladiador que nunca se rinde", "Pasando como un huracán", "Destruyendo el equilibrio de los rivales", "Creando tormentas en la pista", "El maestro con la muñeca de oro"
  ]
};

const SPEECH_CODES: Record<string, string> = { tr: 'tr-TR', en: 'en-US', es: 'es-ES' };

const DETAIL_LABELS: Record<string, any> = {
  tr: { fullName: 'Ad Soyad', username: 'Kullanıcı Adı', ranking: 'Sıralama', matchesPlayed: 'Oynanan Maç', wins: 'Galibiyet', winPct: 'Kazanma %' },
  en: { fullName: 'Full Name', username: 'Username', ranking: 'Ranking', matchesPlayed: 'Matches Played', wins: 'Wins', winPct: 'Win %' },
  es: { fullName: 'Nombre completo', username: 'Usuario', ranking: 'Ranking', matchesPlayed: 'Partidos jugados', wins: 'Victorias', winPct: '% victorias' }
};

export interface IntroPlayer {
  name?: string;
  displayName?: string;
  countryName?: string;
  flag?: string;
  age?: string | number;
  avatar?: ImageSourcePropType;
  padelLevel?: number | string;
  totalMatches?: number;
  wins?: number;
}

export interface MatchIntroProps {
  teamLeft: IntroPlayer[];
  teamRight: IntroPlayer[];
  teamLeftName: string;
  teamRightName: string;
  language?: string;
  isFunnyMode?: boolean;
  onIntroFinish?: () => void;
  onIntroCancel?: () => void;
}

export default function MatchIntro({ 
  teamLeft, 
  teamRight, 
  teamLeftName, 
  teamRightName, 
  language = 'tr', 
  isFunnyMode = false, 
  onIntroFinish, 
  onIntroCancel 
}: MatchIntroProps) {
  const t = INTRO_TEXTS[language] || INTRO_TEXTS.en;
  const d = DETAIL_LABELS[language] || DETAIL_LABELS.en;
  const rankT = LEVEL_ASSESSMENT_I18N[language] || LEVEL_ASSESSMENT_I18N.en;
  const langCode = SPEECH_CODES[language] || 'en-US';
  
  const [showGo, setShowGo] = useState<boolean>(false);
  const [detailPlayer, setDetailPlayer] = useState<IntroPlayer | null>(null);
  const isSinglesLayout = teamLeft.length === 1 && teamRight.length === 1;
  const isCancelled = useRef<boolean>(false);
  const skipToFinalRef = useRef<boolean>(false);
  const bgMusicRef = useRef<ManagedAudioPlayer | null>(null);
  const goPulseRef = useRef<ReturnType<typeof Animated.loop> | null>(null);

  const rightPlayer2X = useRef(new Animated.Value(width)).current; 
  const rightPlayer1X = useRef(new Animated.Value(width)).current; 
  const leftPlayer2X = useRef(new Animated.Value(-width)).current; 
  const leftPlayer1X = useRef(new Animated.Value(-width)).current;
  const goButtonScale = useRef(new Animated.Value(1)).current;

  const getHype = () => {
    if (!isFunnyMode) return "";
    const list = HYPE_PHRASES[language] || HYPE_PHRASES.en;
    const randomPhrase = list[Math.floor(Math.random() * list.length)];
    return `${randomPhrase}, `;
  };

  const speakAsync = (text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (isCancelled.current) return resolve();
      if (skipToFinalRef.current) return resolve();
      Speech.stop();
      if (isCancelled.current || skipToFinalRef.current) return resolve();
      const rate = language === 'tr' ? 1.05 : 0.9;
      let settled = false;
      let poll: ReturnType<typeof setInterval> | null = null;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (poll) clearInterval(poll);
        resolve();
      };
      poll = setInterval(() => {
        if (skipToFinalRef.current || isCancelled.current) {
          Speech.stop();
          finish();
        }
      }, 100);
      Speech.speak(text, {
        language: langCode,
        pitch: 1.15,
        rate,
        onDone: finish,
        onError: finish,
      });
    });
  };

  const playWhoosh = () => {
    playSoundEffect(require('../../assets/playercard.mp3'), (error) => {
      console.log('Ses efekti hatası:', error);
    });
  };

  useEffect(() => {
    const initMusic = () => {
      try {
        const player = createAudioPlayer(require('../../assets/rocky.mp3'), {
          keepAudioSessionActive: true,
        });
        bgMusicRef.current = player;
        player.loop = true;
        player.volume = 0.25;
        player.play();
      } catch (e) {
        console.log('Rocky music error', e);
      }
    };
    initMusic();

    const pause = () =>
      new Promise<void>((resolve) => {
        if (isCancelled.current || skipToFinalRef.current) return resolve();
        let settled = false;
        let iv: ReturnType<typeof setInterval>;
        const done = () => {
          if (settled) return;
          settled = true;
          clearInterval(iv);
          resolve();
        };
        const tId = setTimeout(done, 700);
        iv = setInterval(() => {
          if (skipToFinalRef.current || isCancelled.current) {
            clearTimeout(tId);
            done();
          }
        }, 50);
      });

    const runIntroShow = async () => {
      if (isCancelled.current) return;

      await speakAsync(t.intro1);
      if (isCancelled.current || skipToFinalRef.current) return;
      await pause();
      if (isCancelled.current || skipToFinalRef.current) return;

      await speakAsync(`${t.intro2}${teamRightName}${t.teamSuffix}`);
      if (isCancelled.current || skipToFinalRef.current) return;
      await pause();
      if (isCancelled.current || skipToFinalRef.current) return;

      const singles = teamLeft.length === 1 && teamRight.length === 1;

      if (!singles) {
        await speakAsync(`${getHype()} ${teamRight[0].countryName} ${t.from} ${(teamRight[0].displayName || teamRight[0].name)}!`);
        if (isCancelled.current || skipToFinalRef.current) return;
        playWhoosh();
        Animated.spring(rightPlayer2X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
        await pause();
        if (isCancelled.current || skipToFinalRef.current) return;

        await speakAsync(`${getHype()} ${teamRight[1].countryName} ${t.from} ${(teamRight[1].displayName || teamRight[1].name)}!`);
        if (isCancelled.current || skipToFinalRef.current) return;
        playWhoosh();
        Animated.spring(rightPlayer1X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
        await pause();
        if (isCancelled.current || skipToFinalRef.current) return;
      } else {
        await speakAsync(`${getHype()} ${teamRight[0].countryName} ${t.from} ${(teamRight[0].displayName || teamRight[0].name)}!`);
        if (isCancelled.current || skipToFinalRef.current) return;
        playWhoosh();
        Animated.spring(rightPlayer1X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
        await pause();
        if (isCancelled.current || skipToFinalRef.current) return;
      }

      await speakAsync(`${t.opponents}${teamLeftName}${t.teamSuffix}`);
      if (isCancelled.current || skipToFinalRef.current) return;
      await pause();
      if (isCancelled.current || skipToFinalRef.current) return;

      if (!singles) {
        await speakAsync(`${getHype()} ${teamLeft[1].countryName} ${t.from} ${(teamLeft[1].displayName || teamLeft[1].name)}!`);
        if (isCancelled.current || skipToFinalRef.current) return;
        playWhoosh();
        Animated.spring(leftPlayer2X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
        await pause();
        if (isCancelled.current || skipToFinalRef.current) return;

        await speakAsync(`${getHype()} ${teamLeft[0].countryName} ${t.from} ${(teamLeft[0].displayName || teamLeft[0].name)}!`);
        if (isCancelled.current || skipToFinalRef.current) return;
        playWhoosh();
        Animated.spring(leftPlayer1X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
        await pause();
        if (isCancelled.current || skipToFinalRef.current) return;
      } else {
        await speakAsync(`${getHype()} ${teamLeft[0].countryName} ${t.from} ${(teamLeft[0].displayName || teamLeft[0].name)}!`);
        if (isCancelled.current || skipToFinalRef.current) return;
        playWhoosh();
        Animated.spring(leftPlayer1X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
        await pause();
        if (isCancelled.current || skipToFinalRef.current) return;
      }

      if (!isCancelled.current) {
        setShowGo(true);
      }
    };

    runIntroShow();

    return () => {
      isCancelled.current = true;
      Speech.stop();
      goPulseRef.current?.stop();
      goPulseRef.current = null;
      disposeAudioPlayer(bgMusicRef.current);
      bgMusicRef.current = null;
    };
  }, [teamLeft.length, teamRight.length]);

  useEffect(() => {
    if (!showGo) return;
    if (bgMusicRef.current) bgMusicRef.current.volume = 0.99;
    goPulseRef.current?.stop();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(goButtonScale, { toValue: 1.15, duration: 600, useNativeDriver: true }),
        Animated.timing(goButtonScale, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    );
    goPulseRef.current = loop;
    loop.start();
    return () => {
      loop.stop();
      if (goPulseRef.current === loop) goPulseRef.current = null;
    };
  }, [showGo, goButtonScale]);

  const handleFinish = () => {
    isCancelled.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Speech.stop();
    goPulseRef.current?.stop();
    goPulseRef.current = null;
    if (bgMusicRef.current) {
      disposeAudioPlayer(bgMusicRef.current);
      bgMusicRef.current = null;
    }
    if (onIntroFinish) onIntroFinish();
  };

  const handleCancel = () => {
    isCancelled.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Speech.stop();
    goPulseRef.current?.stop();
    goPulseRef.current = null;
    if (bgMusicRef.current) {
      disposeAudioPlayer(bgMusicRef.current);
      bgMusicRef.current = null;
    }
    if (onIntroCancel) onIntroCancel();
  };

  const handleSkipIntro = () => {
    if (showGo) return;
    skipToFinalRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Speech.stop();
    const springs = isSinglesLayout
      ? [
          Animated.spring(rightPlayer1X, { toValue: 0, friction: 4, useNativeDriver: true }),
          Animated.spring(leftPlayer1X, { toValue: 0, friction: 4, useNativeDriver: true }),
        ]
      : [
          Animated.spring(rightPlayer2X, { toValue: 0, friction: 4, useNativeDriver: true }),
          Animated.spring(rightPlayer1X, { toValue: 0, friction: 4, useNativeDriver: true }),
          Animated.spring(leftPlayer2X, { toValue: 0, friction: 4, useNativeDriver: true }),
          Animated.spring(leftPlayer1X, { toValue: 0, friction: 4, useNativeDriver: true }),
        ];
    Animated.parallel(springs).start(() => {
      if (!isCancelled.current) setShowGo(true);
    });
  };

  const renderNameTag = (player: IntroPlayer, color: string, rotation: string, isInner = false) => {
    const levelNum =
      typeof player.padelLevel === 'number'
        ? player.padelLevel
        : parseFloat(String(player.padelLevel ?? ''));
    const showLevel =
      player.padelLevel !== undefined &&
      player.padelLevel !== null &&
      player.padelLevel !== '' &&
      Number.isFinite(levelNum);
    const lvTh = showLevel ? getLevelBadgeTheme(player.padelLevel!, rankT) : null;
    return (
      <View style={[styles.nameTag, { transform: [{ rotate: rotation }] }, isInner && { marginTop: -110 }]}>
        <Text style={[styles.nameText, { color: color }]} numberOfLines={1}>
          {player.displayName || player.name}
        </Text>
        <View style={styles.tagDetails}>
          {lvTh ? (
            <Text style={[styles.rankInTag, { color: lvTh.color }]}>{levelNum.toFixed(1)}</Text>
          ) : null}
          <Text style={styles.flagInTag}>{player.flag}</Text>
          <Text style={styles.ageText}>{player.age}</Text>
        </View>
      </View>
    );
  };

  const openPlayerDetail = (player: IntroPlayer) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDetailPlayer(player);
  };

  const winPct = (player: IntroPlayer) => {
    const total = player.totalMatches ?? 0;
    if (total === 0) return '--';
    const w = player.wins ?? 0;
    return `${Math.round((w / total) * 100)}%`;
  };

  const detailLevelBadgeTheme = useMemo(() => {
    if (!detailPlayer || detailPlayer.padelLevel === undefined || detailPlayer.padelLevel === null) return null;
    return getLevelBadgeTheme(detailPlayer.padelLevel, rankT);
  }, [detailPlayer, rankT]);

  const renderCourtAvatar = (player: IntroPlayer, sizeKey: 'big' | 'small', imageExtraStyle: any = {}) => {
    const avatarStyle = sizeKey === 'big' ? styles.avatarBig : styles.avatarSmall;
    return (
      <View style={{ position: 'relative' }}>
        <Image source={player.avatar as any} style={[avatarStyle, imageExtraStyle] as any} resizeMode="contain" />
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Pressable style={styles.backButton} onPress={handleCancel}>
        <Ionicons name="arrow-back" size={28} color="#fff" />
      </Pressable>
      {!showGo ? (
        <Pressable style={styles.skipButton} onPress={handleSkipIntro} hitSlop={8}>
          <Text style={styles.skipButtonText}>{t.skip}</Text>
        </Pressable>
      ) : null}

      <View style={styles.teamNamesHeader} pointerEvents="none">
        <View style={styles.teamNameColLeft}>
          <Text style={styles.teamNameLeft} numberOfLines={1}>
            {teamLeftName.toUpperCase()}
          </Text>
        </View>
        <View style={styles.teamNamesCenterSpacer} />
        <View style={styles.teamNameColRight}>
          <Text style={styles.teamNameRight} numberOfLines={1}>
            {teamRightName.toUpperCase()}
          </Text>
        </View>
      </View>

      <View style={styles.courtContainer} pointerEvents="none">
        <Image source={require('../../assets/splash-parts/field2.png')} style={styles.courtImage as any} resizeMode="cover" />
      </View>

      <View style={styles.centerStage}>
        <View style={styles.leftTeamContainer}>
          {!isSinglesLayout ? (
            <Animated.View style={[styles.playerWrap, styles.leftBack, { transform: [{ translateX: leftPlayer2X }] }]}>
              <Pressable onPress={() => openPlayerDetail(teamLeft[1])}>
                {renderCourtAvatar(teamLeft[1], 'small')}
              </Pressable>
              {renderNameTag(teamLeft[1], '#00d4ff', '-4deg', false)}
            </Animated.View>
          ) : null}

          <Animated.View
            style={[
              styles.playerWrap,
              styles.leftFront,
              isSinglesLayout && styles.introSinglesSoloLeft,
              { transform: [{ translateX: leftPlayer1X }] },
            ]}
          >
            <Pressable onPress={() => openPlayerDetail(teamLeft[0])}>
              {renderCourtAvatar(teamLeft[0], 'big')}
            </Pressable>
            {renderNameTag(teamLeft[0], '#00d4ff', '-4deg', !isSinglesLayout)}
          </Animated.View>
        </View>

        <View style={styles.rightTeamContainer}>
          {!isSinglesLayout ? (
            <Animated.View style={[styles.playerWrap, styles.rightBack, { transform: [{ translateX: rightPlayer2X }] }]}>
              <Pressable onPress={() => openPlayerDetail(teamRight[0])}>
                {renderCourtAvatar(teamRight[0], 'small', { transform: [{ scaleX: -1 }] })}
              </Pressable>
              {renderNameTag(teamRight[0], '#ff3366', '4deg', false)}
            </Animated.View>
          ) : null}

          <Animated.View
            style={[
              styles.playerWrap,
              styles.rightFront,
              isSinglesLayout && styles.introSinglesSoloRight,
              { transform: [{ translateX: rightPlayer1X }] },
            ]}
          >
            <Pressable onPress={() => openPlayerDetail(isSinglesLayout ? teamRight[0] : teamRight[1])}>
              {renderCourtAvatar(isSinglesLayout ? teamRight[0] : teamRight[1], 'big', { transform: [{ scaleX: -1 }] })}
            </Pressable>
            {renderNameTag(isSinglesLayout ? teamRight[0] : teamRight[1], '#ff3366', '4deg', true)}
          </Animated.View>
        </View>

        {showGo && (
           <View style={styles.vsContainer}>
              <View style={styles.introVsDiamond}>
                <Text style={styles.vsText}>VS</Text>
              </View>
              <Animated.View style={[styles.introGoButtonWrap, { transform: [{ scale: goButtonScale }] }]}>
                <Pressable style={styles.introGoButton} onPress={handleFinish}>
                  <Text style={styles.introGoButtonText} numberOfLines={1} adjustsFontSizeToFit>GO!</Text>
                </Pressable>
              </Animated.View>
           </View>
        )}
      </View>

      <Modal visible={!!detailPlayer} transparent animationType="fade">
        <View style={styles.detailOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDetailPlayer(null)} />
          <View style={[styles.detailCard, { height: '95%' }]}>
            {detailPlayer && (
              <>
                <Pressable style={styles.detailCloseBtn} onPress={() => setDetailPlayer(null)}>
                  <Ionicons name="close" size={28} color="#fff" />
                </Pressable>

                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={true}>
                  <View style={[styles.detailAvatarWrap, { aspectRatio: undefined, height: Dimensions.get('window').height * 0.80 }]}>
                    <View style={{ position: 'relative', alignSelf: 'center', width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}>
                      <Image source={detailPlayer.avatar as any} style={styles.detailAvatarFull as any} resizeMode="contain" />
                      {detailLevelBadgeTheme && (
                        <View
                          style={{
                            position: 'absolute',
                            top: '50%',
                            right: -25,
                            transform: [{ translateY: -15 }],
                            zIndex: 10,
                            backgroundColor: '#111',
                            borderRadius: 12,
                            borderWidth: 2,
                            borderColor: detailLevelBadgeTheme.color,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            shadowColor: detailLevelBadgeTheme.color,
                            shadowOffset: { width: 0, height: 0 },
                            shadowOpacity: 1,
                            shadowRadius: 6,
                            elevation: 5,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: detailLevelBadgeTheme.color, fontWeight: '900', fontSize: 14 }}>
                            {parseFloat(detailPlayer.padelLevel as string).toFixed(1)}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                  
                  <View style={styles.detailScrollContent}>
                    <Text style={styles.detailRowLabel}>{d.fullName}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.detailRowValue}>{detailPlayer.displayName || detailPlayer.name || '--'}</Text>
                      <Text style={{ fontSize: 18 }}>{detailPlayer.flag}</Text>
                    </View>
                    
                    <Text style={styles.detailRowLabel}>{d.username}</Text>
                    <Text style={styles.detailRowValue}>{detailPlayer.name || '--'}</Text>
                    
                    <Text style={styles.detailRowLabel}>{d.ranking}</Text>
                    {detailLevelBadgeTheme ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap', width: '100%' }}>
                        <View
                          style={{
                            backgroundColor: '#111',
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: detailLevelBadgeTheme.color,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                          }}
                        >
                          <Text
                            style={{
                              color: detailLevelBadgeTheme.color,
                              fontWeight: '900',
                              fontSize: 16,
                            }}
                          >
                            {parseFloat(detailPlayer.padelLevel as string).toFixed(1)}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: detailLevelBadgeTheme.color,
                            fontSize: 14,
                            fontWeight: '700',
                            textTransform: 'uppercase',
                            letterSpacing: 1,
                          }}
                        >
                          {detailLevelBadgeTheme.title}
                        </Text>
                      </View>
                    ) : (
                      <Text style={{ color: '#888', fontSize: 14, marginTop: 4 }}>—</Text>
                    )}
                    
                    <Text style={styles.detailRowLabel}>{d.matchesPlayed}</Text>
                    <Text style={styles.detailRowValue}>{String(detailPlayer.totalMatches ?? 0)}</Text>
                    
                    <Text style={styles.detailRowLabel}>{d.wins}</Text>
                    <Text style={styles.detailRowValue}>{String(detailPlayer.wins ?? 0)}</Text>
                    
                    <Text style={styles.detailRowLabel}>{d.winPct}</Text>
                    <Text style={styles.detailRowValue}>{winPct(detailPlayer)}</Text>
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  backButton: { position: 'absolute', top: 30, left: 30, zIndex: 9999, padding: 10, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 25 },
  skipButton: {
    position: 'absolute',
    top: 30,
    right: 24,
    zIndex: 9999,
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
  teamNamesHeader: {
    position: 'absolute',
    top: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingHorizontal: 6,
    zIndex: 100,
  },
  teamNameColLeft: { flex: 1, alignItems: 'flex-end', paddingRight: 4, minWidth: 0 },
  teamNamesCenterSpacer: { width: 88 },
  teamNameColRight: { flex: 1, alignItems: 'flex-start', paddingLeft: 4, minWidth: 0 },
  teamNameLeft: {
    color: '#00d4ff',
    fontSize: 28,
    fontWeight: '800',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 10,
    textAlign: 'right',
    maxWidth: '100%',
  },
  teamNameRight: {
    color: '#ff3366',
    fontSize: 28,
    fontWeight: '800',
    fontStyle: 'italic',
    textShadowColor: '#000',
    textShadowRadius: 10,
    textAlign: 'left',
    maxWidth: '100%',
  },
  courtContainer: { 
    position: 'absolute', width: '200%', height: '290%', top: '-100%', left: '-50%',
    transform: [{ perspective: 600 }, { rotateX: '70deg' }], 
    opacity: 0.85, zIndex: 0, justifyContent: 'center', alignItems: 'center'
  },
  courtImage: { width: '100%', height: '100%', resizeMode: 'stretch' },
  centerStage: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  leftTeamContainer: { flex: 1, height: '100%', position: 'relative' },
  rightTeamContainer: { flex: 1, height: '100%', position: 'relative' },
  playerWrap: { position: 'absolute', alignItems: 'center' },
  leftFront: { bottom: '1%', right: '8%', zIndex: 10 },
  leftBack: { bottom: '38%', left: '3%', zIndex: 5 },
  rightFront: { bottom: '1%', left: '8%', zIndex: 10 },
  rightBack: { bottom: '38%', right: '3%', zIndex: 5 },
  introSinglesSoloLeft: { bottom: '14%', right: '10%', zIndex: 12 },
  introSinglesSoloRight: { bottom: '14%', left: '10%', zIndex: 12 },
  avatarBig: { width: 280, height: 380 }, 
  avatarSmall: { width: 155, height: 210, opacity: 0.9 },
  nameTag: { 
    backgroundColor: '#111', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 8, 
    borderWidth: 2, borderColor: '#333', marginTop: -30, 
    shadowColor: '#000', shadowOpacity: 1, shadowRadius: 10, alignItems: 'center',
    maxWidth: 200
  },
  nameText: { fontSize: 13, fontWeight: '900', textTransform: 'uppercase' },
  tagDetails: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' },
  rankInTag: { fontSize: 11, fontWeight: '900', marginRight: 2 },
  flagInTag: { fontSize: 15 },
  ageText: { color: '#aaa', fontSize: 12, fontWeight: 'bold' },
  vsContainer: { position: 'absolute', alignSelf: 'center', zIndex: 100, marginTop: -20 },
  introVsDiamond: { width: 80, height: 80, backgroundColor: '#000', transform: [{ rotate: '45deg' }], justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },
  vsText: { color: '#ccff00', fontSize: 32, fontWeight: '900', fontStyle: 'italic', transform: [{ rotate: '-45deg' }] },
  introGoButtonWrap: { position: 'absolute', bottom: -80, alignSelf: 'center', zIndex: 11 },
  introGoButton: { backgroundColor: '#ccff00', paddingVertical: 12, paddingHorizontal: 15, borderRadius: 25, shadowColor: '#ccff00', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 10, elevation: 5, minWidth: 160, alignItems: 'center', justifyContent: 'center' },
  introGoButtonText: { color: '#000000', fontSize: 22, fontWeight: '900', fontStyle: 'italic', letterSpacing: 1, width: '100%', textAlign: 'center' },
  detailOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  detailCard: { width: '100%', maxWidth: 340, maxHeight: '85%', backgroundColor: '#111', borderRadius: 20, borderWidth: 2, borderColor: '#333', overflow: 'hidden' },
  detailAvatarWrap: { width: '100%', aspectRatio: 1, backgroundColor: '#0a0a0a', justifyContent: 'center', alignItems: 'center' },
  detailAvatarFull: { width: '100%', height: '100%', maxWidth: 280, maxHeight: 380 },
  detailScroll: { maxHeight: 280 },
  detailScrollContent: { padding: 20, paddingBottom: 60 },
  detailRowLabel: { color: '#888', fontSize: 12, fontWeight: '600', marginTop: 12, marginBottom: 2 },
  detailRowValue: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  detailCloseBtn: { position: 'absolute', top: 12, right: 12, padding: 8, zIndex: 10 }
});
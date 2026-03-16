import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions, Image, Pressable, Modal, ScrollView } from 'react-native';
import * as Speech from 'expo-speech'; 
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av'; 
import { Ionicons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

// DÜZELTME: "takımı!" ifadesi dillere göre ayrıldı ve düzeltildi
const INTRO_TEXTS = {
  tr: { intro1: "İşte başlayacak büyük mücadelenin oyuncuları!", intro2: "Karşınızda ", opponents: "Rakipleri ", teamSuffix: " takımı!", from: " temsilcisi " },
  en: { intro1: "Here are the players of the great struggle about to begin!", intro2: "Introducing team ", opponents: "Their opponents, team ", teamSuffix: "!", from: " representing " },
  es: { intro1: "¡Aquí están los jugadores del gran duelo que está por comenzar!", intro2: "Presentando al equipo ", opponents: "Sus oponentes, el equipo ", teamSuffix: "!", from: " representando a " }
};

const HYPE_PHRASES = {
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

const SPEECH_CODES = { tr: 'tr-TR', en: 'en-US', es: 'es-ES' };

const DETAIL_LABELS = {
  tr: { fullName: 'Ad Soyad', username: 'Kullanıcı Adı', ranking: 'Sıralama', matchesPlayed: 'Oynanan Maç', wins: 'Galibiyet', winPct: 'Kazanma %' },
  en: { fullName: 'Full Name', username: 'Username', ranking: 'Ranking', matchesPlayed: 'Matches Played', wins: 'Wins', winPct: 'Win %' },
  es: { fullName: 'Nombre completo', username: 'Usuario', ranking: 'Ranking', matchesPlayed: 'Partidos jugados', wins: 'Victorias', winPct: '% victorias' }
};

export default function MatchIntro({ teamLeft, teamRight, teamLeftName, teamRightName, language = 'tr', isFunnyMode = false, onIntroFinish, onIntroCancel }) {
  const t = INTRO_TEXTS[language];
  const d = DETAIL_LABELS[language] || DETAIL_LABELS.en;
  const langCode = SPEECH_CODES[language] || 'en-US';
  
  const [showGo, setShowGo] = useState(false);
  const [detailPlayer, setDetailPlayer] = useState(null);
  const isCancelled = useRef(false); 
  const bgMusicRef = useRef(null); 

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

  const speakAsync = (text) => {
    return new Promise((resolve) => {
      if (isCancelled.current) return resolve();
      Speech.stop();
      const rate = language === 'tr' ? 1.05 : 0.90;
      Speech.speak(text, {
        language: langCode,
        pitch: 1.15,
        rate: rate,
        onDone: resolve,
        onError: resolve
      });
    });
  };

  const playWhoosh = async () => {
    try {
      const { sound } = await Audio.Sound.createAsync(require('../../assets/playercard.mp3'));
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status) => { if (status.didJustFinish) sound.unloadAsync(); });
    } catch (error) { console.log("Ses efekti hatası:", error); }
  };

  useEffect(() => {
    const initMusic = async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(require('../../assets/rocky.mp3'));
        bgMusicRef.current = sound;
        await sound.setIsLoopingAsync(true);
        await sound.setVolumeAsync(0.25); 
        await sound.playAsync();
      } catch (e) { console.log('Rocky music error', e); }
    };
    initMusic();

    const runIntroShow = async () => {
      if (isCancelled.current) return;
      const pause = () => new Promise(res => setTimeout(res, 700));

      await speakAsync(t.intro1);
      if (isCancelled.current) return;
      await pause();

      await speakAsync(`${t.intro2}${teamRightName}${t.teamSuffix}`);
      if (isCancelled.current) return;
      await pause();

      await speakAsync(`${getHype()} ${teamRight[0].countryName} ${t.from} ${(teamRight[0].displayName || teamRight[0].name)}!`);
      playWhoosh();
      Animated.spring(rightPlayer2X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
      await pause();

      await speakAsync(`${getHype()} ${teamRight[1].countryName} ${t.from} ${(teamRight[1].displayName || teamRight[1].name)}!`);
      playWhoosh();
      Animated.spring(rightPlayer1X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
      await pause();

      await speakAsync(`${t.opponents}${teamLeftName}${t.teamSuffix}`);
      if (isCancelled.current) return;
      await pause();

      await speakAsync(`${getHype()} ${teamLeft[1].countryName} ${t.from} ${(teamLeft[1].displayName || teamLeft[1].name)}!`);
      playWhoosh();
      Animated.spring(leftPlayer2X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
      await pause();

      await speakAsync(`${getHype()} ${teamLeft[0].countryName} ${t.from} ${(teamLeft[0].displayName || teamLeft[0].name)}!`);
      playWhoosh();
      Animated.spring(leftPlayer1X, { toValue: 0, friction: 3, useNativeDriver: true }).start();
      await pause();

      if (!isCancelled.current) {
        setShowGo(true);
        if (bgMusicRef.current) bgMusicRef.current.setVolumeAsync(0.99);
        Animated.loop(
          Animated.sequence([
            Animated.timing(goButtonScale, { toValue: 1.15, duration: 600, useNativeDriver: true }),
            Animated.timing(goButtonScale, { toValue: 1, duration: 600, useNativeDriver: true })
          ])
        ).start();
      }
    };

    runIntroShow();

    return () => {
      isCancelled.current = true;
      Speech.stop();
      if (bgMusicRef.current) {
        bgMusicRef.current.stopAsync();
        bgMusicRef.current.unloadAsync();
      }
    };
  }, []);

  const handleFinish = () => {
    isCancelled.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Speech.stop();
    if (bgMusicRef.current) { bgMusicRef.current.stopAsync(); bgMusicRef.current.unloadAsync(); }
    if(onIntroFinish) onIntroFinish();
  };

  const handleCancel = () => {
    isCancelled.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Speech.stop();
    if (bgMusicRef.current) { bgMusicRef.current.stopAsync(); bgMusicRef.current.unloadAsync(); }
    if(onIntroCancel) onIntroCancel();
  };

  const renderNameTag = (player, color, rotation, isInner = false) => (
    <View style={[styles.nameTag, { transform: [{ rotate: rotation }] }, isInner && { marginTop: -110 }]}>
      <Text style={[styles.nameText, { color: color }]} numberOfLines={1}>{player.displayName || player.name}</Text>
      <View style={styles.tagDetails}>
        <Text style={{ fontSize: 16 }}>{player.flag}</Text>
        <Text style={styles.ageText}>{player.age}</Text>
      </View>
    </View>
  );

  const openPlayerDetail = (player) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDetailPlayer(player);
  };

  const winPct = (player) => {
    const total = player.totalMatches ?? 0;
    if (total === 0) return '--';
    const w = player.wins ?? 0;
    return `${Math.round((w / total) * 100)}%`;
  };

  return (
    <View style={styles.container}>
      <Pressable style={styles.backButton} onPress={handleCancel}>
        <Ionicons name="arrow-back" size={28} color="#fff" />
      </Pressable>

      {/* YENİ: TEPE NOKTASINDAKİ TAKIM İSİMLERİ */}
      <View style={styles.teamNamesHeader} pointerEvents="none">
        <Text style={styles.teamNameLeft}>{teamLeftName.toUpperCase()}</Text>
        <Text style={styles.teamNameRight}>{teamRightName.toUpperCase()}</Text>
      </View>

      <View style={styles.courtContainer} pointerEvents="none">
        <Image source={require('../../assets/splash-parts/field2.png')} style={styles.courtImage} resizeMode="cover" />
      </View>

      <View style={styles.centerStage}>
        
{/* SOL TAKIM (Mavi Takım) */}
<View style={styles.leftTeamContainer}>
{/* MAVİ SOL (Uzak Kenar, DIŞ OYUNCU) */}
<Animated.View style={[styles.playerWrap, styles.leftBack, { transform: [{ translateX: leftPlayer2X }] }]}>
            <Pressable onPress={() => openPlayerDetail(teamLeft[1])}>
              <Image source={teamLeft[1].avatar} style={styles.avatarSmall} resizeMode="contain" />
            </Pressable>
            {renderNameTag(teamLeft[1], '#00d4ff', '-4deg', false)}
          </Animated.View>
          
          {/* MAVİ SAĞ (Orta Çizgi Kenarı, İÇ OYUNCU) */}
          <Animated.View style={[styles.playerWrap, styles.leftFront, { transform: [{ translateX: leftPlayer1X }] }]}>
            <Pressable onPress={() => openPlayerDetail(teamLeft[0])}>
              <Image source={teamLeft[0].avatar} style={styles.avatarBig} resizeMode="contain" />
            </Pressable>
            {renderNameTag(teamLeft[0], '#00d4ff', '-4deg', true)}
          </Animated.View>
        </View>

        {/* SAĞ TAKIM (Kırmızı Takım) */}
        <View style={styles.rightTeamContainer}>
{/* KIRMIZI SAĞ (Uzak Kenar, DIŞ OYUNCU) */}
<Animated.View style={[styles.playerWrap, styles.rightBack, { transform: [{ translateX: rightPlayer2X }] }]}>
            <Pressable onPress={() => openPlayerDetail(teamRight[0])}>
              <Image source={teamRight[0].avatar} style={[styles.avatarSmall, { transform: [{ scaleX: -1 }] }]} resizeMode="contain" />
            </Pressable>
            {renderNameTag(teamRight[0], '#ff3366', '4deg', false)}
          </Animated.View>

          {/* KIRMIZI SOL (Orta Çizgi Kenarı, İÇ OYUNCU) */}
          <Animated.View style={[styles.playerWrap, styles.rightFront, { transform: [{ translateX: rightPlayer1X }] }]}>
            <Pressable onPress={() => openPlayerDetail(teamRight[1])}>
              <Image source={teamRight[1].avatar} style={[styles.avatarBig, { transform: [{ scaleX: -1 }] }]} resizeMode="contain" />
            </Pressable>
            {renderNameTag(teamRight[1], '#ff3366', '4deg', true)}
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

{/* SAV-45: Full-screen avatar + scrollable player info */}
<Modal visible={!!detailPlayer} transparent animationType="fade">
        <View style={styles.detailOverlay}>
          {/* ÇÖZÜM 1: Arka plana tıklandığında kapatmak için tam ekran Pressable (Kartı sarmaz, böylece scroll bozulmaz) */}
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDetailPlayer(null)} />

          {/* Kartın kendisi artık saf bir View. Scroll %100 çalışacak. */}
          <View style={[styles.detailCard, { height: '95%' }]}>
            {detailPlayer && (
              <>
                <Pressable style={styles.detailCloseBtn} onPress={() => setDetailPlayer(null)}>
                  <Ionicons name="close" size={28} color="#fff" />
                </Pressable>

                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={true}>
{/* ÇÖZÜM 3: Avatar yüksekliğini tam kart boyu (ekranın %85'i) yaparak yazıları başlangıçta gizledik */}
<View style={[styles.detailAvatarWrap, { aspectRatio: undefined, height: Dimensions.get('window').height * 0.80 }]}>
                    <Image source={detailPlayer.avatar} style={styles.detailAvatarFull} resizeMode="contain" />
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
                    <Text style={styles.detailRowValue}>—</Text>
                    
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
  
  // YENİ: Tepe Noktası Takım İsimleri
  teamNamesHeader: { position: 'absolute', top: 40, width: '100%', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: '12%', zIndex: 100 },
  teamNameLeft: { color: '#00d4ff', fontSize: 30, fontWeight: '800', fontStyle: 'italic', textShadowColor: '#000', textShadowRadius: 10 },
  teamNameRight: { color: '#ff3366', fontSize: 30, fontWeight: '800', fontStyle: 'italic', textShadowColor: '#000', textShadowRadius: 10 },

// GÜNCELLENDİ: Saha görselinin tamamını sığdırmak için 'stretch' kullanıldı ve kapsayıcı genişletildi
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
  
// GÜNCELLENDİ: Tüm oyuncular yaklaşık 50px yukarı taşındı
leftFront: { bottom: '1%', right: '8%', zIndex: 10 },  // Mavi İç (Merkez)
leftBack: { bottom: '38%', left: '3%', zIndex: 5 },    // Mavi Dış (Kenar)
rightFront: { bottom: '1%', left: '8%', zIndex: 10 },  // Kırmızı İç (Merkez)
rightBack: { bottom: '38%', right: '3%', zIndex: 5 },  // Kırmızı Dış (Kenar)

// GÜNCELLENDİ: İçtekiler %10 küçültüldü, Dıştakiler %10 büyütüldü
avatarBig: { width: 280, height: 380 }, 
avatarSmall: { width: 155, height: 210, opacity: 0.9 },
  
  nameTag: { 
    backgroundColor: '#111', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 8, 
    borderWidth: 2, borderColor: '#333', marginTop: -30, 
    shadowColor: '#000', shadowOpacity: 1, shadowRadius: 10, alignItems: 'center',
    maxWidth: 160
  },
  nameText: { fontSize: 18, fontWeight: '900', textTransform: 'uppercase' },
  tagDetails: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  ageText: { color: '#aaa', fontSize: 13, fontWeight: 'bold' },

  vsContainer: { position: 'absolute', alignSelf: 'center', zIndex: 100, marginTop: -20 },
  introVsDiamond: { width: 80, height: 80, backgroundColor: '#000', transform: [{ rotate: '45deg' }], justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },
  vsText: { color: '#ccff00', fontSize: 32, fontWeight: '900', fontStyle: 'italic', transform: [{ rotate: '-45deg' }] },
  introGoButtonWrap: { position: 'absolute', bottom: -80, alignSelf: 'center', zIndex: 11 },
  
  // DÜZELTME: GO butonunun yazısı taşmasın (wrap yapmasın) diye ayarlandı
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
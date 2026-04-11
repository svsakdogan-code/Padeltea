/**
 * PadelTea - Firebase Cloud Functions
 * İçerik:
 * 1. Yapay Zeka Avatar Üretici (Replicate)
 * 2. Push Bildirimleri (Arkadaşlık ve Davet İstekleri)
 * 3. Maç Sonu TrueSkill Güncellemesi
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
const { Expo } = require("expo-server-sdk");
const uuidv4 = require("uuid-v4");
const Replicate = require("replicate"); 
const trueskill = require("trueskill");

// ==========================================
// 0. FİREBASE & EXPO BAŞLATMA
// ==========================================
if (!admin.apps.length) {
  admin.initializeApp();
}
const db = admin.firestore();
const expo = new Expo();

// ==========================================
// 1. YAPAY ZEKA AVATAR ÜRETİCİSİ (V2)
// ==========================================
exports.generatePlayerAvatar = onCall({ cors: true, maxInstances: 1, timeoutSeconds: 300 }, async (request) => {
  const uid = request.auth ? request.auth.uid : request.data.uid;
  
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Giriş yapmanız gerekiyor.');
  }

  const selfieUrl = request.data.selfieUrl;
  const REPLICATE_API_TOKEN = process.env.REPLICATE_API_TOKEN; 

  if (!REPLICATE_API_TOKEN) {
    console.error("Replicate API Token bulunamadı!");
    throw new HttpsError('internal', 'Sunucu yapılandırma hatası: API Token eksik.');
  }

  try {
    console.log(`Avatar üretimi başladı. Kullanıcı: ${uid}`);

    const replicate = new Replicate({
      auth: REPLICATE_API_TOKEN,
    });

    const output = await replicate.run(
      "minimax/image-01",
      {
        input: {
          prompt: "A highly detailed 3D Pixar style cartoon character of a person playing padel, holding a padel racket, solid white background, vivid colors, masterpiece, 8k resolution",
          subject_reference: selfieUrl,
          aspect_ratio: "1:1",
          number_of_images: 1,
          prompt_optimizer: true
        }
      }
    );

    const aiImageUrl = output[0].url ? output[0].url().href : output[0];
    console.log("1. Adım Tamamlandı: Resim çizildi. Arka plan siliniyor...");

    const transparentOutput = await replicate.run(
      "851-labs/background-remover:a029dff38972b5fda4ec5d75d7d1cd25aeff621d2cf4946a41055d7db66b80bc",
      {
        input: {
          image: aiImageUrl,
          format: "png",
          reverse: false,
          threshold: 0,
          background_type: "rgba"
        }
      }
    );

    const finalImageUrl = transparentOutput;
    console.log("2. Adım Tamamlandı: Arka plan silindi.");

    const imageResponse = await fetch(finalImageUrl);
    if (!imageResponse.ok) throw new Error("Yapay zeka resmi oluşturdu ama indirilemedi.");
    const aiImageBuffer = await imageResponse.arrayBuffer();
    
    const bucket = admin.storage().bucket();
    const fileName = `ai_avatars/${uid}.png`;
    const file = bucket.file(fileName);
    const downloadToken = uuidv4();

    await file.save(Buffer.from(aiImageBuffer), {
      metadata: {
        contentType: 'image/png',
        metadata: {
          firebaseStorageDownloadTokens: downloadToken
        }
      }
    });

    const finalUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(fileName)}?alt=media&token=${downloadToken}`;

    await db.collection("users").doc(uid).update({
      aiAvatarUrl: finalUrl
    });

    return { success: true, aiAvatarUrl: finalUrl };

  } catch (error) {
    console.error("Replicate Hatası:", error);
    throw new HttpsError('internal', error.message);
  }
});


// ==========================================
// 2. YENİ İSTEK VEYA MAÇ DAVETİ BİLDİRİMİ (V2)
// ==========================================
exports.onFriendRequestCreated = onDocumentCreated('friendRequests/{requestId}', async (event) => {
    const snap = event.data;
    if (!snap) return null;

    const data = snap.data();
    const receiverId = data.receiverId;
    const senderName = data.senderName;
    const type = data.type; 

    try {
      const userDoc = await db.collection('users').doc(receiverId).get();
      if (!userDoc.exists) return null;

      const pushToken = userDoc.data().expoPushToken;

      if (!pushToken || !Expo.isExpoPushToken(pushToken)) {
        console.log(`Push token bulunamadı veya geçersiz: ${receiverId}`);
        return null;
      }

      let title = '';
      let body = '';

      if (type === 'match_invite') {
        title = '🎾 Yeni Maç Daveti!';
        body = `${senderName} seni canlı bir maçı izlemeye davet ediyor!`;
      } else {
        title = '👥 Yeni Arkadaşlık İsteği';
        body = `${senderName} sana arkadaşlık isteği gönderdi.`;
      }

      await expo.sendPushNotificationsAsync([{
        to: pushToken,
        sound: 'default',
        title: title,
        body: body,
        channelId: 'default',
        data: { route: 'LobbyScreen', tab: 'requests' } 
      }]);

      console.log('Bildirim başarıyla gönderildi!');
    } catch (error) {
      console.error('Bildirim gönderilirken hata:', error);
    }
    return null;
});


// ==========================================
// 3. İSTEK KABUL EDİLDİĞİNDE BİLDİRİM (V2)
// ==========================================
exports.onFriendRequestUpdated = onDocumentUpdated('friendRequests/{requestId}', async (event) => {
    const snap = event.data;
    if (!snap) return null;

    const before = snap.before.data();
    const after = snap.after.data();

    if (before.status === 'pending' && after.status === 'accepted') {
      const senderId = after.senderId; 
      const receiverName = after.receiverName; 

      try {
        const userDoc = await db.collection('users').doc(senderId).get();
        if (!userDoc.exists) return null;

        const pushToken = userDoc.data().expoPushToken;

        if (!pushToken || !Expo.isExpoPushToken(pushToken)) return null;

        await expo.sendPushNotificationsAsync([{
          to: pushToken,
          sound: 'default',
          title: '✅ İstek Kabul Edildi!',
          body: `${receiverName} artık arkadaş listende!`,
          channelId: 'default',
        }]);
      } catch (error) {
        console.error('Kabul bildirimi gönderilirken hata:', error);
      }
    }
    return null;
});


// ============================================================================
// 4. PADEL SEVİYE VE RANKING HESAPLAYICI (TRUESKILL + PADELTEA ÇARPANLARI)
// ============================================================================
const DEFAULT_MU = 25.0;
const DEFAULT_SIGMA = 8.333;
const GHOST_MU = 20.0;
const GHOST_SIGMA = 0.1;

const calculatePadelLevel = (mu) => {
  let level = (mu - 10) / 6;
  level = Math.max(0.0, Math.min(7.0, level));
  return parseFloat(level.toFixed(1));
};

exports.calculateMatchRanking = functions.firestore
  .document("completedMatches/{matchId}")
  .onCreate(async (snap, context) => {
    const matchData = snap.data();
    if (matchData.processed) return null;

    const { blue1, blue2, red1, red2, winner } = matchData;
    if (winner !== "blue" && winner !== "red") return null;

    const sportMode = matchData.sportMode === "tennis" ? "tennis" : "padel";
    const singles = matchData.matchType === "singles";
    const statsPrefix = sportMode === "tennis" ? "tennisStats" : "padelStats";

    const readTrueSkillForSport = (data) => {
      if (!data) return [DEFAULT_MU, DEFAULT_SIGMA];
      const nested = data[statsPrefix];
      const nestedTs = nested && typeof nested === "object" ? nested.trueSkill : null;
      if (nestedTs && Number.isFinite(Number(nestedTs.mu))) {
        const mu = Number(nestedTs.mu);
        const sigma = Number(nestedTs.sigma);
        return [
          mu,
          Number.isFinite(sigma) ? sigma : DEFAULT_SIGMA,
        ];
      }
      if (sportMode === "padel") {
        const legacyTs = data.trueSkill;
        if (legacyTs && Number.isFinite(Number(legacyTs.mu))) {
          const mu = Number(legacyTs.mu);
          const sigma = Number(legacyTs.sigma);
          return [
            mu,
            Number.isFinite(sigma) ? sigma : DEFAULT_SIGMA,
          ];
        }
      }
      return [DEFAULT_MU, DEFAULT_SIGMA];
    };

    const getUserData = async (username) => {
      if (!username) return { ref: null, skill: [GHOST_MU, GHOST_SIGMA], data: null };
      const userSnap = await db.collection("users").where("username", "==", username).limit(1).get();
      if (userSnap.empty) return { ref: null, skill: [GHOST_MU, GHOST_SIGMA], data: null };

      const docSnap = userSnap.docs[0];
      const data = docSnap.data();
      const skill = readTrueSkillForSport(data);
      return {
        ref: docSnap.ref,
        skill,
        data,
      };
    };

    try {
      const blueRank = winner === "blue" ? 1 : 2;
      const redRank = winner === "red" ? 1 : 2;

      let players;
      if (singles) {
        const [b1, r1] = await Promise.all([getUserData(blue1), getUserData(red1)]);
        players = [
          { ref: b1.ref, skill: b1.skill.slice(), rank: blueRank, data: b1.data, team: "blue" },
          { ref: r1.ref, skill: r1.skill.slice(), rank: redRank, data: r1.data, team: "red" },
        ];
      } else {
        const [b1, b2, r1, r2] = await Promise.all([
          getUserData(blue1),
          getUserData(blue2),
          getUserData(red1),
          getUserData(red2),
        ]);
        players = [
          { ref: b1.ref, skill: b1.skill.slice(), rank: blueRank, data: b1.data, team: "blue" },
          { ref: b2.ref, skill: b2.skill.slice(), rank: blueRank, data: b2.data, team: "blue" },
          { ref: r1.ref, skill: r1.skill.slice(), rank: redRank, data: r1.data, team: "red" },
          { ref: r2.ref, skill: r2.skill.slice(), rank: redRank, data: r2.data, team: "red" },
        ];
      }

      const originalMUs = players.map((p) => p.skill[0]);

      trueskill.AdjustPlayers(players);

      let multiplier = 1.0;

      const numLeftSets = Number(matchData.leftSets) || 0;
      const numRightSets = Number(matchData.rightSets) || 0;
      const totalSets = numLeftSets + numRightSets;

      const numLeftGames = Number(matchData.leftGames) || 0;
      const numRightGames = Number(matchData.rightGames) || 0;
      const totalGames = numLeftGames + numRightGames;

      if (totalSets <= 1) {
        multiplier *= 0.5;
      }

      if (totalSets > 1) {
        const setDiff = Math.abs(numLeftSets - numRightSets);
        if (setDiff >= 2) {
          multiplier *= 1.2;
        } else if (setDiff === 1) {
          multiplier *= 0.9;
        }
      }

      if (totalGames > 0) {
        const winnerGames = winner === "blue" ? numLeftGames : numRightGames;
        const dominanceRatio = winnerGames / totalGames;
        const dominanceBonus = 0.5 + dominanceRatio;
        multiplier *= dominanceBonus;
      }

      multiplier = Math.max(0.1, Math.min(multiplier, 2.5));

      const batch = db.batch();

      const updateUser = async (p, index) => {
        if (!p.ref) return;

        const oldMu = originalMUs[index];
        const calculatedNewMu = p.skill[0];
        const rawDelta = calculatedNewMu - oldMu;
        const finalMu = oldMu + (rawDelta * multiplier);
        const finalSigma = p.skill[1];

        const newLevel = calculatePadelLevel(finalMu);

        const isWinner = p.rank === 1;
        const isBlueTeam = p.team === "blue";

        let earnedXp = 50;
        if (isWinner) earnedXp += 100;

        const mySets = isBlueTeam ? numLeftSets : numRightSets;
        const myGames = isBlueTeam ? numLeftGames : numRightGames;

        earnedXp += mySets * 25;
        earnedXp += myGames * 10;

        const oldData = p.data || {};
        const prevNested =
          oldData[statsPrefix] && typeof oldData[statsPrefix] === "object" ? oldData[statsPrefix] : {};

        let oldXp = Number(prevNested.xp);
        if (!Number.isFinite(oldXp)) {
          oldXp = sportMode === "padel" ? Number(oldData.xp) || 0 : 0;
        }

        const newXp = oldXp + earnedXp;
        const newPlayerLevel = Math.floor(newXp / 500) + 1;

        let prevWins = Number(prevNested.wins);
        if (!Number.isFinite(prevWins)) {
          prevWins = sportMode === "padel" ? Number(oldData.wins) || 0 : 0;
        }
        let prevLosses = Number(prevNested.losses);
        if (!Number.isFinite(prevLosses)) {
          prevLosses = sportMode === "padel" ? Number(oldData.losses) || 0 : 0;
        }
        let prevSportMatches = Number(prevNested.matchesPlayed);
        if (!Number.isFinite(prevSportMatches)) prevSportMatches = 0;

        const newWins = isWinner ? prevWins + 1 : prevWins;
        const newLosses = isWinner ? prevLosses : prevLosses + 1;
        const newSportMatches = prevSportMatches + 1;
        const playedForRate = newWins + newLosses;
        const newWinRate = playedForRate > 0 ? newWins / playedForRate : 0;

        const oldStats = oldData.stats || {};
        const oldWinStreak = oldStats.currentWinStreak || 0;
        const newWinStreak = isWinner ? oldWinStreak + 1 : 0;
        const newHighestStreak = Math.max(oldStats.highestWinStreak || 0, newWinStreak);
        const newTotalMatches = (oldStats.totalMatches || 0) + 1;

        const matchDuration =
          matchData.endTime && matchData.startTime
            ? matchData.endTime - matchData.startTime
            : 0;
        const newTotalPlayTime = (oldStats.totalPlayTimeMs || 0) + matchDuration;

        const achievements = Array.isArray(oldData.achievements) ? [...oldData.achievements] : [];
        const unseenAchievements = Array.isArray(oldData.unseenAchievements) ? [...oldData.unseenAchievements] : [];
        const newlyUnlocked = [];
        const now = Date.now();

        const unlockIfNew = (id, tier, title) => {
          if (achievements.find((a) => a.id === id && a.tier === tier)) return;
          achievements.push({ id, tier, unlockedAt: now });
          unseenAchievements.push({ id, tier });
          newlyUnlocked.push({ id, tier, title });
        };

        if (newTotalMatches >= 10) {
          unlockIfNew("kortlarin_mudavimi", 1, "Kortların Müdavimi I");
        }
        if (newTotalMatches >= 50) {
          unlockIfNew("kortlarin_mudavimi", 2, "Kortların Müdavimi II");
        }
        if (newTotalMatches >= 200) {
          unlockIfNew("kortlarin_mudavimi", 3, "Kortların Müdavimi III");
        }

        if (newWinStreak >= 3) {
          unlockIfNew("yenilmez_armada", 1, "Yenilmez Armada I");
        }
        if (newWinStreak >= 5) {
          unlockIfNew("yenilmez_armada", 2, "Yenilmez Armada II");
        }
        if (newWinStreak >= 10) {
          unlockIfNew("yenilmez_armada", 3, "Yenilmez Armada III");
        }

        if (newlyUnlocked.length > 0 && oldData.expoPushToken && Expo.isExpoPushToken(oldData.expoPushToken)) {
          for (const u of newlyUnlocked) {
            try {
              await expo.sendPushNotificationsAsync([{
                to: oldData.expoPushToken,
                sound: "default",
                title: "🏆 Yeni Başarım Kazanıldı!",
                body: `Tebrikler! ${u.title} rozetinin kilidini açtın.`,
                channelId: "default",
                data: { route: "LobbyScreen", type: "achievement_unlocked", achievementId: u.id, tier: u.tier },
              }]);
            } catch (err) {
              console.error("Başarım bildirimi gönderilirken hata:", err);
            }
          }
        }

        const nestedUpdates = {
          [`${statsPrefix}.trueSkill.mu`]: finalMu,
          [`${statsPrefix}.trueSkill.sigma`]: finalSigma,
          [`${statsPrefix}.level`]: newLevel,
          [`${statsPrefix}.xp`]: newXp,
          [`${statsPrefix}.gamificationLevel`]: newPlayerLevel,
          [`${statsPrefix}.matchesPlayed`]: newSportMatches,
          [`${statsPrefix}.wins`]: newWins,
          [`${statsPrefix}.losses`]: newLosses,
          [`${statsPrefix}.winRate`]: newWinRate,
        };

        const rootUpdates = {
          lastMatchTime: Date.now(),
          "stats.totalMatches": newTotalMatches,
          "stats.currentWinStreak": newWinStreak,
          "stats.highestWinStreak": newHighestStreak,
          "stats.totalPlayTimeMs": newTotalPlayTime,
          achievements,
          unseenAchievements,
        };

        if (sportMode === "padel") {
          batch.update(p.ref, {
            ...nestedUpdates,
            ...rootUpdates,
            "trueSkill.mu": finalMu,
            "trueSkill.sigma": finalSigma,
            padelLevel: newLevel,
            xp: newXp,
            level: newPlayerLevel,
          });
        } else {
          batch.update(p.ref, {
            ...nestedUpdates,
            ...rootUpdates,
            tennisLevel: newLevel,
          });
        }
      };

      for (let i = 0; i < players.length; i++) {
        await updateUser(players[i], i);
      }

      batch.update(snap.ref, { processed: true });

      await batch.commit();
      console.log(
        `Match ${context.params.matchId} [${sportMode}${singles ? " singles" : " doubles"}] rankings updated, multiplier x${multiplier.toFixed(2)}`,
      );
      return null;
    } catch (error) {
      console.error("Ranking hesaplama hatası:", error);
      return null;
    }
  });
// ============================================================================
// 5. İNAKTİFLİK ERİMESİ (DECAY SYSTEM) - Her Gece Çalışır
// ============================================================================
exports.inactivityDecay = functions.pubsub.schedule("every 24 hours").onRun(async () => {
  const DECAY_DAYS = 30;
  const now = Date.now();
  const decayThreshold = now - DECAY_DAYS * 24 * 60 * 60 * 1000;

  try {
    const usersSnap = await db.collection("users").get();
    let batch = db.batch();
    let batchCount = 0;
    let totalUpdated = 0;
    const MAX_OPS_PER_BATCH = 450;

    const commitBatch = async () => {
      if (batchCount === 0) return;
      await batch.commit();
      totalUpdated += batchCount;
      batch = db.batch();
      batchCount = 0;
    };

    for (const docSnap of usersSnap.docs) {
      const data = docSnap.data();
      if (!data.trueSkill || data.padelLevel === undefined || data.padelLevel === null) continue;

      const lastMatchTime = data.lastMatchTime || 0;

      if (lastMatchTime > 0 && lastMatchTime < decayThreshold) {
        let mu = Number(data.trueSkill.mu);
        let sigma = Number(data.trueSkill.sigma);
        if (!Number.isFinite(mu) || !Number.isFinite(sigma)) continue;

        if (mu > 25.0) {
          mu = Math.max(25.0, mu - 0.05);
        }

        sigma = Math.min(8.333, sigma + 0.02);

        const newLevel = calculatePadelLevel(mu);

        batch.update(docSnap.ref, {
          "trueSkill.mu": mu,
          "trueSkill.sigma": sigma,
          padelLevel: newLevel,
        });

        batchCount++;
        if (batchCount >= MAX_OPS_PER_BATCH) {
          await commitBatch();
        }
      }
    }

    await commitBatch();

    if (totalUpdated > 0) {
      console.log(`${totalUpdated} inaktif oyuncunun seviyesi eritildi.`);
    }
    return null;
  } catch (error) {
    console.error("Decay sistemi hatası:", error);
    return null;
  }
});
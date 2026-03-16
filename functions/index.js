const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
const { Expo } = require("expo-server-sdk");
const uuidv4 = require("uuid-v4");
const Replicate = require("replicate"); 

// Firebase Admin'i başlat
if (!admin.apps.length) {
  admin.initializeApp();
}

// Expo Bildirim Aracını Başlat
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

    await admin.firestore().collection("users").doc(uid).update({
      aiAvatarUrl: finalUrl
    });

    return { success: true, aiAvatarUrl: finalUrl };

  } catch (error) {
    console.error("Replicate Hatası:", error);
    throw new HttpsError('internal', error.message);
  }
});


// ==========================================
// 2. YENİ İSTEK VEYA MAÇ DAVETİ (V2)
// ==========================================
exports.onFriendRequestCreated = onDocumentCreated('friendRequests/{requestId}', async (event) => {
    const snap = event.data;
    if (!snap) return null;

    const data = snap.data();
    const receiverId = data.receiverId;
    const senderName = data.senderName;
    const type = data.type; 

    try {
      const userDoc = await admin.firestore().collection('users').doc(receiverId).get();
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
        data: { route: 'LobbyScreen', tab: 'requests' } 
      }]);

      console.log('Bildirim başarıyla gönderildi!');
    } catch (error) {
      console.error('Bildirim gönderilirken hata:', error);
    }
    return null;
});


// ==========================================
// 3. İSTEK KABUL EDİLDİĞİNDE (V2)
// ==========================================
exports.onFriendRequestUpdated = onDocumentUpdated('friendRequests/{requestId}', async (event) => {
    const snap = event.data;
    if (!snap) return null;

    const before = snap.before.data();
    const after = snap.after.data();

    // Sadece status 'pending' -> 'accepted' olursa çalışsın
    if (before.status === 'pending' && after.status === 'accepted') {
      const senderId = after.senderId; 
      const receiverName = after.receiverName; 

      try {
        const userDoc = await admin.firestore().collection('users').doc(senderId).get();
        if (!userDoc.exists) return null;

        const pushToken = userDoc.data().expoPushToken;

        if (!pushToken || !Expo.isExpoPushToken(pushToken)) return null;

        await expo.sendPushNotificationsAsync([{
          to: pushToken,
          sound: 'default',
          title: '✅ İstek Kabul Edildi!',
          body: `${receiverName} artık arkadaş listende!`,
        }]);
      } catch (error) {
        console.error('Kabul bildirimi gönderilirken hata:', error);
      }
    }
    return null;
});
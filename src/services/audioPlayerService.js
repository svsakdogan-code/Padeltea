// src/services/audioPlayerService.js
import { Audio } from 'expo-av';
import { SoundMap } from './soundDictionary';

// Sesleri uca uca çalmamızı sağlayan fonksiyon
export const playAudioSequence = async (keys, langCode) => {
  // Sistem dilini klasör yapısına uyarlıyoruz (örn: 'en-US' -> 'en')
  const lang = langCode.substring(0, 2).toLowerCase(); 
  let hasMissingAudio = false;

  for (const key of keys) {
    const soundAsset = SoundMap[lang]?.[key];
    
    // Eğer o sese ait bir MP3 yoksa, döngüyü kır ve 'eksik' raporu ver
    if (!soundAsset) {
      console.log(`Eksik Ses Dosyası: Dil=${lang}, Key=${key}`);
      hasMissingAudio = true;
      break; 
    }

    try {
      const { sound } = await Audio.Sound.createAsync(soundAsset);
      await sound.playAsync();
      
      // Sesin bitmesini bekle
      await new Promise((resolve) => {
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.didJustFinish) {
            sound.unloadAsync(); // Hafızayı temizle
            resolve();
          }
        });
      });

      // İki ses arasına (Örn: On beş... Otuz) 300ms doğal nefes boşluğu ekle
      await new Promise(r => setTimeout(r, 300)); 
    } catch (error) {
      console.log("Ses çalınırken hata oluştu:", error);
      hasMissingAudio = true;
      break;
    }
  }

  // Eğer tüm sesler başarıyla çalındıysa true döner. 
  // Eksik varsa false döner ki eski Siri sistemi devreye girebilsin.
  return !hasMissingAudio; 
};
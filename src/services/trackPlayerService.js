module.exports = async function() {
  const TrackPlayer = require('react-native-track-player').default;

  // İşletim sistemine bu tuşları desteklediğimizi kanıtlıyoruz:
  TrackPlayer.addEventListener('remote-play', () => TrackPlayer.play());

  // Geri Al (Undo) tuşuna basıldığında müzik durmasın, hep aktif kalsın!
  TrackPlayer.addEventListener('remote-pause', () => TrackPlayer.play());

  // UI tarafına (MatchScreen) sinyal gitsin diye burada boş yakalıyoruz
  TrackPlayer.addEventListener('remote-next', () => {});
  TrackPlayer.addEventListener('remote-previous', () => {});
};

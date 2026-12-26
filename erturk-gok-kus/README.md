# TR www ertürk gök kuş

[Oyunu GitHub Pages üzerinde aç](https://erenuss.github.io/Yaman-n-oyunlar-/erturk-gok-kus/)

1.657 uçak, dünya haritası, kabin, şehir ve uzay uçuşları bulunan Türkçe tarayıcı oyunu.
Bu sürümde yenilenen hangar, gün batımı / yağmur / gece uçuşları ve F2 fotoğraf modu bulunur.
Gelişmiş gerçekçilik paketi motor gecikmesini, fren sıcaklığını, lastik tutuşunu ve süspansiyonu modeller.
Kokpit simülasyonu; alt gösterge paneli, sade uçuş şeridi, altı kamera ve yakınlaştırma içerir.
Modül dosyaları ve açıklamaları `source/` klasöründedir.
Uçuş ayarlarında otomatik çarpışma eğlence modu açılıp kapatılabilir.
Uçak görselleri ve uçuş değerleri oyun için sadeleştirilmiştir.

## Oynama

GitHub Pages bağlantısını aç, bir uçak seç ve uçuşu başlat. W/S gaz, ok tuşları uçuş,
G iniş takımı, V flap, B fren, C kamera, F2 fotoğraf, Esc duraklatma.
1–6 kamera açıları, F3 bilgi şeridi, Home bakışı sıfırlama, + / − yakınlaştırma.
Tüm kontroller oyunun Kontroller menüsündedir. Kayıtlar tarayıcıda tutulur.

## Çok oyunculu sunucu

GitHub Pages yalnızca statik dosyaları barındırır; bu bağlantıda oyun tek oyunculudur.
Sohbet, arkadaş davetleri ve ortak kokpit için bu klasörde Node.js 22 veya üstüyle:

```sh
npm start
```

Sunucunun yazdırdığı adresi kullanın. Aynı Wi-Fi'daki arkadaşlara yerel ağ adresini verin.
Farklı ağlardan oynamak için sunucuyu HTTPS arkasında ayrıca barındırmak gerekir.
FLIGHT_PORT varsayılan 8765 portunu değiştirir. Güvenilir ters vekil arkasında
FLIGHT_TRUST_PROXY=1 kullanılabilir. Oda ve mesajlar bellekte tutulur, sunucu kapanınca silinir.
Mikrofon ve kamera özellikleri güvenli bağlantı ve oyuncunun iznini gerektirir.

## Paket biçimi

`game.*.bin` dosyaları güncel oyunun gzip ile sıkıştırılmış HTML kaynağının parçalarıdır.
Başlatıcı bunları birleştirir, SHA-256 değerlerini kontrol eder ve tarayıcıda açar.
Oyun, kaynak JavaScript/CSS ve görselleriyle bu HTML içinde bulunur. Dosyalar şifreli değildir.
manifest.json içinde kaynak sürümü, boyutlar ve doğrulama değerleri bulunur.
Güncel Chrome, Firefox veya Safari gibi gzip DecompressionStream destekleyen bir tarayıcı gerekir.
Kaynağı yerelde çıkarmak için:

```sh
node -e "const fs=require('fs'),z=require('zlib'),m=require('./manifest.json');fs.writeFileSync('game-source.html',z.gunzipSync(Buffer.concat(m.parts.map(p=>fs.readFileSync(p.path)))));"
```

## Veri kaynağı

Yeni uçak adları FAA kayıt kataloğundan, havalimanı verileri oyun içindeki kaynak bağlantılarından derlenmiştir.
Bu depo diğer uçuş oyunlarının ticari dosyalarını içermez. Marka ve model adları ilgili sahiplerine aittir.

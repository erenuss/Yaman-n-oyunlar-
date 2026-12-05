# PiAtlas

GitHub Pages, `piatlas/` dizinini statik olarak yayınlar. Aramalar bir Web Worker içinde yürür. Herhangi bir arama hizmetine sayı gönderilmez.

`assets/full/` iki tür veri içerir. `block-NNN.bin` dosyaları beşer milyon ondalık basamak içerir. Altı haneye kadar olan diziler ve 1800–2199 arasındaki geçerli tarihler (`GGAAYYYY` ve `YYYYAAGG`) doğrudan indekslenmiştir. Diğer diziler arşiv bloklarında sırayla aranır. Tüm `.bin` dosyaları gzip biçimindedir. Kısa dizi indeksindeki her kayıt iki 32 bit little-endian alan içerir. Bunlar birden başlayan konum ve eşleşme sayısıdır. Tarih kayıtları aynı alanları, önlerinde 32 bit tarih koduyla saklar. Konum 0, eşleşme bulunmadığını gösterir.

Bir milyar basamak, [MIT SIPB arşivinden](https://stuff.mit.edu/afs/sipb/contrib/pi/pi-billion.txt) alınmıştır. Başındaki `3.` kaldırıldıktan sonraki ASCII verisinin SHA-256 değeri `ef0a513ee398d5dbe1ed6994c222e03a16fcfe91f5de685691953d35961798e5` şeklindedir.

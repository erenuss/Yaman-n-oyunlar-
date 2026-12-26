# Gök Kuş gerçekçilik modülleri

Uçuş hazırlığında **Ayrıntılı simülasyon** ve **Gelişmiş gerçekçilik paketi** açıkken çalışır.
**Kolay uçuş** mevcut yardım seviyesini korur. Paket ayrı olarak kapatılabilir.

- `dist/flight-dynamics.js`: jet / pervaneli motor gaz tepkisi, Mach sürükleme artışı, yatışta ek indüklenmiş sürükleme ve yüksek hücum açısında titreşim.
- `dist/ground-dynamics.js`: iniş takımı amortisörü, teker dönüşünün hızlanması, fren enerjisi / sıcaklığı / soğuması, sıcak frenlerde performans kaybı, ıslak pist tutuşu ve lastik aşınması.
- `dist/realism.js`: atmosfer, uçuş yükü, yakıt, kaldırma ve mevcut ayrıntılı uçuş modeline bağlantı.

Motor yüzdesi, fren sıcaklığı ve lastik durumu uçuş içindeki **Uçuş hizmetleri** menüsünde görülebilir.
Kayma önleme uçuş hazırlığında açılıp kapatılır. Hasarlı gövdeyle uçmaya izin veren otomatik çarpışma seçeneği ayrı bir eğlence modudur.
Sıcaklık, lastik aşınması ve amortisör durumu kayıt / yükleme ve ortak kokpit durumuna dahildir.

Dosyalar bu oyun için yazılmış özgün kodlardır. Motor süreleri, fren ısı kapasitesi, lastik basıncı ve kanat oranları sınıf bazında oyun varsayımlarıdır; üreticiye ait birebir performans dosyaları değildir.

Modelin genel fizik dayanakları:

- NASA Glenn: [sürükleme denklemi](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) ve [indüklenmiş sürükleme katsayısı](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/induced-drag-coefficient/).
- FAA: [AC 91-79A, değişiklik 2](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_91-79A_Chg_2.pdf), dinamik suda kızaklama için lastik basıncına bağlı hız yaklaşımı.

Testler kuru / ıslak / sıcak fren duruşunu, lastik aşınmasını, süspansiyonun sönmesini, motor gecikmesini, kayıtları, ortak kokpiti ve farklı fizik adımlarını karşılaştırır.

## Simülatör görünümü

`dist/simulator-view.js` özgün bir kokpit sunumu ekler. Ana sayfadaki **Kokpit simülasyonu**, Boeing 737 ile ayrıntılı fizik ve açık havayı hazırlar; otomatik çarpışma eğlence modu bu hazır uçuşta kapalıdır.

**Odaklı görünüm** göstergeleri alt panele yerleştirir. **Sistemler** gaz, flap, takım ve diğer kokpit kumandalarını açar; **Araçlar** uçuşun diğer işlevlerini gösterir. Klasik yerleşim görünüm düğmesinden seçilebilir.

- **1–6:** pilot, takip, dış, sol kanat, sağ kanat, kule kameraları.
- **F3:** IAS / irtifa / yön / dikey hız / yer hızı bilgi şeridi.
- **Fare tekerleği veya + / −:** yakınlaştırma. **Home:** bakışı ve yakınlığı sıfırlama.
- Kokpitte sürükleyerek etrafa bakılır. Bakış hareketi yumuşatılır.

Kamera tercihleri oyuncunun kendi görünümünü etkiler. Fotoğraf, kabin, şehir, kayıtlar ve ortak kokpit işlevleri korunur. Bu arayüz ve dosyaları oyun için yazılmıştır; Aerofly dosyaları kullanılmaz.

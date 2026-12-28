# Mikro İfade

Meta Ray-Ban Display için kişisel deneme uygulaması. Karşıdaki yüzü okur, 500 ms'den kısa hareketleri
ayırır ve ekranda duygu izi, süre (ms) ve olası yorum olarak gösterir.

## Bilgisayarda hemen dene (Meta hesabı gerekmez)
1. Node.js kurulu olsun, bu klasörde `node sunucu.mjs` çalıştır.
2. http://localhost:8080/bilgisayar.html adresini Chrome'da aç, "Bu bilgisayarın kamerasıyla dene"ye bas.
3. İlk 20 saniye normal konuş (öğrenme), sonra kısa ifadeler yap.

## Gözlükte
1. `site/` klasörünü HTTPS veren herhangi bir statik barındırmaya koy.
2. Wearables Developer Center'da hesabını doğrula, kendi Meta hesabını bağla.
3. Meta AI uygulaması > Settings > App Info: sürüm numarasına 5 kez dokun, Geliştirici Modu'nu aç.
4. Uygulamanın adresini Meta AI uygulamasından ekle, gözlükte aç, "Başlat".
Kare hızı 15'in altında kalırsa "Bilgisayarda hesapla"yı seç, gözlükteki kodu `bilgisayar.html`e yaz.

## Soru modu
Canlı ekranda "Soru modu"nu aç. Önce cevabını bildiğin iki soru sor, sonra asıl sorulara geç. Her sorun biter bitmez çimdikle
(bilgisayarda Enter). Son 1 saniyeden başlayarak tepkiyi, bakışı, kaşı ve cevabın kaç saniyede başladığını okur.
"Şüphe" kişinin kendi normalinden sapmadır, yalan kanıtı değildir: yalanı gösteren güvenilir bir yüz işareti bilinmiyor (PMC7767987).

## Parçalar
- `site/soru.js` soru modu ve üç gösterge, `site/soruEkran.js` ekranları
- `site/engine.js` algılama, `site/yorum.js` metinler, `site/analiz.js` video > okuma, `site/link.js` şifreli bağ
- Testler: `npm install`, `npm test`, `npm run test:e2e` (Chrome, ffmpeg ve test videosu ister)

## Sınırlar
- Duygu adı tahmindir. Yüz hareketi ile duygu arasındaki bağ zayıf ya da orta güçtedir (Barrett ve ark. 2019, PMC6640856).
- Mikro ifadeler hem kısa hem zayıftır; 30 karede 100 ms altındakilerin bir kısmı kaçar.
- Ses ve görüntü kaydı yoktur. Bağlantı mesajları açık MQTT aracılarından uçtan uca şifreli geçer, görüntü geçmez.

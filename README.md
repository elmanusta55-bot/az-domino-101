# AZ Domino 101

Azərbaycan dilində mobil üçün hazırlanmış 101 domino prototipi. Hazırkı MVP bir nəfərin 1-3 kompüter rəqibinə qarşı oynamasını dəstəkləyir; onlayn multiplayer hələ daxil deyil.

## MVP qaydaları

- 28 daşlıq qoşa-altı dəsti istifadə olunur; hər oyunçuya 7 daş paylanır.
- Ən böyük qoşa daşı olan oyunçu başlayır. Qoşa yoxdursa, ən böyük cəmi olan daş açılır.
- Daşlar zəncirin sağ və ya sol ucundakı rəqəmə uyğun qoşulur.
- Uyğun daş yoxdursa, ehtiyatdan oynana bilən daş çıxanadək götürülür; ehtiyat bitibsə növbə ötürülür.
- Əlini ilk bitirən oyunçu rəqiblərin əlində qalan xalların cəmini qazanır. Oyunçu sayı heç bir gediş etməyə imkan vermədikdə ən az xal saxlayan qalib sayılır.
- Xalı 101-ə çatan ilk oyunçu oyunu qazanır.

Domino 101-in yerli və tətbiqlərə görə ev qaydaları fərqlənə bilər. Bu MVP həmin qaydaları başlanğıc variantı kimi götürür; hesab sistemi ayrıca funksiyalarda saxlanılır ki, sonradan dəyişmək asan olsun.

## İşə salmaq

Asılılıq tələb olunmur. Layihə qovluğunda lokal HTTP server başladın, məsələn:

```sh
python3 -m http.server 8080
```

Sonra brauzerdə `http://localhost:8080` açın. Oyun brauzerdə işləyir; Google Play üçün Android paketləmə, imzalama və mağaza materialları ayrıca mərhələdir.

## Yoxlama

```sh
node --test
```

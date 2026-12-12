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

## Rejimlər

- **DOMİNO 101:** mövcud 101 mühərriki və qaydaları qorunur.
- **TELEFON 365:** ayrıca `src/phone365.mjs` mühərriki, 28 daşlıq dəst, 2 nəfərdə 7 / 3-4 nəfərdə 5 daş, 2|3 ilə üstün açılış (yoxdursa 1|1–6|6), adi sol-sağ zəncir, bazardan bir-bir daş götürüb oynana biləni seçmək, açıq iki ucun 5 qatları, 35 ani qələbə və 365 hədəfi tətbiq edir.
- Hər iki rejimdə dörd oyunçu 2-yə-2 komanda hesabı ilə oynaya bilər.

Telefon 365 yerli məclislərdə fərqli ev qaydaları ehtiva edə bilər. Cari MVP yekun raund xallarını rəqiblərin qalan daşlarının 5-ə ən yaxın yuvarlaqlaşdırılması kimi hesablayır.

## Oyun masası yerləşdirməsi

- 101 və 365 masalarında daşlar koordinat əsaslı yığılır.
- Uzun zəncir ekran üçün avtomatik serpantin sxeminə keçir.
- Masa görüş sahəsi bir barmaqla sürüşdürülür və mouse təkəri/iki barmaq pinchi ilə yaxınlaşdırılır.
- Render döngəsindən sonra son qoyulan daş ekranın orta görünən hissəsinə uyğunlaşır.
- Rəqib daşları yalnız gizli arxa tərəflər və qalan daş sayı kimi göstərilir.
- Oynana bilən daşı toxunaraq seçmək, uyğun uc təkdirsə avtomatik qoymaq və daşı masaya sürükləyib buraxmaq mümkündür.
- Mobil, planşet və masaüstü üçün 5/10/15/20/25/28-daşlıq yerləşdirmə testləri mövcuddur.

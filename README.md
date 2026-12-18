# Heli Hava

Canlı: https://abiyevnurlan.github.io/heli-hava/

Vertolyot pilotu üçün uçuşdan əvvəl köməkçi: METAR, saatlıq model proqnozu (bulud, görünüş, yağış ehtimalı, külək), sıxlıq hündürlüyü, donma səviyyəsi, yanacaq hesabı və yoxlama siyahısı.

**Uçuş icazəsi və rəsmi meteo brifinq deyil.** Sertifikatlaşdırılmayıb.

## Mənbələr
- METAR və TAF: aviationweather.gov (NOAA), GitHub Actions təxminən 10 dəqiqədən bir götürür (GitHub planlı işləri gecikdirə bilər). Proqnoz: open-meteo.com.
- Qaydalar: ICAO Annex 2, 3, 6 (III hissə); yanacaq ehtiyatı EASA üzrə; ISO 2533. Azərbaycan AİP-i üstündür.

## İşə salmaq və test
    python -m http.server 8765
    node --test wx.test.mjs

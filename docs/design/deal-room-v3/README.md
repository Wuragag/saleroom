# Deal sayfası yeniden tasarım (v3 konsept)

Alıcının gördüğü yayınlanmış deal sayfası için araştırma raporu ve tıklanabilir konsept.
Bu klasör yalnızca tasarım belgesi. Ürün kodu (`src/`) değişmedi; canlı sayfa bugünkü hâlinde.

| Dosya | Ne |
|---|---|
| `index.html` | Türkçe rapor: rakipler, alıcı verisi, 2026–27 trendleri, ilkeler, denetim, animasyon, ayarlar, use case'ler, test sonuçları |
| `concept.html` | Konsept. Tek dosya, bağımlılık yok. 9 senaryo (teklif, MAP, toplantı özeti, onboarding, QBR, rakip kıyası, tek sayfa, tüm bloklar, stres) |
| `before-*.webp` | Bugünkü sayfanın ekran görüntüleri |
| `tests/` | Playwright testleri: `matrix.js` (her ayar × senaryo × genişlik), `hover.js` (hover ve focus durumları), `smoke.js` (etkileşimler) |

Konsepti açmak için `concept.html` dosyasını tarayıcıda açın. Rapor, sağdaki tasarım panelinden konsepte
`postMessage({theme})` ile ayar gönderir.

Testler (Playwright gerekir):

```bash
node docs/design/deal-room-v3/tests/smoke.js
node docs/design/deal-room-v3/tests/hover.js
W=1440,390,320 R=24 node docs/design/deal-room-v3/tests/matrix.js
```

Son tam tur: 10.368 render (128 ayar varyantı × 9 senaryo × 9 genişlik), 81 etkileşim turu,
1.158 hover ve focus durumu, 0 açık sorun.

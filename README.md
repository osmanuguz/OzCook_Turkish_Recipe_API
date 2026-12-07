# 🍲 OzCook Türkçe Tarif API

Türkiye'nin açık kaynaklı, hızlı ve yapılandırılmış **Türkçe Yemek Tarifleri REST API**'si.
**3.334 adet** benzersiz Türkçe tarif, otomatik besin değerleri (kalori, protein, karbonhidrat, yağ), diyet etiketleri (`vejetaryen`, `vegan`, `glutensiz`, `yuksek-protein`, `dusuk-kalori`, `pratik`) ve **"Evde Ne Var?"** malzeme eşleştirme motoru içerir.

## Hızlı Başlangıç

```bash
npm install
npm start
```

Sunucu varsayılan olarak `http://localhost:3050` adresinde başlar. Tarayıcıdan açarak canlı test ekranını kullanabilirsiniz.

## Endpoint'ler

| Metot | Yol | Açıklama |
|---|---|---|
| `GET` | `/api/v1/tarifler` | Arama (`q`), kategori, zorluk, pişirme şekli, diyet etiketi, süre, kalori ve protein filtresi |
| `GET` | `/api/v1/tarifler/malzemeyle-ara?malzemeler=domates,biber,yumurta` | Evdeki malzemelere göre uyum yüzdeli tarif eşleştirme |
| `GET` | `/api/v1/tarifler/rastgele?adet=3&kategori=Tatlı` | Rastgele tarif önerisi |
| `GET` | `/api/v1/tarifler/:id` | ID (`tr-0001`) veya slug (`sodali-kofte`) ile tek tarif detayı |
| `GET` | `/api/v1/kategoriler` | Tüm kategoriler ve tarif sayıları |
| `GET` | `/api/v1/istatistikler` | Veri seti istatistikleri |
| `POST` | `/api/v1/tarifler` | Yeni Türkçe tarif ekle (`x-api-key` opsiyonel) |
| `GET` | `/api/v1/openapi.json` | OpenAPI 3.0 şeması |

## Yayına Alma (Deploy)
- **Vercel:** `vercel --prod` (`vercel.json` hazır)
- **Render / Railway:** Start komutu `npm start`, port `PORT` ortam değişkeninden otomatik okunur.

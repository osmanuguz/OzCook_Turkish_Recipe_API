const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const fs = require('fs');
const path = require('path');
const { normalizeTr, buildSearchIndex, filterRecipes, matchByIngredients } = require('./search');
const { generateTurkishRecipeWithAI } = require('./ai-fallback');

const app = express();
const PORT = process.env.PORT || 3050;
const API_KEY = process.env.OZCOOK_API_KEY || '';

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(compression());
app.use(express.json({ limit: '1mb' }));

// Load Turkish recipe database into memory
const DATA_PATH = path.join(__dirname, '..', 'data', 'tarifler.json');
const CUSTOM_DATA_PATH = path.join(__dirname, '..', 'data', 'custom-tarifler.json');
const META_PATH = path.join(__dirname, '..', 'data', 'meta.json');

let recipes = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
if (fs.existsSync(CUSTOM_DATA_PATH)) {
  try {
    const custom = JSON.parse(fs.readFileSync(CUSTOM_DATA_PATH, 'utf8'));
    if (Array.isArray(custom)) recipes = [...custom, ...recipes];
  } catch (_) {}
}
let indexed = buildSearchIndex(recipes);
const baseMeta = fs.existsSync(META_PATH) ? JSON.parse(fs.readFileSync(META_PATH, 'utf8')) : {};

function rebuildIndex() {
  indexed = buildSearchIndex(recipes);
}

// Static docs playground
app.use(express.static(path.join(__dirname, '..', 'public')));

// 1. Health check
app.get('/api/v1/saglik', (req, res) => {
  res.json({
    durum: 'ok',
    servis: 'OzCook Türkçe Tarif API',
    versiyon: '1.0.0',
    toplamTarif: recipes.length,
    zaman: new Date().toISOString(),
  });
});

// 2. Stats & metadata
app.get('/api/v1/istatistikler', (req, res) => {
  const kategoriler = {};
  const pisirilisSekilleri = {};
  const zorluklar = {};
  for (const r of recipes) {
    kategoriler[r.kategori] = (kategoriler[r.kategori] || 0) + 1;
    pisirilisSekilleri[r.pisirilisSekli] = (pisirilisSekilleri[r.pisirilisSekli] || 0) + 1;
    zorluklar[r.zorluk] = (zorluklar[r.zorluk] || 0) + 1;
  }
  res.json({
    ...baseMeta,
    toplamTarif: recipes.length,
    kategoriler,
    pisirilisSekilleri,
    zorluklar,
  });
});

// 3. Categories list
app.get('/api/v1/kategoriler', (req, res) => {
  const counts = {};
  for (const r of recipes) {
    counts[r.kategori] = (counts[r.kategori] || 0) + 1;
  }
  const list = Object.entries(counts)
    .map(([ad, sayi]) => ({ ad, sayi }))
    .sort((a, b) => b.sayi - a.sayi);
  res.json({ toplam: list.length, kategoriler: list });
});

// 4. Random recipe(s) - "Bugün Ne Pişirsem?"
app.get('/api/v1/tarifler/rastgele', (req, res) => {
  const adet = Math.min(Math.max(Number(req.query.adet) || 1, 1), 20);
  const pool = req.query.kategori
    ? filterRecipes(indexed, { kategori: req.query.kategori })
    : recipes;

  if (pool.length === 0) {
    return res.status(404).json({ hata: 'Bu kategoride tarif bulunamadı.' });
  }

  const picked = [];
  const used = new Set();
  const maxPick = Math.min(adet, pool.length);
  while (picked.length < maxPick) {
    const idx = Math.floor(Math.random() * pool.length);
    if (!used.has(idx)) {
      used.add(idx);
      picked.push(pool[idx]);
    }
  }

  res.json({
    adet: picked.length,
    tarifler: picked,
  });
});

// 5. Pantry / Fridge ingredient matcher - "Evde Ne Var?"
app.get('/api/v1/tarifler/malzemeyle-ara', (req, res) => {
  const malzemeler = String(req.query.malzemeler || '').trim();
  if (!malzemeler) {
    return res.status(400).json({
      hata: 'En az bir malzeme belirtmelisiniz. Örnek: ?malzemeler=domates,biber,yumurta',
    });
  }
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const sonuclar = matchByIngredients(indexed, malzemeler, limit);
  res.json({
    arananMalzemeler: malzemeler.split(/[,;]+/).map((s) => s.trim()).filter(Boolean),
    toplamSonuc: sonuclar.length,
    tarifler: sonuclar,
  });
});

// 6. Search, filter & paginate recipes (with self-growing Hybrid AI Fallback!)
app.get('/api/v1/tarifler', async (req, res) => {
  const sayfa = Math.max(Number(req.query.sayfa) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);

  let filtered = filterRecipes(indexed, req.query);
  let aiUretildi = false;

  // If searched recipe doesn't exist in DB yet, generate via Gemini & cache permanently!
  const qText = String(req.query.q || '').trim();
  if (filtered.length === 0 && qText.length >= 3 && req.query.aiFallback !== 'false') {
    const aiTarif = await generateTurkishRecipeWithAI(qText, normalizeTr);
    if (aiTarif) {
      recipes.unshift(aiTarif);
      rebuildIndex();
      try {
        const existing = fs.existsSync(CUSTOM_DATA_PATH)
          ? JSON.parse(fs.readFileSync(CUSTOM_DATA_PATH, 'utf8'))
          : [];
        existing.unshift(aiTarif);
        fs.writeFileSync(CUSTOM_DATA_PATH, JSON.stringify(existing, null, 2), 'utf8');
      } catch (_) {}
      filtered = [aiTarif];
      aiUretildi = true;
    }
  }

  const toplam = filtered.length;
  const toplamSayfa = Math.max(Math.ceil(toplam / limit), 1);
  const start = (sayfa - 1) * limit;
  const items = filtered.slice(start, start + limit);

  res.json({
    toplam,
    sayfa,
    limit,
    toplamSayfa,
    aiUretildi,
    tarifler: items,
  });
});

// 7. Single recipe by ID or slug
app.get('/api/v1/tarifler/:id', (req, res) => {
  const param = String(req.params.id || '').trim().toLowerCase();
  const found = recipes.find(
    (r) => r.id.toLowerCase() === param || r.slug.toLowerCase() === param
  );
  if (!found) {
    return res.status(404).json({ hata: 'Tarif bulunamadı.', aranan: param });
  }
  res.json(found);
});

// 8. Add a new Turkish recipe (community / admin)
app.post('/api/v1/tarifler', (req, res) => {
  if (API_KEY && req.headers['x-api-key'] !== API_KEY) {
    return res.status(401).json({ hata: 'Geçersiz veya eksik x-api-key.' });
  }
  const { baslik, kategori, malzemeler, yapilis, sureDk, porsiyon, zorluk, pisirilisSekli, besinDegerleri, gorselUrl } = req.body || {};
  if (!baslik || !Array.isArray(malzemeler) || malzemeler.length === 0 || !Array.isArray(yapilis) || yapilis.length === 0) {
    return res.status(400).json({
      hata: 'baslik, malzemeler (dizi) ve yapilis (dizi) alanları zorunludur.',
    });
  }

  const slug = normalizeTr(baslik).replace(/\s+/g, '-');
  const yeniTarif = {
    id: `tr-custom-${Date.now()}`,
    slug,
    baslik: String(baslik).trim(),
    kategori: kategori || 'Ana Yemek',
    zorluk: zorluk || 'Orta',
    pisirilisSekli: pisirilisSekli || 'Ocak',
    sureDk: Number(sureDk) || 30,
    porsiyon: Number(porsiyon) || 4,
    gorselUrl: gorselUrl || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80',
    videoUrl: '',
    besinDegerleri: besinDegerleri || { kalori: 320, protein: 14, karbonhidrat: 34, yag: 14 },
    malzemeler: malzemeler.map((m) =>
      typeof m === 'string' ? { ad: m, miktar: 'Yeteri kadar' } : { ad: m.ad || '', miktar: m.miktar || '' }
    ),
    etiketler: [normalizeTr(kategori || 'ana-yemek'), 'topluluk'],
    yapilis: yapilis.map((s) => String(s).trim()),
    kaynak: 'ozcook-topluluk',
  };

  recipes.unshift(yeniTarif);
  rebuildIndex();

  try {
    const existing = fs.existsSync(CUSTOM_DATA_PATH)
      ? JSON.parse(fs.readFileSync(CUSTOM_DATA_PATH, 'utf8'))
      : [];
    existing.unshift(yeniTarif);
    fs.writeFileSync(CUSTOM_DATA_PATH, JSON.stringify(existing, null, 2), 'utf8');
  } catch (_) {}

  res.status(201).json({ mesaj: 'Tarif başarıyla eklendi.', tarif: yeniTarif });
});

// 9. OpenAPI 3.0 Spec
app.get('/api/v1/openapi.json', (req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'OzCook Türkçe Tarif API',
      version: '1.0.0',
      description: `${recipes.length} adet yapılandırılmış Türkçe yemek tarifi, besin değerleri ve malzeme eşleştirme REST API'si.`,
    },
    servers: [{ url: `http://localhost:${PORT}`, description: 'Yerel Sunucu' }],
    paths: {
      '/api/v1/tarifler': {
        get: {
          summary: 'Tarifleri ara, filtrele ve sayfala',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Arama kelimesi (Türkçe karakter duyarlı değil)' },
            { name: 'kategori', in: 'query', schema: { type: 'string' }, description: 'Ana Yemek, Tatlı, Çorba, Salata & Meze, Kahvaltılık...' },
            { name: 'zorluk', in: 'query', schema: { type: 'string', enum: ['Kolay', 'Orta', 'Zor'] } },
            { name: 'pisirilisSekli', in: 'query', schema: { type: 'string', enum: ['Ocak', 'Fırın', 'Tava', 'Soğuk', 'Izgara'] } },
            { name: 'etiket', in: 'query', schema: { type: 'string' }, description: 'vejetaryen, vegan, glutensiz, yuksek-protein, dusuk-kalori, pratik' },
            { name: 'maxSure', in: 'query', schema: { type: 'integer' } },
            { name: 'maxKalori', in: 'query', schema: { type: 'integer' } },
            { name: 'minProtein', in: 'query', schema: { type: 'number' } },
            { name: 'sayfa', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          ],
        },
      },
      '/api/v1/tarifler/malzemeyle-ara': {
        get: {
          summary: 'Evdeki malzemelerle yapılabilecek tarifleri uyum yüzdesiyle bul',
          parameters: [
            { name: 'malzemeler', in: 'query', required: true, schema: { type: 'string' }, example: 'domates,biber,yumurta' },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          ],
        },
      },
      '/api/v1/tarifler/rastgele': {
        get: {
          summary: 'Rastgele Türkçe tarif önerisi al',
          parameters: [
            { name: 'adet', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'kategori', in: 'query', schema: { type: 'string' } },
          ],
        },
      },
      '/api/v1/tarifler/{id}': {
        get: {
          summary: 'ID veya slug ile tek tarif detayı getir',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: 'tr-0001' }],
        },
      },
      '/api/v1/kategoriler': { get: { summary: 'Tüm kategoriler ve tarif sayıları' } },
      '/api/v1/istatistikler': { get: { summary: 'Veri seti istatistikleri' } },
    },
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ hata: 'Endpoint bulunamadı.', dokumantasyon: '/' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🍲 OzCook Türkçe Tarif API çalışıyor: http://localhost:${PORT}`);
    console.log(`📚 Yüklü Türkçe tarif sayısı: ${recipes.length}`);
  });
}

module.exports = app;

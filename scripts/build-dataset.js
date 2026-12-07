const fs = require('fs');
const path = require('path');

const RAW_JSON_PATH = path.join(__dirname, '..', 'data', 'raw', 'recipes_groq_cleaned.json');
const RAW_CSV_PATH = path.join(__dirname, '..', 'data', 'raw', 'mertbozkurt_datav2.csv');
const KLASIKLER_PATH = path.join(__dirname, '..', 'data', 'klasikler.json');
const OUT_JSON_PATH = path.join(__dirname, '..', 'data', 'tarifler.json');
const OUT_META_PATH = path.join(__dirname, '..', 'data', 'meta.json');

// Turkish-aware lowercase & slugify
function trLower(str) {
  return String(str || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .trim();
}

function slugify(str) {
  return trLower(str)
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function titleCase(str) {
  if (!str) return '';
  return str
    .trim()
    .split(/\s+/)
    .map((w) => {
      if (!w) return '';
      const first = w[0] === 'i' ? 'İ' : w[0].toUpperCase();
      return first + w.slice(1);
    })
    .join(' ');
}

function normalizeCategory(rawCat, title = '') {
  const c = trLower(rawCat).replace(/[-_]+/g, ' ');
  const t = trLower(title);

  if (c.includes('çorba') || c.includes('corba') || t.includes('çorba')) return 'Çorba';
  if (c.includes('tatlı') || c.includes('tatli') || c.includes('kek') || c.includes('pasta') || c.includes('kurabiye')) return 'Tatlı';
  if (c.includes('salata') || c.includes('meze')) return 'Salata & Meze';
  if (c.includes('kahvalt') || t.includes('menemen') || t.includes('omlet')) return 'Kahvaltılık';
  if (c.includes('içecek') || c.includes('icecek') || c.includes('şerbet') || c.includes('smoothie')) return 'İçecek';
  if (c.includes('turşu') || c.includes('tursu') || c.includes('reçel') || c.includes('sos')) return 'Turşu & Sos';
  if (c.includes('hamur') || c.includes('börek') || c.includes('poğaça') || c.includes('ekmek') || t.includes('börek') || t.includes('poğaça') || t.includes('pide')) return 'Hamur İşi';
  if (c.includes('atıştırmalık') || c.includes('atistirmalik') || c.includes('aperatif')) return 'Atıştırmalık';
  if (c.includes('pilav') || c.includes('makarna') || t.includes('pilav') || t.includes('makarna')) return 'Pilav & Makarna';
  if (c.includes('ana yemek') || c.includes('et') || c.includes('tavuk') || c.includes('sebze') || c.includes('balık')) return 'Ana Yemek';
  return 'Ana Yemek';
}

function normalizeCookingMethod(rawMethods, stepsText = '', category = '') {
  const joined = trLower(
    (Array.isArray(rawMethods) ? rawMethods.join(' ') : String(rawMethods || '')) + ' ' + stepsText
  );
  if (joined.includes('fırın') || joined.includes('firin') || joined.includes('tepsi')) return 'Fırın';
  if (joined.includes('ızgara') || joined.includes('izgara') || joined.includes('mangal')) return 'Izgara';
  if (category === 'Salata & Meze' || category === 'İçecek' || category === 'Turşu & Sos') {
    if (!joined.includes('pişir') && !joined.includes('kaynat') && !joined.includes('kavur')) return 'Soğuk';
  }
  if (joined.includes('tava') || joined.includes('kızart')) return 'Tava';
  return 'Ocak';
}

function normalizeDifficulty(rawDiff, stepCount, ingCount) {
  const d = trLower(rawDiff);
  if (d.includes('kolay')) return 'Kolay';
  if (d.includes('zor')) return 'Zor';
  if (d.includes('orta')) return 'Orta';
  if (stepCount <= 4 && ingCount <= 7) return 'Kolay';
  if (stepCount >= 9 || ingCount >= 13) return 'Zor';
  return 'Orta';
}

// Category-based curated Unsplash photos (reliable, fast CDN)
const CATEGORY_IMAGES = {
  'Ana Yemek': [
    'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&q=80',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80',
    'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?w=800&q=80',
  ],
  'Tatlı': [
    'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=800&q=80',
    'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?w=800&q=80',
    'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800&q=80',
  ],
  'Çorba': [
    'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=800&q=80',
    'https://images.unsplash.com/photo-1603105037880-880cd4edfb0d?w=800&q=80',
  ],
  'Salata & Meze': [
    'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=80',
    'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=800&q=80',
  ],
  'Kahvaltılık': [
    'https://images.unsplash.com/photo-1525351484163-7529414344d8?w=800&q=80',
    'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?w=800&q=80',
  ],
  'Hamur İşi': [
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&q=80',
    'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800&q=80',
  ],
  'Pilav & Makarna': [
    'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=800&q=80',
    'https://images.unsplash.com/photo-1516684732162-798a0062be99?w=800&q=80',
  ],
  'Atıştırmalık': [
    'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=800&q=80',
    'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&q=80',
  ],
  'İçecek': [
    'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=800&q=80',
    'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800&q=80',
  ],
  'Turşu & Sos': [
    'https://images.unsplash.com/photo-1472476443507-c7a5948772fc?w=800&q=80',
  ],
};

function pickImage(category, index) {
  const arr = CATEGORY_IMAGES[category] || CATEGORY_IMAGES['Ana Yemek'];
  return arr[index % arr.length];
}

// Nutrition estimation from Turkish ingredients
function estimateNutrition(malzemeler, kategori) {
  const text = trLower(malzemeler.map((m) => m.ad).join(' '));
  let kalori = 260;
  let protein = 10;
  let karbonhidrat = 28;
  let yag = 11;

  if (kategori === 'Çorba') { kalori = 180; protein = 8; karbonhidrat = 24; yag = 6; }
  else if (kategori === 'Salata & Meze') { kalori = 155; protein = 4; karbonhidrat = 14; yag = 9; }
  else if (kategori === 'Tatlı') { kalori = 360; protein = 6; karbonhidrat = 52; yag = 14; }
  else if (kategori === 'İçecek') { kalori = 95; protein = 2; karbonhidrat = 20; yag = 1; }
  else if (kategori === 'Turşu & Sos') { kalori = 85; protein = 2; karbonhidrat = 12; yag = 3; }
  else if (kategori === 'Kahvaltılık') { kalori = 290; protein = 13; karbonhidrat = 22; yag = 16; }
  else if (kategori === 'Hamur İşi') { kalori = 375; protein = 11; karbonhidrat = 48; yag = 15; }
  else if (kategori === 'Pilav & Makarna') { kalori = 340; protein = 10; karbonhidrat = 54; yag = 9; }
  else if (kategori === 'Ana Yemek') { kalori = 390; protein = 22; karbonhidrat = 26; yag = 20; }

  // Adjust by key protein/carb/fat ingredients
  if (/(kıyma|dana|kuzu|bonfile|antrikot|kuşbaşı|biftek|sucuk|pastırma)/.test(text)) {
    kalori += 95; protein += 16; yag += 7;
  } else if (/(tavuk|hindi|piliç)/.test(text)) {
    kalori += 65; protein += 18; yag += 3;
  } else if (/(balık|somon|hamsi|levrek|çipura|ton balığı|karides)/.test(text)) {
    kalori += 55; protein += 17; yag += 4;
  }
  if (/(yumurta)/.test(text)) { protein += 5; yag += 3; kalori += 35; }
  if (/(peynir|kaşar|lor|beyaz peynir|mozzarella)/.test(text)) { protein += 5; yag += 5; kalori += 50; }
  if (/(mercimek|nohut|fasulye|barbunya)/.test(text)) { protein += 7; karbonhidrat += 12; kalori += 55; }
  if (/(tereyağ|krema|sıvı yağ|zeytinyağ|margarin)/.test(text)) { yag += 5; kalori += 40; }
  if (/(şeker|bal|pekmez|çikolata|şerbet)/.test(text)) { karbonhidrat += 16; kalori += 65; }

  return {
    kalori: Math.round(kalori),
    protein: Number(protein.toFixed(1)),
    karbonhidrat: Number(karbonhidrat.toFixed(1)),
    yag: Number(yag.toFixed(1)),
  };
}

function buildTags(malzemeler, kategori, sureDk, nutrition) {
  const tags = new Set();
  tags.add(slugify(kategori));

  const ingText = trLower(malzemeler.map((m) => m.ad).join(' '));
  const hasMeat = /(kıyma|dana|kuzu|tavuk|hindi|piliç|balık|somon|hamsi|ton balığı|sucuk|salam|sosis|pastırma|et |kuşbaşı|karides|ciğer|köfte)/.test(ingText);
  const hasDairyOrEgg = /(süt|yoğurt|peynir|kaşar|tereyağ|krema|yumurta|kaymak|bal)/.test(ingText);
  const hasGluten = /(un|ekmek|makarna|bulgur|irmik|galeta|yufka|milföy|erişte|şehriye|kuskus|bisküvi)/.test(ingText);

  if (!hasMeat) tags.add('vejetaryen');
  if (!hasMeat && !hasDairyOrEgg) tags.add('vegan');
  if (!hasGluten) tags.add('glutensiz');
  if (nutrition.protein >= 22) tags.add('yuksek-protein');
  if (nutrition.kalori <= 280) tags.add('dusuk-kalori');
  if (sureDk <= 25) tags.add('pratik');

  // Add top 6 ingredient keywords for fast search
  for (const m of malzemeler.slice(0, 8)) {
    const clean = trLower(m.ad)
      .replace(/\b(taze|kuru|orta boy|büyük boy|küçük boy|rendelenmiş|doğranmış|ince|iri|dolusu)\b/g, '')
      .trim();
    if (clean.length >= 2 && clean.length <= 24) {
      tags.add(clean);
    }
  }

  return Array.from(tags).slice(0, 12);
}

// RFC4180 CSV parser (handles quoted commas & newlines)
function parseCSV(content) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function parsePythonListString(str) {
  if (!str) return [];
  const trimmed = str.trim();
  if (!trimmed.startsWith('[')) return [trimmed];
  // Extract single or double quoted items
  const items = [];
  const regex = /'([^'\\]*(?:\\.[^'\\]*)*)'|"([^"\\]*(?:\\.[^"\\]*)*)"/g;
  let m;
  while ((m = regex.exec(trimmed)) !== null) {
    const val = (m[1] ?? m[2] ?? '').trim();
    if (val && !val.endsWith(':')) items.push(val);
  }
  return items;
}

function splitIngredientLine(line) {
  const cleaned = line.replace(/\s+/g, ' ').trim();
  const m = cleaned.match(/^([\d.,/½¼¾\-]+\s*(?:gr|gram|kg|ml|lt|litre|adet|su bardağı|çay bardağı|yemek kaşığı|tatlı kaşığı|çay kaşığı|paket|diş|tutam|demet|dal|dilim|kase|avuç|küçük boy|orta boy|büyük boy)?)\s+(.+)$/i);
  if (m) {
    return { ad: titleCase(m[2].trim()), miktar: m[1].trim() };
  }
  return { ad: titleCase(cleaned), miktar: 'Yeteri kadar' };
}

function splitSteps(text) {
  if (!text) return [];
  return text
    .replace(/([.!?])([A-ZÇĞİÖŞÜ])/g, '$1 $2')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

function main() {
  console.log('1) Klasikler + Yapılandırılmış JSON veri seti yükleniyor...');
  const klasikler = fs.existsSync(KLASIKLER_PATH)
    ? JSON.parse(fs.readFileSync(KLASIKLER_PATH, 'utf8'))
    : [];
  const rawJson = [...klasikler, ...JSON.parse(fs.readFileSync(RAW_JSON_PATH, 'utf8'))];

  const seenSlugs = new Set();
  const recipes = [];

  for (const r of rawJson) {
    const baslik = (r.tarif_adi || '').trim();
    if (!baslik || baslik.length < 2) continue;
    const slug = slugify(baslik);
    if (!slug || seenSlugs.has(slug)) continue;

    const rawIngs = Array.isArray(r.malzemeler) ? r.malzemeler : [];
    const malzemeler = rawIngs
      .map((m) => {
        if (typeof m === 'string') return splitIngredientLine(m);
        const ad = titleCase(String(m.isim || m.ad || '').trim());
        const miktarParts = [m.miktar != null ? String(m.miktar) : '', m.birim || ''].filter(Boolean);
        return { ad, miktar: miktarParts.join(' ').trim() || 'Yeteri kadar' };
      })
      .filter((m) => m.ad.length > 0);

    const yapilis = Array.isArray(r.yapilis_adimlari)
      ? r.yapilis_adimlari.map((s) => String(s).trim()).filter((s) => s.length >= 5)
      : [];

    if (malzemeler.length === 0 || yapilis.length === 0) continue;

    seenSlugs.add(slug);
    const kategori = normalizeCategory(r.kategori, baslik);
    const hazirlik = Number(r.hazirlik_suresi_dk) || 0;
    const pisirme = Number(r.pisirme_suresi_dk) || 0;
    const sureDk = hazirlik + pisirme > 0 ? hazirlik + pisirme : (kategori === 'Salata & Meze' || kategori === 'İçecek' ? 15 : 35);
    const porsiyon = Number(r.porsiyon) || 4;
    const pisirilisSekli = normalizeCookingMethod(r.pisirme_yontemi, yapilis.join(' '), kategori);
    const zorluk = normalizeDifficulty(r.zorluk, yapilis.length, malzemeler.length);
    const besinDegerleri = estimateNutrition(malzemeler, kategori);
    const etiketler = buildTags(malzemeler, kategori, sureDk, besinDegerleri);

    recipes.push({
      id: `tr-${String(recipes.length + 1).padStart(4, '0')}`,
      slug,
      baslik,
      kategori,
      zorluk,
      pisirilisSekli,
      sureDk,
      porsiyon,
      gorselUrl: pickImage(kategori, recipes.length),
      videoUrl: '',
      besinDegerleri,
      malzemeler,
      etiketler,
      yapilis,
      kaynak: 'ozcook-tr-curated',
    });
  }

  console.log(`   -> ${recipes.length} yapılandırılmış tarif eklendi.`);

  if (fs.existsSync(RAW_CSV_PATH)) {
    console.log('2) Ek CSV veri seti taranıyor ve benzersiz tarifler birleştiriliyor...');
    const csvContent = fs.readFileSync(RAW_CSV_PATH, 'utf8');
    const rows = parseCSV(csvContent);
    let addedFromCsv = 0;

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      if (!cols || cols.length < 5) continue;
      const baslik = (cols[0] || '').trim();
      const rawCat = (cols[2] || '').trim();
      const rawMats = (cols[3] || '').trim();
      const rawHow = (cols[4] || '').trim();

      if (!baslik || baslik.length < 2) continue;
      const slug = slugify(baslik);
      if (!slug || seenSlugs.has(slug)) continue;

      const matLines = parsePythonListString(rawMats);
      const malzemeler = matLines.map(splitIngredientLine).filter((m) => m.ad.length > 0);
      const yapilis = splitSteps(rawHow);

      if (malzemeler.length < 2 || yapilis.length < 2) continue;

      seenSlugs.add(slug);
      const kategori = normalizeCategory(rawCat, baslik);
      const sureDk = kategori === 'Salata & Meze' || kategori === 'İçecek' ? 15 : 35;
      const pisirilisSekli = normalizeCookingMethod('', rawHow, kategori);
      const zorluk = normalizeDifficulty('', yapilis.length, malzemeler.length);
      const besinDegerleri = estimateNutrition(malzemeler, kategori);
      const etiketler = buildTags(malzemeler, kategori, sureDk, besinDegerleri);

      recipes.push({
        id: `tr-${String(recipes.length + 1).padStart(4, '0')}`,
        slug,
        baslik,
        kategori,
        zorluk,
        pisirilisSekli,
        sureDk,
        porsiyon: 4,
        gorselUrl: pickImage(kategori, recipes.length),
        videoUrl: '',
        besinDegerleri,
        malzemeler,
        etiketler,
        yapilis,
        kaynak: 'ozcook-tr-extended',
      });
      addedFromCsv++;
    }
    console.log(`   -> CSV'den ${addedFromCsv} benzersiz ek tarif eklendi.`);
  }

  // Sort alphabetically by Turkish locale
  recipes.sort((a, b) => a.baslik.localeCompare(b.baslik, 'tr'));

  // Re-assign clean sequential IDs after sorting
  recipes.forEach((r, idx) => {
    r.id = `tr-${String(idx + 1).padStart(4, '0')}`;
  });

  // Compute meta stats
  const kategoriler = {};
  const pisirilisSekilleri = {};
  const zorluklar = {};
  for (const r of recipes) {
    kategoriler[r.kategori] = (kategoriler[r.kategori] || 0) + 1;
    pisirilisSekilleri[r.pisirilisSekli] = (pisirilisSekilleri[r.pisirilisSekli] || 0) + 1;
    zorluklar[r.zorluk] = (zorluklar[r.zorluk] || 0) + 1;
  }

  const meta = {
    apiAdi: 'OzCook Türkçe Tarif API',
    versiyon: '1.0.0',
    toplamTarif: recipes.length,
    guncellenmeTarihi: new Date().toISOString(),
    kategoriler,
    pisirilisSekilleri,
    zorluklar,
  };

  fs.writeFileSync(OUT_JSON_PATH, JSON.stringify(recipes), 'utf8');
  fs.writeFileSync(OUT_META_PATH, JSON.stringify(meta, null, 2), 'utf8');

  console.log('\n✅ Veri seti başarıyla oluşturuldu!');
  console.log(`   Toplam Benzersiz Türkçe Tarif: ${recipes.length}`);
  console.log('   Kategoriler:', kategoriler);
  console.log(`   Çıktı boyutu: ${(fs.statSync(OUT_JSON_PATH).size / (1024 * 1024)).toFixed(2)} MB`);
}

main();

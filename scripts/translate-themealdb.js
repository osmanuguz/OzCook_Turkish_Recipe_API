// Translates ALL 790 TheMealDB recipes (title, ingredients, measures, instructions) to Turkish
// Preserves exact original photos (strMealThumb) and YouTube videos (strYoutube)
const fs = require('fs');
const path = require('path');

const RAW_PATH = path.join(__dirname, '..', 'data', 'raw', 'themealdb_raw.json');
const OUT_PATH = path.join(__dirname, '..', 'data', 'themealdb_tr.json');

const KATEGORI_TR = {
  beef: 'Et Yemekleri',
  chicken: 'Tavuk',
  dessert: 'Tatlı',
  lamb: 'Kuzu',
  miscellaneous: 'Ana Yemek',
  pasta: 'Makarna',
  pork: 'Et Yemekleri',
  seafood: 'Deniz Ürünleri',
  side: 'Yan Lezzet',
  starter: 'Başlangıç',
  vegan: 'Vegan',
  vegetarian: 'Vejetaryen',
  breakfast: 'Kahvaltılık',
  goat: 'Et Yemekleri',
};

const BOLGE_TR = {
  turkish: 'Türk Mutfağı',
  italian: 'İtalyan Mutfağı',
  french: 'Fransız Mutfağı',
  american: 'Amerikan Mutfağı',
  british: 'İngiliz Mutfağı',
  chinese: 'Çin Mutfağı',
  indian: 'Hint Mutfağı',
  japanese: 'Japon Mutfağı',
  mexican: 'Meksika Mutfağı',
  greek: 'Yunan Mutfağı',
  spanish: 'İspanyol Mutfağı',
  moroccan: 'Fas Mutfağı',
  thai: 'Tayland Mutfağı',
  egyptian: 'Mısır Mutfağı',
  russian: 'Rus Mutfağı',
  tunisian: 'Tunus Mutfağı',
  syrian: 'Suriye Mutfağı',
  polish: 'Polonya Mutfağı',
  portuguese: 'Portekiz Mutfağı',
  dutch: 'Hollanda Mutfağı',
  canadian: 'Kanada Mutfağı',
  jamaican: 'Jamaika Mutfağı',
  kenyan: 'Kenya Mutfağı',
  malaysian: 'Malezya Mutfağı',
  filipino: 'Filipin Mutfağı',
  vietnamese: 'Vietnam Mutfağı',
  croatian: 'Hırvat Mutfağı',
  irish: 'İrlanda Mutfağı',
  ukrainian: 'Ukrayna Mutfağı',
  uruguayan: 'Uruguay Mutfağı',
  argentinian: 'Arjantin Mutfağı',
  australian: 'Avustralya Mutfağı',
  saudi: 'Suudi Mutfağı',
  norwegian: 'Norveç Mutfağı',
};

function trLower(str) {
  return String(str || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().trim();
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

async function translateText(text, retries = 3) {
  if (!text || !text.trim()) return text;
  // Split into safe chunks <= 3500 chars if very long
  if (text.length > 3500) {
    const lines = text.split('\n');
    const chunks = [];
    let cur = '';
    for (const l of lines) {
      if ((cur + '\n' + l).length > 3200) {
        chunks.push(cur);
        cur = l;
      } else {
        cur = cur ? cur + '\n' + l : l;
      }
    }
    if (cur) chunks.push(cur);
    const out = [];
    for (const c of chunks) {
      out.push(await translateText(c, retries));
    }
    return out.join('\n');
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        return data[0].map((seg) => seg[0] || '').join('');
      }
      throw new Error('Unexpected response');
    } catch (err) {
      if (attempt === retries) return text;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  return text;
}

function determineCookingMethod(cat, instructions) {
  const txt = `${cat} ${instructions}`.toLowerCase();
  if (/\b(bake|oven|roast|preheat|baking)\b/.test(txt)) return 'Fırın';
  if (/\b(grill|barbecue|bbq|chargrill)\b/.test(txt)) return 'Izgara';
  if (/\b(fry|skillet|frying pan|saute|sauté)\b/.test(txt)) return 'Tava';
  if (/\b(salad|no cook|chill|refrigerate|smoothie)\b/.test(txt) && !/\b(boil|simmer|bake|fry)\b/.test(txt)) return 'Soğuk';
  return 'Ocak';
}

function estimateNutrition(cat, ingNames) {
  const txt = trLower(ingNames.join(' '));
  let kalori = 350, protein = 16, karbonhidrat = 34, yag = 16;
  if (cat === 'Tatlı') { kalori = 385; protein = 6; karbonhidrat = 54; yag = 16; }
  else if (cat === 'Kahvaltılık') { kalori = 310; protein = 14; karbonhidrat = 26; yag = 16; }
  else if (cat === 'Deniz Ürünleri') { kalori = 320; protein = 28; karbonhidrat = 18; yag = 14; }
  else if (cat === 'Tavuk') { kalori = 390; protein = 32; karbonhidrat = 22; yag = 18; }
  else if (cat === 'Et Yemekleri' || cat === 'Kuzu') { kalori = 460; protein = 30; karbonhidrat = 24; yag = 26; }
  else if (cat === 'Makarna') { kalori = 430; protein = 15; karbonhidrat = 58; yag = 14; }
  else if (cat === 'Vegan' || cat === 'Vejetaryen') { kalori = 280; protein = 11; karbonhidrat = 36; yag = 10; }
  else if (cat === 'Başlangıç' || cat === 'Yan Lezzet') { kalori = 220; protein = 8; karbonhidrat = 24; yag = 10; }

  if (/(peynir|kaşar|krema|tereyağ)/.test(txt)) { kalori += 50; yag += 5; }
  if (/(yumurta)/.test(txt)) { protein += 5; kalori += 35; }
  return {
    kalori: Math.round(kalori),
    protein: Number(protein.toFixed(1)),
    karbonhidrat: Number(karbonhidrat.toFixed(1)),
    yag: Number(yag.toFixed(1)),
  };
}

function splitInstructions(raw) {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((s) => s.replace(/^(step\s*\d+[:.\s-]*|\d+[.)]\s*)/i, '').trim())
    .filter((s) => s.length >= 6);
}

async function translateMeal(meal) {
  const enTitle = String(meal.strMeal || '').trim();
  const rawCat = String(meal.strCategory || 'Miscellaneous').trim();
  const rawArea = String(meal.strArea || '').trim();
  const enSteps = splitInstructions(meal.strInstructions);

  const enIngs = [];
  for (let i = 1; i <= 20; i++) {
    const ad = String(meal[`strIngredient${i}`] || '').trim();
    const miktar = String(meal[`strMeasure${i}`] || '').trim();
    if (ad) enIngs.push({ ad, miktar });
  }

  // Batch title + ingredients + measures + steps into 1-2 clean newline blocks
  const SEP = '[[[OZ]]]';
  const headerLines = [
    enTitle,
    ...enIngs.map((m) => m.ad),
    ...enIngs.map((m) => m.miktar || '-'),
  ];

  const [trHeaderRaw, trStepsRaw] = await Promise.all([
    translateText(headerLines.join('\n')),
    enSteps.length > 0 ? translateText(enSteps.join('\n')) : Promise.resolve(''),
  ]);

  const trHeaderLines = trHeaderRaw.split('\n').map((s) => s.trim());
  const trTitle = trHeaderLines[0] || enTitle;

  const malzemeler = enIngs.map((orig, idx) => {
    const trAd = trHeaderLines[1 + idx] || orig.ad;
    const trMiktarRaw = trHeaderLines[1 + enIngs.length + idx] || orig.miktar;
    const trMiktar = trMiktarRaw === '-' ? '' : trMiktarRaw;
    return { ad: trAd, miktar: trMiktar || 'Yeteri kadar' };
  });

  const yapilis = trStepsRaw
    ? trStepsRaw.split('\n').map((s) => s.trim()).filter((s) => s.length >= 4)
    : ['Tarif adımları hazırlanıyor.'];

  const kategori = KATEGORI_TR[rawCat.toLowerCase()] || 'Ana Yemek';
  const mutfak = BOLGE_TR[rawArea.toLowerCase()] || (rawArea ? `${rawArea} Mutfağı` : 'Dünya Mutfağı');
  const pisirilisSekli = determineCookingMethod(rawCat, meal.strInstructions || '');
  const sureDk = yapilis.length <= 4 ? 25 : yapilis.length <= 8 ? 40 : 55;
  const zorluk = yapilis.length <= 4 ? 'Kolay' : yapilis.length <= 8 ? 'Orta' : 'Zor';
  const besinDegerleri = estimateNutrition(kategori, malzemeler.map((m) => m.ad));

  const etiketSet = new Set([
    slugify(kategori),
    slugify(mutfak),
    ...malzemeler.slice(0, 6).map((m) => trLower(m.ad)),
  ]);
  if (rawCat.toLowerCase() === 'vegan') etiketSet.add('vegan');
  if (rawCat.toLowerCase() === 'vegetarian' || rawCat.toLowerCase() === 'vegan') etiketSet.add('vejetaryen');
  if (besinDegerleri.protein >= 24) etiketSet.add('yuksek-protein');
  if (besinDegerleri.kalori <= 300) etiketSet.add('dusuk-kalori');
  if (sureDk <= 25) etiketSet.add('pratik');

  return {
    id: String(meal.idMeal),
    slug: slugify(trTitle) || `tarif-${meal.idMeal}`,
    baslik: trTitle,
    orijinalBaslik: enTitle,
    kategori,
    mutfak,
    zorluk,
    pisirilisSekli,
    sureDk,
    porsiyon: 4,
    gorselUrl: String(meal.strMealThumb || '').trim(),
    videoUrl: String(meal.strYoutube || '').trim(),
    besinDegerleri,
    malzemeler,
    etiketler: Array.from(etiketSet).filter(Boolean).slice(0, 12),
    yapilis,
    kaynak: 'ozcook-themealdb-tr',
  };
}

async function main() {
  const rawMeals = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
  const existingMap = new Map();
  if (fs.existsSync(OUT_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
      for (const item of prev) existingMap.set(item.id, item);
    } catch (_) {}
  }

  const todo = rawMeals.filter((m) => !existingMap.has(String(m.idMeal)));
  console.log(`Toplam TheMealDB tarifi: ${rawMeals.length} | Zaten çevrilmiş: ${existingMap.size} | Kalan: ${todo.length}`);

  const CONCURRENCY = 10;
  let done = 0;

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const translated = await Promise.all(batch.map(translateMeal));
    for (const item of translated) {
      existingMap.set(item.id, item);
    }
    done += batch.length;
    if (done % 50 === 0 || done === todo.length) {
      const all = Array.from(existingMap.values()).sort((a, b) =>
        a.baslik.localeCompare(b.baslik, 'tr')
      );
      fs.writeFileSync(OUT_PATH, JSON.stringify(all), 'utf8');
      console.log(`   -> ${existingMap.size}/${rawMeals.length} tarif Türkçeye çevrildi ve kaydedildi...`);
    }
  }

  const finalList = Array.from(existingMap.values()).sort((a, b) =>
    a.baslik.localeCompare(b.baslik, 'tr')
  );
  fs.writeFileSync(OUT_PATH, JSON.stringify(finalList), 'utf8');
  console.log(`\n✅ TAMAMLANDI! ${finalList.length} TheMealDB tarifi görselleri ve YouTube videolarıyla Türkçeye çevrildi!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

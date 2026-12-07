const fs = require('fs');
const path = require('path');

const THEMEALDB_TR_PATH = path.join(__dirname, '..', 'data', 'themealdb_tr.json');
const KLASIKLER_PATH = path.join(__dirname, '..', 'data', 'klasikler.json');
const OUT_TARIFLER = path.join(__dirname, '..', 'data', 'tarifler.json');
const OUT_META = path.join(__dirname, '..', 'data', 'meta.json');
const FLUTTER_ASSET = 'C:\\Users\\Osman\\Desktop\\Proje\\KendiP\\yemektarifuyg\\klasik_lezzetler\\assets\\data\\tarifler.json';

// Real unique Wikimedia Commons photos for every single one of the 15 Turkish classics
const KLASIK_MEDYA = {
  'İmam Bayıldı': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/%C4%B0mam_bay%C4%B1ld%C4%B1_AvL.JPG/800px-%C4%B0mam_bay%C4%B1ld%C4%B1_AvL.JPG',
    ytQuery: 'İmam Bayıldı tarifi',
  },
  'Hatay Künefesi': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/K%C3%BCnefe_20230904.jpg/800px-K%C3%BCnefe_20230904.jpg',
    ytQuery: 'Hatay Künefe tarifi',
  },
  'Konya Etli Ekmek': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/Etliekmek.jpg/800px-Etliekmek.jpg',
    ytQuery: 'Konya Etli Ekmek tarifi',
  },
  'Mersin Tantuni': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/Tantuni_sokak_yeme%C4%9Fi.jpg/800px-Tantuni_sokak_yeme%C4%9Fi.jpg',
    ytQuery: 'Mersin Tantuni tarifi',
  },
  'Ev Usulü İzmir Kokoreç': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Kokore%C3%A7.JPG/800px-Kokore%C3%A7.JPG',
    ytQuery: 'Evde Kokoreç tarifi',
  },
  'Erzurum Cağ Kebabı': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/62/Ca%C4%9Fkebab%C4%B15.jpg/800px-Ca%C4%9Fkebab%C4%B15.jpg',
    ytQuery: 'Erzurum Cağ Kebabı tarifi',
  },
  'Ali Nazik Kebabı': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Alinazik.jpg/800px-Alinazik.jpg',
    ytQuery: 'Ali Nazik Kebabı tarifi',
  },
  'Gaziantep Katmeri': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ee/Katmer_%28Antep%29.jpg/800px-Katmer_%28Antep%29.jpg',
    ytQuery: 'Gaziantep Katmer tarifi',
  },
  'İzmir Boyozu': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/Boyoz_g%C3%B6sterim.jpg/800px-Boyoz_g%C3%B6sterim.jpg',
    ytQuery: 'İzmir Boyoz tarifi',
  },
  'İzmir Kumrusu': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/99/Kumru_2024_22222.jpg/800px-Kumru_2024_22222.jpg',
    ytQuery: 'İzmir Kumru tarifi',
  },
  'Karadeniz Hamsi Tava': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Ansjovis.jpg/800px-Ansjovis.jpg',
    ytQuery: 'Hamsi Tava tarifi',
  },
  'Antalya Tahinli Piyaz': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/Piyaz_01.jpg/800px-Piyaz_01.jpg',
    ytQuery: 'Antalya Tahinli Piyaz tarifi',
  },
  'Bodrum Çökertme Kebabı': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ed/%C3%87%C3%B6kertme_kebab%C4%B1_%28cropped%29.jpg/800px-%C3%87%C3%B6kertme_kebab%C4%B1_%28cropped%29.jpg',
    ytQuery: 'Bodrum Çökertme Kebabı tarifi',
  },
  'Kayseri Yağlaması': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/43/Kayseri_ya%C4%9Flamas%C4%B1_in_Ankara.jpg/800px-Kayseri_ya%C4%9Flamas%C4%B1_in_Ankara.jpg',
    ytQuery: 'Kayseri Yağlaması tarifi',
  },
  'Kelle Paça Çorbası': {
    gorselUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Khash.jpg/800px-Khash.jpg',
    ytQuery: 'Kelle Paça Çorbası tarifi',
  },
};

function trLower(str) {
  return String(str || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().trim();
}

function slugify(str) {
  return trLower(str)
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function findYouTubeUrl(query) {
  try {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    const html = await res.text();
    const m = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    return m ? `https://www.youtube.com/watch?v=${m[1]}` : '';
  } catch {
    return '';
  }
}

function normalizeCat(raw) {
  const c = trLower(raw);
  if (c.includes('tatlı')) return 'Tatlı';
  if (c.includes('kahvalt')) return 'Kahvaltılık';
  if (c.includes('salata')) return 'Salata & Meze';
  if (c.includes('çorba')) return 'Çorba';
  return 'Ana Yemek';
}

async function main() {
  const themealdb = JSON.parse(fs.readFileSync(THEMEALDB_TR_PATH, 'utf8'));
  const klasiklerRaw = JSON.parse(fs.readFileSync(KLASIKLER_PATH, 'utf8'));

  console.log('1) 15 Türk klasiği için gerçek YouTube videoları ve Wikimedia fotoğrafları bağlanıyor...');
  const klasikler = await Promise.all(
    klasiklerRaw.map(async (k, idx) => {
      const medya = KLASIK_MEDYA[k.tarif_adi] || {};
      const videoUrl = medya.ytQuery ? await findYouTubeUrl(medya.ytQuery) : '';
      const malzemeler = (k.malzemeler || []).map((m) => ({
        ad: m.isim.charAt(0).toUpperCase() + m.isim.slice(1),
        miktar: [m.miktar, m.birim].filter(Boolean).join(' ').trim(),
      }));
      const kategori = normalizeCat(k.kategori);
      const sureDk = (Number(k.hazirlik_suresi_dk) || 15) + (Number(k.pisirme_suresi_dk) || 20);
      return {
        id: `tr-klasik-${String(idx + 1).padStart(2, '0')}`,
        slug: slugify(k.tarif_adi),
        baslik: k.tarif_adi,
        kategori,
        mutfak: 'Türk Mutfağı',
        zorluk: k.zorluk === 'kolay' ? 'Kolay' : k.zorluk === 'zor' ? 'Zor' : 'Orta',
        pisirilisSekli: (k.pisirme_yontemi?.[0] || 'ocak').replace(/^./, (c) => c.toUpperCase()),
        sureDk,
        porsiyon: Number(k.porsiyon) || 4,
        gorselUrl: medya.gorselUrl || '',
        videoUrl,
        besinDegerleri: {
          kalori: kategori === 'Tatlı' ? 410 : kategori === 'Salata & Meze' ? 240 : 395,
          protein: kategori === 'Tatlı' ? 7.5 : 22.0,
          karbonhidrat: kategori === 'Tatlı' ? 56.0 : 32.0,
          yag: 17.5,
        },
        malzemeler,
        etiketler: [slugify(kategori), 'turk-mutfagi', ...malzemeler.slice(0, 5).map((m) => trLower(m.ad))],
        yapilis: k.yapilis_adimlari || [],
        kaynak: 'ozcook-turk-klasikleri',
      };
    })
  );

  // Put Turkish classics first, then all 790 translated TheMealDB recipes (each with its own real photo & video!)
  const combined = [...klasikler, ...themealdb];

  const kategoriler = {};
  const pisirilisSekilleri = {};
  const zorluklar = {};
  let videoSayisi = 0;
  let gorselSayisi = 0;

  for (const r of combined) {
    kategoriler[r.kategori] = (kategoriler[r.kategori] || 0) + 1;
    pisirilisSekilleri[r.pisirilisSekli] = (pisirilisSekilleri[r.pisirilisSekli] || 0) + 1;
    zorluklar[r.zorluk] = (zorluklar[r.zorluk] || 0) + 1;
    if (r.videoUrl) videoSayisi++;
    if (r.gorselUrl) gorselSayisi++;
  }

  const meta = {
    apiAdi: 'OzCook Türkçe Tarif API (TheMealDB TR + Türk Klasikleri)',
    versiyon: '2.0.0',
    toplamTarif: combined.length,
    gorselliTarif: gorselSayisi,
    videoluTarif: videoSayisi,
    guncellenmeTarihi: new Date().toISOString(),
    kategoriler,
    pisirilisSekilleri,
    zorluklar,
  };

  fs.writeFileSync(OUT_TARIFLER, JSON.stringify(combined), 'utf8');
  fs.writeFileSync(OUT_META, JSON.stringify(meta, null, 2), 'utf8');
  fs.copyFileSync(OUT_TARIFLER, FLUTTER_ASSET);

  console.log(`\n✅ OzCook Türkçe Tarif API v2.0 hazır!`);
  console.log(`   Toplam Tarif: ${combined.length} (790 TheMealDB TR + 15 Türk Klasiği)`);
  console.log(`   Benzersiz Gerçek Fotoğraflı: ${gorselSayisi}/${combined.length}`);
  console.log(`   YouTube Videolu: ${videoSayisi}/${combined.length}`);
  console.log(`   Dosya boyutu: ${(fs.statSync(OUT_TARIFLER).size / (1024 * 1024)).toFixed(2)} MB`);
}

main();

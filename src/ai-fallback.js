// Hybrid AI Fallback: when a searched Turkish recipe is not in the DB,
// generates a structured Turkish recipe via Gemini and caches it permanently!
const fs = require('fs');
const path = require('path');

function loadEnvKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^GEMINI_API_KEY=(.+)$/);
      if (m) return m[1].trim();
    }
  }
  return '';
}

const MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
];

async function generateTurkishRecipeWithAI(queryText, normalizeTrFn) {
  const apiKey = loadEnvKey();
  if (!apiKey) return null;

  const prompt = `Sen OzCook Türkçe Tarif API'sinin şefisin. Kullanıcı "${queryText}" tarifini aradı.
Bu yemek için tamamen Türkçe, gerçekçi, ölçülü ve uygulanabilir bir tarif üret.
SADECE aşağıdaki JSON formatında yanıt ver (başka metin ekleme):
{
  "baslik": "Yemeğin Tam Türkçe Adı",
  "kategori": "Ana Yemek | Tatlı | Çorba | Salata & Meze | Kahvaltılık | Hamur İşi | Pilav & Makarna | Atıştırmalık | İçecek | Turşu & Sos (bunlardan sadece birini seç)",
  "zorluk": "Kolay | Orta | Zor",
  "pisirilisSekli": "Ocak | Fırın | Tava | Izgara | Soğuk",
  "sureDk": 30,
  "porsiyon": 4,
  "besinDegerleri": { "kalori": 350, "protein": 18.0, "karbonhidrat": 32.0, "yag": 15.0 },
  "malzemeler": [
    { "ad": "Malzeme Adı", "miktar": "2 adet" }
  ],
  "yapilis": [
    "Adım 1 açıklaması.",
    "Adım 2 açıklaması."
  ],
  "etiketler": ["etiket1", "etiket2"]
}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
    },
  };

  for (const model of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;
      const parsed = JSON.parse(text);
      if (!parsed?.baslik || !Array.isArray(parsed?.malzemeler) || !Array.isArray(parsed?.yapilis)) {
        continue;
      }
      const slug = normalizeTrFn(parsed.baslik).replace(/\s+/g, '-');
      return {
        id: `tr-ai-${Date.now()}`,
        slug,
        baslik: String(parsed.baslik).trim(),
        kategori: parsed.kategori || 'Ana Yemek',
        zorluk: parsed.zorluk || 'Orta',
        pisirilisSekli: parsed.pisirilisSekli || 'Ocak',
        sureDk: Number(parsed.sureDk) || 30,
        porsiyon: Number(parsed.porsiyon) || 4,
        gorselUrl: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80',
        videoUrl: '',
        besinDegerleri: {
          kalori: Number(parsed.besinDegerleri?.kalori) || 340,
          protein: Number(parsed.besinDegerleri?.protein) || 15,
          karbonhidrat: Number(parsed.besinDegerleri?.karbonhidrat) || 35,
          yag: Number(parsed.besinDegerleri?.yag) || 14,
        },
        malzemeler: parsed.malzemeler.map((m) => ({
          ad: String(m.ad || '').trim(),
          miktar: String(m.miktar || 'Yeteri kadar').trim(),
        })),
        etiketler: Array.isArray(parsed.etiketler)
          ? parsed.etiketler.map((e) => normalizeTrFn(e)).filter(Boolean)
          : ['ai-uretim'],
        yapilis: parsed.yapilis.map((s) => String(s).trim()).filter(Boolean),
        kaynak: 'ozcook-ai-cached',
      };
    } catch (_) {
      continue;
    }
  }
  return null;
}

module.exports = { generateTurkishRecipeWithAI };

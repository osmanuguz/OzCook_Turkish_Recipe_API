// Turkish-aware normalization & fast in-memory search index
function normalizeTr(str) {
  return String(str || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSearchIndex(recipes) {
  return recipes.map((r) => ({
    recipe: r,
    normTitle: normalizeTr(r.baslik),
    normCat: normalizeTr(r.kategori),
    normMethod: normalizeTr(r.pisirilisSekli),
    normDiff: normalizeTr(r.zorluk),
    normIngs: r.malzemeler.map((m) => normalizeTr(m.ad)),
    normTags: (r.etiketler || []).map((t) => normalizeTr(t)),
    normAll: normalizeTr(
      `${r.baslik} ${r.kategori} ${r.malzemeler.map((m) => m.ad).join(' ')} ${(r.etiketler || []).join(' ')}`
    ),
  }));
}

function filterRecipes(indexed, query) {
  const {
    q,
    kategori,
    pisirilisSekli,
    zorluk,
    etiket,
    maxSure,
    maxKalori,
    minProtein,
    sirala,
  } = query;

  const normQ = q ? normalizeTr(q) : '';
  const qTerms = normQ ? normQ.split(' ').filter(Boolean) : [];
  const normCat = kategori ? normalizeTr(kategori) : '';
  const normMethod = pisirilisSekli ? normalizeTr(pisirilisSekli) : '';
  const normDiff = zorluk ? normalizeTr(zorluk) : '';
  const normTag = etiket ? normalizeTr(etiket) : '';
  const maxSureNum = maxSure ? Number(maxSure) : null;
  const maxKaloriNum = maxKalori ? Number(maxKalori) : null;
  const minProteinNum = minProtein ? Number(minProtein) : null;

  let results = indexed.filter((item) => {
    const r = item.recipe;
    if (normCat && !item.normCat.includes(normCat)) return false;
    if (normMethod && !item.normMethod.includes(normMethod)) return false;
    if (normDiff && item.normDiff !== normDiff) return false;
    if (normTag && !item.normTags.some((t) => t.includes(normTag))) return false;
    if (maxSureNum && r.sureDk > maxSureNum) return false;
    if (maxKaloriNum && r.besinDegerleri.kalori > maxKaloriNum) return false;
    if (minProteinNum && r.besinDegerleri.protein < minProteinNum) return false;
    if (qTerms.length > 0 && !qTerms.every((t) => item.normAll.includes(t))) return false;
    return true;
  });

  // Relevance scoring if q is provided
  if (normQ) {
    results = results
      .map((item) => {
        let score = 0;
        if (item.normTitle === normQ) score += 100;
        else if (item.normTitle.startsWith(normQ)) score += 60;
        else if (item.normTitle.includes(normQ)) score += 35;
        for (const t of qTerms) {
          if (item.normTitle.includes(t)) score += 15;
          if (item.normIngs.some((ing) => ing.includes(t))) score += 5;
        }
        return { item, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  } else if (sirala) {
    results = [...results];
    if (sirala === 'sure_artan') {
      results.sort((a, b) => a.recipe.sureDk - b.recipe.sureDk);
    } else if (sirala === 'kalori_artan') {
      results.sort((a, b) => a.recipe.besinDegerleri.kalori - b.recipe.besinDegerleri.kalori);
    } else if (sirala === 'protein_azalan') {
      results.sort((a, b) => b.recipe.besinDegerleri.protein - a.recipe.besinDegerleri.protein);
    }
  }

  return results.map((x) => x.recipe);
}

function matchByIngredients(indexed, rawIngredients, limit = 20) {
  const userTerms = rawIngredients
    .split(/[,;]+/)
    .map((s) => normalizeTr(s))
    .filter((s) => s.length >= 2);

  if (userTerms.length === 0) return [];

  const scored = [];
  for (const item of indexed) {
    const matched = [];
    const missing = [];

    for (let i = 0; i < item.recipe.malzemeler.length; i++) {
      const normIng = item.normIngs[i];
      const origAd = item.recipe.malzemeler[i].ad;
      const isMatch = userTerms.some((u) => normIng.includes(u) || u.includes(normIng));
      if (isMatch) matched.push(origAd);
      else missing.push(origAd);
    }

    if (matched.length > 0) {
      const uyumYuzdesi = Math.round((matched.length / item.recipe.malzemeler.length) * 100);
      scored.push({
        ...item.recipe,
        eslesme: {
          eslesenSayisi: matched.length,
          toplamMalzeme: item.recipe.malzemeler.length,
          uyumYuzdesi,
          eslesenMalzemeler: matched,
          eksikMalzemeler: missing,
        },
      });
    }
  }

  scored.sort((a, b) => {
    if (b.eslesme.eslesenSayisi !== a.eslesme.eslesenSayisi) {
      return b.eslesme.eslesenSayisi - a.eslesme.eslesenSayisi;
    }
    return b.eslesme.uyumYuzdesi - a.eslesme.uyumYuzdesi;
  });

  return scored.slice(0, limit);
}

module.exports = {
  normalizeTr,
  buildSearchIndex,
  filterRecipes,
  matchByIngredients,
};

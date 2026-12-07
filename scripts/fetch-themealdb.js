// Fetches EVERY recipe from TheMealDB (a..z) with exact photos (strMealThumb) and YouTube videos (strYoutube)
const fs = require('fs');
const path = require('path');

const OUT_RAW = path.join(__dirname, '..', 'data', 'raw', 'themealdb_raw.json');

async function main() {
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const map = new Map();

  for (let i = 0; i < letters.length; i += 6) {
    const batch = letters.slice(i, i + 6);
    await Promise.all(
      batch.map(async (ch) => {
        try {
          const res = await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?f=${ch}`);
          if (!res.ok) return;
          const data = await res.json();
          for (const meal of data?.meals || []) {
            if (meal?.idMeal) map.set(meal.idMeal, meal);
          }
        } catch (e) {
          console.error('Error letter', ch, e.message);
        }
      })
    );
  }

  const list = Array.from(map.values()).sort((a, b) => Number(a.idMeal) - Number(b.idMeal));
  fs.mkdirSync(path.dirname(OUT_RAW), { recursive: true });
  fs.writeFileSync(OUT_RAW, JSON.stringify(list, null, 2), 'utf8');
  console.log(`✅ TheMealDB'den toplam ${list.length} benzersiz tarif (görsel + video dahil) indirildi!`);
}

main();

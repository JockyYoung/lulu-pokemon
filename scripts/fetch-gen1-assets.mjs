import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'src', 'data');
const NORMAL_DIR = path.join(ROOT_DIR, 'public', 'sprites', 'normal');
const SHINY_DIR = path.join(ROOT_DIR, 'public', 'sprites', 'shiny');

const LEGENDARY_IDS = new Set([144, 145, 146, 150, 151]);
const GEN1_MAX = 151;
const CONCURRENCY = 8;

let sharpModule = null;
try {
  const mod = await import('sharp');
  sharpModule = mod.default;
} catch {
  console.warn('sharp unavailable, falling back to raw PNG files.');
}

const IMAGE_EXT = sharpModule ? 'webp' : 'png';

async function fetchWithRetry(url, responseType = 'json', retries = 3) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      if (responseType === 'json') {
        return await res.json();
      }
      const arrBuf = await res.arrayBuffer();
      return Buffer.from(arrBuf);
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  throw lastError;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current], current);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

function getIdFromUrl(url) {
  const match = url.match(/\/(\d+)\/?$/);
  return match ? Number(match[1]) : null;
}

function pickLocalizedName(names, fallback) {
  const zhHans = names.find((n) => n.language.name.toLowerCase() === 'zh-hans');
  if (zhHans?.name) return zhHans.name;
  const zhHant = names.find((n) => n.language.name.toLowerCase() === 'zh-hant');
  if (zhHant?.name) return zhHant.name;
  return fallback;
}

function pickLocalizedGenus(genera) {
  const zhHans = genera.find((g) => g.language.name.toLowerCase() === 'zh-hans');
  if (zhHans?.genus) return zhHans.genus;
  const zhHant = genera.find((g) => g.language.name.toLowerCase() === 'zh-hant');
  if (zhHant?.genus) return zhHant.genus;
  const en = genera.find((g) => g.language.name.toLowerCase() === 'en');
  return en?.genus || '宝可梦';
}

function pickLocalizedFlavor(entries) {
  const clean = (text) =>
    text
      .replace(/[\f\n\r]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const zhHans = entries.find((e) => e.language.name.toLowerCase() === 'zh-hans');
  if (zhHans?.flavor_text) return clean(zhHans.flavor_text);
  const zhHant = entries.find((e) => e.language.name.toLowerCase() === 'zh-hant');
  if (zhHant?.flavor_text) return clean(zhHant.flavor_text);
  const en = entries.find((e) => e.language.name.toLowerCase() === 'en');
  return en?.flavor_text ? clean(en.flavor_text) : '栖息在关都地区的经典宝可梦。';
}

function computeRarity(id, captureRate, isEvolvedFinal) {
  if (LEGENDARY_IDS.has(id)) return 'legendary';
  if ([1, 4, 7, 133].includes(id)) return 'rare';
  if (captureRate <= 45 || [149, 143, 131, 137].includes(id)) return 'epic';
  if (captureRate <= 90 || isEvolvedFinal) return 'rare';
  if (captureRate <= 170) return 'uncommon';
  return 'common';
}

function assignHabitats(id, types, isLegendary) {
  const habitats = new Set();
  if (isLegendary) {
    habitats.add('starlight');
    if (id === 144) habitats.add('mountain');
    if (id === 145) habitats.add('meadow');
    if (id === 146) habitats.add('mountain');
    return Array.from(habitats);
  }

  for (const t of types) {
    if (t === 'grass' || t === 'normal' || t === 'electric' || t === 'fairy') {
      habitats.add('meadow');
    }
    if (t === 'water' || t === 'ice') {
      habitats.add('beach');
    }
    if (t === 'bug' || t === 'poison' || t === 'grass') {
      habitats.add('forest');
    }
    if (t === 'rock' || t === 'ground' || t === 'fire' || t === 'fighting' || t === 'steel') {
      habitats.add('mountain');
    }
    if (t === 'psychic' || t === 'ghost' || t === 'dragon' || t === 'flying') {
      habitats.add('starlight');
    }
  }

  // Thematic adjustments for iconic Gen 1 Pokémon
  if ([1, 2, 3, 25, 26, 39, 40, 133].includes(id)) habitats.add('meadow');
  if ([4, 5, 6, 58, 59, 77, 78].includes(id)) habitats.add('mountain');
  if ([7, 8, 9, 54, 55, 129, 130, 131, 134].includes(id)) habitats.add('beach');
  if ([10, 11, 12, 13, 14, 15, 23, 24, 43, 44, 45, 69, 70, 71, 123, 127].includes(id)) {
    habitats.add('forest');
  }
  if ([35, 36, 92, 93, 94, 135, 137, 143, 147, 148, 149].includes(id)) {
    habitats.add('starlight');
  }

  if (habitats.size === 0) {
    habitats.add('meadow');
  }
  return Array.from(habitats);
}

function parseGen1Chain(rootNode) {
  // Collect Gen 1 links ignoring cross-gen babies (like Pichu, Cleffa, Igglybuff, etc.)
  // Returns map: id -> { familyId, evolvesToIds: number[], stageDepth: number, totalStages: number }
  const infoMap = new Map();

  function collectGen1Trees(node) {
    const id = getIdFromUrl(node.species.url);
    const children = (node.evolves_to || []).flatMap((child) => collectGen1Trees(child));
    if (id !== null && id >= 1 && id <= GEN1_MAX) {
      return [{ id, children }];
    }
    return children;
  }

  const gen1Roots = collectGen1Trees(rootNode);

  function maxDepth(node) {
    if (!node.children.length) return 1;
    return 1 + Math.max(...node.children.map(maxDepth));
  }

  function walk(node, familyId, depth, totalStages) {
    const evolvesToIds = node.children.map((c) => c.id);
    infoMap.set(node.id, {
      familyId,
      evolvesToIds,
      stageDepth: depth,
      totalStages,
    });
    for (const child of node.children) {
      walk(child, familyId, depth + 1, totalStages);
    }
  }

  for (const r of gen1Roots) {
    const totalStages = maxDepth(r);
    walk(r, r.id, 1, totalStages);
  }

  return infoMap;
}

async function saveSprite(id, isShiny) {
  const subdir = isShiny ? SHINY_DIR : NORMAL_DIR;
  const outPath = path.join(subdir, `${id}.${IMAGE_EXT}`);
  try {
    const stat = await fs.stat(outPath);
    if (stat.size > 0) return;
  } catch {
    // file doesn't exist yet
  }

  const url = isShiny
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${id}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

  const rawBuf = await fetchWithRetry(url, 'buffer');
  if (sharpModule) {
    const webpBuf = await sharpModule(rawBuf)
      .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 82 })
      .toBuffer();
    await fs.writeFile(outPath, webpBuf);
  } else {
    await fs.writeFile(outPath, rawBuf);
  }
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(NORMAL_DIR, { recursive: true });
  await fs.mkdir(SHINY_DIR, { recursive: true });

  const ids = Array.from({ length: GEN1_MAX }, (_, i) => i + 1);
  console.log('Fetching Pokémon & species metadata (1..151)...');

  const rawRecords = await runPool(ids, CONCURRENCY, async (id) => {
    const [pokemon, species] = await Promise.all([
      fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}`, 'json'),
      fetchWithRetry(`https://pokeapi.co/api/v2/pokemon-species/${id}`, 'json'),
    ]);
    if (id % 25 === 0 || id === 151) {
      console.log(`  Fetched metadata up to #${id}`);
    }
    return { id, pokemon, species };
  });

  const chainUrls = Array.from(
    new Set(rawRecords.map((r) => r.species.evolution_chain?.url).filter(Boolean))
  );
  console.log(`Fetching ${chainUrls.length} evolution chains...`);

  const chainDataList = await runPool(chainUrls, CONCURRENCY, async (url) => {
    const data = await fetchWithRetry(url, 'json');
    return { url, data };
  });

  const evoInfoBySpeciesId = new Map();
  for (const { data } of chainDataList) {
    const parsed = parseGen1Chain(data.chain);
    for (const [spId, info] of parsed.entries()) {
      evoInfoBySpeciesId.set(spId, info);
    }
  }

  const finalList = rawRecords.map(({ id, pokemon, species }) => {
    const evoInfo = evoInfoBySpeciesId.get(id) || {
      familyId: id,
      evolvesToIds: [],
      stageDepth: 1,
      totalStages: 1,
    };

    const evolvesTo = evoInfo.evolvesToIds.map((targetId) => {
      let candyCost = 50;
      if (id === 129 && targetId === 130) {
        candyCost = 100;
      } else if (evoInfo.totalStages >= 3) {
        candyCost = evoInfo.stageDepth === 1 ? 25 : 100;
      }
      return { id: targetId, candyCost };
    });

    const statsMap = {};
    for (const s of pokemon.stats) {
      statsMap[s.stat.name] = s.base_stat;
    }

    const types = pokemon.types
      .slice()
      .sort((a, b) => a.slot - b.slot)
      .map((t) => t.type.name);

    const isLegendary = LEGENDARY_IDS.has(id);
    const isEvolvedFinal = evoInfo.stageDepth > 1 && evoInfo.evolvesToIds.length === 0;
    const captureRate = species.capture_rate ?? 45;

    return {
      id,
      nameZh: pickLocalizedName(species.names || [], pokemon.name),
      nameEn: pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1),
      genusZh: pickLocalizedGenus(species.genera || []),
      flavorTextZh: pickLocalizedFlavor(species.flavor_text_entries || []),
      types,
      captureRate,
      baseStats: {
        hp: statsMap['hp'] ?? 50,
        atk: statsMap['attack'] ?? 50,
        def: statsMap['defense'] ?? 50,
        spd: statsMap['speed'] ?? 50,
      },
      height: Number((pokemon.height / 10).toFixed(1)),
      weight: Number((pokemon.weight / 10).toFixed(1)),
      isLegendary,
      rarity: computeRarity(id, captureRate, isEvolvedFinal),
      familyId: evoInfo.familyId,
      evolvesTo,
      habitats: assignHabitats(id, types, isLegendary),
    };
  });

  finalList.sort((a, b) => a.id - b.id);

  await fs.writeFile(
    path.join(DATA_DIR, 'pokemonGen1.json'),
    JSON.stringify(finalList, null, 2),
    'utf-8'
  );
  await fs.writeFile(
    path.join(DATA_DIR, 'spriteConfig.json'),
    JSON.stringify({ ext: IMAGE_EXT }, null, 2),
    'utf-8'
  );

  console.log(`Downloading 151 normal + 151 shiny sprites as .${IMAGE_EXT}...`);
  const spriteTasks = [];
  for (const id of ids) {
    spriteTasks.push({ id, isShiny: false });
    spriteTasks.push({ id, isShiny: true });
  }

  let completed = 0;
  await runPool(spriteTasks, CONCURRENCY, async ({ id, isShiny }) => {
    await saveSprite(id, isShiny);
    completed++;
    if (completed % 50 === 0 || completed === spriteTasks.length) {
      console.log(`  Saved ${completed}/${spriteTasks.length} sprites`);
    }
  });

  // Verification assertions
  if (finalList.length !== GEN1_MAX) {
    throw new Error(`Expected 151 Pokémon records, got ${finalList.length}`);
  }
  for (const p of finalList) {
    if (!p.nameZh || !p.habitats.length) {
      throw new Error(`Invalid record for #${p.id}`);
    }
    const normStat = await fs.stat(path.join(NORMAL_DIR, `${p.id}.${IMAGE_EXT}`));
    const shinyStat = await fs.stat(path.join(SHINY_DIR, `${p.id}.${IMAGE_EXT}`));
    if (normStat.size === 0 || shinyStat.size === 0) {
      throw new Error(`Empty sprite file for #${p.id}`);
    }
  }

  console.log('SUCCESS: All 151 Gen 1 Pokémon data & sprites verified on disk!');
}

main().catch((err) => {
  console.error('Failed to fetch Gen 1 assets:', err);
  process.exit(1);
});

// ============================================================
// search.js - Busca por prefixo e agregações (por município e nacional)
// ============================================================

const UNKNOWN_OCCUPATION = 'Profissões não identificadas/registradas';
const AGE_GROUP_ORDER    = ['< 18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

// Retorna o nome legível de um CBO - "784205" → "Alimentador de linha de produção"
// Tenta exato, depois com zero à esquerda, depois retorna o código como fallback
function getCboName(code) {
  if (!code) return UNKNOWN_OCCUPATION;

  if (typeof CBO_MAP === 'undefined') return code; // cboMap.js não carregado

  const paddedCode = String(code).padStart(6, '0');
  const name = CBO_MAP[paddedCode] || CBO_MAP[code] || code;

  if (name === '000000' || String(name).includes('{ñ') || String(name).toLowerCase() === 'ignorado') {
    return UNKNOWN_OCCUPATION;
  }

  return name;
}

function searchByCity(prefix) {
  if (!prefix || !prefix.trim()) return aggregatedCities;

  const keys   = trie.searchPrefix(prefix.trim());
  const result = [];

  for (const key of keys) {
    const aggregated = aggregatedCitiesMap.get(key);
    if (aggregated) result.push(aggregated);
  }
  return result;
}

function formatNumber(n) {
  if (n === null || n === undefined) return '-';
  return Number(n).toLocaleString('pt-BR');
}

// Agrupa os registros do Heap por município dentro do período [startYear, endYear]
function aggregateByCity(startYear, endYear) {
  console.group('[search] aggregateByCity');
  const cities = new Map();

  for (let i = 0; i < heap.size; i++) {
    const record = heap.getByIndex(i);

    // Filtra pelo período selecionado
    if (record.year < startYear || record.year > endYear) continue;

    const key = getCityKey(record);

    if (!cities.has(key)) {
      cities.set(key, {
        key,
        city:      record.city,
        cityCode:  record.cityCode,
        state:     record.state,
        accidents: 0,
        deaths:    0,
        byYear:    {},
        byCbo:     {},
      });
    }

    const entry = cities.get(key);
    entry.accidents++;
    if (record.death) entry.deaths++;

    if (record.year) {
      entry.byYear[record.year] = (entry.byYear[record.year] || 0) + 1;
    }

    if (record.cbo) {
      entry.byCbo[record.cbo] = (entry.byCbo[record.cbo] || 0) + 1;
    }
  }

  cities.forEach(entry => {
    // Profissão mais afetada no município
    const cbos = Object.entries(entry.byCbo);
    if (cbos.length > 0) {
      cbos.sort((a, b) => b[1] - a[1]);
      entry.topOccupationName = getCboName(cbos[0][0]);
    } else {
      entry.topOccupationName = '-';
    }

    // Anos com registros (usado na coluna "Período" da tabela)
    entry.years = Object.keys(entry.byYear).sort();

    // Série completa do período filtrado (anos sem registros = 0) para o gráfico do modal
    entry.periodYears = [];
    for (let y = startYear; y <= endYear; y++) entry.periodYears.push(y);
    entry.periodCounts = entry.periodYears.map(y => entry.byYear[y] || 0);
  });

  console.log(`[search] ${cities.size} municípios agregados`);
  console.groupEnd();
  return cities;
}

function getAgeGroup(age) {
  if (age === null || age < 0 || age > 120) return null;
  if (age < 18)  return '< 18';
  if (age <= 24) return '18-24';
  if (age <= 34) return '25-34';
  if (age <= 44) return '35-44';
  if (age <= 54) return '45-54';
  if (age <= 64) return '55-64';
  return '65+';
}

function aggregateNational(startYear, endYear) {
  console.group('[search] aggregateNational');
  let totalRecords = 0;
  let totalDeaths  = 0;
  let minYear = Infinity, maxYear = -Infinity;

  for (let year = startYear; year <= endYear; year++) {
    const totals = yearTotals.get(year);
    if (!totals) continue;
    totalRecords += totals.records;
    totalDeaths  += totals.deaths;
    if (year < minYear) minYear = year;
    if (year > maxYear) maxYear = year;
  }

  const byOccupation = cboIndex.countByPeriod(startYear, endYear);
  const topOccupations = Array.from(byOccupation.entries(), ([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const byAgeGroup = ageGroupIndex.countByPeriod(startYear, endYear);
  const ageGroups = AGE_GROUP_ORDER.map(label => ({ label, value: byAgeGroup.get(label) || 0 }));

  const period = minYear === Infinity ? '-' : formatPeriodLabel(minYear, maxYear);

  console.log(`[search] total=${totalRecords} | óbitos=${totalDeaths} | período=${period}`);
  console.groupEnd();

  return { topOccupations, ageGroups, totalRecords, totalDeaths, period };
}

// "2024" ou "2022–2026"
function formatPeriodLabel(start, end) {
  return start === end ? String(start) : `${start}–${end}`;
}

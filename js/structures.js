// ============================================================
// structures.js - Estruturas de dados (Heap, Trie) e ordenação (QuickSort)
// ============================================================

// Normaliza texto para comparação: maiúsculas e sem acentos ("São Paulo" -> "SAO PAULO")
function normalizeText(str) {
  return str
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isValidCityCode(code) {
  return /^\d{6,7}$/.test(code) && !/^0+$/.test(code);
}

function getCityKey(record) {
  if (isValidCityCode(record.cityCode)) return record.cityCode;
  return `${normalizeText(record.city)}|${record.state || '-'}`;
}

// ------------------------------------------------------------
// HEAP - arquivo serial (inserção na ordem de chegada)
// Simula um arquivo heap em disco: sem ordenação, acesso por índice
// ------------------------------------------------------------
class Heap {
  constructor() {
    this.records = [];
  }

  insert(record) {
    this.records.push(record);
  }

  getByIndex(index) {
    return this.records[index] ?? null;
  }

  get size() {
    return this.records.length;
  }
}

class TrieNode {
  constructor() {
    this.children = {};
    this.keys     = new Set();
    this.isEnd    = false;
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
  }

  insert(str, cityKey) {
    let node = this.root;
    for (const char of normalizeText(str)) {
      if (!node.children[char]) {
        node.children[char] = new TrieNode();
      }
      node = node.children[char];
      node.keys.add(cityKey);
    }
    node.isEnd = true;
  }

  searchPrefix(prefix) {
    if (!prefix) return [];
    let node = this.root;
    for (const char of normalizeText(prefix)) {
      if (!node.children[char]) return [];
      node = node.children[char];
    }
    return Array.from(node.keys);
  }
}

class InvertedIndex {
  constructor() {
    this.byYear = new Map();
  }

  insert(year, key, heapIndex) {
    let yearMap = this.byYear.get(year);
    if (!yearMap) {
      yearMap = new Map();
      this.byYear.set(year, yearMap);
    }
    let postings = yearMap.get(key);
    if (!postings) {
      postings = [];
      yearMap.set(key, postings);
    }
    postings.push(heapIndex);
  }

  countByPeriod(startYear, endYear) {
    const counts = new Map();
    for (let year = startYear; year <= endYear; year++) {
      const yearMap = this.byYear.get(year);
      if (!yearMap) continue;
      for (const [key, postings] of yearMap.entries()) {
        counts.set(key, (counts.get(key) || 0) + postings.length);
      }
    }
    return counts;
  }
}

// ============================================================
// QUICKSORT - Ordenação de municípios por número de óbitos (decrescente)
// ============================================================
function quickSortCities(arr, left = 0, right = arr.length - 1) {
  if (left < right) {
    const pivotIndex = partition(arr, left, right);
    // Ordena recursivamente a sublista à esquerda do pivô
    quickSortCities(arr, left, pivotIndex - 1);
    // Ordena recursivamente a sublista à direita do pivô
    quickSortCities(arr, pivotIndex + 1, right);
  }
  return arr;
}

function partition(arr, left, right) {
  const pivotValue = arr[right].deaths ?? 0;
  let i = left - 1;

  for (let j = left; j < right; j++) {
    const currentDeaths = arr[j].deaths ?? 0;

    // Ordem decrescente
    if (currentDeaths > pivotValue) {
      i++;
      // Troca os elementos de lugar
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  // Coloca o pivô na posição correta
  [arr[i + 1], arr[right]] = [arr[right], arr[i + 1]];
  return i + 1;
}

const heap          = new Heap();
const trie          = new Trie();
const cboIndex      = new InvertedIndex();
const ageGroupIndex = new InvertedIndex();
const yearTotals    = new Map();

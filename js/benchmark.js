// ============================================================================
// js/benchmark.js - Suíte de Benchmark de Estruturas de Dados e Organização de Arquivos
// Execução isolada via Console do DevTools: await runBenchmarks()
// Não modifica o heap, a trie e demais estruturas da aplicação.
// ============================================================================

(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // Utilitários
  // --------------------------------------------------------------------------

  function getParseLineFn() {
    if (typeof global.parseLine === 'function') return global.parseLine;
    throw new Error('[Benchmark] Função parseLine não encontrada no escopo global.');
  }

  function getQuickSortFn() {
    if (typeof global.quickSortCities === 'function') return global.quickSortCities;
    if (typeof global.quickSortMunicipios === 'function') return global.quickSortMunicipios;
    throw new Error('[Benchmark] Função quickSortCities/quickSortMunicipios não encontrada.');
  }

  function getDeathCount(item) {
    return item.deaths ?? item.obitos ?? 0;
  }

  function safeNormalize(str) {
    if (typeof global.normalizeText === 'function') return global.normalizeText(str || '');
    return String(str || '')
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function safeGetAgeGroup(age) {
    if (typeof global.getAgeGroup === 'function') return global.getAgeGroup(age);
    if (age === null || age === undefined || age < 0 || age > 120) return null;
    if (age < 18) return '< 18';
    if (age <= 24) return '18-24';
    if (age <= 34) return '25-34';
    if (age <= 44) return '35-44';
    if (age <= 54) return '45-54';
    if (age <= 64) return '55-64';
    return '65+';
  }

  function safeGetCboName(code) {
    if (typeof global.getCboName === 'function') return global.getCboName(code);
    return code || 'Profissões não identificadas/registradas';
  }

  // Detecta o período atualmente filtrado na interface (DOM) ou nos registros do heap
  function detectCurrentPeriod() {
    const startEl = document.getElementById('period-start');
    const endEl   = document.getElementById('period-end');
    const statEl  = document.getElementById('stat-periodo');

    let startYear = startEl ? parseInt(startEl.value, 10) : NaN;
    let endYear   = endEl ? parseInt(endEl.value, 10) : NaN;

    if (isNaN(startYear) || isNaN(endYear)) {
      const label = statEl ? statEl.textContent.trim() : '';
      const match = label.match(/(\d{4})(?:\D+(\d{4}))?/);
      if (match) {
        startYear = parseInt(match[1], 10);
        endYear   = match[2] ? parseInt(match[2], 10) : startYear;
      }
    }

    if ((isNaN(startYear) || isNaN(endYear)) && typeof heap !== 'undefined' && heap.size > 0) {
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < heap.size; i++) {
        const y = heap.getByIndex(i).year;
        if (y && y < minY) minY = y;
        if (y && y > maxY) maxY = y;
      }
      startYear = minY === Infinity ? 2026 : minY;
      endYear   = maxY === -Infinity ? 2026 : maxY;
    }

    if (isNaN(startYear) || isNaN(endYear)) {
      startYear = 2026;
      endYear   = 2026;
    }

    const label = startYear === endYear ? String(startYear) : `${startYear}–${endYear}`;
    return { startYear, endYear, label };
  }

  // Recupera o array de municípios agregados sem alterar a referência original
  function getAggregatedCitiesSource(startYear, endYear) {
    if (typeof aggregatedCities !== 'undefined' && Array.isArray(aggregatedCities) && aggregatedCities.length > 0) {
      return aggregatedCities;
    }
    if (typeof global.aggregateByCity === 'function' && typeof heap !== 'undefined' && heap.size > 0) {
      return Array.from(global.aggregateByCity(startYear, endYear).values());
    }
    return [];
  }

  // Embaralhamento Fisher-Yates (não altera o array original)
  function shuffleClone(arr) {
    const copy = arr.map(item => ({ ...item }));
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function formatMs(ms) {
    return Number(ms.toFixed(3));
  }

  // ==========================================================================
  // ESTRUTURAS CLÁSSICAS DE ORGANIZAÇÃO DE ARQUIVOS (Independentes)
  // ==========================================================================

  // 1A. Arquivo Serial (Heap temporário) — Inclusão direta no final em O(1)
  class TempSerialHeap {
    constructor() {
      this.records = [];
    }
    insert(record) {
      this.records.push(record);
    }
    get size() {
      return this.records.length;
    }
  }

  // 1B. Arquivo Sequencial (Ordenado fisicamente por município)
  // Busca binária O(log N) para localizar a posição + deslocamento O(N) via splice
  class TempSequentialFile {
    constructor() {
      this.records = [];
    }
    insert(record) {
      const key = safeNormalize(record.city);
      let low = 0;
      let high = this.records.length;

      while (low < high) {
        const mid = (low + high) >>> 1;
        if (safeNormalize(this.records[mid].city) <= key) {
          low = mid + 1;
        } else {
          high = mid;
        }
      }
      // Desloca elementos à direita para preservar a ordem física: custo O(N)
      this.records.splice(low, 0, record);
    }
    get size() {
      return this.records.length;
    }
  }

  // 1C. Arquivo Indexado (Arquivo Principal Serial + Índice Secundário Exaustivo Ordenado)
  // Como foi implementado:
  //   - Arquivo Principal: armazena os registros em ordem de chegada (Heap) em O(1),
  //     evitando movimentação física de registros completos na memória.
  //   - Arquivo de Índice: mantém entradas leves { key, pos } apontando para o endereço
  //     (índice) do registro no Arquivo Principal. Ao final da carga em lote (ou via
  //     manutenção), o vetor de índice é ordenado por chave em O(N log N), permitindo
  //     buscas binárias posteriores sem o custo quadrático O(N²) do Arquivo Sequencial.
  class TempIndexedFile {
    constructor() {
      this.mainFile = []; // Arquivo principal (serial)
      this.index    = []; // Índice secundário exaustivo: { key, pos }
    }
    insert(record) {
      const pos = this.mainFile.length;
      this.mainFile.push(record);
      this.index.push({ key: safeNormalize(record.city), pos });
    }
    buildIndex() {
      this.index.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    }
    get size() {
      return this.mainFile.length;
    }
  }

  // --------------------------------------------------------------------------
  // 2. Estruturas de Agregação: Arquivo Invertido vs Arquivo Indexado
  // --------------------------------------------------------------------------

  // 2A. Arquivo Invertido: Dicionário de chaves -> Listas de Postings (endereços no Heap). Profissões e Faixa Etária
  class InvertedIndexAggregator {
    constructor(sourceHeap, startYear, endYear) {
      this.cboPostings = new Map(); // labelCbo -> number[] (lista de postings)
      this.agePostings = new Map(); // faixaEtaria -> number[] (lista de postings)

      const ageOrder = typeof AGE_GROUP_ORDER !== 'undefined'
        ? AGE_GROUP_ORDER
        : ['< 18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
      ageOrder.forEach(g => this.agePostings.set(g, []));

      for (let i = 0; i < sourceHeap.size; i++) {
        const rec = sourceHeap.getByIndex(i);
        if (rec.year < startYear || rec.year > endYear) continue;

        if (rec.cbo) {
          const label = safeGetCboName(rec.cbo) || rec.cbo;
          if (!this.cboPostings.has(label)) this.cboPostings.set(label, []);
          this.cboPostings.get(label).push(i);
        }

        const group = safeGetAgeGroup(rec.age);
        if (group && this.agePostings.has(group)) {
          this.agePostings.get(group).push(i);
        }
      }
    }

    // Consulta agregada: lê apenas o comprimento (.length) de cada lista de postings — O(V)
    aggregate() {
      const occupations = [];
      for (const [label, postings] of this.cboPostings.entries()) {
        occupations.push({ label, value: postings.length });
      }
      occupations.sort((a, b) => b.value - a.value);
      const topOccupations = occupations.slice(0, 8);

      const ageGroups = [];
      for (const [label, postings] of this.agePostings.entries()) {
        ageGroups.push({ label, value: postings.length });
      }

      return { topOccupations, ageGroups };
    }
  }

  // 2B. Arquivo Indexado para Agregação:Índices secundários exaustivos ordenados por CBO e Faixa Etária
  // Cada entrada armazena { key, pos } ordenada; a agregação percorre as entradas ordenadas
  class IndexedFileAggregator {
    constructor(sourceHeap, startYear, endYear) {
      this.cboIndex = [];
      this.ageIndex = [];

      for (let i = 0; i < sourceHeap.size; i++) {
        const rec = sourceHeap.getByIndex(i);
        if (rec.year < startYear || rec.year > endYear) continue;

        if (rec.cbo) {
          const label = safeGetCboName(rec.cbo) || rec.cbo;
          this.cboIndex.push({ key: label, pos: i });
        }

        const group = safeGetAgeGroup(rec.age);
        if (group) {
          this.ageIndex.push({ key: group, pos: i });
        }
      }

      this.cboIndex.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      this.ageIndex.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    }

    aggregate() {
      // Contagem sequencial por quebra de chave no índice de CBO
      const occupations = [];
      if (this.cboIndex.length > 0) {
        let currentKey = this.cboIndex[0].key;
        let count = 1;
        for (let i = 1; i < this.cboIndex.length; i++) {
          if (this.cboIndex[i].key === currentKey) {
            count++;
          } else {
            occupations.push({ label: currentKey, value: count });
            currentKey = this.cboIndex[i].key;
            count = 1;
          }
        }
        occupations.push({ label: currentKey, value: count });
      }
      occupations.sort((a, b) => b.value - a.value);
      const topOccupations = occupations.slice(0, 8);

      // Contagem sequencial por quebra de chave no índice de Faixa Etária
      const ageCounts = {};
      if (this.ageIndex.length > 0) {
        let currentKey = this.ageIndex[0].key;
        let count = 1;
        for (let i = 1; i < this.ageIndex.length; i++) {
          if (this.ageIndex[i].key === currentKey) {
            count++;
          } else {
            ageCounts[currentKey] = count;
            currentKey = this.ageIndex[i].key;
            count = 1;
          }
        }
        ageCounts[currentKey] = count;
      }

      const ageOrder = typeof AGE_GROUP_ORDER !== 'undefined'
        ? AGE_GROUP_ORDER
        : ['< 18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
      const ageGroups = ageOrder.map(label => ({ label, value: ageCounts[label] || 0 }));

      return { topOccupations, ageGroups };
    }
  }

  // --------------------------------------------------------------------------
  // 3A. Arquivo Indexado para Busca por Prefixo (Índice Secundário Ordenado + Postings)
  // Busca por prefixo via Busca Binária — O(log V + m)
  // --------------------------------------------------------------------------
  class SecondaryIndexWithPostings {
    constructor() {
      this.entries = []; // [{ key: "SAO PAULO", postings: [0, 14, ...] }] ordenado por key
    }

    buildFromHeap(sourceHeap) {
      const map = new Map();
      for (let i = 0; i < sourceHeap.size; i++) {
        const rec = sourceHeap.getByIndex(i);
        if (!rec || !rec.city) continue;
        const key = safeNormalize(rec.city);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(i);
      }

      this.entries = Array.from(map.entries())
        .map(([key, postings]) => ({ key, postings }))
        .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    }

    // Busca binária para localizar a primeira chave >= prefix, depois varre enquanto casar
    searchPrefix(prefix) {
      if (!prefix) return [];
      const norm = safeNormalize(prefix);
      let low = 0;
      let high = this.entries.length;

      while (low < high) {
        const mid = (low + high) >>> 1;
        if (this.entries[mid].key < norm) {
          low = mid + 1;
        } else {
          high = mid;
        }
      }

      const results = [];
      for (let i = low; i < this.entries.length; i++) {
        if (!this.entries[i].key.startsWith(norm)) break;
        const postings = this.entries[i].postings;
        for (let j = 0; j < postings.length; j++) {
          results.push(postings[j]);
        }
      }
      return results;
    }

    get vocabularySize() {
      return this.entries.length;
    }
  }

  // --------------------------------------------------------------------------
  // 3B. Árvore B (BTreeIndex) de grau mínimo t = 4
  // Armazena chaves de municípios normalizadas e suas listas de postings.
  // Busca por intervalo de prefixo em O(log_t V + m).
  // --------------------------------------------------------------------------
  class BTreeNode {
    constructor(t, leaf = true) {
      this.t        = t;     // Grau mínimo (máx. 2t - 1 chaves, 2t filhos)
      this.leaf     = leaf;
      this.keys     = [];    // Array de { key: string, postings: number[] }
      this.children = [];    // Array de BTreeNode
    }
  }

  class BTreeIndex {
    constructor(t = 4) {
      this.t    = t;
      this.root = new BTreeNode(t, true);
      this.vocabularySize = 0;
    }

    // Busca exata de uma entrada na árvore para evitar chaves duplicadas
    _findEntry(node, key) {
      let i = 0;
      while (i < node.keys.length && key > node.keys[i].key) {
        i++;
      }
      if (i < node.keys.length && node.keys[i].key === key) {
        return node.keys[i];
      }
      if (node.leaf) return null;
      return this._findEntry(node.children[i], key);
    }

    insert(rawKey, heapIndex) {
      const key = safeNormalize(rawKey);
      if (!key) return;

      // Se o município já existe na Árvore B, apenas anexa o índice na lista de postings
      const existing = this._findEntry(this.root, key);
      if (existing) {
        existing.postings.push(heapIndex);
        return;
      }

      const root = this.root;
      if (root.keys.length === 2 * this.t - 1) {
        const newRoot = new BTreeNode(this.t, false);
        newRoot.children.push(root);
        this._splitChild(newRoot, 0);
        this.root = newRoot;
        this._insertNonFull(newRoot, key, heapIndex);
      } else {
        this._insertNonFull(root, key, heapIndex);
      }
      this.vocabularySize++;
    }

    _splitChild(parent, childIdx) {
      const t = this.t;
      const fullChild = parent.children[childIdx];
      const rightChild = new BTreeNode(t, fullChild.leaf);

      // Chave mediana que sobe para o pai
      const medianKey = fullChild.keys[t - 1];

      // Metade direita das chaves vai para rightChild
      rightChild.keys = fullChild.keys.slice(t);
      fullChild.keys  = fullChild.keys.slice(0, t - 1);

      // Se não for folha, transfere também os ponteiros de filhos correspondentes
      if (!fullChild.leaf) {
        rightChild.children = fullChild.children.slice(t);
        fullChild.children  = fullChild.children.slice(0, t);
      }

      parent.children.splice(childIdx + 1, 0, rightChild);
      parent.keys.splice(childIdx, 0, medianKey);
    }

    _insertNonFull(node, key, heapIndex) {
      let i = node.keys.length - 1;

      if (node.leaf) {
        node.keys.push(null);
        while (i >= 0 && key < node.keys[i].key) {
          node.keys[i + 1] = node.keys[i];
          i--;
        }
        node.keys[i + 1] = { key, postings: [heapIndex] };
      } else {
        while (i >= 0 && key < node.keys[i].key) {
          i--;
        }
        i++;
        if (node.children[i].keys.length === 2 * this.t - 1) {
          this._splitChild(node, i);
          if (key > node.keys[i].key) {
            i++;
          }
        }
        this._insertNonFull(node.children[i], key, heapIndex);
      }
    }

    buildFromHeap(sourceHeap) {
      for (let i = 0; i < sourceHeap.size; i++) {
        const rec = sourceHeap.getByIndex(i);
        if (rec && rec.city) {
          this.insert(rec.city, i);
        }
      }
    }

    // Busca por intervalo de prefixo podando subárvores fora do intervalo [prefix, prefix+\uffff]
    searchPrefix(prefix) {
      if (!prefix) return [];
      const norm = safeNormalize(prefix);
      const results = [];
      this._searchPrefixNode(this.root, norm, results);
      return results;
    }

    _searchPrefixNode(node, normPrefix, results) {
      let i = 0;
      const n = node.keys.length;

      while (i < n) {
        const currentKey = node.keys[i].key;

        // Se a chave atual já é >= prefixo, a subárvore à esquerda pode conter chaves com o prefixo
        if (currentKey >= normPrefix) {
          if (!node.leaf) {
            this._searchPrefixNode(node.children[i], normPrefix, results);
          }

          if (currentKey.startsWith(normPrefix)) {
            const postings = node.keys[i].postings;
            for (let p = 0; p < postings.length; p++) {
              results.push(postings[p]);
            }
          } else {
            // Chave já ultrapassou lexicograficamente o intervalo do prefixo
            return;
          }
        }
        i++;
      }

      // Verifica a última subárvore à direita se não houve parada antecipada
      if (!node.leaf) {
        this._searchPrefixNode(node.children[i], normPrefix, results);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. Algoritmos de Ordenação Alternativos (Decrescente por óbitos)
  // --------------------------------------------------------------------------

  function bubbleSortCities(arr) {
    const n = arr.length;
    let swapped;
    for (let i = 0; i < n - 1; i++) {
      swapped = false;
      for (let j = 0; j < n - 1 - i; j++) {
        if (getDeathCount(arr[j]) < getDeathCount(arr[j + 1])) {
          const tmp = arr[j];
          arr[j] = arr[j + 1];
          arr[j + 1] = tmp;
          swapped = true;
        }
      }
      if (!swapped) break;
    }
    return arr;
  }

  function mergeSortCities(arr) {
    if (arr.length <= 1) return arr;
    const mid   = arr.length >>> 1;
    const left  = mergeSortCities(arr.slice(0, mid));
    const right = mergeSortCities(arr.slice(mid));
    return _mergeDesc(left, right);
  }

  function _mergeDesc(left, right) {
    const result = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
      if (getDeathCount(left[i]) >= getDeathCount(right[j])) {
        result.push(left[i++]);
      } else {
        result.push(right[j++]);
      }
    }
    while (i < left.length) result.push(left[i++]);
    while (j < right.length) result.push(right[j++]);
    return result;
  }

  // ==========================================================================
  // 1: Benchmark do Arquivo Principal de Dados (Download + Carga isolada)
  // ==========================================================================

  async function benchmarkDataFile({
    startYear,
    startMonth = 1,
    endYear,
    endMonth = 12,
    maxRecords = 25000, // Limite de segurança para evitar travar a aba no Arquivo Sequencial O(N²)
  } = {}) {
    const period = detectCurrentPeriod();
    const sYear  = startYear ?? period.startYear;
    const eYear  = endYear ?? period.endYear;
    const periodLabel = sYear === eYear ? `${sYear}` : `${sYear}–${eYear}`;

    const prefix   = typeof CSV_PATH_PREFIX !== 'undefined' ? CSV_PATH_PREFIX : 'data/D.SDA.PDA.005.CAT.';
    const parseFn  = getParseLineFn();
    const fileList = generateFileList(prefix, sYear, startMonth, eYear, endMonth);

    // 1. Download e parsing dos CSVs para um buffer descartável (isola latência de rede das estruturas)
    const parsedRecords = [];
    let filesRead = 0;

    for (const file of fileList) {
      if (parsedRecords.length >= maxRecords) break;
      try {
        const text    = await fetchLatin1(file);
        const lines   = text.split('\n');
        const headers = parseFn(lines[0].replace(/\r/g, ''));
        const format  = detectFormat(headers);
        filesRead++;

        for (let i = 1; i < lines.length; i++) {
          if (parsedRecords.length >= maxRecords) break;
          const line = lines[i].replace(/\r/g, '').trim();
          if (!line) continue;

          const values = parseFn(line);
          if (values.length < 10) continue;

          const record = convertLine(values, headers, format);
          if (!record.city || !record.year) continue;
          parsedRecords.push(record);
        }
      } catch (err) {
        if (!String(err.message).includes('404')) {
          console.warn(`[Benchmark F1] Falha ao ler ${file}:`, err.message);
        }
      }
    }

    const total = parsedRecords.length;
    if (total === 0) {
      console.warn('[Benchmark F1] Nenhum registro encontrado nos CSVs do período informado.');
      return [];
    }

    // 2. Arquivo Serial (Heap) — O(1) por inserção
    const t0Serial = performance.now();
    const serialHeap = new TempSerialHeap();
    for (let i = 0; i < total; i++) {
      serialHeap.insert(parsedRecords[i]);
    }
    const msSerial = performance.now() - t0Serial;

    // 3. Arquivo Indexado — O(1) no principal + O(N log N) na ordenação do índice secundário
    const t0Indexed = performance.now();
    const indexedFile = new TempIndexedFile();
    for (let i = 0; i < total; i++) {
      indexedFile.insert(parsedRecords[i]);
    }
    indexedFile.buildIndex();
    const msIndexed = performance.now() - t0Indexed;

    // 4. Arquivo Sequencial — O(log N) busca binária + O(N) deslocamento físico por inserção => O(N²)
    const t0Seq = performance.now();
    const seqFile = new TempSequentialFile();
    for (let i = 0; i < total; i++) {
      seqFile.insert(parsedRecords[i]);
    }
    const msSeq = performance.now() - t0Seq;

    const results = [
      {
        'Algoritmo': 'Arquivo Serial (Heap Implementado)',
        'Período Filtrado': periodLabel,
        'Volume / Registros': total,
        'Tempo (ms)': formatMs(msSerial),
      },
      {
        'Algoritmo': 'Arquivo Indexado (Principal Serial + Índice Ordenado)',
        'Período Filtrado': periodLabel,
        'Volume / Registros': total,
        'Tempo (ms)': formatMs(msIndexed),
      },
      {
        'Algoritmo': 'Arquivo Sequencial (Ordenado por Município)',
        'Período Filtrado': periodLabel,
        'Volume / Registros': total,
        'Tempo (ms)': formatMs(msSeq),
      },
    ];

    console.group(`%c[Frente 1] Arquivo Principal de Dados (${filesRead} CSVs lidos | limite=${maxRecords})`, 'color:#2563eb;font-weight:bold;');
    console.table(results);
    console.groupEnd();

    return results;
  }

  // ==========================================================================
  // 2: Benchmark de Agregação para os Gráficos (CBO e Faixa Etária)
  // ==========================================================================

  function benchmarkAggregation({ startYear, endYear, iterations = 10 } = {}) {
    if (typeof heap === 'undefined' || heap.size === 0) {
      console.warn('[Benchmark F2] O heap global está vazio. Aguarde o carregamento da aplicação.');
      return [];
    }

    const period = detectCurrentPeriod();
    const sYear  = startYear ?? period.startYear;
    const eYear  = endYear ?? period.endYear;
    const periodLabel = sYear === eYear ? `${sYear}` : `${sYear}–${eYear}`;

    // Conta registros válidos no período filtrado
    let filteredCount = 0;
    for (let i = 0; i < heap.size; i++) {
      const y = heap.getByIndex(i).year;
      if (y >= sYear && y <= eYear) filteredCount++;
    }

    // Pré-construção das estruturas indexadas (fora do loop de consulta para medir tempo de resposta dos gráficos)
    const tBuildInv = performance.now();
    const invertedAgg = new InvertedIndexAggregator(heap, sYear, eYear);
    const msBuildInv = performance.now() - tBuildInv;

    const tBuildIdx = performance.now();
    const indexedAgg = new IndexedFileAggregator(heap, sYear, eYear);
    const msBuildIdx = performance.now() - tBuildIdx;

    // 1. Arquivo Invertido — leitura direta do tamanho das listas de postings O(V)
    let sumInv = 0;
    for (let it = 0; it < iterations; it++) {
      const t0 = performance.now();
      invertedAgg.aggregate();
      sumInv += performance.now() - t0;
    }

    // 2. Arquivo Indexado — contagem por quebra de chave nos índices secundários ordenados O(N)
    let sumIdx = 0;
    for (let it = 0; it < iterations; it++) {
      const t0 = performance.now();
      indexedAgg.aggregate();
      sumIdx += performance.now() - t0;
    }

    // 3. Arquivo Serial (Heap sem índice) — varredura linear O(N) a cada consulta
    const ageOrder = typeof AGE_GROUP_ORDER !== 'undefined'
      ? AGE_GROUP_ORDER
      : ['< 18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

    let sumSerial = 0;
    for (let it = 0; it < iterations; it++) {
      const t0 = performance.now();
      const byOccupation = {};
      const byAgeGroup = {};
      ageOrder.forEach(g => { byAgeGroup[g] = 0; });

      for (let i = 0; i < heap.size; i++) {
        const rec = heap.getByIndex(i);
        if (rec.year < sYear || rec.year > eYear) continue;

        if (rec.cbo) {
          const label = safeGetCboName(rec.cbo) || rec.cbo;
          if (!byOccupation[label]) byOccupation[label] = { label, value: 0 };
          byOccupation[label].value++;
        }
        const group = safeGetAgeGroup(rec.age);
        if (group) byAgeGroup[group]++;
      }
      Object.values(byOccupation).sort((a, b) => b.value - a.value).slice(0, 8);
      ageOrder.map(label => ({ label, value: byAgeGroup[label] }));

      sumSerial += performance.now() - t0;
    }

    const results = [
      {
        'Algoritmo': 'Arquivo Invertido (Implementado - Postings CBO/Idade)',
        'Período Filtrado': periodLabel,
        'Volume / Registros': filteredCount,
        'Tempo (ms)': formatMs(sumInv / iterations),
      },
      {
        'Algoritmo': 'Arquivo Indexado (Índices Secundários Ordenados)',
        'Período Filtrado': periodLabel,
        'Volume / Registros': filteredCount,
        'Tempo (ms)': formatMs(sumIdx / iterations),
      },
      {
        'Algoritmo': 'Arquivo Serial (Heap sem Índice - Varredura Linear)',
        'Período Filtrado': periodLabel,
        'Volume / Registros': filteredCount,
        'Tempo (ms)': formatMs(sumSerial / iterations),
      },
    ];

    console.group(`%c[Frente 2] Agregação para Gráficos (média de ${iterations} consultas)`, 'color:#059669;font-weight:bold;');
    console.info(`Tempo de construção única (setup): Arquivo Invertido = ${formatMs(msBuildInv)} ms | Arquivo Indexado = ${formatMs(msBuildIdx)} ms`);
    console.table(results);
    console.groupEnd();

    return results;
  }

  // ==========================================================================
  // 3: Benchmark de Indexação e Busca por Prefixo
  // ==========================================================================

  function benchmarkPrefixSearch({
    prefixes = ['SAO', 'PORTO', 'RIO', 'BELO', 'CUR', 'FOR', 'SAL', 'MAN', 'CAM', 'SAN'],
    repetitions = 100,
  } = {}) {
    if (typeof heap === 'undefined' || heap.size === 0 || typeof trie === 'undefined') {
      console.warn('[Benchmark F3] Heap ou Trie globais não estão prontos.');
      return [];
    }

    const period = detectCurrentPeriod();
    const totalRecords = heap.size;

    // Construção das estruturas alternativas a partir do heap atual
    const tBuildIdx = performance.now();
    const secondaryIdx = new SecondaryIndexWithPostings();
    secondaryIdx.buildFromHeap(heap);
    const msBuildIdx = performance.now() - tBuildIdx;

    const tBuildBTree = performance.now();
    const btree = new BTreeIndex(4); // Grau mínimo t = 4
    btree.buildFromHeap(heap);
    const msBuildBTree = performance.now() - tBuildBTree;

    // 1. Trie (Implementada) — O(k)
    const t0Trie = performance.now();
    for (let r = 0; r < repetitions; r++) {
      for (let p = 0; p < prefixes.length; p++) {
        trie.searchPrefix(prefixes[p]);
      }
    }
    const msTrie = performance.now() - t0Trie;

    // 2. Arquivo Indexado (Índice Secundário Ordenado + Busca Binária) — O(log V + m)
    const t0Idx = performance.now();
    for (let r = 0; r < repetitions; r++) {
      for (let p = 0; p < prefixes.length; p++) {
        secondaryIdx.searchPrefix(prefixes[p]);
      }
    }
    const msIdx = performance.now() - t0Idx;

    // 3. Árvore B (t = 4) — O(log_t V + m)
    const t0BTree = performance.now();
    for (let r = 0; r < repetitions; r++) {
      for (let p = 0; p < prefixes.length; p++) {
        btree.searchPrefix(prefixes[p]);
      }
    }
    const msBTree = performance.now() - t0BTree;

    const totalQueries = prefixes.length * repetitions;

    const results = [
      {
        'Algoritmo': 'Trie (Árvore Digital Implementada)',
        'Período Filtrado': period.label,
        'Volume / Registros': totalRecords,
        'Tempo (ms)': formatMs(msTrie),
      },
      {
        'Algoritmo': 'Arquivo Indexado (Busca Binária + Postings)',
        'Período Filtrado': period.label,
        'Volume / Registros': totalRecords,
        'Tempo (ms)': formatMs(msIdx),
      },
      {
        'Algoritmo': 'Árvore B (BTreeIndex t = 4 + Postings)',
        'Período Filtrado': period.label,
        'Volume / Registros': totalRecords,
        'Tempo (ms)': formatMs(msBTree),
      },
    ];

    console.group(`%c[Frente 3] Busca por Prefixo (${totalQueries} buscas | ${secondaryIdx.vocabularySize} municípios únicos)`, 'color:#7c3aed;font-weight:bold;');
    console.info(`Construção a partir do Heap: Índice Secundário = ${formatMs(msBuildIdx)} ms | Árvore B (t=4) = ${formatMs(msBuildBTree)} ms`);
    console.table(results);
    console.groupEnd();

    return results;
  }

  // ==========================================================================
  // 4: Benchmark de Ordenação (Média de 10 iterações)
  // ==========================================================================

  function benchmarkSorting({ iterations = 10 } = {}) {
    const period = detectCurrentPeriod();
    const source = getAggregatedCitiesSource(period.startYear, period.endYear);

    if (!source || source.length === 0) {
      console.warn('[Benchmark F4] Nenhum município agregado disponível para ordenação.');
      return [];
    }

    const quickSortFn = getQuickSortFn();
    const count = source.length;

    let sumQuick  = 0;
    let sumMerge  = 0;
    let sumBubble = 0;

    for (let it = 0; it < iterations; it++) {
      // Gera uma permutação aleatória única por iteração e clona igualmente para os 3 algoritmos
      const baseShuffled = shuffleClone(source);
      const cloneQuick   = baseShuffled.slice();
      const cloneMerge   = baseShuffled.slice();
      const cloneBubble  = baseShuffled.slice();

      const t0Q = performance.now();
      quickSortFn(cloneQuick, 0, cloneQuick.length - 1);
      sumQuick += performance.now() - t0Q;

      const t0M = performance.now();
      mergeSortCities(cloneMerge);
      sumMerge += performance.now() - t0M;

      const t0B = performance.now();
      bubbleSortCities(cloneBubble);
      sumBubble += performance.now() - t0B;
    }

    const results = [
      {
        'Algoritmo': 'QuickSort (Implementado)',
        'Período Filtrado': period.label,
        'Volume / Registros': count,
        'Tempo (ms)': formatMs(sumQuick / iterations),
      },
      {
        'Algoritmo': 'MergeSort',
        'Período Filtrado': period.label,
        'Volume / Registros': count,
        'Tempo (ms)': formatMs(sumMerge / iterations),
      },
      {
        'Algoritmo': 'BubbleSort',
        'Período Filtrado': period.label,
        'Volume / Registros': count,
        'Tempo (ms)': formatMs(sumBubble / iterations),
      },
    ];

    console.group(`%c[Frente 4] Ordenação de Municípios por Óbitos (média de ${iterations} iterações)`, 'color:#dc2626;font-weight:bold;');
    console.table(results);
    console.groupEnd();

    return results;
  }

  // ==========================================================================
  // ORQUESTRADOR PRINCIPAL
  // ==========================================================================

  async function runBenchmarks(options = {}) {
    console.log('%c============================================================', 'color:#111827;font-weight:bold;');
    console.log('%c CAT Insight — Suíte de Benchmark de Estruturas de Dados', 'color:#111827;font-weight:bold;font-size:13px;');
    console.log('%c============================================================', 'color:#111827;font-weight:bold;');

    const period = detectCurrentPeriod();
    const cfg = {
      startYear: options.startYear ?? period.startYear,
      endYear:   options.endYear   ?? period.endYear,
      startMonth: options.startMonth ?? 1,
      endMonth:   options.endMonth   ?? 12,
      maxRecords: options.maxRecords ?? 25000,
      aggregationIterations: options.aggregationIterations ?? 10,
      prefixRepetitions: options.prefixRepetitions ?? 100,
      sortingIterations: options.sortingIterations ?? 10,
    };

    const f1 = await benchmarkDataFile({
      startYear:  cfg.startYear,
      startMonth: cfg.startMonth,
      endYear:    cfg.endYear,
      endMonth:   cfg.endMonth,
      maxRecords: cfg.maxRecords,
    });

    const f2 = benchmarkAggregation({
      startYear:  cfg.startYear,
      endYear:    cfg.endYear,
      iterations: cfg.aggregationIterations,
    });

    const f3 = benchmarkPrefixSearch({
      repetitions: cfg.prefixRepetitions,
    });

    const f4 = benchmarkSorting({
      iterations: cfg.sortingIterations,
    });

    console.log('%c[Benchmark] Execução concluída com sucesso. Estruturas globais preservadas.', 'color:#059669;font-weight:bold;');

    return {
      arquivoPrincipal: f1,
      agregacao: f2,
      buscaPrefixo: f3,
      ordenacao: f4,
    };
  }

  // Expõe apenas a suíte no escopo global para uso no Console do DevTools
  global.runBenchmarks         = runBenchmarks;
  global.benchmarkDataFile     = benchmarkDataFile;
  global.benchmarkAggregation  = benchmarkAggregation;
  global.benchmarkPrefixSearch = benchmarkPrefixSearch;
  global.benchmarkSorting      = benchmarkSorting;
})(window);

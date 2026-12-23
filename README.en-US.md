# CAT Insight
<p align="right">
  <strong>English</strong> |
  <a href="README.md">Português (Brasil)</a>
</p>

A [web](https://fabiobjr.github.io/cat-insight/) page that turns public data about Brazilian workplace accidents more accessible and transparent for people.
<br>

  *Project developed for the **Estrutura de Dados** course `INF01203`, Instituto de Informática, UFRGS.*
<br>
  *Author: Fábio Brito Júnior - Instructor: Dra. Renata Galante - Porto Alegre, 2026/1.*

## Problem
### **How do we make workplace accident occurrences in Brazil more accessible and transparent for people?**

Workplace accidents in Brazil are published monthly by the INSS in spreadsheet format with a large volume of data, which makes it difficult to answer simple questions like:

- Are accidents decreasing over the years?
- Which profession has the highest incident rate?
- Are fatalities increasing?

This project proposes a web platform that allows users **to query, filter and visualize** **Workplace Accident Communication** (CAT) records without having to manipulate the spreadsheet files directly, and **with no database**.

## Features

- Reading CAT CSV files for both existing formats (before and after july/2022).
- Summary cards: **total of records**, **fatalities** and filtered period.
- National overview: **most affected profession** and distribution by age charts.
- **Table of municipalities ordered by fatalities**.
- Autocomplete search by municipality prefix.
- Municipality details: **amount of accidents, fatalities, most affected profession** and **year evolution**.
- Static hosting via GitHub Pages, **with no database**.

## Implemented Data Structures and Algorithms

| Structure | Use case |
|---|---|
| **Serial file (Heap)** | In-memory record storage, in arrival order |
| **Inverted Index** | Aggregation by CBO (profession) and age group |
| **Trie** | Indexing and querying by municipality prefix |
| **QuickSort** | Sorting the municipality table by fatalities |

## Data source

- **Workplace Accident Communication (CAT)**: [Portal Brasileiro de Dados Abertos](https://dados.gov.br/dados/conjuntos-dados/inss-comunicacao-de-acidente-de-trabalho-cat1)
  - Period range: January 2022 to December 2026.
- **Brazilian Occupation Classification (CBO)**: [Ministério do Trabalho e Emprego](http://www.mtecbo.gov.br)


## Performance Analysis (Benchmarks)

Tests were executed directly in the browser to validate the chosen structures when compared with other options studied during the course.

### 1. Main file of Data

<p align="center">
  <img src="img/arquivo_principal.png" width="580" alt="Main File Insertion">
</p>

Without database, the data needed to be inserted into a structure that supports the records in the browser as smoothly and quickly as possible. In addition, since the records were already ordered in the order they were recorded by the INSS, there was no need to reorder them.

So the **Serial File** handled this initial step very well with $O(1)$ insertion, as the chart shows.

### 2. Chart Aggregation (CBO and Age Group)

<p align="center">
  <img src="img/agregacao.png" width="580" alt="Chart Aggregation">
</p>

The **Inverted Index** kept query times nearly constant (`0.86 ms` for 2.84M records). On the other hand, it is interesting to see that scanning the Serial File wasn't as efficient for aggregating records by age group and profession.

### 3. Prefix Search

<p align="center">
  <img src="img/busca_prefixo.png" width="580" alt="Prefix Search">
</p>

The **Trie** executes queries efficiently and stays stable, depending only on the prefix length $O(k)$. Testing other tree structures confirms that it has an advantage in these prefix-search problems.

### 4. Municipality Table Sort (by Deaths)

<p align="center">
  <img src="img/ordenacao.png" width="580" alt="Municipality Sort">
</p>

**MergeSort** performed faster in the benchmark because many municipalities have `0` deaths, which unbalanced the partitioning in **QuickSort** with a fixed pivot. However, I chose to implement **QuickSort** because it sorts *in-place* and saves browser memory - whereas MergeSort allocates additional auxiliary arrays during its subdivisions, increasing memory usage.<br><br>
Therefore, for a project where data is processed directly in the browser, trading memory for speed was not a worthwhile trade-off.

## Tech stack

- **HTML, CSS and JavaScript**
- **Canvas API** for rendering the charts
- Static hosting via **GitHub Pages**
- No external dependencies
- Completely client-side

## Project Structure
```
├── css/
│   └── style.css             # Interface styling.
├── data/
│   └── ...                   # CSV files from CAT
├── js/
│   ├── cboMap.js             # CBO code mapping
│   ├── charts.js             # Charts rendering
│   ├── csvHandler.js         # Reading and parsing of CSV files
│   ├── main.js               # Application orchestration and period filtering
│   ├── search.js             # Query logic and filtering by municipality
│   ├── structures.js         # Data structures and algorithms
│   └── ui.js                 # DOM manipulation, table, pagination and modals
└── index.html                # Main HTML
```

## How to use

1. Access the application URL published on [GitHub Pages](https://fabiobjr.github.io/cat-insight/).
2. Wait for the CSV files loading.
3. Explore the national overview at the first section.
4. Use the search bar to look for a municipality.
5. Click a row in the table to view municipality details.

## Generative AI use

During development, I used the Claude Sonnet 4.6 model (Anthropic) as a support tool for creating the layout, finding and fixing bugs, structuring parsing functions, and developing the algorithms and data structures. All resulting code was reviewed and validated by me.

## References

- GALANTE, Renata. *Estrutura de Dados*. UFRGS, 2026. Class material.
- MINISTÉRIO DO TRABALHO E EMPREGO. *Classificação Brasileira de Ocupações - CBO 2002*.
- INSTITUTO NACIONAL DO SEGURO SOCIAL. *Comunicação de Acidente de Trabalho - CAT*. Portal Brasileiro de Dados Abertos.
- ANTHROPIC. *Claude 4.6 Sonnet. São Francisco: Anthropic*, 2026. Artificial intelligence tool used to support development.

## Other interesting sites

- During development I discovered this platform that offers many other insights about the topic. I thought it would be interesting to share for those who want to know more: [Observatório de Segurança e Saúde no Trabalho](https://smartlab.mpt.mp.br/sst)
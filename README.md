# CAT Insight
<p align="right">
  <a href="README.en-US.md">English</a> |
  <strong>Português (Brasil)</strong>
</p>

Uma [página](https://fabiobjr.github.io/cat-insight/) que torna os dados públicos sobre acidentes de trabalho no Brasil mais acessíveis e transparentes para a população.
<br>

  *Projeto desenvolvido para a disciplina **Estrutura de Dados** `INF01203`, Instituto de Informática, UFRGS.*
  <br>
  *Autor: Fábio Brito Júnior - Professora: Dra. Renata Galante - Porto Alegre, 2026/1.*

## Problema
### **Como tornar mais transparente e acessível para a população a ocorrência de acidentes de trabalho no país?**

Os acidentes de trabalho no Brasil são publicados pelo INSS em planilhas com grande volume de dados mensalmente, o que dificulta responder perguntas simples como:

- Os acidentes têm diminuído ao longo dos anos?
- Qual é a profissão com maior índice de incidentes?
- As fatalidades estão aumentando?

Este projeto propõe uma plataforma web que permite **consultar, filtrar e visualizar** os registros de **Comunicação de Acidente de Trabalho** (CAT) sem que a população precise lidar diretamente com a pilha de arquivos, e **sem banco de dados**.

## Funcionalidades

- Leitura de arquivos CSV do CAT nos dois formatos existentes (anterior e posterior a jul/2022).
- Cards de resumo: **total de registros**, **fatalidades** e período de filtro.
- Panorama nacional: gráficos de **profissões mais afetadas** e distribuição por faixa etária.
- Tabela de **municípios ordenada por fatalidades**.
- Busca com autocomplete por prefixo de município.
- Detalhamento por município: **total de acidentes, fatalidades, profissão mais afetada** e **evolução anual**.
- Hospedagem estática via GitHub Pages, **sem banco de dados**.

## Estruturas e Algoritmos implementados

| Estrutura | Uso no projeto |
|---|---|
| **Arquivo serial (Heap)** | Armazenamento em memória dos registros, em ordem de chegada |
| **Índice invertido** | Agregação por CBO (profissão) e faixa etária |
| **Trie** | Indexação e busca por prefixo de município |
| **QuickSort** | Ordenação da tabela de municípios por fatalidades |

## Fonte de dados

- **Comunicação de Acidente de Trabalho (CAT)**: [Portal Brasileiro de Dados Abertos](https://dados.gov.br/dados/conjuntos-dados/inss-comunicacao-de-acidente-de-trabalho-cat1)
  - Período coberto: janeiro de 2022 a dezembro de 2026.
- **Classificação Brasileira de Ocupações (CBO)**: [Ministério do Trabalho e Emprego](http://www.mtecbo.gov.br)

## Análise de Desempenho (Benchmarks)

Os testes foram executados diretamente no navegador para validar as estruturas escolhidas frente às demais alternativas vistas durante a disciplina.

### 1. Arquivo Principal de Dados

<p align="center">
  <img src="img/arquivo_principal.png" width="580" alt="Inserção no Arquivo Principal">
</p>

Com a ausência do banco de dados, os dados precisavam ser inseridos em uma estrutura que comportasse no navegador os registros da maneira mais fluida e ágil possível. Além disso, como os registros já estavam dispostos pela ordem em que foram registrados pelo INSS, não havia vantagem nem necessidade de ordenar novamente esses dados.

Então o **Arquivo Serial** atendeu muito bem a essa etapa inicial com inserção em $O(1)$, assim como o gráfico evidencia para uma amostra com 25 mil registros.

### 2. Agregação por Gráfico (CBO e Faixa Etária)

<p align="center">
  <img src="img/agregacao.png" width="580" alt="Agregação para Gráficos">
</p>

O **Índice Invertido** manteve a consulta praticamente constante (`0.86 ms` em 2,84M de registros). Por outro lado, é legal observar que varrer o Arquivo Serial já não foi tão eficiente para essa tarefa de acumular os registros conforme a profissão e a faixa etária.

### 3. Busca por Prefixo

<p align="center">
  <img src="img/busca_prefixo.png" width="580" alt="Busca por Prefixo">
</p>

A **Trie** executa de forma eficiente a busca e se mantém estável, dependendo exclusivamente do tamanho da palavra $O(k)$. Testando outras estruturas de árvore, é possível confirmar que ela se sobressai nesses problemas de busca por prefixos.

### 4. Ordenação da Tabela de Municípios (por Óbitos)

<p align="center">
  <img src="img/ordenacao.png" width="580" alt="Ordenação de Municípios">
</p>

O **MergeSort** foi mais rápido no benchmark devido à quantidade de municípios com `0` óbitos que desbalanceia o particionamento com o pivô fixo do **QuickSort**. Ainda assim, mantive o **QuickSort** por ordenar *in-place* e poupar memória no navegador do usuário, tendo em vista que o MergeSort faz diversas subdivisões que aumentariam o consumo da memória.<br><br>
Com isso, para esse projeto em que os dados são processados diretamente no navegador não seria tão interessante fazer essa troca de memória por tempo.

## Tecnologias

- **HTML, CSS e JavaScript**
- **Canvas API** para renderização dos gráficos
- Hospedagem estática com **GitHub Pages**
- Sem dependências externas
- Completamente client-side

## Estrutura do Projeto
```
├── css/
│   └── style.css             # Estilização da interface.
├── data/
│   └── ...                   # Arquivos CSV mensais do CAT
├── js/
│   ├── cboMap.js             # Mapeamento dos códigos CBO
│   ├── charts.js             # Renderização dos gráficos
│   ├── csvHandler.js         # Leitura e parsing dos arquivos CSV
│   ├── main.js               # Orquestração da aplicação e filtros de período
│   ├── search.js             # Lógica da consulta e filtragem por município
│   ├── structures.js         # Estruturas de dados e algoritmos
│   └── ui.js                 # Manipulação do DOM, tabela, paginação e modais
└── index.html                # HTML principal
```

## Como usar

1. Acesse a URL da aplicação publicada no [GitHub Pages](https://fabiobjr.github.io/cat-insight/).
2. Aguarde o carregamento dos arquivos CSV.
3. Explore o panorama nacional nas primeiras seções.
4. Use a barra de busca para procurar um município.
5. Clique em uma linha da tabela para ver detalhes do município.

## Uso de Inteligência Artificial Generativa

Durante o desenvolvimento foi utilizado o modelo Claude Sonnet 4.6 (Anthropic) como ferramenta auxiliar para geração de layout, identificação/correção de bugs, estruturação de funções de parsing e na construção dos algoritmos e estruturas de dados. Todo o código resultante foi revisado e validado por mim.

## Referências

- GALANTE, Renata. *Estrutura de Dados*. UFRGS, 2026. Material de aula.
- MINISTÉRIO DO TRABALHO E EMPREGO. *Classificação Brasileira de Ocupações - CBO 2002*.
- INSTITUTO NACIONAL DO SEGURO SOCIAL. *Comunicação de Acidente de Trabalho - CAT*. Portal Brasileiro de Dados Abertos.
- ANTHROPIC. *Claude 4.6 Sonnet. São Francisco: Anthropic*, 2026. Ferramenta de inteligência artificial utilizada no auxílio do desenvolvimento.

## Outros sites interessantes

- Durante o desenvolvimento descobri esta plataforma que traz diversos outros insights sobre o tema. Achei interessante compartilhar para quem gostou ou quer saber mais sobre o assunto: [Observatório de Segurança e Saúde no Trabalho](https://smartlab.mpt.mp.br/sst)

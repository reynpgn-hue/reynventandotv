// ---------------------------------------------------------
// fetch-news.js — camada de INGESTÃO
// Única responsabilidade: ler feeds RSS de sites de games
// e gravar o resultado em public/data/news.json, no formato
// que o app.js espera. Não sabe nada sobre layout ou cor.
//
// Como rodar localmente:
//   1. cd ingest
//   2. npm install
//   3. node fetch-news.js
//
// Isso vai atualizar o arquivo public/data/news.json.
// ---------------------------------------------------------

const Parser = require('rss-parser');
const fs = require('fs');
const path = require('path');

const parser = new Parser({
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail'],
    ],
  },
});

// Adicione ou remova feeds aqui. Cada site de games costuma ter
// uma URL de RSS pública, geralmente em /feed ou /rss.
const FONTES = [
  { url: 'https://www.ign.com/rss/articles/feed', fonte: 'IGN', categoria: 'lancamento', categoriaLabel: 'Lançamento' },
  { url: 'https://www.gamespot.com/feeds/mashup/', fonte: 'GameSpot', categoria: 'atualizacao', categoriaLabel: 'Atualização' },
  // adicione mais feeds conforme necessário
];

const MAX_POR_FONTE = 5;
const SAIDA = path.join(__dirname, '..', 'public', 'data', 'news.json');

// Tradução automática (inglês -> português) usando a MyMemory
// Translation API — gratuita, sem necessidade de cadastro/chave,
// e funciona bem em ambientes de CI/CD como o GitHub Actions
// (diferente do endpoint não-oficial do Google Tradutor, que
// costuma bloquear IPs de servidores/nuvem).
//
// Limite gratuito: ~5.000 caracteres/dia sem e-mail. Para subir a
// cota (~50.000/dia), crie o segredo MYMEMORY_EMAIL no GitHub
// (Settings > Secrets and variables > Actions) — o robô usa ele
// automaticamente. A MyMemory só usa o e-mail pra liberar mais cota.
//
// IMPORTANTE: quando a cota acaba, a MyMemory NÃO devolve erro: ela
// devolve um aviso ("MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE
// TRANSLATIONS...") no lugar da tradução. Por isso todo resultado
// passa por pareceAvisoDaApi() antes de ser usado.
const EMAIL_MYMEMORY = (process.env.MYMEMORY_EMAIL || '').trim();

// Depois do primeiro aviso de cota, para de chamar a API nesta rodada
// (as próximas chamadas só gastariam tempo e trariam o mesmo aviso).
let cotaEsgotada = false;

const PADROES_DE_AVISO = [
  /MYMEMORY WARNING/i,
  /YOU USED ALL AVAILABLE FREE TRANSLATIONS/i,
  /QUERY LENGTH LIMIT EXCEEDED/i,
  /INVALID LANGUAGE PAIR/i,
  /PLEASE SELECT TWO DISTINCT LANGUAGES/i,
  /NO QUERY SPECIFIED/i,
  /mymemory\.translated\.net/i,
];

function pareceAvisoDaApi(texto) {
  if (!texto) return false;
  return PADROES_DE_AVISO.some(padrao => padrao.test(texto));
}

// Devolve { texto, traduzido }. Se algo der errado, devolve o texto
// original em inglês (traduzido: false) — nunca o aviso da API.
async function traduzir(texto) {
  if (!texto || texto.trim() === '') return { texto, traduzido: true };
  if (cotaEsgotada) return { texto, traduzido: false };
  try {
    let url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(texto)}&langpair=en|pt-BR`;
    if (EMAIL_MYMEMORY) url += `&de=${encodeURIComponent(EMAIL_MYMEMORY)}`;
    const resposta = await fetch(url);
    const dados = await resposta.json();

    const status = Number(dados && dados.responseStatus);
    const traducao = dados && dados.responseData && dados.responseData.translatedText;

    if (status === 429 || pareceAvisoDaApi(traducao) || pareceAvisoDaApi(dados && dados.responseDetails)) {
      cotaEsgotada = true;
      console.error('Cota da MyMemory esgotada (ou aviso da API). Mantendo textos originais nesta rodada.');
      return { texto, traduzido: false };
    }

    if (status === 200 && traducao) {
      return { texto: traducao, traduzido: true };
    }

    console.error('Resposta inesperada da tradução, mantendo texto original:', JSON.stringify(dados).slice(0, 200));
    return { texto, traduzido: false };
  } catch (erro) {
    console.error('Falha ao traduzir, mantendo texto original:', erro.message);
    return { texto, traduzido: false }; // se a tradução falhar, não quebra o site — só mantém em inglês
  }
}

function pausa(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function gerarSigla(titulo) {
  return titulo
    .split(' ')
    .filter(p => p.length > 2)
    .slice(0, 2)
    .map(p => p[0].toUpperCase())
    .join('') || 'NW';
}

function extrairImagem(item) {
  // 1) enclosure (padrão mais comum de imagem em RSS)
  if (item.enclosure && item.enclosure.url) return item.enclosure.url;

  // 2) media:content (usado por IGN, GameSpot e outros)
  if (item.mediaContent && item.mediaContent.length) {
    const primeiro = item.mediaContent[0];
    if (primeiro && primeiro.$ && primeiro.$.url) return primeiro.$.url;
  }

  // 3) media:thumbnail
  if (item.mediaThumbnail && item.mediaThumbnail.$ && item.mediaThumbnail.$.url) {
    return item.mediaThumbnail.$.url;
  }

  // 4) fallback: procura a primeira <img src="..."> dentro do HTML do conteúdo
  const html = item['content:encoded'] || item.content || item.summary || '';
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (match) return match[1];

  return null; // sem imagem — o site cai pro visual com sigla + gradiente
}

function gerarTema(indice) {
  const temas = ['tema-a', 'tema-b', 'tema-c', 'tema-d', 'tema-e', 'tema-f'];
  return temas[indice % temas.length];
}

async function buscarFonte(fonte, indiceGlobalInicial, cache) {
  try {
    const feed = await parser.parseURL(fonte.url);
    const itensBrutos = feed.items.slice(0, MAX_POR_FONTE);
    const itensTraduzidos = [];

    for (let i = 0; i < itensBrutos.length; i++) {
      const item = itensBrutos[i];
      const tituloOriginal = item.title || '';
      const resumoOriginal = (item.contentSnippet || item.summary || '').slice(0, 220);

      const id = (item.guid || item.link || item.title).toString().slice(0, 80);

      // Notícia que já foi traduzida numa rodada anterior: reaproveita a
      // tradução em vez de gastar a cota diária da MyMemory de novo.
      let titulo, resumo, traduzido;
      const anterior = cache.get(id);
      if (anterior && anterior.tituloOriginal === tituloOriginal) {
        ({ titulo, resumo } = anterior);
        traduzido = true;
      } else {
        const t = await traduzir(tituloOriginal);
        await pausa(300); // evita bater rápido demais no serviço de tradução gratuito
        const r = await traduzir(resumoOriginal);
        await pausa(300);
        titulo = t.texto;
        resumo = r.texto;
        traduzido = t.traduzido && r.traduzido;
      }

      // Última barreira: aviso da API nunca vai pro site.
      if (pareceAvisoDaApi(titulo)) { titulo = tituloOriginal; traduzido = false; }
      if (pareceAvisoDaApi(resumo)) { resumo = resumoOriginal; traduzido = false; }

      itensTraduzidos.push({
        id,
        titulo,
        resumo,
        tituloOriginal,
        traduzido,
        categoria: fonte.categoria,
        categoriaLabel: fonte.categoriaLabel,
        fonte: fonte.fonte,
        data: item.isoDate ? item.isoDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
        link: item.link,
        imagem: extrairImagem(item),
        destaque: false,
        sigla: gerarSigla(tituloOriginal),
        tema: gerarTema(indiceGlobalInicial + i),
      });
    }

    return itensTraduzidos;
  } catch (erro) {
    console.error(`Falha ao ler feed de ${fonte.fonte}:`, erro.message);
    return [];
  }
}

async function main() {
  // Lê o news.json atual: preserva os cards manuais e monta o cache de
  // traduções já feitas (só as que deram certo e não são aviso da API).
  let existentes = [];
  if (fs.existsSync(SAIDA)) {
    try {
      existentes = JSON.parse(fs.readFileSync(SAIDA, 'utf-8'));
    } catch (erro) {
      console.error('Não foi possível ler o news.json existente, seguindo sem cache/cards manuais:', erro.message);
    }
  }

  // Cards adicionados manualmente (marcados com "manual": true no
  // news.json) não são apagados quando o robô roda de novo.
  const manuais = existentes.filter(n => n.manual === true);

  const cache = new Map();
  for (const n of existentes) {
    if (n.manual || n.traduzido !== true || !n.tituloOriginal) continue;
    if (pareceAvisoDaApi(n.titulo) || pareceAvisoDaApi(n.resumo)) continue;
    cache.set(n.id, { tituloOriginal: n.tituloOriginal, titulo: n.titulo, resumo: n.resumo });
  }

  let todasNoticias = [];
  let indice = 0;

  for (const fonte of FONTES) {
    const itens = await buscarFonte(fonte, indice, cache);
    todasNoticias = todasNoticias.concat(itens);
    indice += itens.length;
  }

  // Se nenhum feed respondeu, mantém o news.json como está (só limpa
  // avisos) em vez de apagar todas as notícias do site.
  if (todasNoticias.length === 0) {
    console.error('Nenhum feed respondeu. Mantendo as notícias anteriores.');
    todasNoticias = existentes.filter(n => !n.manual && !pareceAvisoDaApi(n.titulo) && !pareceAvisoDaApi(n.resumo));
  }

  todasNoticias = manuais.concat(todasNoticias);

  // ordena por data (mais recente primeiro) e marca a primeira como destaque
  todasNoticias.sort((a, b) => new Date(b.data) - new Date(a.data));
  todasNoticias.forEach(n => { n.destaque = false; });
  if (todasNoticias.length > 0) todasNoticias[0].destaque = true;

  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, JSON.stringify(todasNoticias, null, 2), 'utf-8');

  const semTraducao = todasNoticias.filter(n => n.traduzido === false).length;
  console.log(`✅ ${todasNoticias.length} notícias salvas em ${SAIDA} (${manuais.length} manuais preservadas, ${cache.size} traduções reaproveitadas, ${semTraducao} em inglês por falta de cota)`);
}

main();

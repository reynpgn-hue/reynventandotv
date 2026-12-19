// ---------------------------------------------------------
// noticias-extra.js — seção "Além dos games"
//
// Lê data/noticias-extra.json (gerado pelo robô
// ingest/fetch-newsdata.js) e preenche, todos de uma vez na
// página inicial, os blocos de tecnologia, filmes e séries
// (juntos) e música e shows (cada um com seu endereço:
// #tecnologia, #filmes-series, #musica).
// Não precisa mexer neste arquivo pra trocar notícias.
// ---------------------------------------------------------

(() => {
  'use strict';

  const SCRIPT_URL = document.currentScript && document.currentScript.src;
  const section = document.getElementById('noticias-extra');

  // Avisos de diagnóstico: só aparecem no seu computador (Live Server)
  // ou com ?debug no endereço. O visitante do site nunca vê.
  const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname)
    || location.protocol === 'file:'
    || /[?&]debug\b/.test(location.search);

  function avisoLocal(texto) {
    console.error('Notícias extras: ' + texto);
    if (!IS_LOCAL) return;
    let bar = document.getElementById('nx-aviso');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'nx-aviso';
      bar.setAttribute('role', 'alert');
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99998;'
        + 'background:#7a0f26;color:#fff;font:14px/1.5 system-ui,sans-serif;'
        + 'padding:12px 44px 12px 16px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.5)';
      const fechar = document.createElement('button');
      fechar.type = 'button';
      fechar.textContent = '\u00d7';
      fechar.setAttribute('aria-label', 'Fechar aviso');
      fechar.style.cssText = 'position:absolute;top:6px;right:10px;background:none;border:0;'
        + 'color:#fff;font-size:24px;line-height:1;cursor:pointer';
      fechar.addEventListener('click', () => bar.remove());
      bar.appendChild(fechar);
      document.body.appendChild(bar);
    }
    const linha = document.createElement('div');
    linha.textContent = '\u26a0 Notícias extras: ' + texto;
    bar.appendChild(linha);
  }

  if (!section) {
    avisoLocal('o bloco com id="noticias-extra" não está neste index.html.');
    return;
  }

  const DATA_URL = SCRIPT_URL
    ? new URL('data/noticias-extra.json', SCRIPT_URL).href
    : 'data/noticias-extra.json';

  // chaves = categorias do JSON que entram no bloco; bloco = id do bloco no index.html
  // (filmes e séries saem juntos num bloco só, misturados do mais novo pro mais velho)
  const CATEGORIAS = [
    { chaves: ['tecnologia'], bloco: 'tecnologia', glifo: 'TECH' },
    { chaves: ['filmes', 'series'], bloco: 'filmes-series', glifo: 'CINE' },
    { chaves: ['shows'], bloco: 'musica', glifo: 'SHOW' },
  ];
  const INICIAL = 4;   // cards que aparecem de cara em cada assunto
  const MAXIMO = 8;    // cards depois de clicar em "Ver mais"

  // ---------- dados ----------

  function linkValido(n) {
    return /^https?:\/\//i.test(n.link || '') || (n.exemplo && n.link === '#');
  }

  function visiveis(lista) {
    return (Array.isArray(lista) ? lista : [])
      .filter(n => n && typeof n.titulo === 'string' && n.titulo.trim() !== '')
      .filter(n => IS_LOCAL || !n.exemplo)   // exemplos só aparecem no seu computador
      .filter(linkValido)
      .slice(0, MAXIMO);
  }

  function formatarData(iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return '';
    return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
  }

  // ---------- desenho ----------

  function criar(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    return e;
  }

  function montarCard(n, cat) {
    const a = criar('a', 'nx-card');
    a.href = n.link;
    if (n.link !== '#') {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }

    const thumb = criar('div', 'nx-thumb');
    thumb.dataset.cat = cat.chaves[0];

    const mostrarGlifo = () => {
      if (thumb.querySelector('.nx-glifo')) return;
      thumb.appendChild(criar('span', 'nx-glifo', cat.glifo));
    };

    if (n.imagem && /^https?:\/\//i.test(n.imagem)) {
      const img = new Image();
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer'; // alguns sites bloqueiam foto quando chega o endereço do seu site
      img.addEventListener('error', () => { img.remove(); mostrarGlifo(); });
      img.src = n.imagem;
      thumb.appendChild(img);
    } else {
      mostrarGlifo();
    }
    a.appendChild(thumb);

    const corpo = criar('div', 'nx-corpo');
    const meta = criar('div', 'nx-meta');
    meta.appendChild(criar('span', 'nx-fonte', n.fonte || 'Fonte'));
    meta.appendChild(criar('span', 'nx-data', formatarData(n.data)));
    corpo.appendChild(meta);
    corpo.appendChild(criar('h4', 'nx-titulo', n.titulo));
    if (n.resumo) corpo.appendChild(criar('p', 'nx-resumo', n.resumo));
    a.appendChild(corpo);
    return a;
  }

  function preencherBloco(cat, lista) {
    const bloco = document.getElementById(cat.bloco);
    if (!bloco) return false;
    const grid = bloco.querySelector('.nx-grid');
    const mais = bloco.querySelector('.nx-mais');

    if (lista.length === 0) {
      bloco.hidden = true;
      return false;
    }
    bloco.hidden = false;

    const cards = lista.map(n => montarCard(n, cat));
    cards.forEach((c, i) => { if (i >= INICIAL) c.hidden = true; });
    grid.replaceChildren(...cards);

    if (mais && lista.length > INICIAL) {
      mais.hidden = false;
      mais.setAttribute('aria-expanded', 'false');
      mais.addEventListener('click', () => {
        const abrir = mais.getAttribute('aria-expanded') !== 'true';
        cards.forEach((c, i) => { if (i >= INICIAL) c.hidden = !abrir; });
        mais.setAttribute('aria-expanded', String(abrir));
        mais.textContent = abrir ? 'Ver menos' : 'Ver mais';
      });
    }
    return true;
  }

  // ---------- início ----------

  function init(json) {
    const cats = json && json.categorias;
    if (!cats || typeof cats !== 'object') {
      throw new Error('o noticias-extra.json precisa ter o campo "categorias".');
    }

    let algum = false;
    let temExemplo = false;
    CATEGORIAS.forEach(cat => {
      const juntas = cat.chaves.flatMap(k => visiveis(cats[k]));
      if (cat.chaves.length > 1) juntas.sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
      const lista = juntas.slice(0, MAXIMO);
      if (lista.some(n => n.exemplo)) temExemplo = true;
      if (preencherBloco(cat, lista)) algum = true;
    });

    if (!algum) {
      if (IS_LOCAL) avisoLocal('ainda não há notícias no noticias-extra.json. Rode o robô: node ingest/fetch-newsdata.js');
      section.hidden = true;
      return;
    }

    const atualizado = document.getElementById('nx-atualizado');
    if (!atualizado) return;
    if (temExemplo) {
      atualizado.textContent = 'Conteúdo de exemplo: só aparece no seu computador.';
    } else if (json.atualizadoEm) {
      const d = new Date(json.atualizadoEm);
      if (!isNaN(d)) {
        atualizado.textContent = 'Atualizado em ' + d.toLocaleString('pt-BR', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        });
      }
    }
  }

  fetch(DATA_URL, { cache: 'no-cache' })
    .then(r => {
      if (!r.ok) {
        throw new Error(r.status === 404
          ? 'não achei ' + DATA_URL + ' (erro 404). O arquivo precisa estar em public/data/.'
          : 'erro ' + r.status + ' ao abrir ' + DATA_URL + '.');
      }
      return r.text();
    })
    .then(texto => {
      let json;
      try {
        json = JSON.parse(texto);
      } catch (e) {
        throw new Error('o noticias-extra.json tem erro de escrita (' + e.message + ').');
      }
      init(json);
    })
    .catch(err => {
      avisoLocal(err.message);
      section.hidden = true;
    });
})();

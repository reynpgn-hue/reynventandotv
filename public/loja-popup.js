// ---------------------------------------------------------
// loja-popup.js — pop-up pequeno com um produto da loja
//
// Aparece no canto inferior direito alguns segundos depois que
// a pessoa abre a página, mostrando um produto sorteado do
// data/produtos.json. Se a pessoa fechar, não volta a aparecer
// enquanto a aba estiver aberta.
//
// Para ajustar, mexa só no CONFIG abaixo.
// ---------------------------------------------------------

(() => {
  'use strict';

  const CONFIG = {
    esperarSegundos: 6,          // quanto tempo depois de abrir a página ele aparece
    sumirSozinhoSegundos: 0,     // 0 = só some quando a pessoa fechar
    paginaDaLoja: 'loja.html',
  };

  const CHAVE = 'reyn-popup-loja-fechado';
  try { if (sessionStorage.getItem(CHAVE)) return; } catch (e) { /* modo privado: segue */ }

  const SCRIPT_URL = document.currentScript && document.currentScript.src;
  const DATA_URL = SCRIPT_URL ? new URL('data/produtos.json', SCRIPT_URL).href : 'data/produtos.json';

  function criar(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    return e;
  }

  function sortear(lista) {
    const validos = lista.filter(p => p && p.nome && !p.exemplo && /^https?:\/\//i.test(p.link || ''));
    if (!validos.length) return null;
    // produtos com foto têm prioridade: o pop-up fica mais bonito
    const comFoto = validos.filter(p => p.imagem);
    const base = comFoto.length ? comFoto : validos;
    return base[Math.floor(Math.random() * base.length)];
  }

  function mostrar(p) {
    const box = criar('aside', 'lpop');
    box.setAttribute('role', 'complementary');
    box.setAttribute('aria-label', 'Produto da loja');

    const fechar = criar('button', 'lpop-fechar', '\u00d7');
    fechar.type = 'button';
    fechar.setAttribute('aria-label', 'Fechar');
    fechar.addEventListener('click', () => {
      try { sessionStorage.setItem(CHAVE, '1'); } catch (e) { /* ok */ }
      box.classList.remove('lpop-on');
      setTimeout(() => box.remove(), 300);
    });
    box.appendChild(fechar);

    const foto = criar('a', 'lpop-foto');
    foto.href = CONFIG.paginaDaLoja;
    foto.setAttribute('aria-hidden', 'true');
    foto.tabIndex = -1;
    if (p.imagem) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.addEventListener('error', () => { foto.textContent = '🛒'; });
      img.src = p.imagem;
      foto.appendChild(img);
    } else {
      foto.textContent = '🛒';
    }
    box.appendChild(foto);

    const corpo = criar('div', 'lpop-corpo');
    corpo.appendChild(criar('span', 'lpop-rotulo', 'Da nossa loja'));
    corpo.appendChild(criar('p', 'lpop-nome', p.nome));
    if (p.preco) corpo.appendChild(criar('p', 'lpop-preco', 'a partir de ' + p.preco));

    const acoes = criar('div', 'lpop-acoes');
    const ver = criar('a', 'lpop-cta', 'Ver produto');
    ver.href = p.link;
    ver.target = '_blank';
    ver.rel = 'sponsored noopener noreferrer';
    ver.setAttribute('aria-label', 'Ver ' + p.nome + ' (abre em nova aba)');
    acoes.appendChild(ver);
    acoes.appendChild(Object.assign(criar('a', 'lpop-loja', 'Ver a loja'), { href: CONFIG.paginaDaLoja }));
    corpo.appendChild(acoes);
    box.appendChild(corpo);

    document.body.appendChild(box);
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('lpop-on')));

    if (CONFIG.sumirSozinhoSegundos > 0) {
      setTimeout(() => {
        box.classList.remove('lpop-on');
        setTimeout(() => box.remove(), 300);
      }, CONFIG.sumirSozinhoSegundos * 1000);
    }
  }

  fetch(DATA_URL, { cache: 'no-cache' }) // sempre a lista mais nova
    .then(r => (r.ok ? r.json() : Promise.reject(new Error('erro ' + r.status))))
    .then(lista => {
      const p = Array.isArray(lista) ? sortear(lista) : null;
      if (p) setTimeout(() => mostrar(p), CONFIG.esperarSegundos * 1000);
    })
    .catch(err => console.error('Pop-up da loja:', err.message));
})();

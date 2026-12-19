/* =====================================================================
   TEMA DE NATAL — neve caindo, céu de inverno e pisca-pisca no menu

   COMO LIGAR / DESLIGAR (só mexa no bloco CONFIG logo abaixo):
   - ligado: 'auto'  -> aparece sozinho entre "inicio" e "fim", todo ano.
   - ligado: false   -> desliga na hora.
   - ligado: true    -> fica sempre ligado.
   Para tirar de vez: apague a linha do natal.js no fim do index.html
   (e a pasta public/natal, se quiser).

   Para testar fora da época: abra o site com ?natal=1 no fim do endereço
   (e ?natal=0 para ver sem o tema).
   ===================================================================== */
(function () {
  var CONFIG = {
    ligado: 'auto',
    inicio: '12-01',     // mês-dia em que o tema aparece
    fim: '01-06',        // mês-dia do último dia (Dia de Reis)
    neve: true,          // neve caindo atrás do conteúdo
    flocosNaFrente: true,// alguns flocos maiores e desfocados passando na frente
    quantidade: 1,       // 0.5 = metade da neve, 2 = o dobro
    luzes: true,         // pisca-pisca pendurado embaixo do menu
    ceu: true,           // brilho azul de noite de inverno no fundo
    botao: true          // botão para o visitante parar/voltar a neve
  };

  /* ---------- decide se o tema aparece hoje ---------- */
  function dentroDoPeriodo(hoje) {
    var md = function (s) { var p = s.split('-'); return (+p[0]) * 100 + (+p[1]); };
    var h = (hoje.getMonth() + 1) * 100 + hoje.getDate();
    var a = md(CONFIG.inicio), b = md(CONFIG.fim);
    return a <= b ? (h >= a && h <= b) : (h >= a || h <= b); // período que vira o ano
  }

  var forcar = /[?&]natal=([01])/.exec(location.search);
  var ativo = forcar ? forcar[1] === '1'
            : CONFIG.ligado === 'auto' ? dentroDoPeriodo(new Date())
            : !!CONFIG.ligado;
  if (!ativo) return;

  /* ---------- carrega o CSS do tema (mesma versão do script) ---------- */
  var eu = document.currentScript;
  var base = eu ? eu.src.replace(/natal\.js.*$/, '') : 'natal/';
  var versao = eu && /\?v=([^&]+)/.exec(eu.src);
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'natal.css' + (versao ? '?v=' + versao[1] : '');
  document.head.appendChild(css);
  document.documentElement.classList.add('tema-natal');

  var semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function iniciar() {
    if (CONFIG.ceu) {
      var ceu = document.createElement('div');
      ceu.className = 'natal-ceu';
      ceu.setAttribute('aria-hidden', 'true');
      document.body.prepend(ceu);
    }
    if (CONFIG.luzes) montarLuzes();
    if (CONFIG.neve) montarNeve();
  }

  /* ---------- pisca-pisca nas cores do canal ---------- */
  function montarLuzes() {
    var header = document.querySelector('header');
    if (!header) return;
    var fio = document.createElement('div');
    fio.className = 'natal-luzes';
    fio.setAttribute('aria-hidden', 'true');
    var cores = ['magenta', 'amarelo', 'ciano', 'violeta'];
    var vao = 56; // distância entre as lâmpadas, em px (igual ao CSS)
    var total = Math.ceil(Math.max(screen.width, window.innerWidth) / vao) + 2;
    for (var i = 0; i < total; i++) {
      var l = document.createElement('span');
      l.className = 'natal-lampada ' + cores[i % 4];
      l.style.left = (i * vao + vao / 2) + 'px';
      l.style.animationDelay = (-(i * 0.37) % 2.4).toFixed(2) + 's';
      fio.appendChild(l);
    }
    header.appendChild(fio);
  }

  /* ---------- neve ---------- */
  var neveLigada = localStorage.getItem('natal-neve') !== 'off';
  var camadas = [];
  var rodando = false;

  function montarNeve() {
    camadas.push(criarCamada('natal-neve-fundo', false));
    if (CONFIG.flocosNaFrente && !semMovimento) camadas.push(criarCamada('natal-neve-frente', true));

    window.addEventListener('resize', redimensionar);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tocar();
    });
    redimensionar();
    if (CONFIG.botao) montarBotao();
    aplicarEstado();
  }

  function criarCamada(classe, frente) {
    var c = document.createElement('canvas');
    c.className = 'natal-neve ' + classe;
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    return { canvas: c, ctx: c.getContext('2d'), frente: frente, flocos: [] };
  }

  function novoFloco(camada, w, h, emQualquerAltura) {
    var perto = camada.frente;
    var z = perto ? 0.8 + Math.random() * 0.6 : Math.random(); // profundidade
    return {
      x: Math.random() * w,
      y: emQualquerAltura ? Math.random() * h : -10 - Math.random() * 40,
      r: perto ? 3.5 + z * 3 : 0.6 + z * 2.2,
      vy: perto ? 0.9 + z * 0.7 : 0.25 + z * 0.9,
      fase: Math.random() * Math.PI * 2,
      balanco: 0.3 + Math.random() * 0.9,
      alfa: perto ? 0.4 + Math.random() * 0.2 : 0.35 + z * 0.55
    };
  }

  var largura = 0, altura = 0;
  function redimensionar() {
    largura = window.innerWidth;
    altura = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var area = largura * altura;
    camadas.forEach(function (cam) {
      cam.canvas.width = largura * dpr;
      cam.canvas.height = altura * dpr;
      cam.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = cam.frente ? Math.min(14, Math.round(area / 90000))
                         : Math.min(260, Math.round(area / 7000));
      n = Math.round(n * CONFIG.quantidade);
      cam.flocos = [];
      for (var i = 0; i < n; i++) cam.flocos.push(novoFloco(cam, largura, altura, true));
    });
    if (semMovimento) desenhar(0);
  }

  var vento = 0, tempo = 0;
  function desenhar(dt) {
    tempo += dt;
    vento = Math.sin(tempo * 0.00013) * 0.6 + Math.sin(tempo * 0.00041) * 0.25;
    var passo = dt / 16.7;
    camadas.forEach(function (cam) {
      var ctx = cam.ctx;
      ctx.clearRect(0, 0, largura, altura);
      for (var i = 0; i < cam.flocos.length; i++) {
        var f = cam.flocos[i];
        if (passo) {
          f.fase += 0.012 * passo;
          f.y += f.vy * passo;
          f.x += (Math.sin(f.fase) * f.balanco * 0.5 + vento * (f.vy + 0.3)) * passo;
          if (f.y > altura + 10) cam.flocos[i] = f = novoFloco(cam, largura, altura, false);
          if (f.x > largura + 10) f.x = -10;
          else if (f.x < -10) f.x = largura + 10;
        }
        ctx.beginPath();
        ctx.fillStyle = 'rgba(236,244,255,' + f.alfa + ')';
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  var ultimo = 0;
  function quadro(t) {
    if (!neveLigada || document.hidden) { rodando = false; return; }
    var dt = ultimo ? Math.min(t - ultimo, 50) : 16.7;
    ultimo = t;
    desenhar(dt);
    requestAnimationFrame(quadro);
  }

  function tocar() {
    if (semMovimento || rodando || !neveLigada) return;
    rodando = true;
    ultimo = 0;
    requestAnimationFrame(quadro);
  }

  function aplicarEstado() {
    camadas.forEach(function (cam) { cam.canvas.hidden = !neveLigada; });
    var b = document.querySelector('.natal-botao');
    if (b) {
      b.textContent = neveLigada ? 'Parar a neve' : 'Voltar a neve';
      b.setAttribute('aria-pressed', neveLigada ? 'false' : 'true');
    }
    if (neveLigada) { if (semMovimento) desenhar(0); else tocar(); }
  }

  function montarBotao() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'natal-botao';
    b.addEventListener('click', function () {
      neveLigada = !neveLigada;
      localStorage.setItem('natal-neve', neveLigada ? 'on' : 'off');
      aplicarEstado();
    });
    document.body.appendChild(b);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

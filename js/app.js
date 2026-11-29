/* ============================================================
   APP — Ateliê Celeste

   Mudanças em relação à versão estática:

   1. Os dados vêm de API.catalogo(), não de um arquivo fixo.
      O mesmo código roda no GitHub Pages (JSON) e na Hostinger
      (PHP + MySQL). Ver js/api.js.

   2. Preço é INTEIRO em centavos. 8990, não 89.90.
      Float perde precisão e as APIs de pagamento usam centavos.

   3. ZERO atributo on* no HTML (onerror, onload, onclick).
      O Content-Security-Policy do servidor bloqueia script inline,
      e esse bloqueio é a última linha de defesa contra XSS.
      Tudo aqui é addEventListener.
   ============================================================ */

'use strict';

/* ============================================
   1. ATALHOS
   ============================================ */
const $  = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => raiz.querySelectorAll(s);

const moeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/** Centavos -> "R$ 89,90". A divisão por 100 acontece só aqui. */
function formatarPreco(centavos) {
  return moeda.format((Number(centavos) || 0) / 100);
}

/** Escapa texto antes de virar HTML. Mesmo papel do e() no PHP. */
function esc(texto) {
  return String(texto ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const COPIAS = 3;          // cópias da lista no carrossel infinito
let CATALOGO = [];         // preenchido pela API


/* ============================================
   2. FOTOS — sem atributo inline

   Os eventos 'error' e 'load' das imagens NÃO sobem pela árvore
   (não fazem bubble). Mas eles PASSAM na fase de captura, que
   desce do document até o elemento.

   Por isso o terceiro argumento "true": um ouvinte só, no
   document, atende todas as imagens — inclusive as que o JS
   ainda vai criar.
   ============================================ */
function instalarVigiaDeImagens() {

  document.addEventListener('error', (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement)) return;

    const moldura = img.closest('.produto-imagem');
    if (moldura) {
      moldura.classList.add('sem-foto');   // vira textura listrada
    }

    img.remove();
  }, true);

  document.addEventListener('load', (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement)) return;

    const figura = img.closest('.card__figura');
    if (figura) {
      figura.classList.add('com-foto');    // esconde a inicial de reserva
    }
  }, true);
}


/* ============================================
   3. CATÁLOGO
   ============================================ */
function montarCard(produto, categoria, copia) {

  /* O "name" precisa ser único POR CÓPIA. As três cópias do mesmo
     produto formariam um grupo só de radios: escolher "G" numa
     desmarcaria as outras, e o carrinho receberia tamanho vazio. */
  const opcoesHTML = produto.opcoes.map((op, i) => `
    <label class="pilula">
      <input type="radio" name="op-${esc(produto.sku)}-${copia}"
             value="${esc(op.valor)}" ${i === 0 ? 'checked' : ''}
             ${op.estoque === 0 ? 'disabled' : ''}>
      <span>${esc(op.valor)}</span>
    </label>
  `).join('');

  return `
    <article class="produto" data-sku="${esc(produto.sku)}"
             style="--giro:${produto.giro}deg">

      <div class="produto-imagem">
        <img src="${esc(API.foto(produto.foto))}"
             alt="${esc(produto.nome)} — bordado do Ateliê Celeste"
             loading="lazy">

        <div class="produto-preco">${formatarPreco(produto.precoCentavos)}</div>
      </div>

      <div class="produto-conteudo">
        <span class="produto-tag">${esc(categoria.nome.toUpperCase())}</span>
        <h3>${esc(produto.nome)}</h3>
        <p>${esc(produto.descricao)}</p>

        <div class="produto-opcoes">
          <span class="produto-rotulo">${esc(categoria.rotuloOpcao)}</span>
          <div class="pilulas">${opcoesHTML}</div>
        </div>

        <button type="button" class="button primary full js-add"
                data-sku="${esc(produto.sku)}">
          Adicionar ao pedido
        </button>
      </div>
    </article>
  `;
}

function renderizarCategoria(categoria) {
  const secao = $('#' + CSS.escape(categoria.slug));

  if (!secao) {
    console.warn(`[Celeste] Categoria "${categoria.slug}" sem <section> correspondente.`);
    return;
  }

  // O "|| reserva" protege contra campo vazio vindo da API:
  // setProperty(nome, undefined) grava a STRING "undefined",
  // o CSS fica inválido e a moldura da foto colapsa.
  secao.style.setProperty('--cor-secao', categoria.cor || '#ed8bbd');
  secao.style.setProperty('--fundo-secao', categoria.fundo || 'transparent');
  secao.style.setProperty('--proporcao-foto', categoria.proporcaoFoto || '1 / 1');

  let trilho = '';
  for (let copia = 0; copia < COPIAS; copia++) {
    trilho += categoria.produtos.map((p) => montarCard(p, categoria, copia)).join('');
  }

  secao.innerHTML = `
    <div class="section-heading">
      <span>${esc(categoria.etiqueta)}</span>
      <h2>${esc(categoria.nome)} <em>${esc(categoria.destaque)}</em></h2>
      <p>${esc(categoria.chamada)}</p>
    </div>

    <div class="carrossel">
      <button type="button" class="carrossel-btn carrossel-prev"
              aria-label="Peças anteriores de ${esc(categoria.nome)}">&lsaquo;</button>

      <div class="carrossel-trilho">${trilho}</div>

      <button type="button" class="carrossel-btn carrossel-next"
              aria-label="Próximas peças de ${esc(categoria.nome)}">&rsaquo;</button>
    </div>

    <p class="carrossel-dica">${categoria.produtos.length} peças · role para os dois lados</p>
  `;
}

async function carregarCatalogo() {
  const secoes = $$('.catalogo');

  // Estado de carregando: a tela nunca fica vazia sem explicação
  secoes.forEach((s) => {
    s.innerHTML = '<p class="catalogo-estado">Carregando peças…</p>';
  });

  try {
    const dados = await API.catalogo();
    CATALOGO = dados.categorias;

    CATALOGO.forEach(renderizarCategoria);

    // Verificação na direção contrária: seção que ficou vazia
    // significa que nenhuma categoria tem aquele id.
    secoes.forEach((s) => {
      if (!s.querySelector('.produto')) {
        console.warn(`[Celeste] Seção #${s.id} sem produtos.`);
      }
    });

    iniciarCarrosseis();

  } catch (erro) {
    console.error('[Celeste] Falha ao carregar o catálogo:', erro);

    secoes.forEach((s) => {
      s.innerHTML = `
        <div class="catalogo-estado catalogo-erro">
          <p>Não foi possível carregar as peças agora.</p>
          <button type="button" class="button primary js-recarregar">
            Tentar de novo
          </button>
        </div>`;
    });
  }
}

/** Acha um produto pelo SKU em qualquer categoria. */
function acharProduto(sku) {
  for (const cat of CATALOGO) {
    const p = cat.produtos.find((x) => x.sku === sku);
    if (p) return p;
  }
  return null;
}


/* ============================================
   4. CARROSSEL INFINITO

   Três cópias da lista. O visitante começa na do meio; quando
   passa para a terceira, voltamos uma cópia inteira. O conteúdo
   na tela é idêntico, então o salto não aparece.
   ============================================ */
function larguraSet(trilho) {
  const cards = trilho.querySelectorAll('.produto');
  if (cards.length < COPIAS) return 0;

  const gap = parseFloat(getComputedStyle(trilho).columnGap) || 0;
  return (cards[0].getBoundingClientRect().width + gap) * (cards.length / COPIAS);
}

function normalizar(trilho) {
  const set = larguraSet(trilho);
  if (set <= 0) return;

  /* Com algo focado aqui dentro (um radio recém-tocado), mexer no
     scrollLeft faz o navegador rolar de volta para trazê-lo à vista.
     Isso dispara outro scroll, que agenda outro ajuste: o laço que
     fazia o produto piscar no celular. */
  if (trilho.contains(document.activeElement)) return;

  // Folga de 1px: a largura do card é percentual no celular e cai
  // em fração de pixel. Sem ela, o arredondamento dispara um salto.
  if (trilho.scrollLeft > set * 2 - 1) {
    trilho.scrollLeft -= set;
  } else if (trilho.scrollLeft < set - 1) {
    trilho.scrollLeft += set;
  }
}

function passoCarrossel(trilho) {
  const card = trilho.querySelector('.produto');
  if (!card) return trilho.clientWidth;

  const gap = parseFloat(getComputedStyle(trilho).columnGap) || 0;
  const largura = card.getBoundingClientRect().width + gap;
  const cabem = Math.max(1, Math.floor(trilho.clientWidth / largura));

  return largura * cabem;
}

function iniciarCarrosseis() {
  $$('.carrossel-trilho').forEach((trilho) => {
    trilho.scrollLeft = larguraSet(trilho);

    let repouso;
    trilho.addEventListener('scroll', () => {
      clearTimeout(repouso);
      repouso = setTimeout(() => normalizar(trilho), 120);
    });
  });
}


/* ============================================
   5. CARRINHO
   ============================================ */
const CHAVE = 'celeste:carrinho:v2';
let carrinho = carregarCarrinho();

function carregarCarrinho() {
  try {
    const salvo = localStorage.getItem(CHAVE);
    const lista = salvo ? JSON.parse(salvo) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];   // aba anônima pode lançar exceção
  }
}

function salvarCarrinho() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(carrinho));
  } catch (e) {
    console.warn('[Celeste] Carrinho não pôde ser salvo:', e);
  }
}

/* "linha" = sku + opção. Camiseta P e camiseta G são o mesmo
   produto, mas linhas diferentes do pedido. A cópia do carrossel
   NÃO entra: o mesmo item em cópias diferentes é o mesmo item. */
function adicionar(sku, opcao) {
  const produto = acharProduto(sku);
  if (!produto) return;

  const linha = `${sku}|${opcao}`;
  const existente = carrinho.find((i) => i.linha === linha);

  if (existente) {
    existente.qtd += 1;
  } else {
    carrinho.push({
      linha,
      sku,
      opcao,
      qtd: 1,
      // nome, preço e foto aqui são SÓ para desenhar a tela.
      // No checkout o servidor recalcula tudo pelo banco.
      nome: produto.nome,
      precoCentavos: produto.precoCentavos,
      foto: API.foto(produto.foto),
    });
  }

  salvarCarrinho();
  renderizarCarrinho();
}

function alterarQtd(linha, delta) {
  const item = carrinho.find((i) => i.linha === linha);
  if (!item) return;

  item.qtd += delta;
  if (item.qtd <= 0) {
    carrinho = carrinho.filter((i) => i.linha !== linha);
  }

  salvarCarrinho();
  renderizarCarrinho();
}

const total  = () => carrinho.reduce((s, i) => s + i.precoCentavos * i.qtd, 0);
const nItens = () => carrinho.reduce((s, i) => s + i.qtd, 0);

function renderizarCarrinho() {
  const lista = $('#carrinhoItens');
  if (!lista) return;

  lista.innerHTML = carrinho.length === 0
    ? `<p class="carrinho-vazio">Seu carrinho está vazio.<br>Escolha uma peça para bordar.</p>`
    : carrinho.map((item) => `
        <div class="carrinho-item">
          <div class="carrinho-item-foto"><img src="${esc(item.foto)}" alt=""></div>

          <div class="carrinho-item-info">
            <p class="carrinho-item-nome">${esc(item.nome)}</p>
            <p class="carrinho-item-opcao">${esc(item.opcao)}</p>
            <p class="carrinho-item-preco">${formatarPreco(item.precoCentavos * item.qtd)}</p>
          </div>

          <div class="carrinho-item-controles">
            <button type="button" class="qtd-btn js-menos" data-linha="${esc(item.linha)}"
                    aria-label="Diminuir">&minus;</button>
            <span class="qtd-valor">${item.qtd}</span>
            <button type="button" class="qtd-btn js-mais" data-linha="${esc(item.linha)}"
                    aria-label="Aumentar">+</button>
          </div>
        </div>`).join('');

  $('#carrinhoTotal').textContent = formatarPreco(total());
  $('#contadorCarrinho').textContent = String(nItens());
  renderizarResumo();
}

function renderizarResumo() {
  const alvo = $('#resumoItens');
  if (!alvo) return;

  alvo.innerHTML = carrinho.length === 0
    ? `<p class="resumo-vazio">Nenhum item selecionado ainda.</p>`
    : carrinho.map((i) => `
        <div class="resumo-linha">
          <span>${i.qtd}× ${esc(i.nome)} <em>(${esc(i.opcao)})</em></span>
          <strong>${formatarPreco(i.precoCentavos * i.qtd)}</strong>
        </div>`).join('');

  $('#resumoTotal').textContent = formatarPreco(total());
}

function abrirCarrinho() {
  $('#carrinho').classList.add('ativo');
  $('#overlay').classList.add('ativo');
  $('#carrinho').setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function fecharCarrinho() {
  $('#carrinho').classList.remove('ativo');
  $('#overlay').classList.remove('ativo');
  $('#carrinho').setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}


/* ============================================
   6. CHECKOUT
   ============================================ */
function mostrarErroCampo(campo, msg) {
  campo.classList.add('invalido');
  const alvo = campo.querySelector('.campo-erro');
  if (alvo) alvo.textContent = msg;
}

function limparErros(form) {
  form.querySelectorAll('.campo').forEach((c) => {
    c.classList.remove('invalido');
    const alvo = c.querySelector('.campo-erro');
    if (alvo) alvo.textContent = '';
  });
}

/* Validação no navegador é CONVENIÊNCIA, não segurança.
   O servidor valida tudo de novo — quem pula o formulário e
   chama a API direto não passa por nada daqui. */
function validar(form) {
  limparErros(form);
  let ok = true;

  const nome = form.nome;
  if (nome.value.trim().length < 3) {
    mostrarErroCampo(nome.closest('.campo'), 'Informe seu nome completo.');
    ok = false;
  }

  const zap = form.whatsapp;
  const digitos = zap.value.replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 11) {
    mostrarErroCampo(zap.closest('.campo'), 'Use DDD + número. Ex.: 31 99999-9999.');
    ok = false;
  }

  const cidade = form.cidade;
  if (cidade.value.trim().length < 3) {
    mostrarErroCampo(cidade.closest('.campo'), 'Informe cidade e estado.');
    ok = false;
  }

  return ok;
}

async function enviarPedido(form) {
  const botao = form.querySelector('button[type="submit"]');
  const textoOriginal = botao.textContent;

  botao.disabled = true;              // trava o duplo clique,
  botao.textContent = 'Enviando…';    // que criaria dois pedidos

  try {
    const resposta = await API.criarPedido({
      cliente: {
        nome:     form.nome.value.trim(),
        whatsapp: form.whatsapp.value.trim(),
        cidade:   form.cidade.value.trim(),
        entrega:  form.entrega.value,
        obs:      form.observacao.value.trim(),
      },
      // Só identificador, opção e quantidade.
      // O PREÇO quem define é o servidor.
      itens: carrinho.map((i) => ({
        sku: i.sku, opcao: i.opcao, qtd: i.qtd,
      })),
    });

    if (resposta.ok) {
      mostrarConfirmacao(resposta);
      carrinho = [];
      salvarCarrinho();
      renderizarCarrinho();
    } else {
      alert(resposta.erro || 'Não foi possível registrar o pedido.');
    }

  } catch (erro) {
    console.error('[Celeste] Erro no pedido:', erro);
    alert('Não foi possível enviar agora. Verifique sua conexão e tente de novo.');

  } finally {
    botao.disabled = false;
    botao.textContent = textoOriginal;
  }
}

function mostrarConfirmacao(resposta) {
  const area = $('#checkoutConteudo');
  if (!area) return;

  area.innerHTML = `
    <div class="confirmacao">
      <div class="confirmacao-selo" aria-hidden="true">✓</div>
      <h3>Pedido registrado</h3>
      <p class="confirmacao-codigo">${esc(resposta.codigo)}</p>
      <p>${esc(resposta.mensagem || 'Em breve entraremos em contato.')}</p>
      ${resposta.url_pagamento
        ? `<a class="button primary" href="${esc(resposta.url_pagamento)}">Ir para o pagamento</a>`
        : ''}
    </div>`;

  area.scrollIntoView({ behavior: 'smooth', block: 'center' });
}


/* ============================================
   7. AVISO DE DEMONSTRAÇÃO
   ============================================ */
function mostrarFaixaDemo() {
  if (!API.ehDemo) return;

  const faixa = document.createElement('div');
  faixa.className = 'faixa-demo';
  faixa.innerHTML =
    '<strong>Demonstração</strong> · catálogo de exemplo, ' +
    'pagamento simulado. A loja publicada roda em PHP + MySQL.';

  document.body.prepend(faixa);
  document.body.classList.add('tem-faixa-demo');
}


/* ============================================
   8. EVENTOS

   Delegação: UM ouvinte no document em vez de um por botão.
   Obrigatório aqui, porque os 108 cards são criados pelo JS e
   recriados a cada renderização — um ouvinte preso a eles
   morreria junto com o elemento.
   ============================================ */
function instalarEventos() {

  $('#btnCarrinho')?.addEventListener('click', abrirCarrinho);
  $('#btnFecharCarrinho')?.addEventListener('click', fecharCarrinho);
  $('#overlay')?.addEventListener('click', fecharCarrinho);

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') fecharCarrinho();
  });

  /* ---- menu mobile ---- */
  const btnMenu = $('#btnMenu');
  const nav = $('#nav');

  btnMenu?.addEventListener('click', () => {
    const aberto = nav.classList.toggle('aberto');
    btnMenu.setAttribute('aria-expanded', String(aberto));
    btnMenu.textContent = aberto ? '✕' : '☰';
  });

  nav?.addEventListener('click', (ev) => {
    if (ev.target.tagName === 'A') {
      nav.classList.remove('aberto');
      btnMenu.setAttribute('aria-expanded', 'false');
      btnMenu.textContent = '☰';
    }
  });

  /* ---- cliques delegados ---- */
  document.addEventListener('click', (ev) => {

    const prev = ev.target.closest('.carrossel-prev');
    if (prev) {
      const t = prev.closest('.carrossel').querySelector('.carrossel-trilho');
      t.scrollBy({ left: -passoCarrossel(t), behavior: 'smooth' });
      return;
    }

    const next = ev.target.closest('.carrossel-next');
    if (next) {
      const t = next.closest('.carrossel').querySelector('.carrossel-trilho');
      t.scrollBy({ left: passoCarrossel(t), behavior: 'smooth' });
      return;
    }

    const add = ev.target.closest('.js-add');
    if (add) {
      const card = add.closest('.produto');
      const marcado = card.querySelector('input[type="radio"]:checked');
      adicionar(add.dataset.sku, marcado ? marcado.value : '-');
      abrirCarrinho();
      return;
    }

    const mais = ev.target.closest('.js-mais');
    if (mais) { alterarQtd(mais.dataset.linha, +1); return; }

    const menos = ev.target.closest('.js-menos');
    if (menos) { alterarQtd(menos.dataset.linha, -1); return; }

    if (ev.target.closest('.js-recarregar')) { carregarCatalogo(); return; }

    /* Toque real dentro do trilho solta o foco: foco preso lá
       dentro bloqueia o ajuste do loop infinito.
       evento.detail === 0 significa teclado — aí o foco fica. */
    if (ev.detail > 0) {
      const trilho = ev.target.closest('.carrossel-trilho');
      if (trilho && trilho.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
  });

  /* ---- finalizar ---- */
  $('#btnFinalizar')?.addEventListener('click', () => {
    if (carrinho.length === 0) {
      alert('Seu carrinho está vazio. Escolha ao menos uma peça.');
      return;
    }
    fecharCarrinho();
    $('#checkout').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---- formulário ---- */
  $('#formPedido')?.addEventListener('submit', (ev) => {
    ev.preventDefault();   // sem isso a página recarrega e perde tudo

    if (carrinho.length === 0) {
      alert('Seu carrinho está vazio. Escolha ao menos uma peça.');
      return;
    }
    if (!validar(ev.currentTarget)) return;

    enviarPedido(ev.currentTarget);
  });

  /* ---- redimensionar ---- */
  let repousoResize;
  window.addEventListener('resize', () => {
    clearTimeout(repousoResize);
    repousoResize = setTimeout(() => {
      $$('.carrossel-trilho').forEach((t) => { t.scrollLeft = larguraSet(t); });
    }, 200);
  });
}


/* ============================================
   9. ARRANQUE
   ============================================ */
async function iniciar() {
  instalarVigiaDeImagens();   // antes de qualquer <img> ser criada
  mostrarFaixaDemo();
  instalarEventos();
  renderizarCarrinho();
  await carregarCatalogo();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciar);
} else {
  iniciar();
}

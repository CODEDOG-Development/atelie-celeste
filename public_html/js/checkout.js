/* ============================================================
   CHECKOUT EM ETAPAS

   1. Identificação  — logado, ou dados de convidado
   2. Entrega        — endereço
   3. Pagamento      — escolha do meio
   → Confirmação

   Tudo numa página só: trocar de etapa é mostrar e esconder
   seções. Sem recarregar, o carrinho nunca se perde no meio.
   ============================================================ */

'use strict';

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => r.querySelectorAll(s);

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const preco = (c) => moeda.format((Number(c) || 0) / 100);

function esc(t) {
  return String(t ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

const CHAVE_CARRINHO = 'celeste:carrinho:v2';

let carrinho = [];
let etapaAtual = 1;

// Preenchido ao longo das etapas
const pedido = {
  cliente: { nome: '', email: '', telefone: '' },
  entrega: {},
  pagamento: 'pix',
};


/* ============================================
   1. CARRINHO E RESUMO
   ============================================ */
function lerCarrinho() {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_CARRINHO));
    return Array.isArray(bruto) ? bruto : [];
  } catch {
    return [];
  }
}

const subtotal = () => carrinho.reduce((s, i) => s + i.precoCentavos * i.qtd, 0);

function desenharResumo() {
  $('#resumoItens').innerHTML = carrinho.map((i) => `
    <div class="resumo-linha">
      <span>${i.qtd}× ${esc(i.nome)} <em>(${esc(i.opcao)})</em></span>
      <strong>${preco(i.precoCentavos * i.qtd)}</strong>
    </div>`).join('');

  $('#resumoSubtotal').textContent = preco(subtotal());
}


/* ============================================
   2. NAVEGAÇÃO ENTRE ETAPAS
   ============================================ */
function irPara(n) {
  etapaAtual = n;

  [1, 2, 3].forEach((i) => {
    $('#passo' + i).hidden = i !== n;
  });
  $('#passoFim').hidden = true;

  // A trilha marca a etapa atual e as já cumpridas
  $$('.etapa').forEach((el) => {
    const i = Number(el.dataset.etapa);
    el.classList.toggle('ativa', i === n);
    el.classList.toggle('feita', i < n);
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}


/* ============================================
   3. VALIDAÇÃO
   ============================================ */
function erroCampo(input, msg) {
  const campo = input.closest('.campo');
  campo.classList.add('invalido');
  const alvo = campo.querySelector('.campo-erro');
  if (alvo) alvo.textContent = msg;
}

function limparErros(escopo) {
  escopo.querySelectorAll('.campo').forEach((c) => {
    c.classList.remove('invalido');
    const alvo = c.querySelector('.campo-erro');
    if (alvo) alvo.textContent = '';
  });
}

const emailValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
const soDigitos   = (v) => String(v).replace(/\D/g, '');


/* ---- Etapa 1 ---- */
function validarIdentificacao() {
  const sessao = API.auth.sessao();

  if (sessao) {
    pedido.cliente = {
      nome:     sessao.nome,
      email:    sessao.email,
      telefone: sessao.telefone || '',
    };
    return true;
  }

  const form = $('#formConvidado');
  limparErros(form);
  let ok = true;

  if (form.nome.value.trim().length < 3) {
    erroCampo(form.nome, 'Informe seu nome completo.'); ok = false;
  }
  if (!emailValido(form.email.value)) {
    erroCampo(form.email, 'Informe um e-mail válido.'); ok = false;
  }

  const tel = soDigitos(form.telefone.value);
  if (tel.length < 10 || tel.length > 11) {
    erroCampo(form.telefone, 'Use DDD + número. Ex.: 31 99999-9999.'); ok = false;
  }

  if (ok) {
    pedido.cliente = {
      nome:     form.nome.value.trim(),
      email:    form.email.value.trim().toLowerCase(),
      telefone: form.telefone.value.trim(),
    };
  }

  return ok;
}

/* ---- Etapa 2 ---- */
function validarEntrega() {
  const form = $('#formEntrega');
  limparErros(form);
  let ok = true;

  if (soDigitos(form.cep.value).length !== 8) {
    erroCampo(form.cep, 'O CEP tem 8 dígitos.'); ok = false;
  }
  if (form.endereco.value.trim().length < 3) {
    erroCampo(form.endereco, 'Informe o endereço.'); ok = false;
  }
  if (form.numero.value.trim() === '') {
    erroCampo(form.numero, 'Informe o número.'); ok = false;
  }
  if (form.bairro.value.trim().length < 2) {
    erroCampo(form.bairro, 'Informe o bairro.'); ok = false;
  }
  if (form.cidade.value.trim().length < 2) {
    erroCampo(form.cidade, 'Informe a cidade.'); ok = false;
  }
  if (!/^[A-Za-z]{2}$/.test(form.uf.value.trim())) {
    erroCampo(form.uf, 'UF com 2 letras.'); ok = false;
  }

  if (ok) {
    pedido.entrega = {
      cep:         soDigitos(form.cep.value),
      endereco:    form.endereco.value.trim(),
      numero:      form.numero.value.trim(),
      complemento: form.complemento.value.trim(),
      bairro:      form.bairro.value.trim(),
      cidade:      form.cidade.value.trim(),
      uf:          form.uf.value.trim().toUpperCase(),
      obs:         form.obs.value.trim(),
    };
  }

  return ok;
}


/* ============================================
   4. ENVIO
   ============================================ */
async function finalizar() {
  const botao = $('#btnPagar');
  const texto = botao.textContent;

  botao.disabled = true;                   // trava o duplo clique,
  botao.textContent = 'Processando…';      // que criaria dois pedidos

  try {
    pedido.pagamento = $('input[name="pagamento"]:checked').value;

    const resposta = await API.criarPedido({
      cliente:   pedido.cliente,
      entrega:   pedido.entrega,
      pagamento: pedido.pagamento,

      /* Só SKU, opção e quantidade.
         O preço quem define é o servidor, consultando o banco.
         O carrinho vive no navegador e pode ser editado pelo
         DevTools: 199,90 viraria 1,99 num piscar.

         O total_centavos vai junto apenas para a simulação
         conseguir montar a tela. No modo servidor ele é ignorado. */
      itens: carrinho.map((i) => ({
        sku: i.sku, opcao: i.opcao, qtd: i.qtd, nome: i.nome,
      })),
      total_centavos: subtotal(),
    });

    if (!resposta.ok) {
      alert(resposta.erro || 'Não foi possível registrar o pedido.');
      return;
    }

    // Pedido fechado: o carrinho se esvazia
    localStorage.removeItem(CHAVE_CARRINHO);
    carrinho = [];

    mostrarConfirmacao(resposta);

  } catch (erro) {
    console.error('[Celeste] Erro ao finalizar:', erro);
    alert('Não foi possível enviar agora. Verifique sua conexão e tente de novo.');

  } finally {
    botao.disabled = false;
    botao.textContent = texto;
  }
}

function mostrarConfirmacao(resposta) {
  $$('.passo').forEach((p) => { p.hidden = true; });
  $('#resumoLateral').hidden = true;
  $('#etapas').hidden = true;

  const logado = API.auth.logado();

  $('#passoFim').hidden = false;
  $('#passoFim').innerHTML = `
    <div class="confirmacao">
      <div class="confirmacao-selo" aria-hidden="true">✓</div>

      <h2>Pedido registrado</h2>
      <p class="confirmacao-codigo">${esc(resposta.codigo)}</p>
      <p>${esc(resposta.mensagem || 'Em breve entraremos em contato.')}</p>

      <div class="confirmacao-acoes">
        ${resposta.url_pagamento
          ? `<a class="button primary" href="${esc(resposta.url_pagamento)}">Ir para o pagamento</a>`
          : ''}
        ${logado
          ? `<a class="button primary" href="conta.html">Ver meus pedidos</a>`
          : `<a class="button primary" href="conta.html?aba=cadastrar">Criar conta e acompanhar</a>`}
        <a class="button" href="index.html">Voltar à loja</a>
      </div>
    </div>`;

  window.scrollTo({ top: 0, behavior: 'smooth' });
}


/* ============================================
   5. TELA INICIAL
   ============================================ */
function prepararIdentificacao() {
  const sessao = API.auth.sessao();

  $('#blocoLogado').hidden    = !sessao;
  $('#blocoVisitante').hidden = !!sessao;

  if (sessao) {
    $('#nomeLogado').textContent  = sessao.nome || '';
    $('#emailLogado').textContent = sessao.email || '';
  }
}


/* ============================================
   6. EVENTOS
   ============================================ */
function instalar() {

  $('#btnEtapa1').addEventListener('click', () => {
    if (validarIdentificacao()) irPara(2);
  });

  $('#formEntrega').addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (validarEntrega()) irPara(3);
  });

  $('#btnVoltar2').addEventListener('click', () => irPara(1));
  $('#btnVoltar3').addEventListener('click', () => irPara(2));
  $('#btnPagar').addEventListener('click', finalizar);

  $('#btnTrocarConta').addEventListener('click', async () => {
    await API.auth.sair();
    prepararIdentificacao();
  });

  /* Voltar a uma etapa já cumprida clicando na trilha.
     Avançar pela trilha não: cada etapa valida a anterior. */
  $('#etapas').addEventListener('click', (ev) => {
    const item = ev.target.closest('.etapa');
    if (!item) return;

    const n = Number(item.dataset.etapa);
    if (n < etapaAtual) irPara(n);
  });

  // CEP: formata enquanto digita, sem atrapalhar quem apaga
  $('#enCep').addEventListener('input', (ev) => {
    const d = soDigitos(ev.target.value).slice(0, 8);
    ev.target.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  });

  $('#enUf').addEventListener('input', (ev) => {
    ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z]/g, '');
  });
}


/* ============================================
   7. ARRANQUE
   ============================================ */
function iniciar() {
  if (API.ehDemo) {
    const faixa = document.createElement('div');
    faixa.className = 'faixa-demo';
    faixa.innerHTML = '<strong>Demonstração</strong> · pagamento simulado. '
                    + 'No site publicado abre o checkout do Mercado Pago.';
    document.body.prepend(faixa);
    document.body.classList.add('tem-faixa-demo');
  }

  carrinho = lerCarrinho();

  if (carrinho.length === 0) {
    $('#areaVazio').hidden = false;
    return;
  }

  $('#areaCheckout').hidden = false;

  desenharResumo();
  prepararIdentificacao();
  instalar();
  irPara(1);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciar);
} else {
  iniciar();
}

/* ============================================================
   ÁREA DO CLIENTE — entrar, cadastrar, meus pedidos

   Toda a conversa com o "servidor" passa por API.auth.*,
   que no modo demo simula e no modo servidor chama o PHP.
   Esta tela não sabe a diferença, e é esse o objetivo.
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

const dataBR = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR');
};

const ROTULO_STATUS = {
  aguardando_pagamento: 'Aguardando pagamento',
  pago:                 'Pago',
  em_producao:          'Em produção',
  enviado:              'Enviado',
  entregue:             'Entregue',
  cancelado:            'Cancelado',
};


/* ============================================
   1. ERROS DE CAMPO
   ============================================ */
function erroCampo(input, msg) {
  const campo = input.closest('.campo');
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

  const aviso = form.querySelector('.form-aviso');
  if (aviso) { aviso.hidden = true; aviso.textContent = ''; }
}

function avisar(form, msg) {
  const aviso = form.querySelector('.form-aviso');
  if (aviso) { aviso.textContent = msg; aviso.hidden = false; }
}

/** Trava o botão durante o envio: duplo clique criaria dois cadastros. */
async function comBotaoTravado(form, tarefa) {
  const botao = form.querySelector('button[type="submit"]');
  const texto = botao.textContent;

  botao.disabled = true;
  botao.textContent = 'Aguarde…';

  try {
    await tarefa();
  } finally {
    botao.disabled = false;
    botao.textContent = texto;
  }
}


/* ============================================
   2. ABAS
   ============================================ */
function trocarAba(qual) {
  const entrar = qual === 'entrar';

  $('#abaEntrar').classList.toggle('ativa', entrar);
  $('#abaCadastrar').classList.toggle('ativa', !entrar);
  $('#abaEntrar').setAttribute('aria-selected', String(entrar));
  $('#abaCadastrar').setAttribute('aria-selected', String(!entrar));

  $('#formEntrar').hidden = !entrar;
  $('#formCadastrar').hidden = entrar;
}


/* ============================================
   3. TELAS
   ============================================ */
function mostrarTela() {
  const sessao = API.auth.sessao();

  $('#areaVisitante').hidden = sessao !== null;
  $('#areaCliente').hidden   = sessao === null;

  if (!sessao) return;

  $('#saudacaoNome').textContent = (sessao.nome || '').split(' ')[0] || 'cliente';
  $('#dadoNome').textContent     = sessao.nome || '—';
  $('#dadoEmail').textContent    = sessao.email || '—';
  $('#dadoTelefone').textContent = sessao.telefone || '—';
  $('#dadoDesde').textContent    = dataBR(sessao.criado_em);

  carregarPedidos();
}

async function carregarPedidos() {
  const alvo = $('#listaPedidos');
  alvo.innerHTML = '<p class="catalogo-estado">Carregando…</p>';

  try {
    const { pedidos } = await API.meusPedidos();

    if (!pedidos.length) {
      alvo.innerHTML = `
        <div class="vazio-bloco">
          <p>Você ainda não fez nenhum pedido.</p>
          <a class="button primary" href="index.html">Ver o catálogo</a>
        </div>`;
      return;
    }

    alvo.innerHTML = pedidos.map((p) => `
      <article class="pedido-card">
        <header class="pedido-topo">
          <span class="pedido-codigo">${esc(p.codigo)}</span>
          <span class="pedido-status status-${esc(p.status)}">
            ${esc(ROTULO_STATUS[p.status] || p.status)}
          </span>
        </header>

        <p class="pedido-data">${dataBR(p.criado_em)}</p>

        <ul class="pedido-itens">
          ${(p.itens || []).map((i) => `
            <li>${i.qtd}× ${esc(i.nome || i.sku)}
                <em>(${esc(i.opcao)})</em></li>`).join('')}
        </ul>

        <footer class="pedido-rodape">
          <span>Total</span>
          <strong>${preco(p.total_centavos)}</strong>
        </footer>
      </article>
    `).join('');

  } catch (erro) {
    console.error('[Celeste] Falha ao carregar pedidos:', erro);
    alvo.innerHTML = '<p class="catalogo-estado catalogo-erro">'
                   + 'Não foi possível carregar seus pedidos agora.</p>';
  }
}


/* ============================================
   4. VALIDAÇÃO

   Repetida no servidor, sempre. Aqui é conveniência:
   evita uma ida à rede para dizer o óbvio.
   ============================================ */
function emailValido(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
}

function validarEntrar(form) {
  limparErros(form);
  let ok = true;

  if (!emailValido(form.email.value)) {
    erroCampo(form.email, 'Informe um e-mail válido.'); ok = false;
  }
  if (form.senha.value.length < 1) {
    erroCampo(form.senha, 'Informe sua senha.'); ok = false;
  }

  return ok;
}

function validarCadastro(form) {
  limparErros(form);
  let ok = true;

  if (form.nome.value.trim().length < 3) {
    erroCampo(form.nome, 'Informe seu nome completo.'); ok = false;
  }
  if (!emailValido(form.email.value)) {
    erroCampo(form.email, 'Informe um e-mail válido.'); ok = false;
  }

  const digitos = form.telefone.value.replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 11) {
    erroCampo(form.telefone, 'Use DDD + número. Ex.: 31 99999-9999.'); ok = false;
  }
  if (form.senha.value.length < 8) {
    erroCampo(form.senha, 'A senha precisa de pelo menos 8 caracteres.'); ok = false;
  }

  return ok;
}


/* ============================================
   5. EVENTOS
   ============================================ */
function instalar() {

  $('#abaEntrar').addEventListener('click', () => trocarAba('entrar'));
  $('#abaCadastrar').addEventListener('click', () => trocarAba('cadastrar'));

  /* ---- entrar ---- */
  $('#formEntrar').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (!validarEntrar(form)) return;

    comBotaoTravado(form, async () => {
      try {
        const r = await API.auth.entrar({
          email: form.email.value,
          senha: form.senha.value,
        });

        if (!r.ok) { avisar(form, r.erro || 'Não foi possível entrar.'); return; }

        // Veio do checkout? Volta para lá.
        const volta = new URLSearchParams(location.search).get('volta');
        location.href = volta === 'checkout' ? 'checkout.html' : 'conta.html';

      } catch (e) {
        console.error(e);
        avisar(form, 'Falha de conexão. Tente novamente.');
      }
    });
  });

  /* ---- cadastrar ---- */
  $('#formCadastrar').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (!validarCadastro(form)) return;

    comBotaoTravado(form, async () => {
      try {
        const r = await API.auth.cadastrar({
          nome:     form.nome.value,
          email:    form.email.value,
          telefone: form.telefone.value,
          senha:    form.senha.value,
        });

        if (!r.ok) { avisar(form, r.erro || 'Não foi possível criar a conta.'); return; }

        const volta = new URLSearchParams(location.search).get('volta');
        location.href = volta === 'checkout' ? 'checkout.html' : 'conta.html';

      } catch (e) {
        console.error(e);
        avisar(form, 'Falha de conexão. Tente novamente.');
      }
    });
  });

  /* ---- sair ---- */
  $('#btnSair').addEventListener('click', async () => {
    await API.auth.sair();
    location.href = 'index.html';
  });

  /* ---- menu mobile ---- */
  const btn = $('#btnMenu');
  const nav = $('#nav');
  btn?.addEventListener('click', () => {
    const aberto = nav.classList.toggle('aberto');
    btn.setAttribute('aria-expanded', String(aberto));
    btn.textContent = aberto ? '✕' : '☰';
  });
}


/* ============================================
   6. ARRANQUE
   ============================================ */
function iniciar() {
  if (API.ehDemo) {
    const faixa = document.createElement('div');
    faixa.className = 'faixa-demo';
    faixa.innerHTML = '<strong>Demonstração</strong> · conta simulada no navegador. '
                    + 'No site publicado a autenticação roda no servidor.';
    document.body.prepend(faixa);
    document.body.classList.add('tem-faixa-demo');
  }

  // Quem chega por ?aba=cadastrar já cai na aba certa
  if (new URLSearchParams(location.search).get('aba') === 'cadastrar') {
    trocarAba('cadastrar');
  }

  instalar();
  mostrarTela();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciar);
} else {
  iniciar();
}

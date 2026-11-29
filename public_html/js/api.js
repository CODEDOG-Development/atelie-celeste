/* ============================================================
   CAMADA DE DADOS — Ateliê Celeste

   Este é o único arquivo que sabe DE ONDE vêm os dados.
   O resto da aplicação chama API.catalogo() e recebe sempre
   o mesmo formato, venha ele de um JSON estático ou do PHP.

   É o princípio de programar contra uma INTERFACE, não contra
   uma implementação: trocar a fonte não toca em mais nada.

        GitHub Pages  ->  dados/catalogo-demo.json   (vitrine)
        Hostinger     ->  api/catalogo.php           (banco real)

   Na prática: a cliente aprova o visual e o fluxo no Pages
   enquanto o backend ainda está sendo construído.
   ============================================================ */

const API = (() => {

  /* ---------- Detecção do ambiente ----------
     github.io e qualquer servidor sem PHP caem no modo demo.
     Dá para forçar pela URL: ?modo=demo ou ?modo=servidor,
     útil para testar os dois caminhos na mesma máquina. */
  function detectarModo() {
    const forcado = new URLSearchParams(location.search).get('modo');
    if (forcado === 'demo' || forcado === 'servidor') {
      return forcado;
    }

    const host = location.hostname;

    /* Onde NÃO existe PHP:
       - hospedagem estática (Pages, Cloudflare, Netlify)
       - arquivo aberto direto do disco (file://)
       - a sua máquina: o Live Server do VS Code serve HTML, não PHP

       localhost entra aqui de propósito. Para testar o backend de
       verdade com `php -S localhost:8000 -t public_html`, abra a
       página com ?modo=servidor. */
    const semPHP =
      host.endsWith('github.io') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.netlify.app') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '' ||
      location.protocol === 'file:';

    return semPHP ? 'demo' : 'servidor';
  }

  const MODO = detectarModo();

  /* ---------- Caminho base ----------

     O site pode estar na raiz do domínio (atelieceleste.com.br/),
     numa subpasta do GitHub Pages (usuario.github.io/atelie-celeste/)
     ou dentro de public_html. Chutar pela URL da página erra em
     algum desses casos.

     A pista confiável é onde ESTE PRÓPRIO ARQUIVO está. Como ele
     mora em <raiz-do-site>/js/api.js, subir um nível a partir do
     src dá a raiz, qualquer que seja a hospedagem.

        /js/api.js                  -> base ''
        /atelie-celeste/js/api.js   -> base '/atelie-celeste'

     document.currentScript só existe durante a execução inicial do
     script, por isso o valor é capturado agora e guardado. */
  const BASE = (() => {
    const src = document.currentScript?.src;
    if (!src) return '';

    try {
      // new URL('..', '.../atelie-celeste/js/api.js') -> '.../atelie-celeste/'
      return new URL('..', src).pathname.replace(/\/$/, '');
    } catch {
      return '';
    }
  })();

  function base() {
    return BASE;
  }

  /* ---------- Busca com timeout ----------
     fetch sozinho espera para sempre. Num celular com sinal ruim,
     isso vira uma tela em branco sem explicação. */
  async function buscar(caminho, opcoes = {}) {
    const controlador = new AbortController();
    const prazo = setTimeout(() => controlador.abort(), 12000);

    try {
      const resp = await fetch(base() + caminho, {
        ...opcoes,
        signal: controlador.signal,
        headers: { 'Accept': 'application/json', ...(opcoes.headers || {}) },
      });

      if (!resp.ok) {
        /* 404 em modo servidor quase sempre significa que o PHP não
           está rodando ali. A dica no console poupa meia hora. */
        if (resp.status === 404 && MODO === 'servidor') {
          console.warn(
            `[Celeste] ${caminho} devolveu 404. Este servidor executa PHP? ` +
            `Para usar os dados de demonstração, abra a página com ?modo=demo`
          );
        }
        throw new Error(`Servidor respondeu ${resp.status}`);
      }

      return await resp.json();

    } catch (erro) {
      if (erro.name === 'AbortError') {
        throw new Error('A conexão demorou demais. Tente novamente.');
      }
      throw erro;

    } finally {
      clearTimeout(prazo);   // o timer é limpo mesmo se der erro
    }
  }

  /* ---------- Formato comum ----------
     Garante que demo e servidor entreguem exatamente a mesma
     estrutura. Se um dia o PHP mudar um nome de campo, o conserto
     é aqui, num lugar só. */
  function normalizar(bruto) {
    const categorias = (bruto.categorias || []).map((c) => ({
      slug:           String(c.slug || ''),
      nome:           String(c.nome || ''),
      destaque:       String(c.destaque || ''),
      etiqueta:       String(c.etiqueta || ''),
      chamada:        String(c.chamada || ''),
      rotuloOpcao:    String(c.rotulo_opcao || 'Tamanho'),
      cor:            String(c.cor || '#ed8bbd'),
      fundo:          String(c.fundo || 'transparent'),
      proporcaoFoto:  String(c.proporcao_foto || '1 / 1'),

      produtos: (c.produtos || []).map((p) => ({
        sku:        String(p.sku || ''),
        nome:       String(p.nome || ''),
        descricao:  String(p.descricao || ''),

        // Centavos é a fonte da verdade. O real é só para exibir.
        precoCentavos: Number(p.preco_centavos) || 0,

        foto:   String(p.foto || ''),
        giro:   Number(p.giro) || 0,
        opcoes: (p.opcoes || []).map((o) => ({
          valor:   String(o.valor ?? o),
          estoque: Number(o.estoque ?? 0),
        })),
      })),
    }));

    return { modo: MODO, categorias };
  }

  /* ============================================================
     SIMULAÇÃO DE BACKEND (só no modo demo)

     Um "banco de dados" em localStorage para a cliente poder
     cadastrar, entrar e comprar antes do PHP existir.

     ⚠  ISTO NÃO É SEGURANÇA. É maquete.
        Qualquer pessoa abre o DevTools e lê tudo.
        A autenticação de verdade acontece no servidor, com
        password_hash e sessão — ver app/seguranca.php.

     O valor disto é outro: as telas e o fluxo ficam prontos e
     aprovados. Quando o PHP entrar, só a fonte muda.
     ============================================================ */
  const DEMO_DB = {
    chave: 'celeste:demo:db',

    ler() {
      try {
        return JSON.parse(localStorage.getItem(this.chave)) || { clientes: [], pedidos: [] };
      } catch {
        return { clientes: [], pedidos: [] };
      }
    },

    gravar(db) {
      try { localStorage.setItem(this.chave, JSON.stringify(db)); } catch {}
    },
  };

  const DEMO_SESSAO = 'celeste:demo:sessao';

  /* Mesmo numa maquete a senha não fica em texto puro: é um hábito
     que não se quebra. SHA-256 aqui NÃO substitui o bcrypt do
     servidor — é só para o localStorage não guardar a senha legível. */
  async function digerir(texto) {
    if (!globalThis.crypto?.subtle) {
      return 'sem-crypto:' + texto.length;   // http:// local, por exemplo
    }
    const bytes = new TextEncoder().encode('celeste|' + texto);
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  function gerarCodigo() {
    return 'CEL-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  /* ---------- API pública ---------- */
  return {
    modo: MODO,
    ehDemo: MODO === 'demo',

    /** Catálogo completo, no mesmo formato nos dois modos. */
    async catalogo() {
      const caminho = MODO === 'demo'
        ? '/dados/catalogo-demo.json'
        : '/api/catalogo.php';

      return normalizar(await buscar(caminho));
    },

    /**
     * Envia o pedido.
     *
     * Repare que mandamos só SKU, opção e quantidade — nunca o
     * preço. Quem define quanto custa é o servidor, consultando o
     * banco. O carrinho vive no navegador do visitante, que pode
     * editá-lo pelo DevTools e mudar 199,90 para 1,99.
     *
     * Regra que vale para qualquer e-commerce:
     * NUNCA confie em valor que voltou do cliente.
     */
    async criarPedido(dados) {
      if (MODO !== 'demo') {
        return buscar('/api/pedido.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dados),
        });
      }

      /* ---- simulação ---- */
      await esperar(900);

      const db = DEMO_DB.ler();
      const sessao = this.auth.sessao();

      const pedido = {
        codigo: gerarCodigo(),
        cliente_id: sessao?.id ?? null,
        email: dados.cliente?.email || sessao?.email || '',
        nome: dados.cliente?.nome || sessao?.nome || '',
        entrega: dados.entrega || {},
        itens: dados.itens || [],
        total_centavos: Number(dados.total_centavos) || 0,
        pagamento: dados.pagamento || 'pix',
        status: 'aguardando_pagamento',
        criado_em: new Date().toISOString(),
      };

      db.pedidos.unshift(pedido);
      DEMO_DB.gravar(db);

      return {
        ok: true,
        demo: true,
        codigo: pedido.codigo,
        mensagem: 'Pedido registrado na demonstração. No site publicado, '
                + 'aqui abre o checkout do Mercado Pago com Pix, cartão e boleto.',
      };
    },

    /* ============================================================
       CONTA DO CLIENTE

       As quatro operações têm a mesma assinatura nos dois modos.
       Quando o PHP existir, só o corpo do "if demo" sai de cena.
       ============================================================ */
    auth: {

      /** Sessão atual, ou null. */
      sessao() {
        if (MODO !== 'demo') {
          // No servidor quem manda é o cookie HttpOnly, que o
          // JavaScript não lê. O estado vem de /api/sessao.php.
          try { return JSON.parse(sessionStorage.getItem(DEMO_SESSAO)); }
          catch { return null; }
        }
        try { return JSON.parse(localStorage.getItem(DEMO_SESSAO)); }
        catch { return null; }
      },

      logado() { return this.sessao() !== null; },

      async cadastrar({ nome, email, telefone, senha }) {
        if (MODO !== 'demo') {
          return buscar('/api/cadastrar.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nome, email, telefone, senha }),
          });
        }

        await esperar(700);
        const db = DEMO_DB.ler();
        const alvo = String(email).trim().toLowerCase();

        if (db.clientes.some((c) => c.email === alvo)) {
          return { ok: false, erro: 'Esse e-mail já tem cadastro.' };
        }

        const cliente = {
          id: Date.now(),
          nome: String(nome).trim(),
          email: alvo,
          telefone: String(telefone || '').trim(),
          senha_hash: await digerir(senha),
          criado_em: new Date().toISOString(),
        };

        db.clientes.push(cliente);
        DEMO_DB.gravar(db);

        const { senha_hash, ...publico } = cliente;   // o hash nunca sai daqui
        localStorage.setItem(DEMO_SESSAO, JSON.stringify(publico));

        return { ok: true, cliente: publico };
      },

      async entrar({ email, senha }) {
        if (MODO !== 'demo') {
          return buscar('/api/entrar.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, senha }),
          });
        }

        await esperar(700);
        const db = DEMO_DB.ler();
        const alvo = String(email).trim().toLowerCase();
        const hash = await digerir(senha);

        const cliente = db.clientes.find(
          (c) => c.email === alvo && c.senha_hash === hash
        );

        /* Mensagem igual para e-mail inexistente e senha errada.
           Dizer "esse e-mail não existe" confirma ao atacante quais
           endereços estão cadastrados. Isso vale no servidor também. */
        if (!cliente) {
          return { ok: false, erro: 'E-mail ou senha incorretos.' };
        }

        const { senha_hash, ...publico } = cliente;
        localStorage.setItem(DEMO_SESSAO, JSON.stringify(publico));

        return { ok: true, cliente: publico };
      },

      async sair() {
        if (MODO !== 'demo') {
          await buscar('/api/sair.php', { method: 'POST' });
        }
        localStorage.removeItem(DEMO_SESSAO);
        sessionStorage.removeItem(DEMO_SESSAO);
        return { ok: true };
      },
    },

    /** Pedidos do cliente logado. */
    async meusPedidos() {
      if (MODO !== 'demo') {
        return buscar('/api/meus-pedidos.php');
      }

      await esperar(400);
      const sessao = this.auth.sessao();
      if (!sessao) return { ok: true, pedidos: [] };

      const db = DEMO_DB.ler();
      return {
        ok: true,
        pedidos: db.pedidos.filter(
          (p) => p.cliente_id === sessao.id || p.email === sessao.email
        ),
      };
    },

    /** Caminho da foto, respeitando o subdiretório do Pages. */
    foto(arquivo) {
      return base() + '/img/produtos/' + arquivo;
    },

    /** Link interno que funciona na raiz e em subpasta. */
    url(caminho) {
      return base() + '/' + String(caminho).replace(/^\//, '');
    },
  };
})();

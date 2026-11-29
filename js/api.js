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

    const ehDemo =
      host.endsWith('github.io') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.netlify.app') ||
      location.protocol === 'file:';

    return ehDemo ? 'demo' : 'servidor';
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
      if (MODO === 'demo') {
        // Simulação, para a cliente ver o fluxo até o fim
        await new Promise((r) => setTimeout(r, 900));
        return {
          ok: true,
          demo: true,
          codigo: 'DEMO-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
          mensagem: 'Pedido simulado. No site publicado, aqui abre o '
                  + 'checkout do Mercado Pago com Pix, cartão e boleto.',
        };
      }

      return buscar('/api/pedido.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
      });
    },

    /** Caminho da foto, respeitando o subdiretório do Pages. */
    foto(arquivo) {
      return base() + '/img/produtos/' + arquivo;
    },
  };
})();

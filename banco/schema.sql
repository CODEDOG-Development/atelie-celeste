-- ============================================================
--  ATELIÊ CELESTE — esquema do banco
--  MySQL 8 / MariaDB 10.4+  ·  PHP 8
--
--  Rode este arquivo UMA vez, no phpMyAdmin da Hostinger:
--  Banco de dados -> phpMyAdmin -> aba "Importar" -> escolher schema.sql
-- ============================================================

-- utf8mb4 = UTF-8 de verdade, 4 bytes. O antigo "utf8" do MySQL
-- só guarda 3 bytes e quebra em emoji e alguns caracteres.
-- unicode_ci = comparação que entende acentos ("maçã" = "maca" na busca).
SET NAMES utf8mb4;
SET time_zone = '-03:00';


-- ============================================================
--  1. USUÁRIOS DO PAINEL (admin)
-- ============================================================
CREATE TABLE IF NOT EXISTS usuarios (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome          VARCHAR(120)  NOT NULL,
  email         VARCHAR(190)  NOT NULL,
  senha_hash    VARCHAR(255)  NOT NULL,   -- nunca a senha; só o hash do bcrypt/argon2
  ativo         TINYINT(1)    NOT NULL DEFAULT 1,
  ultimo_login  DATETIME      NULL,
  criado_em     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- VARCHAR(190) no e-mail e não 255: um índice UNIQUE em utf8mb4
-- cabe em 191 caracteres no limite antigo de 767 bytes do InnoDB.


-- ============================================================
--  2. TENTATIVAS DE LOGIN (freio contra força bruta)
--  Uma linha por tentativa. A Fase 2 conta as falhas recentes
--  por e-mail e por IP antes de deixar tentar de novo.
-- ============================================================
CREATE TABLE IF NOT EXISTS login_tentativas (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email      VARCHAR(190) NOT NULL,
  ip         VARBINARY(16) NOT NULL,      -- guarda IPv4 e IPv6 em binário
  sucesso    TINYINT(1)   NOT NULL DEFAULT 0,
  criado_em  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  KEY idx_tentativas_email (email, criado_em),
  KEY idx_tentativas_ip (ip, criado_em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
--  3. CATEGORIAS
--  São as mesmas três do site atual. Os campos visuais que hoje
--  estão no dados.js (cor, fundo, proporção da foto) migram para cá,
--  para a cliente poder mexer pelo painel sem tocar em código.
-- ============================================================
CREATE TABLE IF NOT EXISTS categorias (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug            VARCHAR(50)  NOT NULL,   -- 'camiseta' — vira o id da <section>
  nome            VARCHAR(80)  NOT NULL,   -- 'Camiseta'
  destaque        VARCHAR(80)  NOT NULL DEFAULT '',  -- 'bordada.' (parte em itálico rosa)
  etiqueta        VARCHAR(40)  NOT NULL DEFAULT '',  -- 'PEÇA 01'
  chamada         VARCHAR(255) NOT NULL DEFAULT '',
  rotulo_opcao    VARCHAR(30)  NOT NULL DEFAULT 'Tamanho',
  cor             CHAR(7)      NOT NULL DEFAULT '#ed8bbd',
  fundo           VARCHAR(30)  NOT NULL DEFAULT 'transparent',
  proporcao_foto  VARCHAR(20)  NOT NULL DEFAULT '1 / 1',
  ordem           SMALLINT     NOT NULL DEFAULT 0,
  ativo           TINYINT(1)   NOT NULL DEFAULT 1,

  PRIMARY KEY (id),
  UNIQUE KEY uq_categorias_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
--  4. PRODUTOS
-- ============================================================
CREATE TABLE IF NOT EXISTS produtos (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  categoria_id   INT UNSIGNED NOT NULL,
  sku            VARCHAR(40)  NOT NULL,   -- 'cam-01' — continua sendo o nome da foto
  nome           VARCHAR(120) NOT NULL,
  descricao      VARCHAR(300) NOT NULL DEFAULT '',

  -- PREÇO EM CENTAVOS, inteiro. 89,90 vira 8990.
  -- Dinheiro em float dá erro de arredondamento (0.1 + 0.2 != 0.3),
  -- e as APIs de pagamento esperam centavos de qualquer forma.
  preco_centavos INT UNSIGNED NOT NULL,

  foto           VARCHAR(255) NOT NULL DEFAULT '',  -- 'cam-01.jpeg'
  giro           DECIMAL(3,1) NOT NULL DEFAULT 0.0, -- inclinação do card
  ordem          SMALLINT     NOT NULL DEFAULT 0,
  ativo          TINYINT(1)   NOT NULL DEFAULT 1,
  criado_em      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_produtos_sku (sku),
  KEY idx_produtos_categoria (categoria_id, ativo, ordem),

  CONSTRAINT fk_produtos_categoria
    FOREIGN KEY (categoria_id) REFERENCES categorias (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ON DELETE RESTRICT: o banco se recusa a apagar uma categoria que
-- ainda tem produtos. Melhor um erro claro do que produtos órfãos.


-- ============================================================
--  5. OPÇÕES DO PRODUTO (tamanhos)
--  Tabela separada porque um produto tem VÁRIOS tamanhos, e cada
--  um pode ter estoque próprio. Guardar "P,M,G" num campo de texto
--  parece mais simples e vira um inferno na primeira consulta.
-- ============================================================
CREATE TABLE IF NOT EXISTS produto_opcoes (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  produto_id  INT UNSIGNED NOT NULL,
  valor       VARCHAR(30)  NOT NULL,    -- 'P', 'M', '20 cm'
  estoque     INT          NOT NULL DEFAULT 0,
  ordem       SMALLINT     NOT NULL DEFAULT 0,

  PRIMARY KEY (id),
  UNIQUE KEY uq_opcao_por_produto (produto_id, valor),

  CONSTRAINT fk_opcoes_produto
    FOREIGN KEY (produto_id) REFERENCES produtos (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ON DELETE CASCADE: apagou o produto, as opções dele vão junto.


-- ============================================================
--  5b. CLIENTES (conta da loja)
--
--  Separada de 'usuarios' de propósito: são dois mundos com
--  permissões, telas e riscos diferentes. Juntar os dois numa
--  tabela com coluna "tipo" é o atalho que, mais cedo ou mais
--  tarde, deixa um cliente entrar no painel por um bug de
--  comparação.
--
--  A compra sem cadastro continua existindo: em 'pedidos',
--  cliente_id aceita NULL.
-- ============================================================
CREATE TABLE IF NOT EXISTS clientes (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome          VARCHAR(140) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  telefone      VARCHAR(20)  NOT NULL DEFAULT '',
  senha_hash    VARCHAR(255) NOT NULL,

  -- Endereço padrão, preenchido na primeira compra
  cep           CHAR(8)      NOT NULL DEFAULT '',
  endereco      VARCHAR(180) NOT NULL DEFAULT '',
  numero        VARCHAR(20)  NOT NULL DEFAULT '',
  complemento   VARCHAR(80)  NOT NULL DEFAULT '',
  bairro        VARCHAR(100) NOT NULL DEFAULT '',
  cidade        VARCHAR(100) NOT NULL DEFAULT '',
  uf            CHAR(2)      NOT NULL DEFAULT '',

  ativo         TINYINT(1)   NOT NULL DEFAULT 1,
  ultimo_login  DATETIME     NULL,
  criado_em     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_clientes_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
--  6. PEDIDOS
-- ============================================================
CREATE TABLE IF NOT EXISTS pedidos (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo            CHAR(12)     NOT NULL,   -- 'CEL-7K3M9QX2' para o cliente citar

  -- NULL = compra sem cadastro. O pedido existe do mesmo jeito.
  cliente_id        INT UNSIGNED NULL,

  -- Dados de contato e entrega
  nome              VARCHAR(140) NOT NULL,
  email             VARCHAR(190) NOT NULL,
  telefone          VARCHAR(20)  NOT NULL,
  cep               CHAR(8)      NOT NULL DEFAULT '',
  endereco          VARCHAR(180) NOT NULL DEFAULT '',
  numero            VARCHAR(20)  NOT NULL DEFAULT '',
  complemento       VARCHAR(80)  NOT NULL DEFAULT '',
  bairro            VARCHAR(100) NOT NULL DEFAULT '',
  cidade            VARCHAR(100) NOT NULL DEFAULT '',
  uf                CHAR(2)      NOT NULL DEFAULT '',

  -- Valores, sempre em centavos
  subtotal_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  frete_centavos    INT UNSIGNED NOT NULL DEFAULT 0,
  total_centavos    INT UNSIGNED NOT NULL DEFAULT 0,

  status            ENUM('aguardando_pagamento','pago','em_producao',
                         'enviado','entregue','cancelado')
                    NOT NULL DEFAULT 'aguardando_pagamento',

  -- Rastro do Mercado Pago (Fase 6)
  mp_preference_id  VARCHAR(80)  NULL,
  mp_payment_id     VARCHAR(80)  NULL,

  observacao        VARCHAR(500) NOT NULL DEFAULT '',
  ip                VARBINARY(16) NULL,
  criado_em         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_pedidos_codigo (codigo),
  KEY idx_pedidos_status (status, criado_em),
  KEY idx_pedidos_email (email),
  KEY idx_pedidos_mp_payment (mp_payment_id),
  KEY idx_pedidos_cliente (cliente_id, criado_em),

  -- SET NULL: excluir um cliente não pode apagar o histórico de vendas
  CONSTRAINT fk_pedidos_cliente
    FOREIGN KEY (cliente_id) REFERENCES clientes (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
--  7. ITENS DO PEDIDO
--
--  Repare nos campos "_snapshot": eles copiam nome e preço no
--  momento da compra. Se amanhã a cliente mudar o preço da
--  Margarida, o pedido antigo precisa continuar mostrando o
--  valor que foi realmente cobrado. Nota fiscal não muda sozinha.
-- ============================================================
CREATE TABLE IF NOT EXISTS pedido_itens (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  pedido_id       BIGINT UNSIGNED NOT NULL,
  produto_id      INT UNSIGNED NULL,       -- NULL se o produto for excluído depois
  sku_snapshot    VARCHAR(40)  NOT NULL,
  nome_snapshot   VARCHAR(120) NOT NULL,
  opcao           VARCHAR(30)  NOT NULL DEFAULT '',
  preco_centavos  INT UNSIGNED NOT NULL,   -- preço unitário cobrado
  quantidade      SMALLINT UNSIGNED NOT NULL DEFAULT 1,

  PRIMARY KEY (id),
  KEY idx_itens_pedido (pedido_id),

  CONSTRAINT fk_itens_pedido
    FOREIGN KEY (pedido_id) REFERENCES pedidos (id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  CONSTRAINT fk_itens_produto
    FOREIGN KEY (produto_id) REFERENCES produtos (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
--  8. DADOS INICIAIS — as três categorias do site atual
-- ============================================================
INSERT INTO categorias
  (slug, nome, destaque, etiqueta, chamada, rotulo_opcao, cor, fundo, proporcao_foto, ordem)
VALUES
  ('camiseta', 'Camiseta', 'bordada.', 'PEÇA 01',
   'Algodão penteado 30.1, bordado no peito ou nas costas.',
   'Tamanho', '#ed8bbd', 'transparent', '1 / 1', 1),

  ('moletom', 'Moletom', 'quentinho.', 'PEÇA 02',
   'Moletom flanelado, bordado resistente a lavagens.',
   'Tamanho', '#9ca8d0', '#f1eff8', '1 / 1', 2),

  ('ecobag', 'Ecobag', 'bordada.', 'PEÇA 03',
   'Lona de algodão cru, alça reforçada e bordado feito com carinho.',
   'Tamanho', '#f1df91', 'transparent', '4 / 5', 3)
ON DUPLICATE KEY UPDATE nome = VALUES(nome);
-- ON DUPLICATE KEY: se você rodar o arquivo duas vezes, ele atualiza
-- em vez de dar erro de slug repetido.

# Ateliê Celeste — e-commerce

E-commerce de peças bordadas sob encomenda, construído do zero em PHP 8 e MySQL,
sem framework. Cliente real, desenvolvido sob a marca **CodeDog**.

🔗 **[atelieceleste.com.br](https://atelieceleste.com.br)** — a versão estática
está no ar; este repositório é a reconstrução com backend, em andamento
(ver [Estado do projeto](#estado-do-projeto)).

![PHP](https://img.shields.io/badge/PHP-8.1+-777BB4?logo=php&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?logo=javascript&logoColor=black)
![Sem framework](https://img.shields.io/badge/framework-nenhum-lightgrey)

---

## O problema

A loja começou como uma página estática: catálogo escrito à mão num arquivo
JavaScript, carrinho no `localStorage` e pedido enviado por link do WhatsApp.

Funcionou para validar o negócio, mas tinha três tetos:

- A dona do ateliê não conseguia cadastrar produtos sem mexer em código
- Não havia registro de pedidos nem controle de estoque
- Não havia pagamento online

Este repositório é a reconstrução em backend, feita em fases, mantendo a
identidade visual original.

---

## Arquitetura

```
public_html/              # único diretório servido pelo navegador
├── .htaccess             # HTTPS forçado, headers de segurança, bloqueios
├── index.php             # vitrine
├── api/                  # endpoints JSON (catálogo, checkout, webhook)
├── admin/                # painel: login, produtos, pedidos
└── img/produtos/
    └── .htaccess         # execução de PHP desligada na pasta de upload

app/                      # fora do webroot — o navegador não alcança
├── .htaccess             # Require all denied (defesa redundante)
├── config.php            # credenciais — nunca versionado
├── db.php                # PDO + helpers de consulta
└── seguranca.php         # CSRF, sessão, hash, rate limit, escape

banco/
└── schema.sql            # 7 tabelas, InnoDB, utf8mb4
```

**Por que `app/` fora do webroot:** se o PHP falhar por um instante no servidor,
um arquivo dentro de `public_html` é entregue como texto puro — com a senha do
banco à vista. Fora do webroot, isso é impossível. O `.htaccess` é a segunda
camada, para o caso de a hospedagem não permitir escrever fora dali.

---

## Decisões de segurança

Cada item abaixo fecha um tipo específico de ataque. Nenhum fecha todos —
por isso são camadas.

| Ameaça | Defesa aplicada |
|---|---|
| SQL injection | PDO com `ATTR_EMULATE_PREPARES => false`: consulta e dados viajam separados até o MySQL |
| XSS | `htmlspecialchars` em toda saída + Content-Security-Policy restritiva |
| CSRF | Token por sessão em todo POST, comparado com `hash_equals` (tempo constante) |
| Sequestro de sessão | Cookie `HttpOnly` + `Secure` + `SameSite=Lax`, expiração por inatividade |
| Força bruta no login | Contagem de falhas por e-mail **e** por IP, com janela deslizante |
| Senha vazada em dump | `password_hash` com `PASSWORD_DEFAULT` (bcrypt/argon2), nunca texto puro |
| Shell via upload | Execução de PHP desligada na pasta de imagens + validação de tipo real |
| Clickjacking | `X-Frame-Options: DENY` e `frame-ancestors 'none'` |
| Vazamento de dado de cartão | **Nenhum dado de cartão passa pelo servidor** — checkout hospedado no Mercado Pago |

### Detalhes que costumam passar batido

**Dinheiro é `INT` em centavos, nunca `FLOAT`.**
`0.1 + 0.2` não é `0.3` em ponto flutuante. Num carrinho de 12 itens, o total do
cliente e o do servidor divergem — e vira problema contábil. As APIs de
pagamento também esperam centavos.

**O preço é recalculado no servidor no checkout.**
O carrinho vive no navegador do visitante, que pode editá-lo pelo DevTools.
O servidor ignora o preço enviado e busca o valor real no banco antes de
gerar a cobrança.

**Itens do pedido guardam `snapshot` de nome e preço.**
Se a dona mudar o preço amanhã, o pedido de hoje precisa continuar mostrando
o que foi efetivamente cobrado. Por isso `produto_id` pode ser `NULL`: excluir
um produto não pode apagar o histórico de vendas.

---

## Modelo de dados

```
categorias ──< produtos ──< produto_opcoes
                  │
                  └──< pedido_itens >── pedidos

usuarios          login_tentativas
```

7 tabelas, InnoDB com chaves estrangeiras. `ON DELETE RESTRICT` em categoria
com produtos (erro claro em vez de registro órfão), `CASCADE` nas opções,
`SET NULL` no histórico de pedidos.

---

## Rodando localmente

```bash
git clone https://github.com/IvanLCaladoMoura/atelie-celeste.git
cd atelie-celeste

# 1. Banco
mysql -u root -p -e "CREATE DATABASE celeste CHARACTER SET utf8mb4"
mysql -u root -p celeste < banco/schema.sql

# 2. Configuração
cp app/config.exemplo.php app/config.php
php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"   # cole em chave_app
# edite app/config.php com as credenciais locais e ambiente => 'dev'

# 3. Servidor
php -S localhost:8000 -t public_html
```

Abra `http://localhost:8000/instalar.php` para criar o usuário do painel,
e **apague o arquivo em seguida**.

> `app/config.php` está no `.gitignore` e não existe no repositório.
> O `config.exemplo.php` lista todas as chaves necessárias.

---

## Estado do projeto

- [x] **Fase 1** — Fundação: schema, conexão PDO, camada de segurança, `.htaccess`
- [ ] **Fase 2** — Login do admin com rate limit
- [ ] **Fase 3** — CRUD de produtos e upload validado
- [ ] **Fase 4** — Vitrine lendo do banco
- [ ] **Fase 5** — Carrinho e checkout com preço validado no servidor
- [ ] **Fase 6** — Integração Mercado Pago (preferência + webhook)
- [ ] **Fase 7** — Painel de pedidos
- [ ] **Fase 8** — Endurecimento e checklist de produção

---

## Stack

PHP 8.1 · MySQL 8 (InnoDB, utf8mb4) · JavaScript ES6 sem framework ·
CSS com custom properties · Mercado Pago Checkout Pro · Hospedagem Hostinger

Sem framework por escolha: o objetivo era entender o que Laravel e Symfony
resolvem, construindo a camada na mão primeiro.

---

## Licença

Código sob MIT. Imagens, textos e identidade visual pertencem ao Ateliê Celeste
e não estão cobertos pela licença.

---

**Ivan Luiz C Moura** · CodeDog

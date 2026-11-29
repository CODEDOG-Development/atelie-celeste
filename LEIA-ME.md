# Ateliê Celeste — e-commerce

PHP 8 + MySQL · Mercado Pago (checkout hospedado) · painel admin

## Onde cada coisa vai, na Hostinger

```
public_html/          <- tudo que o navegador pode abrir
├── .htaccess         HTTPS, headers, bloqueios
├── instalar.php      roda UMA vez e é APAGADO
├── index.php         vitrine            (Fase 4)
├── css/ js/ img/
│   └── img/produtos/.htaccess   <- execução de PHP desligada
├── api/              endpoints JSON     (Fase 4-5)
└── admin/            painel             (Fase 2-3)

app/                  <- PRIVADO, bloqueado pelo .htaccess
├── .htaccess         Require all denied
├── config.php        VOCÊ CRIA a partir do .exemplo — nunca versionar
├── db.php            conexão PDO + helpers
├── seguranca.php     CSRF, sessão, hash, rate limit, escape
└── erros.log         gerado sozinho

banco/
└── schema.sql        importar no phpMyAdmin
```

A pasta `app/` fica **ao lado** de `public_html/`, não dentro.
Se a Hostinger não deixar escrever fora de `public_html`, coloque
`app/` dentro dela: o `.htaccess` de bloqueio cobre os dois casos.

## Instalação (uma vez)

1. hPanel → Banco de dados → criar banco. Anote nome, usuário e senha.
2. phpMyAdmin → Importar → `banco/schema.sql`.
3. Copiar `app/config.exemplo.php` para `app/config.php` e preencher.
4. Gerar a chave:  `php -r "echo bin2hex(random_bytes(32));"`
5. Enviar os arquivos por FTP/Gerenciador.
6. Abrir `https://atelieceleste.com.br/instalar.php` e criar o admin.
7. **APAGAR `instalar.php`.**

## Regras que não se quebram

- Toda consulta usa `consultar()/buscar_um()/executar()` com `?`.
  Valor NUNCA é concatenado na string SQL.
- Todo dado que vira HTML passa por `e()`.
- Todo formulário POST tem `csrf_campo()` e todo handler chama `exigir_csrf()`.
- Dinheiro é `int` em centavos. Nunca float.
- `config.php` e `erros.log` nunca saem de `app/`.
- Dado de cartão nunca toca neste servidor.

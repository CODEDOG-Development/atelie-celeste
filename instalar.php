<?php
declare(strict_types=1);

/* ============================================================
   INSTALADOR — roda UMA vez e depois é APAGADO

   O que faz:
   1. Confere se o servidor atende os requisitos
   2. Confere se o banco responde e se as tabelas existem
   3. Cria o primeiro usuário do painel

   ⚠  APAGUE ESTE ARQUIVO depois de usar.
      Um instalador esquecido no servidor é porta de entrada:
      quem achar o endereço cria um admin para si mesmo.
      O próprio script se recusa a rodar se já houver usuário.
   ============================================================ */

require_once __DIR__ . '/../app/seguranca.php';

iniciar_app();
iniciar_sessao();

/* Duas listas separadas, de propósito.
   $erros       = problema de ambiente (falta extensão, falta tabela).
                  Enquanto houver um, nem faz sentido mostrar o formulário.
   $errosForm   = o que o usuário digitou errado.
                  O formulário PRECISA reaparecer, com o erro em cima.
   Misturar as duas faz o formulário sumir a cada digitação errada. */
$erros     = [];
$errosForm = [];
$avisos    = [];
$sucesso   = null;
$jaExiste  = false;

/* ---------- 1. Requisitos do servidor ---------- */
$checagens = [
    'PHP 8.1 ou maior'      => version_compare(PHP_VERSION, '8.1.0', '>='),
    'Extensão PDO MySQL'    => extension_loaded('pdo_mysql'),
    'Extensão mbstring'     => extension_loaded('mbstring'),
    'Extensão GD (imagens)' => extension_loaded('gd'),
    'random_bytes()'        => function_exists('random_bytes'),
    'config.php existe'     => is_file(__DIR__ . '/../app/config.php'),
];

foreach ($checagens as $nome => $ok) {
    if (!$ok) {
        $erros[] = $nome;
    }
}

/* ---------- 2. Banco e tabelas ---------- */
$tabelas = [];
if (!$erros) {
    try {
        $esperadas = ['usuarios', 'login_tentativas', 'categorias',
                      'produtos', 'produto_opcoes', 'pedidos', 'pedido_itens'];

        foreach ($esperadas as $t) {
            $existe = buscar_um('SHOW TABLES LIKE ?', [$t]);
            $tabelas[$t] = $existe !== null;
            if (!$existe) {
                $erros[] = "Tabela ausente: {$t} (importe o banco/schema.sql)";
            }
        }

        if (empty($erros)) {
            $n = buscar_um('SELECT COUNT(*) AS n FROM usuarios');
            $jaExiste = ((int) $n['n']) > 0;
        }

    } catch (Throwable $e) {
        $erros[] = 'Banco não respondeu: confira as credenciais no config.php';
    }
}

/* ---------- 3. Chave da aplicação ---------- */
if (!$erros && str_contains((string) config('seguranca.chave_app'), 'TROQUE')) {
    $avisos[] = 'A chave_app do config.php ainda é a de exemplo. Gere uma com: '
              . 'echo bin2hex(random_bytes(32));';
}

/* ---------- 4. Criar o primeiro admin ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$erros && !$jaExiste) {
    exigir_csrf();

    $nome  = entrada_texto('nome', 120);
    $email = entrada_email('email');
    $senha = (string) ($_POST['senha'] ?? '');
    $erroSenha = null;

    if (mb_strlen($nome) < 3) {
        $errosForm[] = 'Informe o nome completo.';
    }
    if ($email === null) {
        $errosForm[] = 'E-mail inválido.';
    }
    if (!senha_e_forte($senha, $erroSenha)) {
        $errosForm[] = (string) $erroSenha;
    }

    if (!$errosForm) {
        try {
            executar(
                'INSERT INTO usuarios (nome, email, senha_hash) VALUES (?, ?, ?)',
                [$nome, $email, criar_hash_senha($senha)]
            );

            $sucesso  = 'Usuário criado. Agora APAGUE este arquivo do servidor.';
            $jaExiste = true;

        } catch (PDOException $e) {
            // 23000 = violação de chave UNIQUE (e-mail repetido).
            // Sem este catch, o visitante veria o erro cru do MySQL.
            $errosForm[] = ($e->getCode() === '23000')
                ? 'Esse e-mail já está cadastrado.'
                : 'Não foi possível criar o usuário. Veja app/erros.log.';

            registrar_erro('Falha ao criar usuário no instalador', $e);
        }
    }
}

$tudoOk = empty($erros);
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Instalação — Ateliê Celeste</title>
<style>
  :root { --preto:#171717; --creme:#f7f5e9; --rosa:#ed8bbd; --verde:#1b7a4b; --vermelho:#c2185b; }
  * { box-sizing:border-box; margin:0; padding:0 }
  body { font:16px/1.6 system-ui, sans-serif; background:var(--creme);
         color:var(--preto); padding:40px 20px }
  .caixa { max-width:640px; margin:auto; background:#fff;
           border:2px solid var(--preto); border-radius:14px; padding:32px }
  h1 { font-size:26px; margin-bottom:6px }
  .sub { color:#666; font-size:14px; margin-bottom:28px }
  h2 { font-size:13px; letter-spacing:2px; text-transform:uppercase;
       margin:26px 0 12px; color:#888 }
  ul { list-style:none }
  li { padding:7px 0; border-bottom:1px solid #eee; font-size:14px;
       display:flex; justify-content:space-between; gap:12px }
  .ok  { color:var(--verde); font-weight:700 }
  .nao { color:var(--vermelho); font-weight:700 }
  .alerta { padding:14px 16px; border-radius:10px; font-size:14px; margin:14px 0 }
  .alerta.erro  { background:#fdeaf1; border:2px solid var(--vermelho) }
  .alerta.bom   { background:#e6f5ed; border:2px solid var(--verde) }
  .alerta.aviso { background:#fff8e1; border:2px solid #e0b000 }
  label { display:block; font-size:11px; font-weight:700; letter-spacing:1.5px;
          text-transform:uppercase; margin:16px 0 6px }
  input { width:100%; padding:12px 14px; border:2px solid var(--preto);
          border-radius:8px; font:inherit; background:var(--creme) }
  button { width:100%; margin-top:22px; padding:15px; border:2px solid var(--preto);
           border-radius:999px; background:var(--preto); color:#fff;
           font:700 12px/1 system-ui; letter-spacing:1.5px; text-transform:uppercase;
           cursor:pointer }
  code { background:#f2f2f2; padding:2px 6px; border-radius:4px; font-size:13px }
</style>
</head>
<body>
<div class="caixa">

  <h1>Instalação</h1>
  <p class="sub">Ateliê Celeste · passo único</p>

  <h2>Requisitos</h2>
  <ul>
    <?php foreach ($checagens as $nome => $ok): ?>
      <li><span><?= e($nome) ?></span>
          <span class="<?= $ok ? 'ok' : 'nao' ?>"><?= $ok ? 'ok' : 'falta' ?></span></li>
    <?php endforeach; ?>
  </ul>

  <?php if ($tabelas): ?>
    <h2>Tabelas do banco</h2>
    <ul>
      <?php foreach ($tabelas as $t => $ok): ?>
        <li><span><?= e($t) ?></span>
            <span class="<?= $ok ? 'ok' : 'nao' ?>"><?= $ok ? 'ok' : 'falta' ?></span></li>
      <?php endforeach; ?>
    </ul>
  <?php endif; ?>

  <?php foreach ($avisos as $a): ?>
    <div class="alerta aviso"><?= e($a) ?></div>
  <?php endforeach; ?>

  <?php foreach ($erros as $x): ?>
    <div class="alerta erro"><?= e($x) ?></div>
  <?php endforeach; ?>

  <?php foreach ($errosForm as $x): ?>
    <div class="alerta erro"><?= e($x) ?></div>
  <?php endforeach; ?>

  <?php if ($sucesso): ?>
    <div class="alerta bom">
      <strong><?= e($sucesso) ?></strong><br>
      No Gerenciador de Arquivos da Hostinger, exclua
      <code>public_html/instalar.php</code>.
    </div>

  <?php elseif ($jaExiste): ?>
    <div class="alerta aviso">
      Já existe usuário cadastrado. Este instalador não cria outro.<br>
      <strong>Apague o arquivo <code>instalar.php</code> do servidor.</strong>
    </div>

  <?php elseif ($tudoOk): ?>
    <h2>Primeiro acesso ao painel</h2>
    <form method="post" autocomplete="off">
      <?= csrf_campo() ?>

      <!-- value= devolve o que foi digitado: errar a senha não
           pode obrigar a redigitar nome e e-mail.
           A senha, essa sim, nunca volta preenchida. -->
      <label for="nome">Nome</label>
      <input type="text" id="nome" name="nome" required maxlength="120"
             value="<?= e($_POST['nome'] ?? '') ?>">

      <label for="email">E-mail</label>
      <input type="email" id="email" name="email" required maxlength="190"
             value="<?= e($_POST['email'] ?? '') ?>">

      <label for="senha">Senha (mín. 10, com maiúscula, minúscula e número)</label>
      <input type="password" id="senha" name="senha" required minlength="10">

      <button type="submit">Criar usuário</button>
    </form>
  <?php endif; ?>

</div>
</body>
</html>

<?php
/* ============================================================
   CONFIGURAÇÃO — Ateliê Celeste

   COPIE este arquivo para  config.php  e preencha os valores.

   O config.php NUNCA vai para o Git nem é compartilhado.
   Este .exemplo existe para você saber quais chaves precisa,
   sem expor as senhas de verdade.
   ============================================================ */

return [

    /* ---------- BANCO DE DADOS ----------
       Pegue estes dados no hPanel da Hostinger:
       Banco de dados -> Gerenciar -> clique no banco criado.      */
    'bd' => [
        'host'  => 'localhost',
        'nome'  => 'uXXXXXXXX_celeste',
        'user'  => 'uXXXXXXXX_celeste',
        'senha' => 'TROQUE_AQUI',
        'porta' => 3306,
    ],

    /* ---------- SITE ---------- */
    'site' => [
        'nome'      => 'Ateliê Celeste',
        'url'       => 'https://atelieceleste.com.br',
        'email'     => 'contato@atelieceleste.com.br',
        'whatsapp'  => '5531975697984',
        'fuso'      => 'America/Sao_Paulo',
    ],

    /* ---------- SEGURANÇA ----------
       chave_app: 32+ caracteres aleatórios. Gere uma assim,
       no terminal ou no editor online de PHP:

           echo bin2hex(random_bytes(32));

       Nunca reaproveite a chave de outro projeto.                */
    'seguranca' => [
        'chave_app'            => 'TROQUE_POR_64_CARACTERES_ALEATORIOS',
        'max_tentativas_login' => 5,     // falhas permitidas...
        'janela_tentativas'    => 900,   // ...dentro de 15 minutos (em segundos)
        'sessao_expira'        => 7200,  // 2 h de inatividade derruba o admin
    ],

    /* ---------- MERCADO PAGO (Fase 6) ----------
       Credenciais em: mercadopago.com.br/developers -> Suas integrações
       Comece com as de TESTE. Só troque pelas de produção no fim.  */
    'mercadopago' => [
        'access_token'   => 'TEST-xxxxxxxxxxxxxxxxxxxx',
        'public_key'     => 'TEST-xxxxxxxxxxxxxxxxxxxx',
        'webhook_secret' => '',   // assinatura do webhook, gerada no painel do MP
    ],

    /* ---------- AMBIENTE ----------
       'dev'  -> mostra erros na tela (use só na sua máquina)
       'prod' -> esconde erros do visitante e grava em arquivo

       Mensagem de erro do PHP na tela de produção entrega caminho
       de arquivo, versão e estrutura do banco para quem está
       sondando o site. É reconhecimento de graça para o atacante. */
    'ambiente' => 'prod',
];

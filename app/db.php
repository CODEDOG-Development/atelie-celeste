<?php
declare(strict_types=1);

/* ============================================================
   CONEXÃO COM O BANCO — Ateliê Celeste

   declare(strict_types=1) no topo de TODO arquivo PHP:
   sem isso, o PHP converte tipos sozinho e a função que espera
   um int aceita a string "7 ou 1=1". Tipagem estrita é a
   primeira camada de defesa, antes mesmo da validação.
   ============================================================ */


/**
 * Devolve a configuração do site, lida uma única vez.
 *
 * static dentro da função guarda o valor entre as chamadas:
 * o arquivo é lido do disco só na primeira vez.
 */
function config(?string $chave = null): mixed
{
    static $config = null;

    if ($config === null) {
        $caminho = __DIR__ . '/config.php';

        if (!is_file($caminho)) {
            http_response_code(500);
            exit('Configuração ausente. Copie config.exemplo.php para config.php.');
        }

        $config = require $caminho;
    }

    if ($chave === null) {
        return $config;
    }

    // Permite buscar aninhado: config('bd.host')
    $valor = $config;
    foreach (explode('.', $chave) as $parte) {
        if (!is_array($valor) || !array_key_exists($parte, $valor)) {
            return null;
        }
        $valor = $valor[$parte];
    }

    return $valor;
}


/**
 * Devolve a conexão PDO, criada uma única vez por requisição.
 */
function db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $bd = config('bd');

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $bd['host'],
        $bd['porta'],
        $bd['nome']
    );

    try {
        $pdo = new PDO($dsn, $bd['user'], $bd['senha'], [

            // Erro vira exceção em vez de retornar false silenciosamente.
            // Sem isso, uma consulta que falha segue o fluxo como se
            // tivesse dado certo — e o bug aparece três telas depois.
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,

            // Resultados como array associativo: $linha['nome'].
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,

            // ESTA É A LINHA MAIS IMPORTANTE DO ARQUIVO.
            //
            // Com emulação LIGADA (o padrão), o PHP monta a string SQL
            // sozinho e só depois manda para o banco — então a proteção
            // contra SQL injection depende do escape do PHP.
            //
            // Com emulação DESLIGADA, a consulta e os dados viajam
            // SEPARADOS até o MySQL. O banco nunca interpreta o valor
            // como comando. É a diferença entre "quase seguro" e seguro.
            PDO::ATTR_EMULATE_PREPARES => false,

            // Não guarda o resultado inteiro na memória do PHP.
            PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => true,
        ]);

    } catch (PDOException $e) {
        // A mensagem original contém usuário, host e nome do banco.
        // Ela vai para o log; o visitante recebe uma frase genérica.
        registrar_erro('Falha na conexão com o banco', $e);

        http_response_code(503);
        exit('Serviço temporariamente indisponível. Tente novamente em instantes.');
    }

    return $pdo;
}


/**
 * Atalho para SELECT com parâmetros.
 *
 *   consultar('SELECT * FROM produtos WHERE categoria_id = ?', [$id])
 *
 * Os valores vão SEMPRE pelo segundo argumento, nunca concatenados
 * na string. Essa é a regra que elimina SQL injection.
 */
function consultar(string $sql, array $parametros = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    $stmt->execute($parametros);
    return $stmt;
}


/** Primeira linha do resultado, ou null. */
function buscar_um(string $sql, array $parametros = []): ?array
{
    $linha = consultar($sql, $parametros)->fetch();
    return $linha === false ? null : $linha;
}


/** Todas as linhas do resultado. */
function buscar_todos(string $sql, array $parametros = []): array
{
    return consultar($sql, $parametros)->fetchAll();
}


/** Executa INSERT/UPDATE/DELETE e devolve quantas linhas mudaram. */
function executar(string $sql, array $parametros = []): int
{
    return consultar($sql, $parametros)->rowCount();
}


/** Id gerado pelo último INSERT. */
function ultimo_id(): int
{
    return (int) db()->lastInsertId();
}


/**
 * Roda várias operações como uma coisa só.
 *
 * Um pedido grava em 'pedidos' E em 'pedido_itens'. Se a segunda
 * falhar, a primeira precisa ser desfeita — senão fica um pedido
 * sem itens no banco. É para isso que serve a transação.
 */
function em_transacao(callable $operacao): mixed
{
    $pdo = db();
    $pdo->beginTransaction();

    try {
        $resultado = $operacao($pdo);
        $pdo->commit();
        return $resultado;

    } catch (Throwable $e) {
        $pdo->rollBack();   // desfaz tudo
        throw $e;
    }
}


/**
 * Grava o erro num arquivo e nunca na tela.
 */
function registrar_erro(string $contexto, ?Throwable $e = null): void
{
    $linha = sprintf(
        "[%s] %s%s%s",
        date('Y-m-d H:i:s'),
        $contexto,
        $e ? ' :: ' . $e->getMessage() : '',
        PHP_EOL
    );

    // O log fica em /app, que o .htaccess bloqueia para o navegador.
    @file_put_contents(__DIR__ . '/erros.log', $linha, FILE_APPEND | LOCK_EX);

    if (config('ambiente') === 'dev' && $e !== null) {
        echo '<pre style="background:#fee;padding:12px;border:2px solid #c00">';
        echo htmlspecialchars($contexto . "\n" . $e->getMessage() . "\n" . $e->getTraceAsString());
        echo '</pre>';
    }
}

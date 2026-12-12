# Configurar o painel na Cloudflare

Passo a passo para colocar o painel no ar, na mesma conta Cloudflare do site. Tudo é feito pelo painel da Cloudflare; nenhum comando precisa ser rodado no computador.

> Situação em 02/12/2026: o painel já está publicado em `https://santana-fit-controle.santanafit.workers.dev` (deploy direto, abaixo), o banco D1 `santana-fit-controle` existe com as migrations aplicadas, e o Access já tem a equipe `santanafit.cloudflareaccess.com`, o login por código no e-mail e a aplicação "Santana Fit · Painel". Falta: liberar os e-mails (passos 2 e 3) e, quando quiser, ligar o deploy pelo Git (passo 1).

Há duas formas de publicar:

| | Pelo Git (Workers Builds) | Direto (`npm run deploy:direto`) |
|---|---|---|
| Quem dispara | cada merge na `main`, sozinho | alguém com um token da Cloudflare |
| Arquivos do app | enviados como *assets* | embutidos no código do Worker |
| Configuração | `wrangler.jsonc` | `wrangler.direto.jsonc` |

As duas publicam o mesmo painel, com o mesmo banco. O deploy direto existe porque o ambiente onde o painel foi criado não conseguia enviar os *assets* (o proxy da sessão troca a chave temporária desse envio).

## 1. Ligar o deploy pelo GitHub (Workers Builds)

1. Cloudflare → **Workers e Pages** → **Criar** → **Importar um repositório** → escolha `gabrigout/santana-fit-controle`.
2. Preencha:
   - **Nome do projeto**: `santana-fit-controle` (precisa ser igual ao `name` do `wrangler.jsonc`)
   - **Comando de build**: `npm run build`
   - **Comando de deploy**: `npm run deploy`
   - **Branch de produção**: `main`
3. Em **Builds de branches que não são de produção**, deixe o comando de deploy **desligado** por enquanto. Uma versão de teste usaria o mesmo banco da produção.
4. Salve e rode o primeiro build.

O `npm run deploy` faz duas coisas:

```text
wrangler deploy                              # publica o Worker; no primeiro deploy cria o banco D1 "santana-fit-controle"
wrangler d1 migrations apply DB --remote     # cria e atualiza as tabelas
```

Se o segundo passo falhar com erro de permissão, edite o token de API que o Workers Builds criou (Configurações do Worker → Builds → token) e acrescente a permissão **D1 · Editar**.

O wrangler está fixado no `package.json` (`wrangler@4.170.0`). Sem isso o Workers Builds usaria o wrangler 3, que foi o que quebrou o build do site.

### Deploy direto

Com um token de API da Cloudflare (permissões *Workers Scripts · Editar* e *D1 · Editar*):

```bash
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npm run deploy:direto
```

Ele gera o app, embute os arquivos em `src/worker/embutido/arquivos.ts` (fora do Git), aplica as migrations e publica.

## 2. Proteger o painel com o Cloudflare Access

> **Já feito pela API**: equipe `santanafit.cloudflareaccess.com`, login por *Código de uso único* e a aplicação "Santana Fit · Painel" cobrindo o `workers.dev` e as URLs de teste. Falta só a **política** com os e-mails (item 3 abaixo). Sem política, o Access barra todo mundo.

Se precisar refazer pelo site da Cloudflare:

1. Cloudflare → **Workers e Pages** → `santana-fit-controle` → **Configurações** → **Domínios e rotas**.
2. Na linha do `workers.dev`, ligue o **Cloudflare Access**. Isso protege também as URLs de versões de teste (preview).
3. Abra **Zero Trust** → **Access** → **Aplicações** → a aplicação criada para o painel:
   - **Política**: ação *Permitir*; regra *Incluir → E-mails* com o e-mail da dona e o do administrador.
   - **Método de login**: *Código de uso único* (One-time PIN), que manda um código para o e-mail.
   - Copie o **Application Audience (AUD) Tag**.
4. Em **Zero Trust → Configurações**, copie o **domínio da equipe** (algo como `nome.cloudflareaccess.com`).
5. Coloque os dois em `wrangler.jsonc`, em `vars`, num PR:

   ```jsonc
   "vars": {
     "ACCESS_EQUIPE": "nome.cloudflareaccess.com",
     "ACCESS_AUD": "o AUD copiado"
   }
   ```

   Nenhum dos dois é segredo. Eles só dizem ao painel qual login aceitar.

## 3. Liberar quem entra

O Access deixa a pessoa passar; o painel ainda confere se o e-mail está na tabela `usuarios`. Os e-mails reais **não** vão para o repositório, que é público. Eles são cadastrados direto no banco:

Cloudflare → **Armazenamento e bancos de dados** → **D1** → `santana-fit-controle` → **Console**:

```sql
INSERT INTO usuarios (email, nome, perfil) VALUES ('email-da-dona@...', 'Nome da dona', 'dona');
INSERT INTO usuarios (email, nome, perfil) VALUES ('email-do-admin@...', 'Nome do admin', 'admin');
```

Para tirar o acesso de alguém sem apagar o histórico:

```sql
UPDATE usuarios SET ativo = 0 WHERE email = 'email@...';
```

O e-mail precisa estar **nos dois lugares**: na política do Access e na tabela `usuarios`.

## 4. Conferir

- Abrir o endereço do painel numa janela anônima: deve pedir o e-mail e mandar um código.
- Com um e-mail que não está liberado: o Access não deixa entrar.
- Com um e-mail liberado no Access mas fora da tabela `usuarios`: o painel mostra "Este e-mail não tem acesso".
- Com o e-mail liberado: abre o Início.

## 5. Ligar o site ao painel (F5)

O passo a passo e o teste de aceite estão em [integracao.md](integracao.md#ligar-no-ar-f5). Resumo: o mesmo segredo `INTEGRACAO_TOKEN` nos dois Workers (Workers e Pages → o Worker → Configurações → Variáveis e segredos → Adicionar → tipo *Segredo*) e o Service Binding `PAINEL` no `wrangler.jsonc` do site.

## 6. Backup e restauração

O D1 guarda um histórico automático (Time Travel) que permite voltar o banco a um momento do passado. Além disso, vale guardar uma cópia fora da Cloudflare de tempos em tempos.

**Exportar uma cópia** (computador com Node.js e login na Cloudflare via `npx wrangler login`):

```bash
npx wrangler d1 export santana-fit-controle --remote --output=backups/santana-fit-AAAA-MM-DD.sql
```

A pasta `backups/` está no `.gitignore`: **nunca** envie um backup para o GitHub. Ele tem dados de clientes.

**Voltar o banco a um momento do passado** (Time Travel):

```bash
npx wrangler d1 time-travel info santana-fit-controle --timestamp=2026-12-02T10:00:00-03:00
npx wrangler d1 time-travel restore santana-fit-controle --timestamp=2026-12-02T10:00:00-03:00
```

O `restore` substitui o banco inteiro pelo estado daquele momento. Antes, exporte uma cópia do estado atual.

**Restaurar a partir de um arquivo exportado** num banco novo e vazio:

```bash
npx wrangler d1 create santana-fit-restaurado
npx wrangler d1 execute santana-fit-restaurado --remote --file=backups/santana-fit-AAAA-MM-DD.sql
```

Depois, aponte o `database_name` do `wrangler.jsonc` para o banco restaurado num PR.

## Custos

O painel foi pensado para caber no plano gratuito da Cloudflare: dois usuários, poucas centenas de pedidos por mês. Os limites gratuitos que importam aqui são os do Workers (requisições por dia), do D1 (linhas lidas e escritas por dia e armazenamento), do Access (número de usuários) e do Workers Builds (minutos de build por mês).

> **A conferir**: os números exatos de cada limite devem ser checados nas páginas oficiais antes de qualquer mudança de plano: [Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [Access](https://www.cloudflare.com/plans/zero-trust-services/) e [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/). Nenhuma fase deste projeto liga um recurso pago sem aviso antes.

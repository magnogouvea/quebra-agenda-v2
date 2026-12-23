# Quebra de Agenda · TOA — v2 (React + TypeScript)

Fundação da próxima versão do painel **Quebra de Agenda**. O objetivo é chegar à
paridade 1:1 com a aba **Painel** do sistema atual e, a partir daí, evoluir
(backend, autenticação corporativa, visão nacional).

## Estratégia

- **Tudo em TypeScript, nada de JS**: app, núcleo, scripts e testes são `.ts`/`.tsx`
  (`allowJs` desligado). Bootstrap e SheetJS vêm do npm, não de cópias em `public/`.
- **Núcleo de domínio reaproveitado** (`src/core/`): as regras de negócio vêm do
  sistema atual, já testadas em operação, convertidas para TypeScript. Nada da
  lógica foi reescrito do zero — os **testes de paridade** (a bateria do próprio
  Farol) conferem.
- **CSS reaproveitado** (`src/styles/`): mesma identidade visual.
- **Camada de tela reescrita em React/TypeScript** (`src/ui/`).

## Migração aos poucos (Farol → React/TypeScript)

1. **Núcleo igual ao Farol** (feito, Farol v6.87): cada regra do Farol
   (`quebra-agenda-deploy/js`) tem o seu `src/core/Nome.ts`. `npm run sincronizar` confere
   o núcleo com o Farol, gera `versao-farol.ts` e copia o CSS.
2. **Trava de paridade**: `npm run test:farol` roda a bateria de testes do próprio
   Farol (`js/testes.js`) contra o `src/core` do v2.
3. **Telas**: o Painel é migrado em partes, sempre lendo do mesmo núcleo.
   - [x] Ranking (TOTAL · ABERTAS · CONCL · QUEBRA · QB%, "Ver por", "Só com quebra",
     "Em aberto") + árvore (`Arvore.tsx`) + cartão da atividade (`Cartao.tsx`)
   - [x] Cartões de aviso (reincidentes, alarme, IP FIXO, qualificados), KPIs clicáveis,
     filtros completos, troca de regional e lista de atividades (`Lista.tsx`)
   - [x] Exportar a lista em Excel (`excel.ts`, mesmas colunas do Farol; SheetJS do pacote `xlsx`, carregado no 1º clique)
   - [x] Visão por O.S (aba Migração, `VisaoPorOS.tsx`)
   - [x] Gráficos (status, janelas, QB% por U.N, códigos de baixa, produção ao longo do dia — mesmas séries e dicas do Farol)
   - [x] Evolução diária + "Dia × dia anterior" (histórico guardado neste navegador a cada importação)
   - [x] Aba Regionais (gráfico, cartões, evolução do QB% por regional e tabela comparativa)
   - [x] Barra do topo com menu lateral (hambúrguer), menu **Ações** (anexar arquivo mais novo, limpar),
     cabeçalho e linha de "Última atualização" iguais ao Farol (`Navbar.tsx`)
   - [x] Importação com as mesmas regras do Farol (`lerArquivo` em `pipeline.ts`): leitor rápido com a
     hora em que o TOA gerou o arquivo (SheetJS como reserva), só aceita a **carga da Regional Cabo Leste
     completa**, vários arquivos de uma vez, e o último arquivo fica **guardado neste navegador** (abre
     de novo depois do F5). O TOA bruto segue a regra do Farol: sem API, nada pesado fica no navegador.
   - [x] Backup (menu ☰ → Backup, `Backup.tsx`): mesmo formato do Farol (`quebra-agenda-backup`). Baixa
     tudo o que está guardado neste navegador e restaura um backup — inclusive um baixado no Farol.
     O `ArquivoBruto` agora vem do Farol pela sincronização (o do v2 guardava o arquivo inteiro no
     navegador; o banco antigo `quebra-agenda-v2` é apagado ao abrir).
4. **Regras em TypeScript** (feito: as 28). Cada `src/core/Nome.ts` começa com `// CONVERTIDO`,
   é checado com `strict` e mantém a lógica do Farol; `npm run test:farol` confere.
   Objetos abertos do Farol (linhas do TOA, bases guardadas) usam o tipo `Dicionario`
   (`src/core/tipos.ts`). `Historico`, `utils` e `ToaLeitor` têm tipos detalhados; nas demais
   os tipos ainda podem ser apertados aos poucos, sempre com a paridade como trava.
   - **Trava:** `scripts/convertidos.json` guarda o hash do arquivo do Farol usado na conversão.
     Se a regra mudar no Farol, `npm run sincronizar` **para com erro** e diz qual mudou. Leve a
     mudança ao `.ts` e rode `npm run sincronizar -- --aceitar Nome`.
   - Módulo **novo** no Farol: a sincronização cria o `.ts` dele ainda sem tipos (com
     `@ts-nocheck`) e para com aviso, até ele ser convertido e aceito.
   - A versão do Farol (`APP_VERSION`) fica fora da trava: vai para `src/core/versao-farol.ts`.

**Repositório público:** dados internos não vêm do Farol. Os hashes de senha
(`config.ts`) e a lista de endereços de alarme com as regras de acesso (`enderecos-alarme.ts`)
ficam vazios, e `npm run sincronizar` para com erro se algum deles aparecer. Sem a API do Azure, o v2 funciona só com importação manual.

## Estrutura

```
src/
  core/      regras de negócio (QuebraService, ToaLeitor, LeitorXlsx,
             BaseParceiros, BaseReincidentes, Historico, Nuvem, config, utils)
  ui/        componentes React (Painel)
  styles/    CSS herdado do sistema atual
scripts/
  sincronizar-nucleo.ts  confere o núcleo com o Farol (trava) e copia o CSS
test/
  paridade-farol.ts  a bateria de testes do Farol rodando no núcleo do v2
  parity.ts, *.ts    testes do v2 (Node, com tsx)
```

## Dados

- **Importar TOA**: `LeitorXlsx` (leitor de .xlsx próprio, por streaming, sem
  dependência externa) alimenta `ToaLeitor.novoProcessador` → retrato →
  `QuebraService.expandir`.
- **Nuvem**: `Nuvem.ler/gravar` fala com `/api/dados/{tipo}` (mesma API atual,
  com ETag). Em produção aponta para a mesma origem.

## Rodar

```
npm install
npm run dev       # desenvolvimento
npm run build     # checa os tipos (app, scripts e testes) e gera o build
npm test          # testes do v2
npm run test:farol   # bateria do Farol contra o núcleo (precisa do Farol ao lado)
```

## Observação de segurança

Os hashes de senha do `config.js` do sistema atual **não** foram trazidos para
cá (evita re-expor segredo). A autenticação da v2 será corporativa (Entra ID).

O SheetJS é o `xlsx@0.18.5` do npm, a mesma versão que o Farol usa. O `npm audit` aponta
falhas nela ao **ler** arquivos montados para atacar; a versão corrigida só sai pelo site da
SheetJS (cdn.sheetjs.com), não pelo npm. O v2 só lê com ela como reserva do leitor próprio.

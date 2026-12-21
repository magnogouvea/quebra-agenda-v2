# Quebra de Agenda · TOA — v2 (React + TypeScript)

Fundação da próxima versão do painel **Quebra de Agenda**. O objetivo é chegar à
paridade 1:1 com a aba **Painel** do sistema atual e, a partir daí, evoluir
(backend, autenticação corporativa, visão nacional).

## Estratégia

- **Núcleo de domínio reaproveitado** (`src/core/`): as regras de negócio vêm do
  sistema atual, já testadas em operação, adaptadas para **módulos ES**. Nada da
  lógica foi reescrito do zero — paridade garantida. A tipagem em TypeScript é
  endurecida de forma incremental, com os **testes de paridade** como trava.
- **CSS reaproveitado** (`src/styles/`): mesma identidade visual.
- **Camada de tela reescrita em React/TypeScript** (`src/ui/`).

## Migração aos poucos (Farol → React/TypeScript)

1. **Núcleo igual ao Farol** (feito): `npm run sincronizar` copia as regras do Farol
   (`quebra-agenda-deploy/js`) para `src/core/` como módulos ES. Os arquivos gerados
   começam com `// GERADO` e não se editam à mão.
2. **Trava de paridade**: `npm run test:farol` roda a bateria de testes do próprio
   Farol (`js/testes.js`) contra o `src/core` do v2.
3. **Telas**: o Painel é migrado em partes, sempre lendo do mesmo núcleo.
   - [x] Ranking (TOTAL · ABERTAS · CONCL · QUEBRA · QB%, "Ver por", "Só com quebra",
     "Em aberto") + árvore (`Arvore.tsx`) + cartão da atividade (`Cartao.tsx`)
   - [x] Cartões de aviso (reincidentes, alarme, IP FIXO, qualificados), KPIs clicáveis,
     filtros completos, troca de regional e lista de atividades (`Lista.tsx`)
   - [x] Exportar a lista em Excel (`excel.ts`, mesmas colunas do Farol; SheetJS em `public/vendor/sheetjs`, carregado no 1º clique)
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
4. **Regras em TypeScript**, uma a uma. A regra convertida (`src/core/Nome.ts`, começa com
   `// CONVERTIDO`) sai da cópia automática e vira código do v2, com tipos. A lógica continua a
   do Farol, e `npm run test:farol` confere.
   - **Trava:** `scripts/convertidos.json` guarda o hash do arquivo do Farol usado na conversão.
     Se a regra mudar no Farol, `npm run sincronizar` **para com erro** e diz qual mudou. Leve a
     mudança ao `.ts` e rode `node scripts/sincronizar-nucleo.mjs <pasta do Farol> --aceitar Nome`.
   - [x] `Historico` (resumo diário: evolução, dia × dia anterior, regionais)
   - [x] `utils` (formatação, avisos, agrupamento). A versão do Farol (`APP_VERSION`) fica fora
     da trava: a sincronização a grava em `src/core/versao-farol.js`, que continua gerado.
   - [x] `ToaLeitor` (leitura do arquivo do TOA, mapa de colunas, retrato e compactação)
   - [ ] as demais (QuebraService, …)

**Repositório público:** dados internos não vêm do Farol. O script deixa vazios os
hashes de senha (`config.js`) e a lista de endereços de alarme com as regras de acesso
(`enderecos-alarme.js`). Sem a API do Azure, o v2 funciona só com importação manual.

## Estrutura

```
src/
  core/      regras de negócio (QuebraService, ToaLeitor, LeitorXlsx,
             BaseParceiros, BaseReincidentes, Historico, Nuvem, config, utils)
  ui/        componentes React (Painel)
  styles/    CSS herdado do sistema atual
test/
  parity.mjs testes de paridade (Node) — regras batendo com o sistema atual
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
npm run build     # build de produção
npm test          # testes de paridade do núcleo
```

## Observação de segurança

Os hashes de senha do `config.js` do sistema atual **não** foram trazidos para
cá (evita re-expor segredo). A autenticação da v2 será corporativa (Entra ID).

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

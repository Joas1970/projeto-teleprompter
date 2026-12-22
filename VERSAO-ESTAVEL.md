# Registro da versão estável local

**Aplicativo:** Teleprompter  
**Registro:** 21/12/2026  
**Escopo:** cópia local do projeto; sem deploy, commit ou push.

## Estado auditado

- Importação de `.docx` via Mammoth.js, além de `.txt` e `.md`.
- Extração mantém a ordem dos parágrafos e separação visual entre seções.
- Apresentação, rolagem, controles, segundo monitor e controles da apresentação
  aprovados em teste no Windows 11.
- Nome da aplicação consistente entre o pacote (`teleprompter`), interface,
  título da página, manifest PWA e metadados (`Teleprompter`).
- Roteiros existentes permanecem no `localStorage`; armazenamento não foi
  modificado.

## Arquivos desta consolidação

- `src/components/teleprompter/desk.tsx`: aceita e encaminha importação DOCX.
- `src/lib/teleprompter/import.ts`: extração DOCX por Mammoth, leitura TXT/MD e
  validação de formatos.
- `src/lib/teleprompter/import.test.ts`: testes de parágrafos, seção, texto e
  arquivos inválidos.
- `package.json` e `package-lock.json`: dependência Mammoth e inclusão dos testes
  na suíte.
- `README.md`: recursos atuais e comandos locais para Windows 11.
- `VERSAO-ESTAVEL.md`: registro de auditoria e validação.

## Resultados de validação

- Testes (`npm.cmd test`): passou; 3 testes específicos de importação do
  Teleprompter passaram junto da suíte existente.
- Lint (`npm.cmd run lint`): passou.
- Typecheck (`npm.cmd run typecheck`): passou.
- Build de produção (`npm.cmd run build`): passou; migração ignorada porque
  `DATABASE_URL` não está configurada.
- Teste de extração DOCX: coberto por teste com parágrafos e parágrafo vazio
  entre seções.

## Pendências conhecidas

- `npm.cmd run preview:restart` usa `/proc` e não funciona no Windows. No
  Windows, encerre o preview com `Ctrl+C` e rode `npm.cmd run preview` de novo
  após cada build.
- O build informa avisos do bundler sobre diretivas `use client` em dependências
  TanStack e Radix; a saída de produção foi gerada com sucesso.
- A consulta `npm.cmd audit --omit=dev` não conseguiu acessar o endpoint de
  auditoria do npm neste ambiente; as vulnerabilidades não puderam ser
  reavaliadas. A instalação do Mammoth havia reportado três avisos de auditoria
  no total, sem detalhar os pacotes nesta execução.

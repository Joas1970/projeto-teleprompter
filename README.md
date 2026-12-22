# Teleprompter

Aplicativo local para preparar e apresentar roteiros com rolagem automática. O
nome exibido no aplicativo, no título da página e nos metadados de instalação é
**Teleprompter**.

## Recursos

- Criação, busca, favoritos e edição de vários roteiros.
- Importação de documentos Word (`.docx`) com extração de texto por Mammoth.js;
  parágrafos são mantidos e parágrafos vazios preservam a separação entre
  seções.
- Importação de arquivos de texto (`.txt` e `.md`).
- Exportação do roteiro ativo como texto e exportação/restauração da biblioteca
  em JSON.
- Apresentação com rolagem, controles de velocidade, navegação, atalhos,
  espelhamento e janela sincronizada para segundo monitor.
- Roteiros, preferências e atalhos salvos no armazenamento local do navegador.

## Executar no Windows 11

Requer Node.js 22 ou superior. No PowerShell, entre na pasta do projeto e
execute:

```powershell
npm.cmd ci
npm.cmd run dev
```

Abra `http://localhost:8080` no navegador. O comando `dev` inicia a versão local
para desenvolvimento; não publica nem altera uma versão hospedada.

Para conferir o build de produção localmente, gere o build e inicie o preview:

```powershell
npm.cmd run build
npm.cmd run preview
```

O preview fica em `http://127.0.0.1:8081`. Se gerar outro build enquanto o
preview estiver aberto, encerre o processo com `Ctrl+C` e execute
`npm.cmd run preview` novamente. Isso garante que o HTML e os arquivos JavaScript
com hash venham do mesmo build.

## Verificações

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

`npm.cmd run build` cria a saída local de produção. A etapa de migração é
ignorada quando `DATABASE_URL` não está configurada.

## Segundo monitor

Na mesa de controle, selecione **Abrir segundo monitor** e mova a janela para a
tela desejada. Inicie a apresentação pela mesa ou pelos controles da janela de
apresentação. Mantenha a mesa aberta para sincronizar texto, ajustes e comandos.

## Armazenamento dos roteiros

Os roteiros e as preferências ficam no `localStorage` do navegador e perfil em
uso. Eles não são alterados por build, lint ou testes. Use a exportação JSON
para guardar uma cópia ou transferir a biblioteca; limpar os dados do navegador
remove os dados locais.

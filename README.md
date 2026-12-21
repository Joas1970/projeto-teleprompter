# Teleprompter

Aplicação web para preparar e apresentar roteiros com rolagem automática. O texto e as configurações ficam salvos localmente no navegador.

## Recursos

- Criação e organização de vários roteiros, com busca e favoritos.
- Rolagem ajustável, controles de reprodução e atalhos de teclado personalizáveis.
- Ajustes de fonte, espaçamento, largura e posição do texto, preservando a posição durante mudanças de configuração.
- Exibição em uma janela separada para uso em outro monitor, sincronizada com a mesa de controle.
- Exportação e restauração de cópia de segurança da biblioteca em JSON.

## Executar localmente

Requer Node.js 22 ou superior.

```bash
npm ci
npm run dev
```

Os comandos de verificação disponíveis são:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Usar em outro monitor

Na mesa de controle, abra a janela de exibição e arraste-a para o monitor desejado. Use o navegador em modo de tela cheia nessa janela para apresentar. Mantenha a mesa aberta no monitor de controle; os ajustes e comandos são sincronizados entre as janelas. O navegador pode pedir autorização para abrir a janela.

## Dados e privacidade

Roteiros, preferências e atalhos são armazenados no `localStorage` do navegador. Eles permanecem nesse navegador e perfil; use a opção de exportar a biblioteca para guardar uma cópia ou transferi-la para outro dispositivo. Limpar os dados do navegador também remove os dados locais.

## Publicar na Vercel

1. Importe `Joas1970/projeto-teleprompter` na Vercel e deixe a branch `main` como branch de produção.
2. Mantenha o framework preset em `Other`. O `vercel.json` já define a instalação das dependências; use `npm run build` como comando de build e deixe o diretório de saída vazio para a Vercel detectar `.vercel/output`.
3. Faça o deploy. A instalação como PWA requer que o endereço final esteja servido em HTTPS. Não são necessárias credenciais nem sincronização em nuvem para os roteiros locais.

## Instalar no Windows 11

Abra o endereço HTTPS do Teleprompter no navegador e use a opção de instalar o app:

- **Chrome:** selecione o ícone de instalação na barra de endereço, quando disponível, ou abra o menu ⋮ e escolha a opção de instalar a página como app.
- **Microsoft Edge:** abra o menu ⋯, escolha **Apps** e **Instalar este site como um aplicativo**.

Confirme o nome **Teleprompter**. O app abre em uma janela própria. Repita o processo no desktop e no notebook; os roteiros continuam locais em cada navegador e podem ser transferidos pela exportação/importação JSON.

## Tecnologias

React, TypeScript, TanStack Start, Vite e Tailwind CSS.

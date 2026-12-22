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

## Importação do Google Drive

A opção **Importar do Google Drive** usa Google Identity Services, Google Picker
e o escopo `drive.file`. O token de acesso vive apenas em memória durante a
importação. DOCX do Drive e documentos nativos do Google Docs são convertidos em
DOCX e passam pelo importador Mammoth; o roteiro resultante fica apenas no
armazenamento local do Teleprompter.

Para habilitar a integração local:

1. Em um projeto Google Cloud, ative Google Drive API e Google Picker API e
   configure a tela de consentimento OAuth para o escopo `drive.file`.
2. Crie uma credencial OAuth do tipo **Web application**. Cadastre as origens
   locais `http://localhost:8080` e `http://127.0.0.1:8081` como origens
   JavaScript autorizadas.
3. Crie uma API key com restrição de site para as origens locais e
   `https://docs.google.com/*`. Restrinja a chave às APIs Google Picker e Drive.
4. No PowerShell que iniciará o app, defina os valores públicos e rode o
   comando local:

   ```powershell
   $env:VITE_GOOGLE_CLIENT_ID = "seu-client-id.apps.googleusercontent.com"
   $env:VITE_GOOGLE_API_KEY = "sua-api-key"
   $env:VITE_GOOGLE_APP_ID = "numero-do-projeto-google-cloud"
   npm.cmd run dev
   ```

   `VITE_GOOGLE_APP_ID` é o número do projeto Cloud. Não crie nem adicione um
   client secret: credenciais web do Google não usam client secret no navegador.
   Os valores são identificadores públicos; mantenha a restrição de origens e
   APIs da API key.

### Configurar Google Drive na Vercel

No projeto Vercel, abra **Settings → Environment Variables** e cadastre:

| Variável | Valor |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Client ID da credencial OAuth Web do Google Cloud |
| `VITE_GOOGLE_API_KEY` | API key restrita às APIs Google Picker e Drive |
| `VITE_GOOGLE_APP_ID` | Número do projeto Google Cloud |

Marque os ambientes **Production** e **Preview**. O Vite incorpora esses
valores públicos no build do cliente; após criá-los ou alterá-los, faça um novo
deploy para gerar o bundle com a configuração atual. Não cadastre client secret
nessas variáveis nem no código.

No Google Cloud, em **APIs e serviços → Credenciais**, configure o OAuth Client
ID do tipo Web application. Em **Origens JavaScript autorizadas**, inclua as
origens locais listadas acima e as origens HTTPS exatas que usará na Vercel:

- O domínio de produção atribuído ao projeto, por exemplo
  `https://seu-projeto.vercel.app`.
- O endereço estável de Preview que será usado para testes. URLs de Preview
  com host diferente precisam ser autorizadas também.

Cadastre apenas esquema e host, sem caminho. Na restrição de site da API key,
adicione os mesmos hosts no formato de referenciador permitido, como
`https://seu-projeto.vercel.app/*`, e limite a chave às APIs necessárias.

## Publicar na Vercel

1. Importe ou conecte o repositório GitHub `Joas1970/projeto-teleprompter` na
   Vercel e selecione `main` como branch de produção.
2. Cadastre as três variáveis Google para **Production** e **Preview** conforme
   a seção acima, antes do build que deve usá-las.
3. Use o preset **Other** e o comando de build `npm run build`. Deixe o
   diretório de saída sem configuração personalizada para a Vercel usar a saída
   `.vercel/output` gerada pelo Nitro. O comando de instalação já está em
   `vercel.json`.
4. Publique pela integração GitHub. A Vercel fornece HTTPS para o endereço
   implantado; não é necessário adicionar credenciais de OAuth secret ao app.

## Instalar no Chrome e Edge

O PWA pode ser instalado em `http://localhost:8080` para desenvolvimento e no
endereço HTTPS publicado. No desktop ou notebook:

- **Chrome:** abra o Teleprompter, selecione o ícone de instalação na barra de
  endereço, quando disponível; ou use **⋮ → Transmitir, salvar e compartilhar
  → Instalar página como app**.
- **Microsoft Edge:** use o aviso ou ícone de instalação da PWA na barra de
  endereço; ou abra **⋯ → Mais ferramentas → Aplicativos → Instalar este site
  como um aplicativo**.

Confirme o nome **Teleprompter**. A instalação abre o app em uma janela própria.
Repita os passos no desktop e no notebook. Os roteiros permanecem armazenados
localmente em cada navegador, perfil e computador; eles não são sincronizados
entre dispositivos. Use a exportação e restauração JSON para transferir uma
biblioteca.

## Armazenamento dos roteiros

Os roteiros e as preferências ficam no `localStorage` do navegador e perfil em
uso. Eles não são alterados por build, lint ou testes. Use a exportação JSON
para guardar uma cópia ou transferir a biblioteca; limpar os dados do navegador
remove os dados locais.

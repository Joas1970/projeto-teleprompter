const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const GOOGLE_DOC_MIME = "application/vnd.google-apps.document";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const GIS_URL = "https://accounts.google.com/gsi/client";
const GAPI_URL = "https://apis.google.com/js/api.js";

export type DriveSelection = {
  id: string;
  name: string;
  mimeType: string;
};

export type DrivePickerAdapter = {
  authorize: () => Promise<string>;
  pickFile: (accessToken: string) => Promise<DriveSelection | null>;
};

type DriveMetadata = {
  capabilities?: { canDownload?: boolean };
};

type TokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

type TokenClient = {
  callback: (response: TokenResponse) => void;
  requestAccessToken: (options?: { prompt?: string }) => void;
};

type PickerDocument = { id: string; name: string; mimeType: string };
type PickerCallbackData = { action: string; docs?: PickerDocument[] };

type DocsView = {
  setMimeTypes: (mimeTypes: string) => DocsView;
  setIncludeFolders: (include: boolean) => DocsView;
};

type Picker = { setVisible: (visible: boolean) => void };

type PickerBuilder = {
  addView: (view: DocsView) => PickerBuilder;
  setAppId: (appId: string) => PickerBuilder;
  setDeveloperKey: (key: string) => PickerBuilder;
  setOAuthToken: (token: string) => PickerBuilder;
  setCallback: (callback: (data: PickerCallbackData) => void) => PickerBuilder;
  build: () => Picker;
};

type PickerNamespace = {
  Action: { PICKED: string; CANCEL: string };
  ViewId: { DOCS: string };
  DocsView: new (viewId: string) => DocsView;
  PickerBuilder: new () => PickerBuilder;
};

declare global {
  interface ImportMetaEnv {
    readonly VITE_GOOGLE_CLIENT_ID?: string;
    readonly VITE_GOOGLE_API_KEY?: string;
    readonly VITE_GOOGLE_APP_ID?: string;
  }

  interface Window {
    gapi?: { load: (library: string, callback: () => void) => void };
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (options: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
          }) => TokenClient;
        };
      };
      picker?: PickerNamespace;
    };
  }
}

const scriptLoads = new Map<string, Promise<void>>();
let pickerReady = false;
let hasGrantedDriveScope = false;
let pickerPreparation: Promise<void> | null = null;

function googleConfig() {
  const config = {
    clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim(),
    apiKey: import.meta.env.VITE_GOOGLE_API_KEY?.trim(),
    appId: import.meta.env.VITE_GOOGLE_APP_ID?.trim(),
  };
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(
      `Google Drive não está configurado. Defina VITE_GOOGLE_CLIENT_ID, VITE_GOOGLE_API_KEY e VITE_GOOGLE_APP_ID na configuração local do Vite.`,
    );
  }
  return config as { clientId: string; apiKey: string; appId: string };
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() &&
      import.meta.env.VITE_GOOGLE_API_KEY?.trim() &&
      import.meta.env.VITE_GOOGLE_APP_ID?.trim(),
  );
}

function loadScript(url: string, isReady: () => boolean): Promise<void> {
  if (isReady()) return Promise.resolve();
  const existing = scriptLoads.get(url);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const current = Array.from(document.scripts).find((script) => script.src === url);
    const script = current ?? document.createElement("script");
    const onLoad = () => (isReady() ? resolve() : reject(new Error("A biblioteca Google não inicializou corretamente.")));
    const onError = () => {
      script.remove();
      reject(new Error("Não foi possível carregar as bibliotecas Google. Verifique sua conexão e tente novamente."));
    };
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!current) {
      script.src = url;
      script.async = true;
      document.head.append(script);
    }
  });
  scriptLoads.set(url, promise);
  void promise.catch(() => scriptLoads.delete(url));
  return promise;
}

export function prepareGoogleDrivePicker(): Promise<void> {
  googleConfig();
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("O Google Drive só pode ser conectado no navegador."));
  }
  if (pickerReady && window.google?.picker) return Promise.resolve();
  if (pickerPreparation) return pickerPreparation;

  const preparation = (async () => {
    await Promise.all([
      loadScript(GIS_URL, () => Boolean(window.google?.accounts?.oauth2?.initTokenClient)),
      loadScript(GAPI_URL, () => Boolean(window.gapi?.load)),
    ]);
    await new Promise<void>((resolve, reject) => {
      try {
        window.gapi!.load("picker", resolve);
      } catch {
        reject(new Error("Não foi possível inicializar o seletor do Google Drive."));
      }
    });
    if (!window.google?.picker) throw new Error("O seletor do Google Drive não ficou disponível.");
    pickerReady = true;
  })();
  pickerPreparation = preparation;
  void preparation.catch(() => {
    if (pickerPreparation === preparation) pickerPreparation = null;
  });
  return preparation;
}

function requestDriveAccessToken(): Promise<string> {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return Promise.reject(new Error("A autorização Google ainda não está pronta. Tente novamente."));

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: googleConfig().clientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || "A autorização do Google Drive não foi concluída."));
          return;
        }
        hasGrantedDriveScope = true;
        resolve(response.access_token);
      },
    });
    client.requestAccessToken({ prompt: hasGrantedDriveScope ? "" : "consent" });
  });
}

function showDrivePicker(accessToken: string): Promise<DriveSelection | null> {
  const pickerApi = window.google?.picker;
  if (!pickerApi) return Promise.reject(new Error("O seletor do Google Drive não está disponível."));
  const { apiKey, appId } = googleConfig();

  return new Promise((resolve, reject) => {
    const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS)
      .setIncludeFolders(false)
      .setMimeTypes(`${GOOGLE_DOC_MIME},${DOCX_MIME}`);
    const picker = new pickerApi.PickerBuilder()
      .addView(view)
      .setAppId(appId)
      .setDeveloperKey(apiKey)
      .setOAuthToken(accessToken)
      .setCallback((data) => {
        if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
          return;
        }
        if (data.action !== pickerApi.Action.PICKED) {
          reject(new Error("O Google Drive não conseguiu concluir a seleção do arquivo."));
          return;
        }
        const selected = data.docs?.[0];
        if (!selected) {
          reject(new Error("Nenhum documento foi retornado pelo Google Drive."));
          return;
        }
        resolve({ id: selected.id, name: selected.name, mimeType: selected.mimeType });
      })
      .build();
    picker.setVisible(true);
  });
}

async function driveRequest(
  url: string,
  accessToken: string,
  fetcher: typeof fetch,
): Promise<Response> {
  try {
    const response = await fetcher(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (response.ok) return response;
    if (response.status === 401) throw new Error("A autorização do Google expirou. Conecte-se novamente.");
    if (response.status === 403) throw new Error("O Google Drive não permitiu baixar este documento.");
    if (response.status === 404) throw new Error("O documento não está mais disponível no Google Drive.");
    throw new Error(`O Google Drive não conseguiu baixar o documento (HTTP ${response.status}).`);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("O Google Drive")) throw error;
    if (error instanceof Error && error.message.startsWith("A autorização")) throw error;
    throw new Error("Falha de rede ao acessar o Google Drive. Verifique a conexão e tente novamente.");
  }
}

export async function downloadDriveDocument(
  selection: DriveSelection,
  accessToken: string,
  fetcher: typeof fetch = fetch,
): Promise<File> {
  if (!selection.id || !selection.name) throw new Error("O Google Drive retornou um documento sem identificação.");
  if (!accessToken) throw new Error("A autorização do Google Drive não está disponível.");
  const isGoogleDoc = selection.mimeType === GOOGLE_DOC_MIME;
  const isDocx = selection.mimeType === DOCX_MIME;
  if (!isGoogleDoc && !isDocx) {
    throw new Error("Formato não suportado. Selecione um documento Google Docs ou arquivo DOCX.");
  }

  const fileId = encodeURIComponent(selection.id);
  const metadataUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?fields=capabilities(canDownload)`;
  const metadataResponse = await driveRequest(metadataUrl, accessToken, fetcher);
  const metadata = (await metadataResponse.json()) as DriveMetadata;
  if (metadata.capabilities?.canDownload === false) {
    throw new Error("O proprietário não permite baixar este documento.");
  }

  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=${encodeURIComponent(DOCX_MIME)}`
    : `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  const response = await driveRequest(url, accessToken, fetcher);
  const contents = await response.blob();
  if (contents.size === 0) throw new Error("O documento do Google Drive está vazio.");

  const importName = selection.name.toLocaleLowerCase().endsWith(".docx")
    ? selection.name
    : `${selection.name}.docx`;
  return new File([contents], importName, { type: DOCX_MIME });
}

export async function pickAndDownloadDriveDocument(
  adapter: DrivePickerAdapter,
  fetcher: typeof fetch = fetch,
): Promise<File | null> {
  const accessToken = await adapter.authorize();
  if (!accessToken) throw new Error("A autorização do Google Drive não retornou um token.");
  const selection = await adapter.pickFile(accessToken);
  if (!selection) return null;
  return downloadDriveDocument(selection, accessToken, fetcher);
}

export async function importFromGoogleDrive(): Promise<File | null> {
  if (!pickerReady || !window.google?.picker) {
    throw new Error("O Google Drive ainda está carregando. Aguarde e tente novamente.");
  }
  return pickAndDownloadDriveDocument({
    authorize: requestDriveAccessToken,
    pickFile: showDrivePicker,
  });
}

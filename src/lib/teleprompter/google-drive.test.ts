import assert from "node:assert/strict";
import test from "node:test";
import {
  DriveApiError,
  downloadDriveDocument,
  parsePickerCallback,
  pickAndDownloadDriveDocument,
  withDriveLoading,
} from "./google-drive.ts";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const GOOGLE_DOC_MIME = "application/vnd.google-apps.document";
const selection = (mimeType: string, name = "Roteiro") => ({ id: "drive-id/1", name, mimeType });
const pickerActions = {
  Action: { PICKED: "picked", CANCEL: "cancel", LOADED: "loaded" },
  Response: { DOCUMENTS: "docs" },
};

test("ignores the Picker LOADED event and waits for a later selection", () => {
  assert.equal(pickerActions.Action.PICKED, "picked");
  assert.deepEqual(parsePickerCallback({ action: "loaded" }, pickerActions), { kind: "loaded" });
});

test("recognizes the Picker selected action and document", () => {
  assert.equal(pickerActions.Action.PICKED, "picked");
  assert.deepEqual(
    parsePickerCallback({ action: "picked", docs: [selection(DOCX_MIME)] }, pickerActions),
    { kind: "selected", document: selection(DOCX_MIME) },
  );
});

test("uses returned documents when Picker action casing differs", () => {
  assert.deepEqual(
    parsePickerCallback({ action: "PICKED", docs: [selection(DOCX_MIME)] }, pickerActions),
    { kind: "selected", document: selection(DOCX_MIME) },
  );
});

test("accepts selected documents from the Picker response constant", () => {
  assert.deepEqual(
    parsePickerCallback({ action: "selection_complete", docs: undefined, docList: [selection(DOCX_MIME)] }, {
      ...pickerActions,
      Response: { DOCUMENTS: "docList" },
    }),
    { kind: "selected", document: selection(DOCX_MIME) },
  );
});

test("recognizes Picker cancellation and rejects a response with no selection", () => {
  assert.deepEqual(parsePickerCallback({ action: "cancel" }, pickerActions), { kind: "cancelled" });
  assert.throws(() => parsePickerCallback({ action: "unknown" }, pickerActions), /sem seleção/);
});

function mockFetch(responses: Response[], seen: string[] = []): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    seen.push(String(input));
    const response = responses.shift();
    if (!response) throw new Error("Unexpected request");
    return response;
  }) as typeof fetch;
}

test("downloads a DOCX selection as a File for the existing Mammoth importer", async () => {
  const requests: string[] = [];
  const fetcher = mockFetch(
    [
      Response.json({ capabilities: { canDownload: true } }),
      new Response(new Uint8Array([1, 2, 3])),
    ],
    requests,
  );

  const file = await downloadDriveDocument(selection(DOCX_MIME, "Roteiro final.docx"), "access-token", fetcher);
  assert.equal(file.name, "Roteiro final.docx");
  assert.equal(file.type, DOCX_MIME);
  assert.match(requests[0], /fields=capabilities\(canDownload\)&supportsAllDrives=true$/);
  assert.match(requests[1], /\?alt=media&supportsAllDrives=true$/);
});

async function importSelectionsConsecutively(selections: ReturnType<typeof selection>[]) {
  const selectionCount = selections.length;
  const remainingSelections = [...selections];
  let authorizationCount = 0;
  const pickerTokens: string[] = [];
  const apiAuthorizationHeaders: string[] = [];
  const requests: string[] = [];

  const adapter = {
    authorize: async () => {
      authorizationCount++;
      return `test-token-${authorizationCount}`;
    },
    pickFile: async (accessToken: string) => {
      pickerTokens.push(accessToken);
      return remainingSelections.shift() ?? null;
    },
  };
  let responseBytes = 0;
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(String(input));
    apiAuthorizationHeaders.push(new Headers(init?.headers).get("Authorization") ?? "");
    if (String(input).includes("fields=capabilities")) {
      return Response.json({ capabilities: { canDownload: true } });
    }
    responseBytes++;
    return new Response(new Uint8Array([responseBytes]));
  };

  const files: (File | null)[] = [];
  for (let index = 0; index < selectionCount; index++) {
    files.push(await pickAndDownloadDriveDocument(adapter, fetcher as typeof fetch));
  }

  return { files, authorizationCount, pickerTokens, apiAuthorizationHeaders, requests };
}

function assertFreshTokensAndSuccessfulResponses(result: Awaited<ReturnType<typeof importSelectionsConsecutively>>) {
  assert.equal(result.authorizationCount, 2);
  assert.deepEqual(result.pickerTokens, ["test-token-1", "test-token-2"]);
  assert.deepEqual(result.apiAuthorizationHeaders, [
    "Bearer test-token-1",
    "Bearer test-token-1",
    "Bearer test-token-2",
    "Bearer test-token-2",
  ]);
  assert.equal(result.files.every((file) => file?.size === 1), true);
}

test("imports two different DOCX files consecutively with fresh OAuth tokens", async () => {
  const result = await importSelectionsConsecutively([
    selection(DOCX_MIME, "Primeiro.docx"),
    selection(DOCX_MIME, "Segundo.docx"),
  ]);
  assert.deepEqual(result.files.map((file) => file?.name), ["Primeiro.docx", "Segundo.docx"]);
  assertFreshTokensAndSuccessfulResponses(result);
  assert.equal(result.requests.filter((url) => url.includes("alt=media&supportsAllDrives=true")).length, 2);
});

test("imports two native Google Docs consecutively and exports each as DOCX", async () => {
  const result = await importSelectionsConsecutively([
    selection(GOOGLE_DOC_MIME, "Primeiro documento"),
    selection(GOOGLE_DOC_MIME, "Segundo documento"),
  ]);
  assert.deepEqual(result.files.map((file) => file?.name), ["Primeiro documento.docx", "Segundo documento.docx"]);
  assertFreshTokensAndSuccessfulResponses(result);
  const exports = result.requests.filter((url) => url.includes("/export?mimeType="));
  assert.equal(exports.length, 2);
  assert.equal(exports.every((url) => url.includes(encodeURIComponent(DOCX_MIME))), true);
  assert.equal(exports.some((url) => url.includes("supportsAllDrives")), false);
});

test("exports a native Google Docs selection to DOCX and preserves its title", async () => {
  const requests: string[] = [];
  const fetcher = mockFetch(
    [
      Response.json({ capabilities: { canDownload: true } }),
      new Response(new Uint8Array([4, 5, 6])),
    ],
    requests,
  );

  const file = await downloadDriveDocument(selection(GOOGLE_DOC_MIME, "Plano de aula"), "access-token", fetcher);
  assert.equal(file.name, "Plano de aula.docx");
  assert.equal(file.type, DOCX_MIME);
  assert.match(requests[0], /fields=capabilities\(canDownload\)&supportsAllDrives=true$/);
  assert.match(requests[1], /\/export\?mimeType=application%2Fvnd\.openxmlformats-officedocument\.wordprocessingml\.document$/);
  assert.doesNotMatch(requests[1], /supportsAllDrives/);
});

test("keeps HTTP 400, 401, 403 and 404 as Drive API errors with their original status", async () => {
  for (const status of [400, 401, 403, 404]) {
    await assert.rejects(
      downloadDriveDocument(selection(DOCX_MIME), "test-token-never-log", async () => new Response(null, { status })),
      (error: unknown) => error instanceof DriveApiError && error.status === status && error.message.includes(`HTTP ${status}`),
    );
  }
});

test("does not expose OAuth tokens in Drive diagnostics", async () => {
  const token = "test-token-never-log";
  const captured: string[] = [];
  const originals = { info: console.info, warn: console.warn, error: console.error };
  console.info = (...args: unknown[]) => captured.push(args.map(String).join(" "));
  console.warn = (...args: unknown[]) => captured.push(args.map(String).join(" "));
  console.error = (...args: unknown[]) => captured.push(args.map(String).join(" "));
  try {
    await downloadDriveDocument(selection(DOCX_MIME), token, mockFetch([
      Response.json({ capabilities: { canDownload: true } }),
      new Response(new Uint8Array([1])),
    ]));
  } finally {
    console.info = originals.info;
    console.warn = originals.warn;
    console.error = originals.error;
  }
  assert.equal(captured.join("\n").includes(token), false);
});

test("resets the loading indicator after both successful and failed operations", async () => {
  const successStates: boolean[] = [];
  assert.equal(await withDriveLoading((loading) => successStates.push(loading), async () => "imported"), "imported");
  assert.deepEqual(successStates, [true, false]);

  const failedStates: boolean[] = [];
  await assert.rejects(
    withDriveLoading((loading) => failedStates.push(loading), async () => {
      throw new Error("simulated import failure");
    }),
    /simulated import failure/,
  );
  assert.deepEqual(failedStates, [true, false]);
});

test("does not download when Picker selection is cancelled", async () => {
  let downloads = 0;
  const result = await pickAndDownloadDriveDocument({
    authorize: async () => "access-token",
    pickFile: async () => null,
  }, async () => {
    downloads++;
    return new Response();
  });
  assert.equal(result, null);
  assert.equal(downloads, 0);
});

test("surfaces authorization errors without opening the picker or requesting files", async () => {
  let pickerCalls = 0;
  await assert.rejects(
    pickAndDownloadDriveDocument({
      authorize: async () => { throw new Error("access_denied"); },
      pickFile: async () => { pickerCalls++; return null; },
    }),
    /access_denied/,
  );
  assert.equal(pickerCalls, 0);
});

test("rejects unsupported types and files Drive says cannot be downloaded", async () => {
  let requests = 0;
  const fetcher = async () => { requests++; return Response.json({ capabilities: { canDownload: false } }); };
  await assert.rejects(
    downloadDriveDocument(selection("application/pdf"), "access-token", fetcher as typeof fetch),
    /Formato não suportado/,
  );
  await assert.rejects(
    downloadDriveDocument(selection(DOCX_MIME), "access-token", fetcher as typeof fetch),
    /não permite baixar/,
  );
  assert.equal(requests, 1);
});

test("reports expired authorization returned by the Drive API", async () => {
  const fetcher = mockFetch([new Response(null, { status: 401 })]);
  await assert.rejects(
    downloadDriveDocument(selection(DOCX_MIME), "expired-token", fetcher),
    /autorização do Google Drive expirou/,
  );
});

test("rejects an empty Drive export", async () => {
  const fetcher = mockFetch([
    Response.json({ capabilities: { canDownload: true } }),
    new Response(new Uint8Array()),
  ]);
  await assert.rejects(
    downloadDriveDocument(selection(GOOGLE_DOC_MIME), "access-token", fetcher),
    /está vazio/,
  );
});

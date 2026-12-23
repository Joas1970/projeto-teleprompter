import assert from "node:assert/strict";
import test from "node:test";
import {
  downloadDriveDocument,
  parsePickerCallback,
  pickAndDownloadDriveDocument,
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
  assert.match(requests[1], /files\/drive-id%2F1\?alt=media$/);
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
  assert.match(requests[1], /\/export\?mimeType=application%2Fvnd\.openxmlformats-officedocument\.wordprocessingml\.document$/);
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
    /autorização do Google expirou/,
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

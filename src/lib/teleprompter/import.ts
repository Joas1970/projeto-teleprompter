import mammoth from "mammoth";

type ImportableFile = Pick<File, "name" | "text" | "arrayBuffer">;

export async function readScriptFile(file: ImportableFile): Promise<string> {
  const extension = file.name.split(".").pop()?.toLocaleLowerCase();
  let text: string;

  if (extension === "docx") {
    try {
      const arrayBuffer = await file.arrayBuffer();
      // Mammoth's browser entry reads arrayBuffer; its Node entry reads buffer.
      const result = await mammoth.extractRawText({ arrayBuffer, buffer: new Uint8Array(arrayBuffer) as never });
      text = result.value;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      throw new Error(`Não foi possível ler este documento Word. Verifique se o arquivo .docx é válido.${detail ? ` (${detail})` : ""}`);
    }
  } else if (extension === "txt" || extension === "md") {
    try {
      text = (await file.text()).replace(/^\uFEFF/, "");
    } catch {
      throw new Error("Não foi possível ler este arquivo de texto.");
    }
  } else {
    throw new Error("Formato não suportado. Importe um arquivo .docx, .txt ou .md.");
  }

  const normalized = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) throw new Error("O arquivo não contém texto para importar.");
  return normalized;
}

import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import test from "node:test";
import { readScriptFile } from "./import.ts";

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeDocx(documentXml: string): ArrayBuffer {
  const entries = [
    ["[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ["_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ["word/document.xml", documentXml],
  ] as const;
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, value] of entries) {
    const nameBytes = Buffer.from(name);
    const content = Buffer.from(value);
    const compressed = deflateRawSync(content);
    const crc = crc32(content);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(8, 8);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(compressed.length, 18); header.writeUInt32LE(content.length, 22);
    header.writeUInt16LE(nameBytes.length, 26);
    local.push(header, nameBytes, compressed);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(8, 10); directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(compressed.length, 20);
    directory.writeUInt32LE(content.length, 24); directory.writeUInt16LE(nameBytes.length, 28); directory.writeUInt32LE(offset, 42);
    central.push(directory, nameBytes);
    offset += header.length + nameBytes.length + compressed.length;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
  const zip = Buffer.concat([...local, centralBytes, end]);
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength);
}

function file(name: string, content: string): File {
  return { name, text: async () => content, arrayBuffer: async () => new TextEncoder().encode(content).buffer } as File;
}

test("extracts DOCX paragraphs and keeps blank lines between sections", async () => {
  const xml = '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>ABERTURA</w:t></w:r></w:p><w:p><w:r><w:t>Primeiro parágrafo.</w:t></w:r></w:p><w:p/><w:p><w:r><w:t>DESENVOLVIMENTO</w:t></w:r></w:p><w:p><w:r><w:t>Segundo parágrafo.</w:t></w:r></w:p><w:sectPr/></w:body></w:document>';
  const docx: File = { name: "roteiro.docx", text: async () => "", arrayBuffer: async () => makeDocx(xml) } as File;
  assert.equal(await readScriptFile(docx), "ABERTURA\n\nPrimeiro parágrafo.\n\nDESENVOLVIMENTO\n\nSegundo parágrafo.");
});

test("continues to read text files and strips a UTF-8 BOM", async () => {
  assert.equal(await readScriptFile(file("roteiro.txt", "\uFEFFLinha 1\r\nLinha 2")), "Linha 1\nLinha 2");
});

test("rejects unsupported, empty, and malformed DOCX files", async () => {
  await assert.rejects(readScriptFile(file("roteiro.pdf", "conteúdo")), /Formato não suportado/);
  await assert.rejects(readScriptFile(file("roteiro.txt", "  \n")), /não contém texto/);
  const invalidDocx: File = { name: "quebrado.docx", text: async () => "", arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer } as File;
  await assert.rejects(readScriptFile(invalidDocx), /documento Word/);
});

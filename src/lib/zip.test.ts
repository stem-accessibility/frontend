import { describe, expect, it } from "vitest";
import { crc32, zipBytes } from "./zip";

describe("zipBytes", () => {
  it("checks out: the standard CRC-32 of '123456789' is cbf43926", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
  });

  it("writes one entry per file, with names and contents that can be read back", () => {
    const bytes = zipBytes([
      { name: "a.md", data: "# Title\n" },
      { name: "sources/01-é/flow.mmd", data: "graph TD\n  A-->B\n" },
    ]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // End of central directory is the last 22 bytes: signature, two entry counts, then size and offset.
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 8, true)).toBe(2);
    expect(view.getUint16(end + 10, true)).toBe(2);
    // Walk the central directory and read each name; the local entry it points to holds the same bytes.
    let at = view.getUint32(end + 16, true);
    const names: string[] = [];
    const dec = new TextDecoder();
    for (let i = 0; i < 2; i++) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const size = view.getUint32(at + 24, true);
      const nameLen = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      names.push(dec.decode(bytes.slice(at + 46, at + 46 + nameLen)));
      expect(view.getUint32(local, true)).toBe(0x04034b50);
      const dataAt = local + 30 + view.getUint16(local + 26, true);
      const content = dec.decode(bytes.slice(dataAt, dataAt + size));
      expect(content).toBe(i === 0 ? "# Title\n" : "graph TD\n  A-->B\n");
      expect(view.getUint32(local + 14, true)).toBe(crc32(bytes.slice(dataAt, dataAt + size)));
      at += 46 + nameLen;
    }
    expect(names).toEqual(["a.md", "sources/01-é/flow.mmd"]);
  });
});

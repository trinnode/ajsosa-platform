import net from "node:net";

export type MalwareVerdict = "CLEAN" | "INFECTED";

export async function scanBufferWithClamAv(bytes: Uint8Array): Promise<MalwareVerdict> {
  const host = process.env.CLAMAV_HOST;
  const port = Number(process.env.CLAMAV_PORT || 3310);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("MALWARE_SCANNER_UNAVAILABLE");
  }
  if (bytes.byteLength === 0 || bytes.byteLength > 10 * 1024 * 1024) {
    throw new Error("MALWARE_SCAN_SIZE_REJECTED");
  }

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let response = "";
    let settled = false;
    const finish = (error?: Error, verdict?: MalwareVerdict) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve(verdict as MalwareVerdict);
    };
    const timeout = setTimeout(() => finish(new Error("MALWARE_SCAN_TIMEOUT")), 45_000);
    socket.setTimeout(45_000);
    socket.on("connect", () => {
      socket.write(Buffer.from("zINSTREAM\\0", "ascii"));
      const header = Buffer.alloc(4);
      header.writeUInt32BE(bytes.byteLength, 0);
      socket.write(header);
      socket.write(Buffer.from(bytes));
      socket.write(Buffer.alloc(4));
    });
    socket.on("data", chunk => {
      response += chunk.toString("utf8");
      if (!response.includes("\\n")) return;
      clearTimeout(timeout);
      const result = response.trim();
      if (/\\bOK$/.test(result)) finish(undefined, "CLEAN");
      else if (/\\bFOUND$/.test(result)) finish(undefined, "INFECTED");
      else finish(new Error("MALWARE_SCANNER_INVALID_RESPONSE"));
    });
    socket.on("timeout", () => {
      clearTimeout(timeout);
      finish(new Error("MALWARE_SCAN_TIMEOUT"));
    });
    socket.on("error", () => {
      clearTimeout(timeout);
      finish(new Error("MALWARE_SCANNER_UNAVAILABLE"));
    });
    socket.on("close", () => {
      clearTimeout(timeout);
      if (!settled) finish(new Error("MALWARE_SCANNER_CONNECTION_CLOSED"));
    });
  });
}

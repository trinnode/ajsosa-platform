import {
  createPrivateKey,
  createPublicKey,
  sign as signData,
  verify as verifyData,
} from "node:crypto";

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

function canonicalJson(value: JsonValue): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function keyId() {
  const id = process.env.CREDENTIAL_SIGNING_KEY_ID;
  if (!id) throw new Error("CREDENTIAL_SIGNING_KEY_ID is not configured");
  return id;
}

export function signCredential(payload: JsonValue) {
  const encodedKey = process.env.CREDENTIAL_PRIVATE_KEY_BASE64;
  if (!encodedKey) throw new Error("Credential signing private key is not configured");
  const privateKey = createPrivateKey({
    key: Buffer.from(encodedKey, "base64"),
    format: "der",
    type: "pkcs8",
  });
  const signature = signData(null, Buffer.from(canonicalJson(payload)), privateKey);
  return { signature: signature.toString("base64"), signingKeyId: keyId() };
}

export function verifyCredential(payload: JsonValue, signature: string, signingKeyId: string) {
  const configuredKeys = process.env.CREDENTIAL_PUBLIC_KEYS_JSON
    ? (JSON.parse(process.env.CREDENTIAL_PUBLIC_KEYS_JSON) as Record<string, string>)
    : {};
  const encodedKey = configuredKeys[signingKeyId] ??
    (signingKeyId === keyId() ? process.env.CREDENTIAL_PUBLIC_KEY_BASE64 : undefined);
  if (!encodedKey) return false;
  const publicKey = createPublicKey({
    key: Buffer.from(encodedKey, "base64"),
    format: "der",
    type: "spki",
  });
  return verifyData(
    null,
    Buffer.from(canonicalJson(payload)),
    publicKey,
    Buffer.from(signature, "base64"),
  );
}

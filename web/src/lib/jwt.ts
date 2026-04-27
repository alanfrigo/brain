import { SignJWT } from "jose";

function getKey(): Uint8Array {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) {
    throw new Error("INTERNAL_API_SECRET env var is required");
  }
  return new TextEncoder().encode(secret);
}

export async function signInternalJwt(payload: { sub: string }): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .setIssuer("brain-web")
    .setAudience("brain-api")
    .sign(getKey());
}

import crypto from "node:crypto";

export function verifyAgentKey(headers: Headers): boolean {
  const configured = process.env.AGENT_KEY;
  const provided = headers.get("x-agent-key");
  if (!configured || !provided) return false;

  const expectedBuf = Buffer.from(configured, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

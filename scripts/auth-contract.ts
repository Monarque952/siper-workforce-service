import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { tokenVerifier } from "../src/auth.js";
import { ApiError } from "../src/errors.js";

const issuer = "https://synthetic.auth.invalid/realms/siper";
const humanClient = "siper-web-test";
const serviceClient = "siper-worker-test";
const { privateKey, publicKey } = await generateKeyPair("RS256");
const publicJwk = await exportJWK(publicKey);
publicJwk.kid = "siper-contract-key";
const verifier = tokenVerifier(issuer, createLocalJWKSet({ keys: [publicJwk] }), [humanClient], [serviceClient]);

async function token(subject: string, claims: Record<string, unknown> = {}, client = humanClient, audience = "siper-api") {
  return new SignJWT({ scope: "openid siper:access", azp: client, typ: "Bearer", ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "siper-contract-key", typ: "JWT" })
    .setIssuer(issuer).setSubject(subject).setAudience(audience)
    .setIssuedAt().setExpirationTime("5m").sign(privateKey);
}

async function expectApiError(run: () => Promise<unknown>, status: number) {
  await assert.rejects(run, error => error instanceof ApiError && error.status === status);
}

const human = await verifier(`Bearer ${await token("auth-user-1")}`);
assert.deepEqual(human, { issuer, subject: "auth-user-1", kind: "HUMAN" });

const serviceToken = await new SignJWT({ scope: "siper:service", azp: serviceClient, typ: "Bearer" })
  .setProtectedHeader({ alg: "RS256", kid: "siper-contract-key", typ: "JWT" })
  .setIssuer(issuer).setSubject("service-account-1").setAudience("siper-api")
  .setIssuedAt().setExpirationTime("5m").sign(privateKey);
const service = await verifier(`Bearer ${serviceToken}`);
assert.deepEqual(service, { issuer, subject: "service-account-1", kind: "SERVICE" });

await expectApiError(() => verifier(undefined), 401);
const mixed = await token("auth-user-2", { scope: "openid siper:access siper:service" }, humanClient);
const unapproved = await token("auth-user-3", {}, "unapproved-client");
const wrongAudience = await token("auth-user-4", {}, humanClient, "other-api");
const idToken = await token("auth-user-5", { typ: "ID" });
await expectApiError(() => verifier(`Bearer ${mixed}`), 403);
await expectApiError(() => verifier(`Bearer ${unapproved}`), 403);
await expectApiError(() => verifier(`Bearer ${wrongAudience}`), 401);
await expectApiError(() => verifier(`Bearer ${idToken}`), 401);

console.log("SIPER Auth contract checks passed");

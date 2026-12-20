import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { ApiError } from "./errors.js";

export type Principal = { issuer: string; subject: string; kind: "HUMAN" | "SERVICE" };
export type Authenticate = (header: string | undefined) => Promise<Principal>;

export function tokenVerifier(issuer: string, keys: JWTVerifyGetKey,
  humanClients: string[], serviceClients: string[]): Authenticate {
  if (humanClients.some(id => serviceClients.includes(id))) {
    throw new Error("Human and service client IDs must be distinct");
  }
  return async header => {
    const token = /^Bearer ([^\s,]+)$/i.exec(header ?? "")?.[1];
    if (!token) throw new ApiError(401, "unauthorized");
    const { payload } = await jwtVerify(token, keys, {
      issuer, algorithms: ["RS256"], audience: "siper-api",
      requiredClaims: ["sub", "exp", "iat", "typ", "azp", "scope"],
      maxTokenAge: 300
    }).catch(error => {
      if (error instanceof errors.JWKSTimeout || !(error instanceof errors.JOSEError)
        || error.code === "ERR_JOSE_GENERIC" || error.code === "ERR_JWKS_INVALID") {
        throw new ApiError(503, "identity_unavailable");
      }
      throw new ApiError(401, "unauthorized");
    });
    const { sub, typ, scope, azp } = payload;
    if (typ !== "Bearer" || typeof sub !== "string" || !sub.trim()
      || typeof scope !== "string" || typeof azp !== "string") {
      throw new ApiError(401, "unauthorized");
    }
    const scopes = new Set(scope.split(" "));
    const human = scopes.has("siper:access");
    const service = scopes.has("siper:service");
    if (human === service || !(human ? humanClients : serviceClients).includes(azp)) {
      throw new ApiError(403, "forbidden");
    }
    return { issuer, subject: sub, kind: human ? "HUMAN" : "SERVICE" };
  };
}

export function configuredVerifier(): Authenticate {
  const { SIPER_ISSUER: issuer, SIPER_JWKS_URL: jwks } = process.env;
  const clients = (value?: string) => value?.split(",").map(id => id.trim()).filter(Boolean) ?? [];
  const humans = clients(process.env.SIPER_HUMAN_CLIENTS);
  const services = clients(process.env.SIPER_SERVICE_CLIENTS);
  if (!issuer && !jwks && !humans.length && !services.length) {
    return async header => {
      if (!header) throw new ApiError(401, "unauthorized");
      throw new ApiError(503, "identity_unavailable");
    };
  }
  if (!issuer || !jwks || ![issuer, jwks].every(value => new URL(value).protocol === "https:")
    || !(humans.length || services.length)) {
    throw new Error("Configure HTTPS issuer, HTTPS JWKS URL and approved client IDs together");
  }
  return tokenVerifier(issuer, createRemoteJWKSet(new URL(jwks)), humans, services);
}

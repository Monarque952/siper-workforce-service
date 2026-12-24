# SIPER integration contract

SIPER exposes versioned HTTPS/JSON REST endpoints. Clients authenticate with a local SIPER account through `POST /api/v1/auth/login`, then send the returned opaque bearer token with each protected request.

SIPER does not require an external authentication service, shared identity database, OAuth issuer, JWKS endpoint or client registration. Organization membership, HR permissions and establishment scope remain enforced inside SIPER.

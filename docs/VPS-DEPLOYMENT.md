# SIPER VPS deployment

The production shape is deliberately split into three processes: PostgreSQL, the Fastify API and the transactional outbox/webhook worker. The worker never initiates a bank payment; it only delivers signed events and records their outcome.

## First deployment

1. Copy `.env.example` to `.env` on the VPS and set a strong `POSTGRES_PASSWORD`, `SIPER_ISSUER`, `SIPER_JWKS_URL`, allowed clients, `SIPER_OBJECT_ENCRYPTION_KEY` (64 hexadecimal characters) and runtime webhook secrets. Do not commit `.env`.
2. Put the repository on the VPS and build the image:

   ```bash
   docker compose -f docker-compose.vps.yml build
   ```

3. Start PostgreSQL and apply migrations before starting application processes:

   ```bash
   docker compose -f docker-compose.vps.yml up -d postgres
   docker compose -f docker-compose.vps.yml --profile ops run --rm migrate
   docker compose -f docker-compose.vps.yml up -d api worker
   ```

4. Put the API behind the VPS TLS reverse proxy. The API container listens on `0.0.0.0:3000`; only the reverse proxy should be internet-facing. Keep PostgreSQL on the private Compose network.

## Upgrade

Pull the reviewed commit, rebuild, run the migration job, then recreate API and worker processes:

```bash
docker compose -f docker-compose.vps.yml build
docker compose -f docker-compose.vps.yml --profile ops run --rm migrate
docker compose -f docker-compose.vps.yml up -d --force-recreate api worker
docker compose -f docker-compose.vps.yml ps
```

Do not run migrations automatically from API startup. This keeps rollback and incident handling explicit.

## Operations checklist

- Verify `/health` and `/health/ready` through the reverse proxy.
- Verify the worker container is `running` and inspect its logs for delivery failures.
- Back up the `siper-postgres` volume with an off-host copy and test restoration before production use.
- Rotate webhook secret values through the VPS secret mechanism; SIPER rows contain only key references.
- Back up the `siper-objects` volume together with PostgreSQL. The object volume contains AES-256-GCM envelopes; losing the encryption key makes those documents unrecoverable.
- The built-in filesystem adapter is suitable for the current pilot topology. A production S3-compatible adapter and antivirus/quarantine scan must be qualified before accepting untrusted uploads at scale.
- Configure TLS, firewall rules, log retention and alerting outside the application container.
- A production launch still requires live Monarque Auth qualification and a disposable end-to-end Auth → SIPER journey.

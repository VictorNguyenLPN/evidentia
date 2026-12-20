# Deploy Evidentia with Docker Compose

Choose one Caddy setup below. Run the Compose commands from this directory.

## Before you start

1. Build `evidentia:local` with the public `APP_URL`. [Build command](../../README.md#checks-and-builds)
2. Create a private `.env` from [the example](.env.example). Replace the example origins and credentials.
3. Set separate passwords for the PostgreSQL administrator, app role, and Redis. Use `openssl rand -hex 32` for a URL-safe `POSTGRES_APP_PASSWORD`.
4. Configure the gateway's private and public JWKS as a pair.

> ⚠️ Before an upgrade, back up PostgreSQL, RustFS, and the current configuration. Reuse the Compose project, volumes, and `KEY_VAULTS_SECRET` so existing credentials remain readable.

The RustFS initializer removes the previous bucket policy. Check custom grants before running it and rotate any credentials previously exposed in initializer logs.

## Caddy in Compose

Point the three public DNS names at the host. Allow HTTPS on port 443 and HTTP on port 80 for redirects and certificate issuance. Restrict SSH to the management network. Only Caddy publishes ports in the default Compose configuration.

```sh
docker compose config --quiet
docker compose up -d --wait
```

Run these commands from this directory on both the first deployment and subsequent upgrades. The migration service runs as the PostgreSQL administrator and provisions the app role before the app starts. The RustFS initializer makes the configured bucket private and permits only `APP_URL` as a browser origin.

## Existing Caddy on the host

Use the same configuration with the host override. Keep the base and override in that order on every deployment. This leaves Caddy on the host and binds its three upstreams to loopback.

```sh
docker compose -f docker-compose.yml -f docker-compose.host-proxy.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.host-proxy.yml up -d --wait
```

Install `evidentia.caddy` alongside the host Caddyfile. Import it and add the routes to the existing sites. The example shares the gateway hostname with the file endpoint. Set both `S3_ENDPOINT` and `AGENT_GATEWAY_URL` to that origin and replace `lobe` with the configured bucket name.

```caddyfile
import evidentia.caddy

app.example.com {
    import evidentia_public
    import evidentia_app 127.0.0.1:3210
}

gateway.example.com {
    import evidentia_public
    import evidentia_gateway 127.0.0.1:8787
    import evidentia_files 127.0.0.1:9000 lobe
    handle {
        respond 404
    }
}
```

Validate the host Caddyfile before reloading. Caddy versions before 2.7 use `{args.0}` and `{args.1}` in place of `{args[0]}` and `{args[1]}` in the snippets. When upgrading a formerly public bucket, finish the RustFS initializer and confirm anonymous reads are denied before enabling the public file route.

## Admin on EC2

Set `ADMIN_URL=https://admin.evidentia.io.vn` in the production `.env` and point the Admin DNS record to the same HTTPS edge as the app. Install the matching `evidentia.caddy` snippet on the host as part of the configuration review required by [the CD setup](CD_SETUP.md). Publish the Docker image and deploy its digest through the existing ECR and SSM workflow. The image contains the separately built Admin SPA. Enable this site once the updated image is running:

```caddyfile
admin.evidentia.io.vn {
    import evidentia_public
    import evidentia_admin 127.0.0.1:3210
}
```

Validate and reload Caddy. Both hosts use the existing loopback upstream. Admin uses a separate, host-only session and requires the system administrator role. If using OAuth, register the Admin callback URLs for the configured providers alongside their existing app callbacks. Use an enabled sign-in method and a system administrator account to verify access.

Open Admin at the root of its subdomain. The application menu links directly to that origin. Legacy Admin bookmarks redirect to the corresponding path on the Admin host.

Administrator accounts use the existing Better Auth user records. PostgreSQL stores the system role in `users.role`; an administrator has the `admin` role. Create the initial user through the ordinary app and grant that user the system role through a controlled database operation. Keep `AUTH_SECRET` and `ADMIN_URL` in the server environment.

Open `/database?view=vector`, `/operations`, and `/audit-log` directly on the Admin host. Verify that a signed-out browser goes through sign-in and returns to the requested page, a system administrator can reload each route, and an ordinary account receives `403`. Verify that the admin session cannot authorize requests to the app host, `/trpc/async/*` and `/api/dev/*` return `404` from both hosts, and port 3210 is reachable only via loopback.

## Verify the rollout

From outside the host, confirm the app loads over HTTPS, a private tRPC request without a session returns `401`, and the internal ports cannot be reached directly. With test accounts, check sign-in and any configured SSO, file upload and download including multipart, access to an existing private file, and the gateway's WebSocket connection. Recheck from both accounts that a file owned by one cannot be read by the other.

Keep the previous image tag and proxy configuration until verification passes. If you roll back the app, keep the upstreams on loopback and retain the private bucket policy. Keep signed query strings, credentials and cookies out of proxy and service logs.

## Continuous delivery to EC2

On a successful push to `main`, the publish workflow builds the exact commit and records its private ECR digest. The production workflow uses a manual promotion and deploys the selected commit through AWS Systems Manager.

- [Publish Docker image](../../.github/workflows/publish-image.yml)
- [Deploy Production](../../.github/workflows/deploy-production.yml)
- [Configure EC2, GitHub, and rollback](CD_SETUP.md)

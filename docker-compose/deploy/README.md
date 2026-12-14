# Deploy Evidentia with Docker Compose

Build `evidentia:local` using the public `APP_URL` as the build argument. Create a private `.env` from `.env.example` and replace the example origins and credentials. Set separate passwords for the PostgreSQL administrator, the application role, and Redis. Generate `POSTGRES_APP_PASSWORD` with `openssl rand -hex 32` so it works in the database URL. Configure the private and public JWKS together for the agent gateway.

Use the same Compose project and database/storage volumes when upgrading a running deployment. Back up PostgreSQL, RustFS and the current configuration before changing them. Preserve the existing `KEY_VAULTS_SECRET`, which decrypts stored provider credentials. If an earlier RustFS initializer logged storage credentials, replace those credentials during the upgrade. The new initializer removes the existing bucket policy, so inventory any custom service grants before running it.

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

## Verify the rollout

From outside the host, confirm the app loads over HTTPS, a private tRPC request without a session returns `401`, and the internal ports cannot be reached directly. With test accounts, check sign-in and any configured SSO, file upload and download including multipart, access to an existing private file, and the gateway's WebSocket connection. Recheck from both accounts that a file owned by one cannot be read by the other.

Keep the previous image tag and proxy configuration until verification passes. If you roll back the app, keep the upstreams on loopback and retain the private bucket policy. Keep signed query strings, credentials and cookies out of proxy and service logs.

## Continuous delivery to EC2

The current [GitHub Actions workflow](../../.github/workflows/ci.yml) runs checks and offers a manual Web build. Production deployment is manual today. The target pipeline publishes an image automatically after CI passes on `main` and starts with a manual production promotion of that exact image.

The [CD setup guide](CD_SETUP.md) covers the AWS Console steps, GitHub variables, EC2 release command, and workflow templates.

```text
Merge into main → CI passes → publish commit image to private ECR
                            → promote image digest → SSM → EC2 Compose → smoke checks
```

### One-time setup

1. Create a private Amazon ECR repository with immutable tags. Keep the current and previous verified production images available for rollback. [ECR tag immutability](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html)
2. Configure GitHub OIDC with two AWS roles. The publish role can push to the single ECR repository and is trusted only from this repository's `main` branch. The deploy role can resolve images and invoke a custom Systems Manager command document on the production EC2 instance. Bind its trust to this repository's `production` environment and restrict that environment to `main`. [GitHub OIDC for AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) · [GitHub deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
3. Register EC2 as a Systems Manager managed node. Give its instance profile the Systems Manager permissions and pull access to the ECR repository. Confirm the node is online and can reach AWS service endpoints over HTTPS. The runner reaches EC2 through SSM, so SSH can stay restricted to the management network. [EC2 permissions for Systems Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-instance-permissions.html) · [ECR registry authentication](https://docs.aws.amazon.com/AmazonECR/latest/userguide/registry_auth.html)
4. Install a root-owned release script on EC2. The custom SSM document should invoke only that script with a validated digest from the approved registry and repository. Keep `.env` and the PostgreSQL and RustFS data on EC2. Update Compose to accept one image reference for the app, migrations and any enabled search workers. Include the versioned deploy config in the image so EC2 can extract the matching files by digest.

### Publish and promote

1. Use a publish workflow triggered by completion of `CI`. Publish only a successful `push` run on this repository's `main` branch. Check out the upstream CI run's exact commit SHA. Build the `linux/amd64` Docker image with the production `APP_URL`, tag it with the SHA, and record the ECR digest. If that immutable tag already exists, reuse its verified digest. [GitHub workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run)
2. Start the production workflow with `workflow_dispatch` and select a published commit from `main` that passed CI. This lets a documentation-only merge advance `main` while retaining the most recent deployable image. Resolve the SHA tag to its digest and route older revisions through the rollback procedure. Allow one production rollout at a time and let an active rollout finish before starting another.
3. Send the digest through SSM and wait for the command's final result. On EC2, take a deployment lock shared with manual deploys, record the previous image and config, pull the candidate and validate its Compose files. Use the existing Compose project and working directory so the PostgreSQL bind mount and named volumes resolve to the existing data. Back up PostgreSQL and RustFS before a release with a data migration. Validate and reload the host Caddy config when its routes change.
4. Run `docker compose up -d --wait` using the base and host-proxy files and the candidate digest. From outside EC2, verify HTTPS sign-in returns `200`, the protected tRPC endpoint returns `401` without a session, and the internal async endpoint returns `404`. For changes to storage or streaming, also run the signed-file and WebSocket checks above. Record the commit and digest as deployed only after the command and smoke checks succeed.

### Rollback

If a release fails, redeploy the last verified image digest and matching config when the new schema is compatible with that image. Keep the loopback bindings and private bucket policy in place. For an incompatible migration, stop the rollout and use a forward fix or a verified restore with an explicit recovery point. Confirm the public and protected endpoints again before reporting recovery. Once manual promotion and rollback have both been rehearsed, the same promotion job can be triggered automatically after image publication.

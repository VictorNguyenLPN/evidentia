# Set up production delivery on EC2

The publish workflow stores an image in private ECR after CI passes on `main`. An operator promotes a published commit to the existing `lobehub` Compose project through Systems Manager.

## 1. Prepare ECR and EC2

1. Record the production instance ID, AWS account ID, and Region.
2. Create a private ECR repository named `evidentia` with immutable tags. Retain the last verified release for rollback. [ECR tag immutability](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html)
3. Give the EC2 instance profile `AmazonSSMManagedInstanceCore` and the ECR pull permissions below. Reuse the existing profile when present. [EC2 permissions](https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-instance-permissions.html)
4. Check that the SSM Agent and AWS CLI are installed. Confirm the instance is online in **Systems Manager → Fleet Manager → Managed nodes**, then test Run Command with `hostname`. [SSM Agent on Ubuntu](https://docs.aws.amazon.com/systems-manager/latest/userguide/agent-install-ubuntu.html)

## 2. Configure GitHub access

Register `https://token.actions.githubusercontent.com` as an IAM OpenID Connect provider with audience `sts.amazonaws.com`. Create the publish and deploy roles with the following trust policy. Substitute each role's subject and the AWS account ID. [GitHub OIDC for AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)

```json
{
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "<SUBJECT>"
        }
      }
    }
  ],
  "Version": "2012-10-17"
}
```

| Role               | Subject for the standard GitHub claim format            |
| ------------------ | ------------------------------------------------------- |
| `EvidentiaPublish` | `repo:VictorNguyenLPN/evidentia:ref:refs/heads/main`    |
| `EvidentiaDeploy`  | `repo:VictorNguyenLPN/evidentia:environment:production` |

In **GitHub → Settings → Environments**, create `production` and restrict deployments to `main`. Use the actual repository claims if GitHub uses immutable owner and repository IDs. [Environment rules and availability](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · [OIDC subject formats](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws#configuring-the-role-and-trust-policy)

In **IAM → Policies → Create policy → JSON**, add an Allow statement for each row that applies to the role. Use the full ARN when the table names an ECR repository, SSM document or EC2 instance.

| Role                 | Actions                                                                                                                                                                                                 | Resource                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| EC2 instance profile | `ecr:GetAuthorizationToken`                                                                                                                                                                             | `*`                                                                                                                    |
| EC2 instance profile | `ecr:BatchCheckLayerAvailability`, `ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`                                                                                                                    | `arn:aws:ecr:REGION:ACCOUNT_ID:repository/evidentia`                                                                   |
| `EvidentiaPublish`   | `ecr:GetAuthorizationToken`                                                                                                                                                                             | `*`                                                                                                                    |
| `EvidentiaPublish`   | `ecr:BatchCheckLayerAvailability`, `ecr:BatchGetImage`, `ecr:CompleteLayerUpload`, `ecr:DescribeImages`, `ecr:GetDownloadUrlForLayer`, `ecr:InitiateLayerUpload`, `ecr:PutImage`, `ecr:UploadLayerPart` | ECR repository                                                                                                         |
| `EvidentiaDeploy`    | `ecr:DescribeImages`                                                                                                                                                                                    | ECR repository                                                                                                         |
| `EvidentiaDeploy`    | `ssm:SendCommand`                                                                                                                                                                                       | Both `arn:aws:ssm:REGION:ACCOUNT_ID:document/EvidentiaDeploy` and `arn:aws:ec2:REGION:ACCOUNT_ID:instance/INSTANCE_ID` |
| `EvidentiaDeploy`    | `ssm:GetCommandInvocation`                                                                                                                                                                              | `*`                                                                                                                    |

The GitHub deploy role authorizes the custom document and one instance. Keep the EC2 pull identity, GitHub publish identity and GitHub deploy identity separate. [ECR push permissions](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-push-iam.html) · [Run Command permissions](https://docs.aws.amazon.com/systems-manager/latest/userguide/run-command-setting-up.html) · [SSM action reference](https://docs.aws.amazon.com/service-authorization/latest/reference/list_awssystemsmanager.html)

In **GitHub → Settings → Secrets and variables → Actions → Variables**, set these repository variables. Runtime secrets such as `AUTH_SECRET`, database passwords and storage keys stay in the existing EC2 `.env`.

| Variable                      | Value                                                |
| ----------------------------- | ---------------------------------------------------- |
| `AWS_REGION`                  | The production EC2 Region                            |
| `ECR_REPOSITORY_URI`          | The private repository URI, without a tag            |
| `AWS_PUBLISH_ROLE_ARN`        | ARN for `EvidentiaPublish`                           |
| `AWS_DEPLOY_ROLE_ARN`         | ARN for `EvidentiaDeploy`                            |
| `PRODUCTION_INSTANCE_ID`      | The production EC2 instance ID                       |
| `SSM_DEPLOY_DOCUMENT_VERSION` | The verified command document version, initially `1` |

## 3. Prepare the host

Verify the working directory of the running `lobehub` project and back up its configuration, database, and storage. Use a suitable maintenance window or coordinated snapshot if writes are active.

```sh
sudo docker inspect lobehub --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
sudo docker tag "$(sudo docker inspect lobehub --format '{{.Image}}')" evidentia:pre-cd

umask 077
backup_dir=$(mktemp -d "$HOME/evidentia-pre-cd.XXXXXX")
cd /home/ubuntu/evidentia/docker-compose/deploy
cp .env docker-compose.yml docker-compose.host-proxy.yml "$backup_dir/"
sudo cat /etc/caddy/Caddyfile > "$backup_dir/Caddyfile"
sudo docker exec lobe-postgres sh -ec 'exec pg_dump -U postgres -d "$POSTGRES_DB" -Fc' > "$backup_dir/postgres.dump"
sudo docker exec -i lobe-postgres pg_restore --list < "$backup_dir/postgres.dump" >/dev/null
rustfs_data=$(sudo docker inspect lobe-rustfs --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}')
test -n "$rustfs_data"
sudo tar -C "$rustfs_data" -czf - . > "$backup_dir/rustfs.tar.gz"
tar -tzf "$backup_dir/rustfs.tar.gz" >/dev/null
printf 'Backup directory %s\n' "$backup_dir"
```

Create a root-owned `/etc/evidentia-cd.conf` with mode `0600`. Replace the three placeholders with the actual values.

```sh
AWS_REGION=REGION
ECR_REPOSITORY_URI=ACCOUNT_ID.dkr.ecr.REGION.amazonaws.com/evidentia
DEPLOY_DIR=/home/ubuntu/evidentia/docker-compose/deploy
```

1. Install [`evidentia-deploy.sh`](evidentia-deploy.sh) as root-owned `/usr/local/sbin/evidentia-deploy` with mode `0755`.
2. Create or update the `EvidentiaDeploy` Linux command document from [`evidentia-deploy.ssm.yml`](evidentia-deploy.ssm.yml). Record its version in GitHub. The SSM Agent must support `ENV_VAR` interpolation.
3. Confirm the [Dockerfile](../../Dockerfile) includes deploy files and [Compose](docker-compose.yml) uses `EVIDENTIA_IMAGE` for the app, migrations, and optional search workers.

The script stages Compose files from the image while preserving the project directory and volumes. If it reports a host-managed configuration mismatch, review and install the matching files before promoting. [Host Caddy runbook](README.md#existing-caddy-on-the-host)

## 4. Publish and promote

1. Open **Publish Docker image** after CI succeeds on a push to `main`. Confirm the tag is the full commit SHA and the ECR digest matches the workflow summary. [Publish workflow](../../.github/workflows/publish-image.yml)
2. Back up before a database or storage migration. Open **Deploy Production → Run workflow**, select `main`, and enter the published SHA. Track the command ID in **Systems Manager → Run Command → Command history**. [Deploy workflow](../../.github/workflows/deploy-production.yml)
3. Confirm SSM completed and the workflow reports HTTP `200` for sign-in, `401` for the unauthenticated API request, and `404` for the internal async route. The host records `last-applied` after local HTTP and PostgreSQL readiness. Run the authenticated and network checks before recording the verified SHA and digest. Keep the previous verified SHA available. [Rollout checks](README.md#verify-the-rollout)

## 5. Roll back

- With a compatible database schema, promote the previous verified SHA. Keep the loopback bindings and private bucket policy.
- On the first rollout, the saved `evidentia:pre-cd` image and matching Compose files are the manual fallback.
- If a migration is incompatible, choose a forward fix or a verified restore point. Check the actual SSM result before retrying a failed or timed-out release.
- After rollback, repeat the public HTTPS and protected API checks.

For the first-rollout fallback with a compatible schema, use the saved image and the matching production Compose files.

```sh
cd /home/ubuntu/evidentia/docker-compose/deploy
sudo docker tag evidentia:pre-cd evidentia:local
sudo docker compose -p lobehub -f docker-compose.yml -f docker-compose.host-proxy.yml up -d --no-deps lobe
```

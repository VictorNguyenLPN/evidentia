# Set up continuous delivery to the production EC2 instance

This guide uses the existing Evidentia EC2 instance, the `lobehub` Compose project, host Caddy and `https://app.evidentia.io.vn`. GitHub Actions publishes a private image after CI passes on `main`. A manual production workflow sends the selected image digest to EC2 through Systems Manager.

## 1. Set up ECR and verify EC2 in Systems Manager

1. In **AWS Console → EC2 → Instances**, open the current Evidentia instance. Record its Region, instance ID and AWS account ID. Use the Region shown in the console throughout the setup.
2. In **Amazon ECR → Private repositories → Create repository**, name the repository `evidentia`, enable immutable image tags and copy the repository URI. Keep releases needed for rollback when configuring retention. [ECR tag immutability](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html)
3. In **IAM → Roles**, create an EC2 role with `AmazonSSMManagedInstanceCore` and the ECR pull permissions below. On the instance, use **Actions → Security → Modify IAM role** to attach the role. If an instance profile already exists, add the required policies to that role so existing permissions remain available. [EC2 permissions for Systems Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-instance-permissions.html)
4. On EC2, confirm the SSM Agent is running. Ubuntu AMIs may use either the snap service or the package service. If neither exists, install the agent using the AWS instructions for the instance's Ubuntu version. Verify that **Systems Manager → Fleet Manager → Managed nodes** shows the expected instance as online. Run a harmless command such as `hostname` from Run Command using your AWS admin account before setting up GitHub access. [SSM Agent on Ubuntu](https://docs.aws.amazon.com/systems-manager/latest/userguide/agent-install-ubuntu.html)

```sh
systemctl is-active snap.amazon-ssm-agent.amazon-ssm-agent.service ||
  systemctl is-active amazon-ssm-agent.service
aws --version
aws sts get-caller-identity
```

Run the AWS CLI checks on EC2 with its instance profile. Install AWS CLI v2 if the `aws` command is missing. [AWS CLI v2 installation](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)

## 2. Set up GitHub OIDC and AWS roles

In **IAM → Identity providers**, add an OpenID Connect provider for `https://token.actions.githubusercontent.com` with audience `sts.amazonaws.com`. Reuse it if the account already has it. Create `EvidentiaPublish` and `EvidentiaDeploy` as roles for that web identity. In each role's **Trust relationships**, use this policy with the actual account ID and the role-specific subject below. [GitHub OIDC for AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)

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

In **GitHub → Settings → Environments**, create `production` and set **Deployment branches and tags** to allow only the `main` branch. If the GitHub plan does not support this restriction for the repository, use the exact `main` branch subject for `EvidentiaDeploy` too and omit the `environment: production` line in the deploy job. Repositories using GitHub's immutable subject claims must include the owner and repository IDs in both subjects. [Environment rules and availability](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · [OIDC subject formats](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws#configuring-the-role-and-trust-policy)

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

## 3. Prepare the image and the EC2 release command

Merge the hardened Compose files into `main` before publishing the first CD image. Set the four `image: evidentia:local` references in `docker-compose.yml` to `image: ${EVIDENTIA_IMAGE:-evidentia:local}`. This covers the app, migration service and both optional search workers.

In the `app` stage of the Dockerfile, include only the files needed for the existing deployment layout.

```dockerfile
COPY --from=builder /app/docker-compose/deploy/docker-compose.yml \
  /app/docker-compose/deploy/docker-compose.host-proxy.yml \
  /app/docker-compose/deploy/Caddyfile \
  /app/docker-compose/deploy/evidentia.caddy \
  /app/docker-compose/deploy/searxng-settings.yml /app/evidentia-deploy/
COPY --from=builder /app/docker-compose/deploy/elasticsearch/ /app/evidentia-deploy/elasticsearch/
```

On EC2, verify that `/home/ubuntu/evidentia/docker-compose/deploy` is the working directory of the running `lobehub` Compose project. Save its current image and back up PostgreSQL, RustFS, Caddy and the deployment config before the first promotion. Schedule a maintenance window or use a coordinated storage snapshot if you need a consistent recovery point while writes are active.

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

Install the following script as root-owned `/usr/local/sbin/evidentia-deploy` with mode `0755`. It stages the candidate's Compose files while retaining the original project directory for `./data` and the existing volumes. It checks that host-managed config files already match the candidate. For a release changing those files, review and install the replacements through the host-proxy runbook, then promote the image.

```bash
#!/usr/bin/env bash
set -euo pipefail
umask 077

digest=${1:-}
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || exit 2
source /etc/evidentia-cd.conf
state=/var/lib/evidentia-cd
install -d -m 0700 "$state"
exec 9>"$state/deploy.lock"
flock -n 9

work=$(mktemp -d "$state/.release.XXXXXX")
container=
cleanup() {
  if [[ -n "$container" ]]; then docker rm "$container" >/dev/null 2>&1 || true; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
export DOCKER_CONFIG="$work/docker"
registry=${ECR_REPOSITORY_URI%%/*}
export EVIDENTIA_IMAGE="$ECR_REPOSITORY_URI@$digest"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$registry"
docker pull "$EVIDENTIA_IMAGE"

container=$(docker create "$EVIDENTIA_IMAGE")
mkdir "$work/config"
docker cp "$container:/app/evidentia-deploy/." "$work/config/"
for file in Caddyfile evidentia.caddy searxng-settings.yml; do
  cmp -s "$work/config/$file" "$DEPLOY_DIR/$file" ||
    { printf 'Review the host configuration for %s first.\n' "$file" >&2; exit 1; }
done
diff -qr "$work/config/elasticsearch" "$DEPLOY_DIR/elasticsearch"

release="$state/${digest#sha256:}"
if [[ ! -d "$release" ]]; then mv "$work/config" "$release"; fi
compose() {
  docker compose --project-directory "$DEPLOY_DIR" --env-file "$DEPLOY_DIR/.env" \
    -p lobehub -f "$release/docker-compose.yml" -f "$release/docker-compose.host-proxy.yml" "$@"
}
compose config --quiet
compose up -d --wait --wait-timeout 180
test "$(docker inspect "$(compose ps -q lobe)" --format '{{.Image}}')" = \
     "$(docker image inspect "$EVIDENTIA_IMAGE" --format '{{.Id}}')"
printf '%s\n' "$digest" > "$state/last-applied"
```

In **Systems Manager → Documents → Create document**, create a Linux command document named `EvidentiaDeploy`. Use the document version recorded in GitHub. Update SSM Agent if it does not support `ENV_VAR` interpolation. [SSM document schemas and secure parameter handling](https://docs.aws.amazon.com/systems-manager/latest/userguide/documents-schemas-features.html)

```yaml
schemaVersion: '2.2'
description: Deploy a published Evidentia image digest on EC2
parameters:
  Digest:
    type: String
    interpolationType: ENV_VAR
    allowedPattern: '^sha256:[0-9a-f]{64}$'
mainSteps:
  - action: aws:runShellScript
    name: deploy
    inputs:
      timeoutSeconds: '900'
      runCommand:
        - 'exec /usr/local/sbin/evidentia-deploy "$SSM_Digest"'
```

## 4. Add the two GitHub Actions workflows

Save this as `.github/workflows/publish-image.yml`. The action pins correspond to the versions in the comments. The job uses the SHA from the successful CI run, including if `main` has advanced since that run.

```yaml
name: Publish Docker image
on:
  workflow_run:
    workflows: [CI]
    types: [completed]
    branches: [main]
permissions:
  contents: read
  id-token: write
concurrency:
  group: evidentia-image-${{ github.event.workflow_run.head_sha }}
  cancel-in-progress: false
jobs:
  publish:
    if: github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_repository.full_name == github.repository
    runs-on: ubuntu-latest
    env:
      COMMIT: ${{ github.event.workflow_run.head_sha }}
      ECR_REPOSITORY_URI: ${{ vars.ECR_REPOSITORY_URI }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
        with:
          ref: ${{ github.event.workflow_run.head_sha }}
          persist-credentials: false
      - uses: aws-actions/configure-aws-credentials@dc15517bef6b1d2dbba9c6871a971c61ecfbc08e # v6.3.2
        with:
          role-to-assume: ${{ vars.AWS_PUBLISH_ROLE_ARN }}
          aws-region: ${{ vars.AWS_REGION }}
      - name: Build and publish the commit image
        run: |
          set -euo pipefail
          registry=${ECR_REPOSITORY_URI%%/*}
          repository=${ECR_REPOSITORY_URI#*/}
          if digest=$(aws ecr describe-images --repository-name "$repository" \
            --image-ids "imageTag=$COMMIT" --query 'imageDetails[0].imageDigest' --output text 2>ecr-error); then
            [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
            printf '%s@%s\n' "$ECR_REPOSITORY_URI" "$digest" >> "$GITHUB_STEP_SUMMARY"
            exit 0
          fi
          if ! grep -q ImageNotFoundException ecr-error; then cat ecr-error >&2; exit 1; fi
          aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"
          docker build --platform linux/amd64 --build-arg APP_URL=https://app.evidentia.io.vn \
            -t "$ECR_REPOSITORY_URI:$COMMIT" .
          docker push "$ECR_REPOSITORY_URI:$COMMIT"
          digest=$(aws ecr describe-images --repository-name "$repository" \
            --image-ids "imageTag=$COMMIT" --query 'imageDetails[0].imageDigest' --output text)
          [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
          printf '%s@%s\n' "$ECR_REPOSITORY_URI" "$digest" >> "$GITHUB_STEP_SUMMARY"
```

Save this as `.github/workflows/deploy-production.yml`. Use the latest published commit for a forward deployment. Select an older previously verified commit only for a planned rollback.

```yaml
name: Deploy Production
on:
  workflow_dispatch:
    inputs:
      commit:
        description: Full SHA of a published main commit
        required: true
        type: string
permissions:
  contents: read
  id-token: write
concurrency:
  group: evidentia-production
  cancel-in-progress: false
jobs:
  deploy:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 20
    environment: production
    env:
      COMMIT: ${{ inputs.commit }}
      ECR_REPOSITORY_URI: ${{ vars.ECR_REPOSITORY_URI }}
      INSTANCE_ID: ${{ vars.PRODUCTION_INSTANCE_ID }}
      DOCUMENT_VERSION: ${{ vars.SSM_DEPLOY_DOCUMENT_VERSION }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
        with:
          ref: main
          fetch-depth: 0
          persist-credentials: false
      - name: Verify release ref
        run: |
          [[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]]
          git merge-base --is-ancestor "$COMMIT" HEAD
      - uses: aws-actions/configure-aws-credentials@dc15517bef6b1d2dbba9c6871a971c61ecfbc08e # v6.3.2
        with:
          role-to-assume: ${{ vars.AWS_DEPLOY_ROLE_ARN }}
          aws-region: ${{ vars.AWS_REGION }}
      - name: Deploy image through SSM
        run: |
          set -euo pipefail
          repository=${ECR_REPOSITORY_URI#*/}
          digest=$(aws ecr describe-images --repository-name "$repository" \
            --image-ids "imageTag=$COMMIT" --query 'imageDetails[0].imageDigest' --output text)
          [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
          command_id=$(aws ssm send-command --instance-ids "$INSTANCE_ID" \
            --document-name EvidentiaDeploy --document-version "$DOCUMENT_VERSION" \
            --parameters "Digest=$digest" --query 'Command.CommandId' --output text)
          printf 'SSM command: %s\n' "$command_id" >> "$GITHUB_STEP_SUMMARY"
          for _ in {1..180}; do
            if status=$(aws ssm get-command-invocation --instance-id "$INSTANCE_ID" \
              --command-id "$command_id" --query Status --output text 2>ssm-error); then
              case "$status" in
                Success)
                  printf '%s@%s\n' "$ECR_REPOSITORY_URI" "$digest" >> "$GITHUB_STEP_SUMMARY"
                  exit 0 ;;
                Pending|InProgress|Delayed|Cancelling) ;;
                *) printf 'SSM deployment status: %s\n' "$status" >&2; exit 1 ;;
              esac
            elif ! grep -q InvocationDoesNotExist ssm-error; then
              cat ssm-error >&2
              exit 1
            fi
            sleep 5
          done
          printf 'SSM polling timed out. Check Run Command before retrying.\n' >&2
          exit 1
      - name: Verify production HTTPS
        run: |
          set -euo pipefail
          endpoint=https://app.evidentia.io.vn
          expect_status() {
            actual=$(curl -sS --retry 5 --max-time 10 -o /dev/null -w '%{http_code}' "$endpoint$1")
            test "$actual" = "$2" || { printf '%s returned HTTP %s\n' "$1" "$actual" >&2; exit 1; }
          }
          expect_status /signin 200
          expect_status /trpc/lambda/user.getUserState 401
          expect_status /trpc/async/deployment-boundary 404
```

## 5. Run the first release and rehearse rollback

1. Commit and merge the image and workflow changes. In **Actions**, check the successful CI run, then the **Publish Docker image** run. In **ECR → Images**, confirm the image tag is the full merged SHA and the digest matches the publish summary.
2. Back up first if the release changes the database schema or storage. In **Actions → Deploy Production → Run workflow**, select `main` and paste the published commit SHA. In **Systems Manager → Run Command → Command history**, track the command ID from the deploy summary. A successful run includes both SSM completion and the public HTTPS checks.
3. On EC2, use `sudo docker ps` to confirm the app, RustFS and gateway are still bound to loopback. Run the authenticated sign-in, signed upload and WebSocket checks from the [deployment runbook](README.md#verify-the-rollout). Record the commit and digest as the verified release.
4. For a rollback with a compatible database, run **Deploy Production** with the previous verified SHA. Keep the hardened proxy and private bucket policy. For the first rollout, the `evidentia:pre-cd` image is the manual fallback until a previous ECR release exists. A database restore requires a separately chosen recovery point. After a failed or timed-out SSM job, check its actual state before retrying.

For a first-rollout rollback with a compatible schema, use the pre-CD image and the still-installed production Compose files. Recheck the public sign-in and protected API before completing recovery.

```sh
cd /home/ubuntu/evidentia/docker-compose/deploy
sudo docker tag evidentia:pre-cd evidentia:local
sudo docker compose -p lobehub -f docker-compose.yml -f docker-compose.host-proxy.yml up -d --no-deps lobe
```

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
# The workflow and operator verify external HTTPS and authenticated access separately.
printf '%s\n' "$digest" > "$work/last-applied"
mv -f "$work/last-applied" "$state/last-applied"

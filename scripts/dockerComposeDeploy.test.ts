import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const deployDirectory = path.resolve(import.meta.dirname, '../docker-compose/deploy');
const compose = parse(readFileSync(path.join(deployDirectory, 'docker-compose.yml'), 'utf8')) as {
  services: Record<
    string,
    {
      build?: { args?: Record<string, string>; context?: string };
      command?: string[];
      depends_on?: Record<string, { condition: string }>;
      entrypoint?: string[];
      environment?: string[];
      healthcheck?: { start_period?: string; test: string[] };
      image: string;
      networks?: string[];
      ports?: string[];
      profiles?: string[];
      restart?: string;
      stop_grace_period?: string;
      volumes?: string[];
    }
  >;
  volumes: Record<string, unknown>;
};
const dockerfile = readFileSync(path.resolve(import.meta.dirname, '../Dockerfile'), 'utf8');
const elasticsearchDockerfile = readFileSync(
  path.join(deployDirectory, 'elasticsearch/Dockerfile'),
  'utf8',
);
const envExamples = ['.env.example', '.env.zh-CN.example'].map((file) =>
  readFileSync(path.join(deployDirectory, file), 'utf8'),
);

const ELASTICSEARCH_PROFILES = ['elasticsearch', 'elasticsearch-reindex', 'elasticsearch-sync'];

describe('development docker-compose rustfs-init', () => {
  const rustfsInit = (
    parse(
      readFileSync(
        path.resolve(import.meta.dirname, '../docker-compose/dev/docker-compose.yml'),
        'utf8',
      ),
    ) as { services: Record<string, { command: string }> }
  ).services['rustfs-init'];

  it('lets browsers upload to the bucket through presigned URLs on the RustFS origin', () => {
    // Without a bucket CORS rule RustFS answers the preflight without Access-Control-Allow-*
    // headers, so the browser blocks the presigned PUT and in-chat uploads silently fail.
    const corsStep = rustfsInit.command.match(
      /printf "%s" "(<CORSConfiguration>.*?<\/CORSConfiguration>)" \| rc bucket cors set "rustfs\/lobe" -;/,
    );

    expect(corsStep).not.toBeNull();
    const rule = corsStep![1];
    expect(rule).toContain('<AllowedOrigin>*</AllowedOrigin>');
    for (const method of ['GET', 'PUT', 'HEAD']) {
      expect(rule).toContain(`<AllowedMethod>${method}</AllowedMethod>`);
    }
    expect(rule).toContain('<ExposeHeader>ETag</ExposeHeader>');
  });

  it('applies the CORS rule after the bucket exists', () => {
    expect(rustfsInit.command.indexOf('rc mb "rustfs/lobe"')).toBeLessThan(
      rustfsInit.command.indexOf('rc bucket cors set'),
    );
  });
});

describe('deploy docker-compose security boundaries', () => {
  it('publishes only the proxy and gives it no access to the data network', () => {
    const services = Object.entries(compose.services);
    expect(services.filter(([, service]) => service.ports?.length).map(([name]) => name)).toEqual([
      'proxy',
    ]);
    expect(
      services.filter(([, service]) => service.networks?.includes('edge')).map(([name]) => name),
    ).toEqual(['proxy', 'lobe', 'gateway', 'rustfs']);
    expect(compose.services.proxy.ports).toEqual(['80:80', '443:443']);
  });

  it('allows only loopback upstreams when the host already runs Caddy', () => {
    const hostProxy = parse(
      readFileSync(path.join(deployDirectory, 'docker-compose.host-proxy.yml'), 'utf8'),
    ) as Pick<typeof compose, 'services'>;
    expect(hostProxy.services.proxy.profiles).toEqual(['container-proxy']);
    expect(
      Object.entries(hostProxy.services).filter(([, service]) => service.ports?.length),
    ).toEqual([
      ['lobe', { ports: ['127.0.0.1:3210:3210'] }],
      ['rustfs', { ports: ['127.0.0.1:9000:9000'] }],
      ['gateway', { ports: ['127.0.0.1:8787:8787'] }],
    ]);
  });

  it('waits for database migration before starting the app with restricted credentials', () => {
    const { lobe, migrate } = compose.services;
    expect(lobe.depends_on?.migrate.condition).toBe('service_completed_successfully');
    expect(migrate.image).toBe(lobe.image);
    expect(migrate.command).toEqual(['/app/docker.cjs']);
    expect(migrate.environment).toContainEqual(
      expect.stringMatching(/^DATABASE_URL=postgresql:\/\/postgres:/),
    );
    expect(lobe.environment).toContainEqual(
      expect.stringMatching(/^DATABASE_URL=postgresql:\/\/evidentia_app:/),
    );
    expect(lobe.environment).toContain('POSTGRES_PASSWORD=');
    expect(lobe.environment).toContain('SKIP_DB_MIGRATIONS=1');
  });

  it('revokes existing anonymous access and sets CORS on the configured bucket', () => {
    const init = compose.services['rustfs-init'].command?.join('\n');
    expect(init).toContain('bucket="rustfs/$$RUSTFS_LOBE_BUCKET"');
    expect(init).toContain('rc anonymous set private "$$bucket"');
    expect(init).toContain('rc bucket public-access-block set "$$bucket" -');
    expect(init).toContain('<AllowedOrigin>%s</AllowedOrigin>');
    expect(init).toMatch(/"\$\$APP_URL" \|\s*rc bucket cors set "\$\$bucket" -/);
    expect(init).not.toMatch(/set -[a-z]*x|echo.*SECRET/);
  });
});

describe('deploy Caddy Admin routes', () => {
  it('forwards Operations and Audit Log deep links to the Admin app', () => {
    const caddy = readFileSync(path.join(deployDirectory, 'evidentia.caddy'), 'utf8');
    const frontendPaths = caddy.match(/^\s*@frontend path (.+)$/m)?.[1].split(/\s+/);

    expect(frontendPaths).toEqual(
      expect.arrayContaining(['/operations', '/operations/', '/audit-log', '/audit-log/']),
    );
  });
});

describe('deploy docker-compose optional Elasticsearch', () => {
  const {
    elasticsearch,
    'fts-search-reindex': reindex,
    'fts-search-sync': sync,
  } = compose.services;

  it('keeps every Elasticsearch service behind an opt-in profile so the default deployment is unchanged', () => {
    const profiled = Object.entries(compose.services).filter(([, service]) => service.profiles);
    expect(profiled.map(([name]) => name).sort()).toEqual([
      'elasticsearch',
      'fts-search-reindex',
      'fts-search-sync',
    ]);
    for (const [, service] of profiled) {
      expect(service.profiles!.every((profile) => ELASTICSEARCH_PROFILES.includes(profile))).toBe(
        true,
      );
    }
    expect(compose.services.lobe.depends_on).not.toHaveProperty('elasticsearch');
  });

  it('keeps the backfill and sync services usable against an external Elasticsearch', () => {
    // Only the `elasticsearch` profile starts the bundled node. `docker compose run` starts
    // dependencies, so a `depends_on: elasticsearch` here would build and start the local node
    // even when .env points at an external Elastic Cloud target.
    expect(elasticsearch.profiles).toEqual(['elasticsearch']);
    for (const service of [reindex, sync]) {
      expect(service.depends_on).not.toHaveProperty('elasticsearch');
      expect(service.depends_on?.postgresql.condition).toBe('service_healthy');
    }
  });

  it('builds a pinned official single-node image with ICU, persistence, and a health check', () => {
    // A checked-in Dockerfile keeps the Compose file parseable by older Compose releases;
    // `dockerfile_inline` would be rejected at parse time even with the profile disabled.
    expect(elasticsearch.build).toEqual({
      args: { ELASTICSEARCH_VERSION: expect.stringMatching(/^\d+\.\d+\.\d+$/) },
      context: './elasticsearch',
    });
    const version = elasticsearch.build!.args!.ELASTICSEARCH_VERSION;
    // The local tag carries the same version so bumping it triggers a rebuild on `up`.
    expect(elasticsearch.image).toBe(`lobehub-elasticsearch-icu:${version}`);
    expect(elasticsearchDockerfile).toContain(
      'FROM docker.elastic.co/elasticsearch/elasticsearch:${ELASTICSEARCH_VERSION}',
    );
    expect(elasticsearchDockerfile).toContain(
      'RUN bin/elasticsearch-plugin install --batch analysis-icu',
    );
    // No runtime plugin install: the entrypoint of the official image stays untouched.
    expect(elasticsearch.command).toBeUndefined();
    expect(elasticsearch.entrypoint).toBeUndefined();
    expect(elasticsearch.environment).toContain('discovery.type=single-node');
    expect(elasticsearch.environment).toContain('xpack.security.enabled=false');
    expect(elasticsearch.environment?.some((entry) => entry.startsWith('ES_JAVA_OPTS='))).toBe(
      true,
    );
    expect(elasticsearch.volumes).toContain('elasticsearch-data:/usr/share/elasticsearch/data');
    expect(compose.volumes).toHaveProperty('elasticsearch-data');
    expect(elasticsearch.healthcheck?.test.join(' ')).toContain('/_cluster/health');
  });

  it('never publishes the unauthenticated Elasticsearch port to the host', () => {
    expect(elasticsearch.ports).toBeUndefined();
    expect(reindex.ports).toBeUndefined();
    expect(sync.ports).toBeUndefined();
  });

  it('runs the app, migrations, backfill and continuous sync from the same configurable image', () => {
    expect(compose.services.lobe.image).toBe('${EVIDENTIA_IMAGE:-evidentia:local}');
    expect(compose.services.migrate.image).toBe(compose.services.lobe.image);
    expect(reindex.image).toBe(compose.services.lobe.image);
    expect(reindex.restart).toBe('no');
    // The image ENTRYPOINT is `/bin/node`, and `docker compose run <service> <args>` replaces the
    // whole command, so the script must live in the entrypoint for `run ... --apply` to work.
    expect(reindex.entrypoint).toEqual(['/bin/node', '/app/fts-search-elasticsearch-reindex.cjs']);
    expect(reindex.command).toEqual(['--status']);
    expect(reindex.environment).toContain('ES_REINDEX_STATE_DIR=/app/.elasticsearch-reindex');
    expect(reindex.volumes).toContain('fts-search-reindex-state:/app/.elasticsearch-reindex');
    expect(compose.services.lobe.volumes).toContain(
      'fts-search-reindex-state:/app/.elasticsearch-reindex',
    );
    expect(compose.volumes).toHaveProperty('fts-search-reindex-state');
    // The image pre-creates the checkpoint mountpoint so the named volume inherits nextjs ownership.
    expect(dockerfile).toContain('mkdir -p /app/.elasticsearch-reindex');
    expect(compose.services.lobe.environment).toContain(
      'ES_REINDEX_STATE_DIR=/app/.elasticsearch-reindex',
    );

    expect(sync.image).toBe(compose.services.lobe.image);
    expect(sync.restart).toBe('always');
    expect(sync.entrypoint).toEqual(['/bin/node', '/app/fts-search-elasticsearch-sync.cjs']);
    expect(sync.command).toEqual([
      '--max-steps=8',
      '--interval-seconds=${FTS_SEARCH_SYNC_INTERVAL_SECONDS:-15}',
      '--yes',
    ]);
    expect(sync.environment).toContain('FTS_SEARCH_SYNC_ENABLED=true');
    expect(sync.environment).toContain('MIGRATION_DB=1');
    // Compose's default 10s grace period would SIGKILL a drain step in flight.
    expect(sync.stop_grace_period).toBe('2m');
    expect(dockerfile).toContain('COPY --from=builder /app/runtime-scripts/ /app/');
    expect(dockerfile).toContain('fts-search-elasticsearch-sync=scripts/elasticsearchSync/cli.ts');
    expect(compose.services.lobe.healthcheck.test).toEqual([
      'CMD',
      '/bin/node',
      '/app/readiness.cjs',
    ]);
  });

  it('never switches the search provider on behalf of the operator', () => {
    for (const service of [elasticsearch, reindex, sync, compose.services.lobe]) {
      expect(
        service.environment?.some((entry) => entry.startsWith('FTS_SEARCH_PROVIDER=')),
      ).toBeFalsy();
    }
    for (const envExample of envExamples) {
      expect(envExample).not.toMatch(/^FTS_SEARCH_PROVIDER=/m);
    }
  });

  it('documents the explicit insecure in-network mode in both env examples without exposing a key', () => {
    for (const envExample of envExamples) {
      expect(envExample).toContain('# COMPOSE_PROFILES=elasticsearch\n');
      expect(envExample).toContain('# COMPOSE_PROFILES=elasticsearch,elasticsearch-sync\n');
      expect(envExample).toContain('# ES_URL=http://elasticsearch:9200\n');
      expect(envExample).toContain('# ES_ALLOW_INSECURE_HTTP=true\n');
      expect(envExample).toContain('# ES_INDEX_NAMESPACE=lobehub\n');
      expect(envExample).not.toMatch(/^#?\s*ES_API_KEY=/m);
      // Every optional line stays commented so the default deployment ignores the whole block.
      expect(envExample).not.toMatch(/^(COMPOSE_PROFILES|ES_[A-Z_]+)=/m);
    }
  });
});

describe('deploy docker-compose first start', () => {
  it('reports PostgreSQL healthy only once it accepts TCP connections', () => {
    // First-time initialization runs a temporary server on the Unix socket only. A socket probe
    // passed there, LobeHub started early, and its migrations failed with ECONNREFUSED until the
    // container had restarted several times.
    const { healthcheck } = compose.services.postgresql;

    expect(healthcheck?.test.join(' ')).toContain('pg_isready -U postgres -h 127.0.0.1');
    expect(healthcheck?.start_period).toBe('60s');
  });

  it('preloads every library the ParadeDB first-start bootstrap needs', () => {
    // The image bootstrap runs CREATE EXTENSION pg_cron under `set -e`. Preloading only pg_search
    // aborted initialization, the container restarted, and the first `docker compose up` failed
    // with "container lobe-postgres is unhealthy" before LobeHub started.
    const preload = compose.services.postgresql
      .command!.find((argument) => argument.startsWith('shared_preload_libraries='))!
      .split('=')[1]
      .split(',');

    expect(preload).toEqual(expect.arrayContaining(['pg_search', 'pg_cron', 'pg_stat_statements']));
  });
});

describe('gateway credentials', () => {
  it('passes only the public key to the gateway container', () => {
    const { gateway } = compose.services;

    expect(gateway.environment).toContain('JWKS_PUBLIC_KEY=${JWKS_PUBLIC_KEY:-}');
    expect(gateway.environment?.join('\n')).not.toMatch(/\$\{JWKS_KEY\b/);
    for (const envExample of envExamples) {
      expect(envExample).toContain('JWKS_PUBLIC_KEY=YOUR_JWKS_PUBLIC_KEY\n');
    }
  });
});

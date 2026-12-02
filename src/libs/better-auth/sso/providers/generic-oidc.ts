import { authEnv } from '@/envs/auth';

import { type GenericProviderDefinition } from '../types';
import { buildOidcConfig, getStringClaim } from '../utils';

const provider: GenericProviderDefinition<{
  AUTH_GENERIC_OIDC_ID: string;
  AUTH_GENERIC_OIDC_ISSUER: string;
  AUTH_GENERIC_OIDC_SECRET: string;
}> = {
  build: (env) =>
    buildOidcConfig({
      clientId: env.AUTH_GENERIC_OIDC_ID,
      clientSecret: env.AUTH_GENERIC_OIDC_SECRET,
      issuer: env.AUTH_GENERIC_OIDC_ISSUER,
      overrides: {
        /**
         * Mirror NextAuth's fallback that prefers name -> username -> email so Better Auth never
         * fails with name_is_missing when upstream profiles only expose username/email fields.
         */
        mapProfileToUser: (profile) => ({
          name: getStringClaim(
            profile.name,
            profile.username,
            profile.email,
            profile.id?.toString(),
          ),
        }),
      },
      providerId: 'generic-oidc',
    }),
  checkEnvs: () => {
    return !!(
      authEnv.AUTH_GENERIC_OIDC_ID &&
      authEnv.AUTH_GENERIC_OIDC_SECRET &&
      authEnv.AUTH_GENERIC_OIDC_ISSUER
    )
      ? {
          AUTH_GENERIC_OIDC_ID: authEnv.AUTH_GENERIC_OIDC_ID,
          AUTH_GENERIC_OIDC_ISSUER: authEnv.AUTH_GENERIC_OIDC_ISSUER,
          AUTH_GENERIC_OIDC_SECRET: authEnv.AUTH_GENERIC_OIDC_SECRET,
        }
      : false;
  },
  id: 'generic-oidc',
  type: 'generic',
};

export default provider;

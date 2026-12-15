// @vitest-environment node
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { expect, it } from 'vitest';

import { lambdaRouter } from './index';

it('serves cold lazy namespaces in one HTTP batch with their own access rules', async () => {
  const endpoint = '/trpc/lambda';
  const path =
    'config.getDefaultAgentConfig,auth.getScope,admin.status,personalChatApi.getSettings,config.getDefaultAgentConfig';
  const response = await fetchRequestHandler({
    createContext: () => ({ userId: null }),
    endpoint,
    req: new Request(`http://localhost${endpoint}/${path}?batch=1`),
    router: lambdaRouter,
  });

  expect(response.status).toBe(207);
  const [first, protectedProcedure, adminStatus, personalSettings, second] = await response.json();
  expect(first.result.data.json).toBeDefined();
  expect(second.result).toEqual(first.result);
  expect(protectedProcedure.error.json.data.code).toBe('UNAUTHORIZED');
  expect(adminStatus.error.json.data.code).toBe('UNAUTHORIZED');
  expect(personalSettings.error.json.data.code).toBe('UNAUTHORIZED');
}, 30_000);

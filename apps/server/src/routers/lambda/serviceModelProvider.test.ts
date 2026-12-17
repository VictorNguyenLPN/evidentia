// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { UserModel } from '@/database/models/user';
import { aiModels, aiProviders, serviceModelRecommendations, users } from '@/database/schemas';
import { updateManagedProviderOrder } from '@/server/services/managedAi';
import { resolveScopedServiceModel } from '@/server/services/systemAgent/serviceModels';

import { adminRouter } from './admin';
import { aiProviderRouter } from './aiProvider';
import { settingsRouter } from './user/settings';

const getServerDB = vi.hoisted(() => vi.fn());
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB }));

const adminId = 'service-model-provider-test-admin';
const userId = 'service-model-provider-test-user';
const model = 'service-model-provider-test-model';
const google = { model, provider: 'service-model-test-google' };
const openrouter = { model, provider: 'service-model-test-openrouter' };
const providerIds = [google.provider, openrouter.provider];
const role = 'flash';
let db: Awaited<ReturnType<typeof getTestDB>>;

beforeAll(async () => {
  db = await getTestDB();
  getServerDB.mockResolvedValue(db);
  await db.insert(users).values([{ id: adminId, role: 'admin' }, { id: userId }]);
  await db.insert(aiProviders).values([
    { enabled: true, id: google.provider, name: 'Google fixture', sort: 0, source: 'custom' },
    {
      enabled: true,
      id: openrouter.provider,
      name: 'OpenRouter fixture',
      sort: 1,
      source: 'custom',
    },
  ]);
  await db
    .insert(aiModels)
    .values(
      providerIds.map((providerId) => ({ enabled: true, id: model, providerId, type: 'chat' })),
    );
});

afterAll(async () => {
  if (!db) return;
  await db
    .delete(serviceModelRecommendations)
    .where(
      and(eq(serviceModelRecommendations.role, role), eq(serviceModelRecommendations.model, model)),
    );
  await db.delete(aiModels).where(inArray(aiModels.providerId, providerIds));
  await db.delete(aiProviders).where(inArray(aiProviders.id, providerIds));
  await db.delete(users).where(inArray(users.id, [adminId, userId]));
});

it('keeps the Admin provider and routes user model preferences in provider order', async () => {
  const admin = adminRouter.createCaller({ userId: adminId });
  const user = settingsRouter.createCaller({ userId });

  await db.insert(serviceModelRecommendations).values({ model, role });
  const before = await admin.serviceModelRecommendations();
  expect(before.roles.find((item) => item.role === role)?.selection).toEqual({
    model,
    provider: google.provider,
  });

  await admin.setServiceModelRecommendation({ role, selection: google });
  expect(
    (await admin.serviceModelRecommendations()).roles.find((item) => item.role === role)?.selection,
  ).toEqual(google);
  await expect(resolveScopedServiceModel(db, userId, role)).resolves.toEqual(google);

  await user.updateServiceModelRoles({ roles: { [role]: openrouter }, workspaceId: null });
  expect((await new UserModel(db, userId).getUserSettings())?.systemAgent?.roles?.flash).toEqual({
    model,
    provider: 'evidentia',
  });

  await updateManagedProviderOrder(db, [
    { id: openrouter.provider, sort: 0 },
    { id: google.provider, sort: 1 },
  ]);
  await expect(resolveScopedServiceModel(db, userId, role)).resolves.toEqual(openrouter);
  expect(
    (await admin.serviceModelRecommendations()).roles.find((item) => item.role === role)?.selection,
  ).toEqual(google);

  await user.updateServiceModelRoles({ roles: { [role]: null }, workspaceId: null });
  await expect(resolveScopedServiceModel(db, userId, role)).resolves.toEqual(google);
});

it('persists the provider routing switch for admins and rejects non-admin changes', async () => {
  const admin = adminRouter.createCaller({ userId: adminId });
  const member = adminRouter.createCaller({ userId });
  await expect(admin.providerRouting()).resolves.toEqual({ enabled: false });
  await expect(member.providerRouting()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(member.setProviderRouting({ enabled: true })).rejects.toMatchObject({
    code: 'FORBIDDEN',
  });

  try {
    await admin.setProviderRouting({ enabled: true });
    const nextSession = adminRouter.createCaller({ userId: adminId });
    await expect(nextSession.providerRouting()).resolves.toEqual({ enabled: true });
  } finally {
    await admin.setProviderRouting({ enabled: false });
  }
  await expect(admin.providerRouting()).resolves.toEqual({ enabled: false });
});

it('protects a recommended provider until a replacement is set', async () => {
  const admin = adminRouter.createCaller({ userId: adminId });
  const providers = aiProviderRouter.createCaller({ userId: adminId });
  await admin.setServiceModelRecommendation({ role, selection: google });
  await expect(
    providers.toggleProviderEnabled({ enabled: false, id: google.provider }),
  ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
  expect((await admin.routingPreview(google)).pinned).toEqual([google.provider]);

  await admin.setServiceModelRecommendation({ role, selection: openrouter });
  try {
    await providers.toggleProviderEnabled({ enabled: false, id: google.provider });
    expect((await admin.routingPreview(google)).pinned).toEqual([]);
  } finally {
    await providers.toggleProviderEnabled({ enabled: true, id: google.provider });
  }
});

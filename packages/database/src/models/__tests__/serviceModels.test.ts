// @vitest-environment node
import { ActivityTypeEnum, LayersEnum } from '@lobechat/types';
import { beforeAll, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import { users } from '../../schemas';
import { UserModel } from '../user';
import { UserMemoryModel } from '../userMemory';

const db = await getTestDB();
const userId = 'service-model-test-user';
const otherUserId = 'service-model-test-other-user';

beforeAll(async () => {
  await db
    .insert(users)
    .values([{ id: userId }, { id: otherUserId }])
    .onConflictDoNothing();
});

it('merges independent role writes and preserves them during an older settings update', async () => {
  const user = new UserModel(db, userId);
  const auditor = { model: 'vision', provider: 'google' };
  const executor = { model: 'execution', provider: 'custom' };
  await Promise.all([
    user.mergeServiceModelRoles({ auditor }),
    user.mergeServiceModelRoles({ executor, flash: null }),
  ]);
  await user.updateSetting({ systemAgent: { followUpAction: { enabled: false } } });

  expect((await user.getUserSettings())?.systemAgent).toMatchObject({
    followUpAction: { enabled: false },
    roles: { auditor, executor, flash: null },
  });
});

it('filters cosine search by model and user and makes a re-embedded row searchable', async () => {
  const vector = Array.from({ length: 1024 }, (_, index) => (index === 0 ? 1 : 0));
  const memory = new UserMemoryModel(db, userId);
  const oldModel = memory.withEmbeddingModelKey('old-provider-model');
  const newModel = memory.withEmbeddingModelKey('new-provider-model');
  const insert = (model: UserMemoryModel, narrative: string) =>
    model.createActivityMemory({
      activity: {
        capturedAt: new Date(),
        narrative,
        narrativeVector: vector,
        status: 'completed',
        timezone: 'UTC',
        type: ActivityTypeEnum.Other,
      },
      capturedAt: new Date(),
      memoryLayer: LayersEnum.Activity,
      summary: narrative,
    });

  const before = await insert(oldModel, 'Old vector');
  const after = await insert(newModel, 'Current vector');
  await insert(
    new UserMemoryModel(db, otherUserId).withEmbeddingModelKey('new-provider-model'),
    'Another user',
  );

  expect((await newModel.searchActivities({ embedding: vector })).map((row) => row.id)).toEqual([
    after.activity.id,
  ]);

  await newModel.updateActivityVectors(before.activity.id, { narrativeVector: vector });
  expect((await newModel.searchActivities({ embedding: vector })).map((row) => row.id)).toEqual(
    expect.arrayContaining([before.activity.id, after.activity.id]),
  );
});

import {
  consumePairingRequest,
  createOrGetPairingRequest,
  type CreatePairingResult,
  deletePairingRequest,
  type PairingApplicant,
  type PairingEntry,
  peekPairingRequest,
  releasePairingClaim,
} from '@/server/services/bot/dmPairingStore';

import { getRawRuntimeRedisClient } from './client';

/** DM pairing requests, claim locks and capacity limits keyed per bot. */
export const botPairing = {
  async createOrGetRequest(params: {
    applicant: PairingApplicant;
    applicationId: string;
    platform: string;
  }): Promise<CreatePairingResult> {
    return createOrGetPairingRequest({
      ...params,
      redis: getRawRuntimeRedisClient(),
    });
  },

  async peekRequest(params: {
    applicationId: string;
    code: string;
    platform: string;
  }): Promise<PairingEntry | null> {
    return peekPairingRequest({
      ...params,
      redis: getRawRuntimeRedisClient(),
    });
  },

  async releaseClaim(params: {
    applicationId: string;
    code: string;
    platform: string;
  }): Promise<void> {
    await releasePairingClaim({
      ...params,
      redis: getRawRuntimeRedisClient(),
    });
  },

  async deleteRequest(params: {
    applicantUserId: string;
    applicationId: string;
    code: string;
    platform: string;
  }): Promise<void> {
    await deletePairingRequest({
      ...params,
      redis: getRawRuntimeRedisClient(),
    });
  },

  async consumeRequest(params: {
    applicationId: string;
    code: string;
    platform: string;
  }): Promise<PairingEntry | null> {
    return consumePairingRequest({
      ...params,
      redis: getRawRuntimeRedisClient(),
    });
  },
};

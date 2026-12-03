import { serverDB } from '../../core/dbAdaptor';
import { FtsSearchSyncOutboxRepository } from '.';

/** Application singleton kept separate so standalone tooling can import the repository class. */
export const ftsSearchSyncOutboxRepository = new FtsSearchSyncOutboxRepository(serverDB);

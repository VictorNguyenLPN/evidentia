import path from 'node:path';

import dotenv from 'dotenv';
import dotenvExpand from 'dotenv-expand';

export const loadDevelopmentEnv = (
  environment: NodeJS.ProcessEnv = process.env,
  directory = process.cwd(),
) => {
  const mode = environment.NODE_ENV || 'development';
  const shell = { ...environment };
  const { parsed } = dotenv.config({
    override: true,
    path: ['.env', `.env.${mode}`, `.env.${mode}.local`].map((file) => path.join(directory, file)),
    processEnv: {},
    quiet: true,
  });
  if (!parsed) return;

  const expanded = dotenvExpand.expand({ parsed, processEnv: { ...parsed, ...shell } });
  Object.assign(environment, expanded.parsed, shell);
};

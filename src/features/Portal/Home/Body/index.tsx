import { Flexbox } from '@lobehub/ui';

import { Files } from './Files';
import { Artifacts as Plugins } from './Plugins';

const Home = () => {
  return (
    <Flexbox gap={12} height={'100%'}>
      <Files />
      <Plugins />
    </Flexbox>
  );
};

export { Home };

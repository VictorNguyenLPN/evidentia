import { SurfaceSkeleton } from '@/components/Skeleton/Surface';
import { dynamic } from '@/libs/next/dynamic';

const NewAPI = dynamic(() => import('./newapi').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const OpenAI = dynamic(() => import('./openai').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const VertexAI = dynamic(() => import('./vertexai').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const GitHub = dynamic(() => import('./github').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const Ollama = dynamic(() => import('./ollama').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const Unsloth = dynamic(() => import('./unsloth').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const ComfyUI = dynamic(() => import('./comfyui').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const Cloudflare = dynamic(() => import('./cloudflare').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const DoubaoSpeech = dynamic(() => import('./doubaospeech').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const Bedrock = dynamic(() => import('./bedrock').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const AzureAI = dynamic(() => import('./azureai').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const Azure = dynamic(() => import('./azure').then((m) => ({ default: m.Page })), {
  loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
  ssr: false,
});
const ProviderGrid = dynamic(
  () => import('../(list)/ProviderGrid').then((m) => ({ default: m.List })),
  {
    loading: () => <SurfaceSkeleton header={false} variant={'grid'} />,
    ssr: false,
  },
);
const DefaultPage = dynamic(
  () => import('./default/ProviderDetialPage').then((m) => ({ default: m.ProviderDetialPage })),
  {
    loading: () => <SurfaceSkeleton header={false} variant={'form'} />,
    ssr: false,
  },
);

type ProviderDetailPageProps = {
  id?: string | null;
  onProviderSelect: (provider: string) => void;
  showPriority?: boolean;
};

const ProviderDetailPage = (props: ProviderDetailPageProps) => {
  const { id, onProviderSelect, showPriority } = props;

  switch (id) {
    case 'all': {
      return <ProviderGrid showPriority={showPriority} onProviderSelect={onProviderSelect} />;
    }
    case 'azure': {
      return <Azure />;
    }
    case 'azureai': {
      return <AzureAI />;
    }
    case 'bedrock': {
      return <Bedrock />;
    }
    case 'cloudflare': {
      return <Cloudflare />;
    }
    case 'comfyui': {
      return <ComfyUI />;
    }
    case 'doubaospeech': {
      return <DoubaoSpeech />;
    }
    case 'github': {
      return <GitHub />;
    }
    case 'ollama': {
      return <Ollama />;
    }
    case 'newapi': {
      return <NewAPI />;
    }
    case 'openai': {
      return <OpenAI />;
    }
    case 'vertexai': {
      return <VertexAI />;
    }
    case 'unsloth': {
      return <Unsloth />;
    }
    default: {
      return <DefaultPage id={id} />;
    }
  }
};

export { ProviderDetailPage };

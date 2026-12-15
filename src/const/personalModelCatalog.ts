import type { AiFullModelCard } from 'model-bank/aiModel';
import anthropicModels from 'model-bank/anthropic';
import googleModels from 'model-bank/google';
import groqModels from 'model-bank/groq';
import openaiModels from 'model-bank/openai';
import openrouterModels from 'model-bank/openrouter';

import type { PersonalChatProvider, PersonalModelRole } from './personalChatApi';

const models: Record<PersonalChatProvider, AiFullModelCard[]> = {
  anthropic: anthropicModels,
  google: googleModels,
  groq: groqModels,
  openai: openaiModels,
  openrouter: openrouterModels,
};

export const getPersonalBuiltinCatalog = (provider: PersonalChatProvider) => models[provider];

export const personalModelSupportsRole = (model: AiFullModelCard, role: PersonalModelRole) => {
  if (role === 'embedding') return model.type === 'embedding';
  if (role === 'decision')
    return (
      model.type === 'decision' || (model.type === 'chat' && !!model.abilities?.structuredOutput)
    );
  return model.type === 'chat';
};

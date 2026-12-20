import { createContext } from 'react';

export const LIKE_REACTION = '👍';

export interface AnswerActionsOptions {
  retry?: (answerId: string) => Promise<void>;
  setLiked?: (answerId: string, userId: string, liked: boolean) => void;
}

export const AnswerActionsContext = createContext<AnswerActionsOptions | null>(null);

import AnthropicRoutes from './anthropic.route';
import ApiKeysRoutes from './api-keys.route';
import AudioRoutes from './audio.route';
import ChatRoutes from './chat.route';
import DocumentsRoutes from './documents.route';
import EvalRoutes from './eval.route';
import FileRoutes from './files.route';
import GenerationsRoutes from './generations.route';
import ImagesRoutes from './images.route';
import KnowledgeBasesRoutes from './knowledge-bases.route';
import McpServersRoutes from './mcp-servers.route';
import MemoriesRoutes from './memories.route';
import MessageTranslationsRoutes from './message-translations.route';
import MessagesRoutes from './messages.route';
import ModelsRoutes from './models.route';
import NotificationsRoutes from './notifications.route';
import ObjectsRoutes from './objects.route';
import OpenAIRoutes from './openai.route';
import PermissionsRoutes from './permissions.route';
import { PluginsRoutes } from './plugins.route';
import ProvidersRoutes from './providers.route';
import PushTokenRoutes from './push-tokens.route';
import ResponsesRoutes from './responses.route';
import RolesRoutes from './roles.route';
import TextRoutes from './text.route';
import TopicsRoutes from './topics.route';
import UsageRoutes from './usage.route';
import UsersRoutes from './users.route';
import VideosRoutes from './videos.route';

export default {
  'anthropic': AnthropicRoutes,
  'api-keys': ApiKeysRoutes,
  'audio': AudioRoutes,
  'chat': ChatRoutes,
  'documents': DocumentsRoutes,
  'eval': EvalRoutes,
  'plugins': PluginsRoutes,
  'files': FileRoutes,
  'knowledge-bases': KnowledgeBasesRoutes,
  'mcp-servers': McpServersRoutes,
  'memories': MemoriesRoutes,
  'message-translations': MessageTranslationsRoutes,
  'messages': MessagesRoutes,
  'models': ModelsRoutes,
  'notifications': NotificationsRoutes,
  'openai': OpenAIRoutes,
  'permissions': PermissionsRoutes,
  'providers': ProvidersRoutes,
  'push-tokens': PushTokenRoutes,
  'responses': ResponsesRoutes,
  'roles': RolesRoutes,
  'topics': TopicsRoutes,
  'users': UsersRoutes,
  'usage': UsageRoutes,
  'generations': GenerationsRoutes,
  'images': ImagesRoutes,
  'videos': VideosRoutes,
  'text': TextRoutes,
  'objects': ObjectsRoutes,
};

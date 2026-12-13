const { defineConfig } = require('@lobehub/i18n-cli');

module.exports = defineConfig({
  entry: 'locales/en-US',
  entryLocale: 'en-US',
  output: 'locales',
  outputLocales: ['zh-CN', 'vi-VN'],
  reference: [
    'These are UI strings for Evidentia, a Vietnamese legal AI CS capstone project.',
    '',
    'Rules for every locale:',
    '- Use exactly one translation per product concept across the whole locale.',
    '  Never alternate between synonyms for the same English term.',
    '- "Agent" and "Assistant" are two distinct concepts here and must not share',
    '  a translation.',
    '- Keep every interpolation variable ({{like_this}}) and tag exactly as it',
    '  appears in the source: same names, same count. Never add a variable the',
    '  source does not have, and never drop one it does.',
    '- Leave product and brand names untranslated: Evidentia, Evid AI, Claude Code,',
    '  Codex, OpenAI, Azure, GitHub, MCP, Agent Signal.',
  ].join('\n'),
  temperature: 0,
  saveImmediately: true,
  modelName: 'deepseek-flash',
  experimental: {
    jsonMode: true,
  },
});

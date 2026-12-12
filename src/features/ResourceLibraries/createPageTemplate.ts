import { $createHeadingNode, HeadingNode } from '@lexical/rich-text';
import { $createTextNode, $getRoot, createEditor } from 'lexical';

export const createPageTemplate = (title: string) => {
  const editor = createEditor({ nodes: [HeadingNode] });
  editor.update(
    () => {
      $getRoot().append($createHeadingNode('h1').append($createTextNode(title)));
    },
    { discrete: true },
  );

  return { content: `# ${title}`, editorData: JSON.stringify(editor.getEditorState().toJSON()) };
};

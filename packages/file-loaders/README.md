# @lobechat/file-loaders

Load a file from a local path and extract its text for previews and indexing. This is a private workspace package.

```ts
import { loadFile } from '@lobechat/file-loaders';

const document = await loadFile('/path/to/document.pdf');
```

| Input                                          | How it is represented                                  |
| ---------------------------------------------- | ------------------------------------------------------ |
| Text, Markdown, CSV, JSON, XML, YAML, and HTML | Text extracted by the selected loader                  |
| PDF and Word                                   | Document text and available structure                  |
| Excel and PowerPoint                           | A worksheet or slide per logical page                  |
| Jupyter Notebook                               | Markdown per cell, with placeholders for large outputs |

The result contains file-level content and metadata. Logical pages can carry metadata such as page, sheet, or slide numbers. [File loader](src/loadFile.ts) · [Result types](src/types.ts)

When changing a loader, add or reuse a small sample for the format and check both text and metadata. [Loader tests](src/loadFile.test.ts)

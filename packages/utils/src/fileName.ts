/** Get the filename used for format detection from a numbered library title. */
export const stripFileNameIndex = (name: string): string =>
  name.replace(/ \((?:[2-9]|[1-9]\d+)\)$/, '');

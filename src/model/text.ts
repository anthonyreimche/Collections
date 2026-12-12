// Text the model writes for people: English by default, or through the
// translator the caller hands it (api.i18n.t), which looks the English up as
// its key.

export type Translate = (key: string, values?: Readonly<Record<string, string | number>>) => string;

/** The English itself, its `{name}` placeholders filled. */
export const english: Translate = (key, values) =>
  key.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

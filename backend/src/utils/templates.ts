export type TemplateData = Record<string, unknown>;

export function renderTemplate(source: string, data: TemplateData): string {
  const names = Object.keys(data);
  const render = new Function(...names, 'return `' + source + '`;');
  return String(render(...names.map((name) => data[name])));
}

export function listPlaceholders(source: string): string[] {
  const found = new Set<string>();
  const pattern = /\$\{\s*([a-zA-Z_][\w.]*)\s*\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) found.add(match[1]);
  return [...found];
}

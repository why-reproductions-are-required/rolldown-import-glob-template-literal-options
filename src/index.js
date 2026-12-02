const templateImport = import.meta.glob(`./data/*.json`, { eager: true, import: `default` });
const stringImport = import.meta.glob('./data/*.json', { eager: true, import: 'default' });

const templateQuery = import.meta.glob('./data/*.json', {
  eager: true,
  query: `?raw`,
  import: 'default',
});
const stringQuery = import.meta.glob('./data/*.json', {
  eager: true,
  query: '?raw',
  import: 'default',
});

function inspectImport(mods) {
  const [mod] = Object.values(mods);
  const result = {
    hasDefaultKey: 'default' in mod,
    extensible: Object.isExtensible(mod),
  };
  try {
    mod.id = 'x';
    result.assignment = 'ok';
  } catch (error) {
    result.assignment = `${error.name}: ${error.message}`;
  }
  return result;
}

function inspectQuery(mods) {
  const [value] = Object.values(mods);
  return { type: typeof value };
}

export function check() {
  return {
    import: {
      'import: `default`': inspectImport(templateImport),
      "import: 'default'": inspectImport(stringImport),
    },
    query: {
      'query: `?raw`': inspectQuery(templateQuery),
      "query: '?raw'": inspectQuery(stringQuery),
    },
  };
}

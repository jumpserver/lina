let formatterPromise

export function loadFormatter() {
  if (!formatterPromise) {
    formatterPromise = Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/html'),
      import('prettier/plugins/markdown')
    ]).catch((error) => {
      formatterPromise = null
      throw error
    })
  }
  return formatterPromise
}

export async function formatBodySource(source, format) {
  const [prettier, htmlPlugin, markdownPlugin] = await loadFormatter()
  return prettier.format(source, {
    parser: format,
    plugins: [htmlPlugin, markdownPlugin],
    tabWidth: 2,
    useTabs: false,
    htmlWhitespaceSensitivity: 'css',
    bracketSameLine: true,
    proseWrap: 'preserve',
    embeddedLanguageFormatting: 'off',
    endOfLine: 'auto'
  })
}

export function certificateClearAction(vm, url, field) {
  return (context) =>
    context.runFieldAction({
      fields: [field],
      perform: async () => {
        const result = await vm.$axios.post(url, { field }, { disableFlashErrorMsg: true })
        if (result?.cleared !== true) throw new Error(vm.$t('SettingsCertificate.ClearFailed'))
        return { [field]: { content: '', filename: '', summary: null } }
      }
    })
}

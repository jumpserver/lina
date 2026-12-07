<template>
  <GenericCreateUpdatePage ref="createUpdatePage" v-bind="config" />
</template>

<script>
import { ElMessageBox } from 'element-plus'
import { Select2 } from '@/components/Form/FormFields'
import { GenericCreateUpdatePage } from '@/layout/components'
import SecretInput from './SecretInput.vue'

export default {
  name: 'PersonalCredentialCreateUpdate',
  components: {
    GenericCreateUpdatePage
  },
  data() {
    const vm = this
    const secretInputContext = {
      secretType: 'password'
    }
    return {
      currentVersion: null,
      credentialProtocolChoices: [],
      selectedAssetId: null,
      secretInputContext,
      config: {
        url: '/api/v1/accounts/personal-asset-credentials/',
        initial: {
          secret_type: 'password',
          is_active: true
        },
        fields: [
          [this.$t('Basic'), ['asset', 'username', 'secret_type', 'protocol']],
          [this.$t('Secret'), ['secret']],
          [this.$t('Other'), ['is_active', 'comment']]
        ],
        fieldsMeta: {
          is_active: {
            type: 'checkbox'
          },
          asset: {
            component: Select2,
            on: {
              input: ([value], updateForm) => this.loadAssetProtocols(value, updateForm),
              change: ([value], updateForm) => this.loadAssetProtocols(value, updateForm)
            },
            el: {
              multiple: false,
              ajax: {
                url: '/api/v1/perms/users/self/assets/',
                transformOption: (item) => ({
                  label: item.address ? `${item.name} (${item.address})` : item.name,
                  value: item.id
                })
              }
            }
          },
          protocol: {
            type: 'select',
            options: [],
            el: {}
          },
          secret_type: {
            on: {
              change: ([value]) => {
                secretInputContext.secretType = value
              }
            }
          },
          secret: {
            component: SecretInput,
            required: true,
            helpText: this.$t('PersonalCredentialSecretUpdateTip'),
            helpTextAsTip: false,
            rules: [
              {
                trigger: ['blur', 'change'],
                validator(rule, value, callback) {
                  if (vm.currentVersion === null && !value) {
                    callback(new Error(vm.$t('FieldRequiredError')))
                    return
                  }
                  callback()
                }
              }
            ],
            el: {
              autocomplete: 'new-password',
              context: secretInputContext
            }
          },
          comment: {
            el: {
              type: 'textarea'
            }
          }
        },
        encryptedFields: ['secret'],
        hasDetailInMsg: false,
        hasSaveContinue: false,
        submitMethod: (form) => (form.action === 'update' ? 'patch' : 'post'),
        afterGetRemoteMeta(meta) {
          vm.credentialProtocolChoices = meta.protocol?.choices || []
          const options = vm.config.fieldsMeta.protocol.options
          options.splice(
            0,
            options.length,
            ...vm.credentialProtocolChoices.filter(
              (p) => p.value !== 'svnc' || vm.currentVersion !== null
            )
          )
        },
        afterGetFormValue(value) {
          vm.currentVersion = value.version ?? null
          secretInputContext.secretType =
            value.secret_type?.value || value.secret_type || 'password'
          const isUpdate = vm.currentVersion !== null
          const asset = value.asset
          const assetId = asset?.id || asset?.value
          const assetName = asset?.name || asset?.label || assetId
          const assetLabel = asset?.address ? `${assetName} (${asset.address})` : assetName
          vm.config.fieldsMeta.asset.el = {
            ...vm.config.fieldsMeta.asset.el,
            disabled: isUpdate,
            ...(isUpdate && assetId
              ? {
                  ajax: {},
                  clearable: false,
                  options: [{ label: assetLabel, value: assetId }]
                }
              : {})
          }
          vm.config.fieldsMeta.secret.required = !isUpdate
          vm.config.fieldsMeta.protocol = {
            ...vm.config.fieldsMeta.protocol,
            el: {
              ...vm.config.fieldsMeta.protocol?.el,
              disabled: isUpdate
            }
          }
          return {
            ...value,
            secret: ''
          }
        },
        cleanFormValue(value) {
          const payload = { ...value }
          if (!payload.secret) {
            delete payload.secret
          }
          if (vm.currentVersion !== null) {
            delete payload.asset
            delete payload.protocol
            payload.expected_version = vm.currentVersion
          }
          return payload
        }
      }
    }
  },
  methods: {
    async loadAssetProtocols(asset, updateForm) {
      const assetId = asset?.id ?? asset?.value ?? asset ?? null
      if (this.currentVersion !== null || this.selectedAssetId === assetId) return
      this.selectedAssetId = assetId
      const options = this.config.fieldsMeta.protocol.options
      options.splice(0)
      updateForm?.({ protocol: '' })
      let choices = this.credentialProtocolChoices.filter((p) => p.value !== 'svnc')
      if (assetId) {
        const detail = await this.$axios.get(`/api/v1/perms/users/self/assets/${assetId}/`)
        if (this.selectedAssetId !== assetId) return
        const names = new Set(detail.permed_protocols.map((p) => p.name))
        choices = this.credentialProtocolChoices.filter((p) => names.has(p.value))
      }
      options.splice(0, options.length, ...choices)
      const preferred = choices.find((p) => p.value === 'ssh') || choices[0]
      updateForm?.({ protocol: preferred?.value || '' })
    },
    async beforeDrawerClose() {
      const isUpdate = this.currentVersion !== null
      const hasUnsavedChanges = this.$refs.createUpdatePage?.hasUnsavedChanges()
      if (!isUpdate || !hasUnsavedChanges) {
        return true
      }

      try {
        await ElMessageBox.confirm(
          this.$t('UnsavedChangesConfirmMessage'),
          this.$t('CloseConfirm'),
          {
            type: 'warning',
            confirmButtonText: this.$t('Close'),
            cancelButtonText: this.$t('Cancel')
          }
        )
        return true
      } catch {
        return false
      }
    }
  }
}
</script>

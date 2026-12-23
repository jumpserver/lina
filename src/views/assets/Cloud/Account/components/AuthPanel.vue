<template>
  <GenericCreateUpdateForm
    v-bind="settings"
    ref="form"
    class="form"
    @perform-finished="handlePerformFinished"
    @submit-success="handleSubmitSuccess"
  />
</template>

<script>
import { GenericCreateUpdateForm } from '@/layout/components'
import { getErrorResponseMsg } from '@/utils/common'
import { flashErrorMsg } from '@/utils/request'
import { ACCOUNT_PROVIDER_ATTRS_MAP, aliyun, encryptAttrsField } from '@/views/assets/Cloud/const'
import { RequiredChange, specialEmojiCheck } from '@/components/Form/DataForm/rules'
import { UploadKey } from '@/components'
import RegionPanel from './RegionPanel'

export default {
  name: 'AuthPanel',
  components: {
    GenericCreateUpdateForm
  },
  props: {
    provider: {
      type: String,
      default: () => ''
    },
    object: {
      type: Object,
      default: () => {}
    },
    origin: {
      type: String,
      default: ''
    }
  },
  data() {
    const vm = this
    const category =
      this.object?.category?.value || this.object?.category || this.$route.query.category || 'host'
    const isAliyunHost = this.provider === aliyun && category === 'host'

    function setFieldAttrs(provider) {
      const fieldsObject = {}
      const updateNotRequiredFields = [
        'access_key_secret',
        'client_secret',
        'password',
        'sc_password',
        'oc_password',
        'cert_file',
        'key_file',
        'public_key',
        'private_key'
      ]
      for (const item of ACCOUNT_PROVIDER_ATTRS_MAP[provider].attrs) {
        fieldsObject[item] = {
          rules: updateNotRequiredFields.includes(item) && vm.object?.id ? [] : [RequiredChange]
        }
      }
      return fieldsObject
    }

    return {
      attrsForm: null,
      submitType: 'auto',
      settings: {
        url: `/api/v1/xpack/cloud/accounts/`,
        labelWidth: '140px',
        fields: [
          [this.$t('Basic'), ['name']],
          [this.$t('Auth'), ['attrs']],
          [this.$t('Other'), isAliyunHost ? ['regions', 'sync_cloud_tags'] : ['regions']]
        ],
        fieldsMeta: {
          name: {
            rules: [RequiredChange, specialEmojiCheck]
          },
          attrs: {
            labelWidth: '140px',
            encryptedFields: ['access_key_secret'],
            el: {
              ref: (form) => {
                this.attrsForm = form
              }
            },
            fields: ACCOUNT_PROVIDER_ATTRS_MAP[this.provider].attrs,
            fieldsMeta: {
              // 必须放在最上面，下面特殊制定的字段才会覆盖默认
              ...setFieldAttrs(this.provider),
              service_account_key: {
                label: this.$t('ServerAccountKey'),
                rules: this.object?.id ? [] : [RequiredChange],
                component: UploadKey,
                el: {
                  toFormat: 'object'
                }
              },
              cert_file: {
                label: this.$t('Certificate'),
                component: UploadKey,
                el: {
                  toFormat: 'object'
                }
              },
              key_file: {
                label: this.$t('SecretKey'),
                component: UploadKey,
                el: {
                  toFormat: 'object'
                }
              },
              password: {
                rules: this.object?.id ? [] : [RequiredChange]
              },
              public_key: {
                label: this.$t('PublicKey'),
                rules: this.object?.id ? [] : [RequiredChange]
              },
              private_key: {
                label: this.$t('PrivateKey'),
                rules: this.object?.id ? [] : [RequiredChange]
              },
              project: {
                label: this.$t('Project')
              },
              hostname_prefix: {
                required: false,
                rules: []
              }
            }
          },
          sync_cloud_tags: {
            component: 'el-switch'
          },
          regions: {
            label: this.$tc('Region'),
            component: RegionPanel,
            el: {
              provider: this.provider,
              regions: this.object.task?.regions || [],
              getAuthInfo: () => {
                if (this.object?.id) {
                  return this.object.id
                }
                const form = this.$refs.form.$refs.form.dataForm
                form.$refs.form.validate()
                return form.getFormValue()['attrs']
              }
            }
          }
        },
        defaultButton: false,
        submitMethod: this.object?.id ? 'put' : 'post',
        moreButtons: [
          {
            title: this.$tc('Next'),
            type: 'primary',
            loading: false,
            hidden: this.object?.id,
            callback: (value, form, btn) => {
              this.submitForm(form, btn, 'manual')
            }
          },
          {
            title: this.$t('Confirm'),
            type: 'primary',
            loading: false,
            hidden: !this.object?.id,
            callback: (value, form, btn) => {
              this.submitForm(form, btn, 'update')
            }
          },
          {
            title: this.$tc('Cancel'),
            callback: () => {
              this.$emit('update:visible', false)
            }
          }
        ],
        getUrl: () => {
          const path = this.object?.id ? `${this.object.id}/` : ''
          const query = this.provider === aliyun ? `&category=${category}` : ''
          return `${vm.settings.url}${path}?provider=${this.provider}${query}`
        },
        performSubmit(values) {
          return this.$axios[this.method](this.iUrl, values, { disableFlashErrorMsg: true })
        },
        onPerformSuccess(res, method, formVm, addContinue) {
          formVm.$emit('submitSuccess', res)
          formVm.emitPerformSuccessMsg(method, res, addContinue)
        },
        onPerformError(error, method, formVm) {
          if (error.templateFollowCancelled) return
          const { response } = error
          const data = response?.data
          if (response?.status === 400 && data && typeof data === 'object') {
            const fieldErrors = {}
            const unhandled = {}
            for (const [name, value] of Object.entries(data)) {
              const isField = Object.hasOwn(vm.settings.fieldsMeta, name)
              const isGroupError =
                name === 'attrs' && (typeof value !== 'object' || Array.isArray(value))
              const target = isField && !isGroupError ? fieldErrors : unhandled
              target[name] = value
            }
            formVm.$refs.form.setErrors(fieldErrors)
            if (!Object.keys(data).length || Object.keys(unhandled).length) {
              vm.$message.error(getErrorResponseMsg(unhandled) || error.message)
            }
          } else if (!response) {
            vm.$message.error(getErrorResponseMsg(error) || error.message)
          } else if (
            response.status !== 401 &&
            !(response.status === 423 && data?.code === 'web_session_locked')
          ) {
            response.config.disableFlashErrorMsg = false
            flashErrorMsg({ response, error })
          }
          if (response) vm.$emit('performError', data)
        },
        afterGetFormValue(values) {
          if (isAliyunHost) {
            values.sync_cloud_tags = values.attrs?.sync_cloud_tags ?? false
          }
          return values
        },
        afterGetRemoteMeta: (meta) => {
          if (isAliyunHost) {
            const field = this.settings.fieldsMeta.sync_cloud_tags
            field.label = meta.attrs?.children?.sync_cloud_tags?.label
            field.hidden = () => !field.label
          }
          const attrs = this.settings.fieldsMeta.attrs
          for (const name of attrs.fields) {
            attrs.fieldsMeta[name].on = {
              input: () => {
                delete this.$refs.form.$refs.form.serverErrors.attrs?.[name]
              }
            }
          }
        },
        cleanFormValue(values) {
          const newValues = JSON.parse(JSON.stringify(values))
          newValues['attrs'] = encryptAttrsField(newValues.attrs)
          if (isAliyunHost) {
            newValues.attrs.sync_cloud_tags = newValues.sync_cloud_tags ?? false
          } else {
            delete newValues.attrs.sync_cloud_tags
          }
          delete newValues.sync_cloud_tags
          newValues['provider'] = vm.provider
          newValues['category'] = category
          return newValues
        },
        addContinue: true
      }
    }
  },
  methods: {
    async submitForm(form, btn, submitType) {
      try {
        await Promise.all([form.validate(), this.attrsForm.$refs.form.elForm.validate()])
      } catch {
        return
      }
      btn.loading = true
      this.$refs.form.$refs.form.dataForm.submitForm('form', false)
      this.submitType = submitType
    },
    handleSubmitSuccess(res) {
      if (this.submitType === 'manual') {
        this.$emit('update:object', res)
        this.$emit('update:active', 2)
      } else if (this.submitType === 'update') {
        setTimeout(() => {
          this.$emit('submitSuccess')
          this.$emit('update:visible', false)
        }, 500)
      }
    },
    handlePerformFinished() {
      for (const btn of this.settings.moreButtons) {
        btn.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.el-form-item.form-buttons) {
  text-align: right;
}

.form {
  // 以表单宽度作为容器查询的基准，使抽屉变窄时（即便在大屏下）也能触发响应式
  container-type: inline-size;
  margin-right: 0;

  :deep(form) {
    margin-right: 0;
    padding-right: 0;
    padding-bottom: 10px;
  }

  :deep(.el-form-item__label) {
    min-height: 30px;
    height: auto;
    align-items: center;
  }

  :deep(.el-form-item__label > span) {
    max-width: none;
    overflow: visible;
    white-space: normal;
    word-break: break-word;
    text-overflow: clip;
    line-height: 1.35;
  }

  :deep(.el-form-item-attrs) {
    .el-form-item__content {
      min-width: 0;
    }
  }

  :deep(.el-form-item-regions) {
    .el-form-item__label,
    .el-form-item__content {
      min-height: 30px;
    }

    .el-form-item__content {
      justify-content: center;
      gap: 0;
    }
  }

  // 正常宽度下：输入框设最小宽度兜底，避免被压缩到无法使用
  :deep(.el-form-item__content) {
    .el-input,
    .el-select,
    .el-cascader,
    .el-input-number {
      min-width: 180px;
    }
  }

  // 容器变窄时：label 移到输入框上方，输入框占满整行，保证可用宽度
  @mixin compact-auth-form {
    :deep(.el-form-item) {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }

    :deep(.el-form-item__label-wrap),
    :deep(.el-form-item__label) {
      width: 100% !important;
      flex: 0 0 auto !important;
      justify-content: flex-start;
      text-align: left;
    }

    :deep(.el-form-item__content) {
      width: 100%;
      margin-left: 0 !important;

      .el-input,
      .el-select,
      .el-cascader,
      .el-input-number {
        width: 100%;
        min-width: 0;
      }
    }

    // 子表单（认证设置）内部同步切换为 label-top
    :deep(.sub-form .el-form-item__label-wrap) {
      margin-left: 0 !important;
    }
  }

  @container (max-width: 480px) {
    @include compact-auth-form;
  }

  @supports not (container-type: inline-size) {
    @include compact-auth-form;
  }
}
</style>

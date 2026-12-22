<template>
  <Page v-bind="$attrs">
    <TwoCol class="profile-cards">
      <DetailCard :items="detailCardItems" class="profile-details" />
      <template #right>
        <QuickActions
          icon="nav-shield"
          class="profile-auth-actions"
          :actions="authQuickActions"
          :title="$tc('AuthSettings')"
          type="primary"
        />
        <QuickActions
          icon="nav-bell"
          :actions="notificationActions"
          :title="$tc('NotificationConfiguration')"
          fa="fa-info-circle"
          type="info"
        />
      </template>
    </TwoCol>
  </Page>
</template>

<script lang="jsx">
import { markRaw } from 'vue'
import { QuickActions } from '@/components'
import { PhoneInput } from '@/components/Form/FormFields'
import Page from '@/layout/components/Page'
import DetailCard from '@/components/Cards/DetailCard'
import EditableFormatter from '@/components/Cards/Formatters/EditableFormatter.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import store from '@/store'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
export default {
  components: {
    TwoCol,
    Page,
    DetailCard,
    QuickActions
  },
  props: {
    object: {
      type: Object,
      default: () => store.state.users.profile
    }
  },
  data() {
    return {
      url: `/api/v1/users/profile/`,
      showPasswordDialog: false,
      currentEdit: '',
      authQuickActions: [
        {
          title: this.$t('ChangePassword'),
          attrs: {
            type: 'primary',
            label: this.$t('Update'),
            disabled: !this.isUserFromSource('local')
          },
          callbacks: {
            click: function () {
              this.$router.push({
                name: 'SSHKeyList',
                query: {
                  tab: 'Password'
                }
              })
            }.bind(this)
          }
        },
        {
          title: this.$t('UpdateSSHKey'),
          attrs: {
            type: 'primary',
            label: this.$t('Update'),
            disabled: !this.$store.state.users.profile.can_public_key_auth
          },
          callbacks: {
            click: function () {
              this.$router.push({
                name: 'SSHKeyList',
                query: {
                  tab: 'SSHKeyList'
                }
              })
            }.bind(this)
          }
        },
        {
          title: this.$t('SetMFA'),
          attrs: {
            type: 'primary',
            label: this.$t('Setting')
          },
          callbacks: {
            click: function () {
              window.open('/core/auth/profile/mfa/', '_blank')
            }
          }
        },
        {
          title: this.$t('WeComOAuth'),
          attrs: {
            type: 'primary',
            label: this.getLabel('wecom'),
            disabled: this.isDisabled('wecom'),
            showTip: this.isDisabled('wecom'),
            tip: this.$t('UnbindHelpText')
          },
          has:
            this.$store.getters.publicSettings.AUTH_WECOM &&
            !store.getters.publicSettings['PRIVACY_MODE'],
          callbacks: {
            click: function () {
              this.currentEdit = 'wecom'
              this.verifyDone()
            }.bind(this)
          }
        },
        {
          title: this.$t('DingTalkOAuth'),
          attrs: {
            type: 'primary',
            label: this.getLabel('dingtalk'),
            disabled: this.isDisabled('dingtalk'),
            showTip: this.isDisabled('dingtalk'),
            tip: this.$t('UnbindHelpText')
          },
          has:
            this.$store.getters.publicSettings.AUTH_DINGTALK &&
            !store.getters.publicSettings['PRIVACY_MODE'],
          callbacks: {
            click: function () {
              this.currentEdit = 'dingtalk'
              this.verifyDone()
            }.bind(this)
          }
        },
        {
          title: this.$t('FeiShuOAuth'),
          attrs: {
            type: 'primary',
            label: this.getLabel('feishu'),
            disabled: this.isDisabled('feishu'),
            showTip: this.isDisabled('feishu'),
            tip: this.$t('UnbindHelpText')
          },
          has:
            this.$store.getters.publicSettings.AUTH_FEISHU &&
            !store.getters.publicSettings['PRIVACY_MODE'],
          callbacks: {
            click: function () {
              this.currentEdit = 'feishu'
              this.verifyDone()
            }.bind(this)
          }
        },
        {
          title: this.$t('LarkOAuth'),
          attrs: {
            type: 'primary',
            label: this.getLabel('lark'),
            disabled: this.isDisabled('lark'),
            showTip: this.isDisabled('lark'),
            tip: this.$t('UnbindHelpText')
          },
          has:
            this.$store.getters.publicSettings.AUTH_LARK &&
            !store.getters.publicSettings['PRIVACY_MODE'],
          callbacks: {
            click: function () {
              this.currentEdit = 'lark'
              this.verifyDone()
            }.bind(this)
          }
        },
        {
          title: this.$t('SlackOAuth'),
          attrs: {
            type: 'primary',
            label: this.getLabel('slack'),
            disabled: this.isDisabled('slack'),
            showTip: this.isDisabled('slack'),
            tip: this.$t('UnbindHelpText')
          },
          has:
            this.$store.getters.publicSettings.AUTH_SLACK &&
            !store.getters.publicSettings['PRIVACY_MODE'],
          callbacks: {
            click: function () {
              this.currentEdit = 'slack'
              this.verifyDone()
            }.bind(this)
          }
        },
        {
          title: this.$t('FacialFeatures'),
          has:
            this.$store.getters.publicSettings.FACE_RECOGNITION_ENABLED &&
            !store.getters.publicSettings['PRIVACY_MODE'],
          attrs: {
            type: 'primary',
            label: this.$store.state.users.profile.is_face_code_set
              ? this.$t('Unbind')
              : this.$t('Bind')
          },
          callbacks: {
            click: () => {
              const next_url = this.$store.state.users.profile.is_face_code_set
                ? '/core/auth/profile/face/disable/'
                : '/core/auth/profile/face/enable/'
              window.open(next_url, '_blank')
            }
          }
        }
      ],
      messageSubscriptionQuickActions: [
        {
          title: this.$t('SiteMessage'),
          type: 'switch',
          attrs: {
            disabled: true,
            name: 'site_msg',
            model: this.object?.receive_backends?.indexOf('site_msg') !== -1
          },
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        },
        {
          title: this.$t('Email'),
          type: 'switch',
          attrs: {
            name: 'email',
            model: this.object?.receive_backends?.indexOf('email') !== -1
          },
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        },
        {
          title: this.$t('WeCom'),
          type: 'switch',
          attrs: {
            name: 'wecom',
            model: this.object?.receive_backends?.indexOf('wecom') !== -1
          },
          has: this.$store.getters.publicSettings.AUTH_WECOM,
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        },
        {
          title: this.$t('DingTalk'),
          type: 'switch',
          attrs: {
            name: 'dingtalk',
            model: this.object?.receive_backends.indexOf('dingtalk') !== -1
          },
          has: this.$store.getters.publicSettings.AUTH_DINGTALK,
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        },
        {
          title: this.$t('FeiShu'),
          type: 'switch',
          attrs: {
            name: 'feishu',
            model: this.object?.receive_backends.indexOf('feishu') !== -1
          },
          has: this.$store.getters.publicSettings.AUTH_FEISHU,
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        },
        {
          title: 'Lark',
          type: 'switch',
          attrs: {
            name: 'lark',
            model: this.object?.receive_backends.indexOf('lark') !== -1
          },
          has: this.$store.getters.publicSettings.AUTH_LARK,
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        },
        {
          title: 'Slack',
          type: 'switch',
          attrs: {
            name: 'slack',
            model: this.object?.receive_backends.indexOf('slack') !== -1
          },
          has: this.$store.getters.publicSettings.AUTH_SLACK,
          callbacks: {
            change: this.updateUserReceiveBackends
          }
        }
      ]
    }
  },
  computed: {
    notificationActions() {
      return this.messageSubscriptionQuickActions.map((action) => {
        const channel = action.attrs.name
        if (
          !['wecom', 'dingtalk', 'feishu', 'lark', 'slack'].includes(channel) ||
          this.isBind(channel) ||
          this.$store.getters.publicSettings.PRIVACY_MODE
        ) {
          return action
        }
        return {
          ...action,
          type: 'button',
          attrs: { label: this.$t('Bind') },
          callbacks: {
            click: () => {
              this.currentEdit = channel
              this.verifyDone()
            }
          }
        }
      })
    },
    detailCardItems() {
      return [
        {
          value: this.object.name,
          key: this.$t('Name')
        },
        {
          value: this.object.username,
          key: this.$t('Username')
        },
        {
          value: this.object.email,
          key: this.$t('Email')
        },
        {
          component: markRaw(EditableFormatter),
          field: 'phone',
          url: this.url,
          object: this.object,
          onUpdated: this.onProfileUpdated,
          key: this.$t('Phone'),
          value: this.object.phone,
          formatter: (item, value) => {
            if (typeof value === 'string') return value || this.$t('NotSet')
            return value?.phone ? `${value.code} ${value.phone}` : this.$t('NotSet')
          },
          inputComponent: markRaw(PhoneInput),
          valueProp: 'value',
          changeEvent: 'change',
          has: !store.getters.publicSettings['PRIVACY_MODE']
        },
        {
          component: markRaw(EditableFormatter),
          field: 'wechat',
          url: this.url,
          object: this.object,
          onUpdated: this.onProfileUpdated,
          key: this.$t('WeChat'),
          value: this.object.wechat,
          formatter: (item, value) => value || this.$t('NotSet'),
          has: !store.getters.publicSettings['PRIVACY_MODE']
        },
        {
          value: this.object.groups?.map((item) => item.name).join(' ｜ '),
          key: this.$t('UserGroups')
        },
        {
          value: this.object.system_roles?.map((item) => item.display_name).join(' ｜ '),
          key: this.$t('SystemRoles')
        },
        {
          value: this.object.org_roles?.map((item) => item.display_name).join(' ｜ '),
          key: this.$t('OrgRoles'),
          has: !!this.object.org_roles
        },
        {
          value: this.object,
          key: 'SSH Key',
          formatter: (item, val) => {
            const comment = val.public_key_comment
            const md5 = val.public_key_hash_md5
            if (!comment && !md5) {
              return '-'
            }
            return (
              <span>
                {comment}
                {comment && md5 ? <br /> : null}
                {md5}
              </span>
            )
          }
        },
        {
          value: this.object.mfa_level.label,
          key: this.$t('MfaLevel')
        },
        {
          value: this.object.source.label,
          key: this.$t('Source')
        },
        {
          value: this.object.is_active,
          key: this.$t('IsActive')
        },
        {
          value: toSafeLocalDateStr(this.object.last_login),
          key: this.$t('DateLastLogin')
        },
        {
          value: toSafeLocalDateStr(this.object.date_password_last_updated),
          key: this.$t('DatePasswordLastUpdated')
        },
        {
          value: toSafeLocalDateStr(this.object.date_joined),
          key: this.$t('DateJoined')
        },
        {
          value: toSafeLocalDateStr(this.object.date_expired),
          key: this.$t('DateExpired')
        },
        {
          value: this.object.comment,
          key: this.$t('Comment')
        }
      ]
    },
    confirmUrl() {
      return '/api/v1/authentication/confirm-oauth/'
    },
    bindOrUnbindUrl() {
      let url = ''
      if (!this.object[`${this.currentEdit}_id`]) {
        url = `/core/auth/${this.currentEdit}/qr/bind/?redirect_url=${this.$route.fullPath}`
      } else {
        url = `/api/v1/authentication/${this.currentEdit}/qr/unbind/`
      }
      return url
    }
  },
  methods: {
    onProfileUpdated({ field, value }) {
      this.object[field] = value
    },
    isBind(sourceName) {
      return !!this.$store.state.users.profile[`${sourceName}_id`]
    },
    getLabel(sourceName) {
      return this.isBind(sourceName) ? this.$t('Unbind') : this.$t('Bind')
    },
    isUserFromSource(sourceName) {
      return this.$store.state.users.profile.source.value === sourceName
    },
    isDisabled(sourceName) {
      return this.isBind(sourceName) && this.isUserFromSource(sourceName)
    },
    updateUserReceiveBackends(val) {
      this.$axios
        .patch(`/api/v1/notifications/user-msg-subscription/${this.object.id}/`, {
          receive_backends: this.getReceiveBackendList()
        })
        .then((res) => {
          this.$message.success(this.$tc('UpdateSuccessMsg'))
          this.$store.dispatch('users/getProfile', true)
        })
        .catch((err) => {
          this.$message.error(this.$tc('UpdateErrorMsg' + ' ' + err))
        })
    },
    getReceiveBackendList() {
      const backendList = []
      for (const backend of this.messageSubscriptionQuickActions) {
        const name = backend.attrs.name
        const enabled = backend.attrs.model
        if (enabled) {
          backendList.push(name)
        }
      }
      return backendList
    },
    verifyDone() {
      this.$axios.get(this.confirmUrl).then(() => {
        const url = this.bindOrUnbindUrl
        if (!this.object[`${this.currentEdit}_id`]) {
          window.open(url, 'Bind', 'width=800,height=600')
        } else {
          this.$axios.post(url).then(() => {
            this.$message.success(this.$tc('UpdateSuccessMsg'))
            this.$store.dispatch('users/getProfile')
            // 此处对子组件使用 key 或 $forceUpdate 都无法使得子组件中 button 文本更新
            window.location.reload()
          })
        }
      })
    },
    exit() {
      this.$emit('update:visible', false)
    }
  }
}
</script>
<style lang="scss" scoped>
.profile-cards :deep(.ibox > .el-card__body) {
  padding-top: 12px;
  padding-bottom: 12px;
}

.profile-auth-actions :deep(.el-button) {
  border-radius: var(--list-corner-radius, 4px);
}
</style>

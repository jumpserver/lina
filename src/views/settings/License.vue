<template>
  <Page v-bind="$attrs">
    <SettingsFormPanel v-if="!loading" class="license-page" :max-width="760">
      <!-- One surface: the page heading already names the page, so lead with the edition. -->
      <header class="license-summary">
        <span class="license-summary__mark" aria-hidden="true">
          <el-icon><Medal /></el-icon>
        </span>
        <div class="license-summary__text">
          <h2 class="license-summary__title">{{ summary.title }}</h2>
          <p class="license-summary__meta">{{ summary.meta }}</p>
          <p v-if="summary.tip" class="license-summary__tip">{{ summary.tip }}</p>
        </div>
        <div class="license-summary__actions settings-form-actions">
          <span
            v-button-tooltip="
              !publicSettings.XPACK_ENABLED && $t('UpgradeEnterpriseEditionHelpText')
            "
            class="license-summary__action-hint form-action-hint"
            :tabindex="publicSettings.XPACK_ENABLED ? undefined : 0"
          >
            <el-button
              type="primary"
              data-setting-field="ImportLicense"
              :disabled="!publicSettings.XPACK_ENABLED"
              @click="importAction"
            >
              <el-icon><Upload /></el-icon><span>{{ $t('ImportLicense') }}</span>
            </el-button>
          </span>
          <el-button class="settings-manage-button" @click="consultAction">
            <el-icon><ChatDotRound /></el-icon><span>{{ $t('TechnologyConsult') }}</span>
          </el-button>
        </div>
      </header>
      <dl class="license-facts">
        <div
          v-for="item in detailItems"
          :key="item.key"
          class="license-facts__item"
          :class="{ 'license-facts__item--wide': item.wide }"
        >
          <dt>{{ item.key }}</dt>
          <dd>
            <a v-if="item.href" :href="item.href" target="_blank" rel="noopener noreferrer">{{
              item.value
            }}</a>
            <template v-else>{{ item.value || '-' }}</template>
          </dd>
        </div>
      </dl>
    </SettingsFormPanel>
    <SettingsDialog
      v-model:visible="dialogLicenseImport"
      :title="$t('ImportLicense')"
      width="480px"
      :close-on-click-modal="!importing"
      :close-on-press-escape="!importing"
      :show-close="!importing"
      @cancel="closeImport"
      @confirm="importLicense"
    >
      <div class="license-file">
        <span id="license-file-label" class="settings-field-label">{{ $t('LicenseFile') }}</span>
        <div class="license-file__picker">
          <input
            ref="file"
            type="file"
            hidden
            aria-labelledby="license-file-label"
            @change="fileChange"
          />
          <el-button
            class="settings-manage-button"
            :disabled="importing"
            aria-describedby="license-file-label"
            @click="$refs.file.click()"
          >
            <el-icon><Document /></el-icon><span>{{ $t('SelectFile') }}</span>
          </el-button>
          <span class="license-file__name" :title="licenseFile?.name">{{
            licenseFile?.name || ''
          }}</span>
        </div>
      </div>
      <template #footer>
        <el-button class="dialog-cancel-action" :disabled="importing" @click="closeImport">
          {{ $t('Cancel') }}
        </el-button>
        <el-button
          type="primary"
          :loading="importing"
          :disabled="!licenseFile"
          @click="importLicense"
        >
          {{ $t('Confirm') }}
        </el-button>
      </template>
    </SettingsDialog>
  </Page>
</template>

<script>
import { mapGetters } from 'vuex'
import Page from '@/layout/components/Page'
import { SettingsDialog, SettingsFormPanel } from '@/components/Settings'
import '@/components/Settings/controlStyles.scss'
import { importLicense } from '@/api/settings'

export default {
  name: 'License',
  components: { Page, SettingsDialog, SettingsFormPanel },
  props: {
    object: {
      type: Object,
      default: () => {}
    }
  },
  data() {
    return {
      loading: true,
      importing: false,
      dialogLicenseImport: false,
      licenseData: {},
      licenseFile: null
    }
  },
  computed: {
    ...mapGetters(['publicSettings', 'hasValidLicense']),
    summary() {
      if (!this.hasValidLicense) {
        return {
          title: this.$t('CommunityEdition'),
          meta: this.$t('NeverExpires'),
          tip: this.publicSettings.XPACK_ENABLED ? this.$t('ImportLicenseTip') : ''
        }
      }
      const license = this.licenseData || {}
      return {
        title: license.edition || this.$t('EnterpriseEdition'),
        meta: `${this.$t('DateExpired')} ${license.date_expired || '-'}`,
        tip: ''
      }
    },
    detailItems() {
      if (!this.hasValidLicense) {
        return [
          { key: this.$t('License'), value: 'GPLv3' },
          {
            key: 'GitHub',
            value: 'jumpserver/jumpserver',
            href: 'https://github.com/jumpserver/jumpserver'
          }
        ]
      }
      const license = this.licenseData || {}
      return [
        { key: this.$t('SerialNumber'), value: license.serial_no },
        { key: this.$t('Corporation'), value: license.corporation },
        {
          key: this.$t('AssetsOfNumber'),
          value: license.asset_count == null ? '' : String(license.asset_count)
        },
        { key: this.$t('Comment'), value: license.remark, wide: true }
      ]
    }
  },
  mounted() {
    if (this.publicSettings.XPACK_ENABLED) {
      this.$axios
        .get('/api/v1/xpack/license/detail')
        .then((res) => {
          this.licenseData = res
        })
        .finally(() => {
          this.loading = false
        })
    } else {
      this.loading = false
    }
  },
  methods: {
    importAction() {
      this.licenseFile = null
      if (this.$refs.file) this.$refs.file.value = ''
      this.dialogLicenseImport = true
    },
    closeImport() {
      if (!this.importing) this.dialogLicenseImport = false
    },
    consultAction() {
      window.open('https://www.lxware.hk/pages/about', '_blank', 'noopener')
    },
    importLicense() {
      if (!this.licenseFile || this.importing) return
      const formData = new FormData()
      formData.append('file', this.licenseFile)
      this.importing = true
      importLicense(formData)
        .then((res) => {
          if (res.status) {
            this.$message.success(res.msg)
            setTimeout(() => location.reload(), 500)
          } else {
            this.$message.error(res.msg)
          }
        })
        .finally(() => {
          this.importing = false
        })
    },
    fileChange(e) {
      this.licenseFile = e.target.files[0] || null
    }
  }
}
</script>

<style lang="scss" scoped>
.license-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.license-summary__mark {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  font-size: 24px;
}

.license-summary__text {
  flex: 1 1 220px;
  min-width: 0;

  p {
    margin: 4px 0 0;
    line-height: 1.5;
  }
}

.license-summary__title {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.license-summary__meta {
  color: var(--color-text-secondary);
  font-variant-numeric: tabular-nums;
}

.license-summary__tip {
  color: var(--el-color-warning);
}

.license-summary__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;

  .el-button + .el-button {
    margin-left: 0;
  }

  .el-button .el-icon + span {
    margin-left: 6px;
  }
}

.license-summary__action-hint {
  display: inline-flex;
}

.license-facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 20px 32px;
  margin: 24px 0 0;
}

.license-facts__item--wide {
  grid-column: 1 / -1;
}

.license-facts__item {
  min-width: 0;

  dt,
  dd {
    margin: 0;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  dt {
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  dd {
    margin-top: 2px;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  a {
    color: var(--el-color-primary);
  }
}

.license-file {
  display: grid;
  gap: 8px;
}

.license-file__picker {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.license-file__name {
  min-width: 0;
  overflow: hidden;
  color: var(--color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.license-file__picker .el-button {
  flex: none;
  height: 30px;
}

.license-file__picker .el-icon + span {
  margin-left: 6px;
}
</style>

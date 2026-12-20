<template>
  <Page v-bind="$attrs">
    <SettingsFormPanel v-if="!loading" class="license-page" :max-width="760">
      <SettingsCard
        :title="$t('License')"
        :description="publicSettings.XPACK_ENABLED ? $t('ImportLicenseTip') : ''"
      >
        <dl class="license-details">
          <div v-for="item in detailItems" :key="item.key" class="license-details__row">
            <dt class="settings-field-label">{{ item.key }}</dt>
            <dd>
              <a v-if="item.href" :href="item.href" target="_blank" rel="noopener noreferrer">{{
                item.value
              }}</a>
              <template v-else>{{ item.value || '-' }}</template>
            </dd>
          </div>
        </dl>
        <template #footer>
          <div class="license-actions settings-form-actions">
            <el-tooltip
              :disabled="publicSettings.XPACK_ENABLED"
              :content="$t('UpgradeEnterpriseEditionHelpText')"
              placement="top"
            >
              <span class="license-actions__wrapper form-action-hint">
                <el-button
                  type="primary"
                  data-setting-field="ImportLicense"
                  :disabled="!publicSettings.XPACK_ENABLED"
                  @click="importAction"
                >
                  <el-icon><Upload /></el-icon><span>{{ $t('ImportLicense') }}</span>
                </el-button>
              </span>
            </el-tooltip>
            <el-button class="settings-manage-button" @click="consultAction">
              <el-icon><ChatDotRound /></el-icon><span>{{ $t('TechnologyConsult') }}</span>
            </el-button>
          </div>
        </template>
      </SettingsCard>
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
import { SettingsCard, SettingsDialog, SettingsFormPanel } from '@/components/Settings'
import '@/components/Settings/controlStyles.scss'
import { importLicense } from '@/api/settings'

export default {
  name: 'License',
  components: { Page, SettingsCard, SettingsDialog, SettingsFormPanel },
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
    detailItems() {
      if (!this.hasValidLicense) {
        return [
          { key: this.$t('Version'), value: this.$t('CommunityEdition') },
          { key: this.$t('Expired'), value: this.$t('NeverExpires') },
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
        { key: this.$t('Expired'), value: license.date_expired },
        {
          key: this.$t('AssetsOfNumber'),
          value: license.asset_count == null ? '' : String(license.asset_count)
        },
        { key: this.$t('Edition'), value: license.edition },
        { key: this.$t('Comment'), value: license.remark }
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
.license-details {
  display: grid;
  grid-template-columns: minmax(96px, max-content) minmax(0, 1fr);
  gap: 16px 32px;
  margin: 0;
}

.license-details__row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: baseline;

  dt,
  dd {
    margin: 0;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  dd {
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  a {
    color: var(--el-color-primary);
  }
}

@container settings-card (max-width: 420px) {
  .license-details__row {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 4px;
  }

  .license-details {
    grid-template-columns: minmax(0, 1fr);
  }
}

.license-actions {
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

.license-actions__wrapper {
  display: inline-flex;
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

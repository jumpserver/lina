<template>
  <section
    class="settings-certificate-summary"
    :class="{ 'settings-certificate-summary--embedded': embedded }"
    :aria-label="$t('SettingsCertificate.Summary')"
  >
    <div class="settings-certificate-summary__heading">
      <div class="settings-certificate-summary__name">
        <el-icon><Document /></el-icon>
        <strong :title="name">{{ name }}</strong>
      </div>
      <div v-if="status || $slots.actions" class="settings-certificate-summary__heading-actions">
        <span v-if="status" class="settings-certificate-summary__status">{{ status }}</span>
        <div v-if="$slots.actions" class="settings-certificate-summary__actions">
          <slot name="actions" />
        </div>
      </div>
      <p class="settings-certificate-summary__metadata">{{ sourceDescription }}</p>
    </div>
    <p v-if="summary.invalid" class="settings-certificate-summary__invalid">
      {{ $t('SettingsCertificate.StoredInvalid') }}
    </p>
    <div
      v-for="(certificate, index) in certificates"
      :key="certificate.fingerprint_sha256"
      class="settings-certificate-summary__item"
    >
      <p v-if="certificates.length > 1" class="settings-certificate-summary__item-name">
        {{ index + 1 }}. {{ certificate.name }}
      </p>
      <dl>
        <dt>{{ $t('SettingsCertificate.Subject') }}</dt>
        <dd>{{ certificate.subject }}</dd>
        <dt>{{ $t('SettingsCertificate.Issuer') }}</dt>
        <dd>{{ certificate.issuer }}</dd>
        <dt>{{ $t('SettingsCertificate.Validity') }}</dt>
        <dd class="settings-certificate-summary__validity-row">
          <span :title="`${certificate.not_before} — ${certificate.not_after}`"
            >{{ date(certificate.not_before) }} — {{ date(certificate.not_after) }}</span
          >
          <SettingsStatusIcon
            class="settings-certificate-summary__validity"
            :state="validity(certificate) === 'InDate' ? 'success' : 'error'"
            :label="$t(`SettingsCertificate.${validity(certificate)}`)"
          />
        </dd>
        <dt>{{ $t('SettingsCertificate.Fingerprint') }}</dt>
        <dd class="settings-certificate-summary__fingerprint">
          <code :title="certificate.fingerprint_sha256">{{
            shortFingerprint(certificate.fingerprint_sha256)
          }}</code>
          <el-button
            text
            :aria-label="$t('SettingsCertificate.CopyFingerprint')"
            @click="copy(certificate.fingerprint_sha256)"
            ><el-icon><CopyDocument /></el-icon
          ></el-button>
        </dd>
      </dl>
      <details>
        <summary>{{ $t('SettingsCertificate.MoreDetails') }}</summary>
        <dl>
          <dt>{{ $t('SettingsCertificate.Algorithm') }}</dt>
          <dd>{{ certificate.public_key_algorithm }}</dd>
          <dt>{{ $t('SettingsCertificate.Serial') }}</dt>
          <dd>{{ certificate.serial_number }}</dd>
          <dt>{{ $t('SettingsCertificate.Fingerprint') }}</dt>
          <dd>
            <code>{{ certificate.fingerprint_sha256 }}</code>
          </dd>
        </dl>
      </details>
    </div>
  </section>
</template>
<script>
import { copy } from '@/utils/common/index'
import SettingsStatusIcon from './SettingsStatusIcon.vue'
export default {
  name: 'SettingsCertificateSummary',
  components: { SettingsStatusIcon },
  props: {
    summary: { type: Object, required: true },
    status: { type: String, default: '' },
    embedded: Boolean
  },
  computed: {
    certificates() {
      return this.summary.certificates || []
    },
    name() {
      return (
        this.summary.filename ||
        this.certificates[0]?.name ||
        this.$t('SettingsCertificate.Summary')
      )
    },
    sourceDescription() {
      const source = this.$t(
        this.summary.filename ? 'SettingsCertificate.FileSource' : 'SettingsCertificate.PasteSource'
      )
      const size =
        this.summary.filename && this.summary.size_bytes
          ? ` · ${(this.summary.size_bytes / 1024).toFixed(1)} KB`
          : ''
      return `${source}${size} · ${this.$t('SettingsCertificate.Count', { count: this.certificates.length })}`
    }
  },
  methods: {
    copy,
    date(value) {
      const locale = String(this.$i18n.locale || 'en').replace('_', '-')
      return new Date(value).toLocaleDateString(locale)
    },
    validity(certificate) {
      const now = Date.now()
      if (now < Date.parse(certificate.not_before)) return 'NotYetValid'
      return now > Date.parse(certificate.not_after) ? 'Expired' : 'InDate'
    },
    shortFingerprint(value) {
      return `${value.slice(0, 11)}:…:${value.slice(-11)}`
    }
  }
}
</script>
<style scoped>
.settings-certificate-summary {
  container: certificate-summary / inline-size;
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.6;
}
.settings-certificate-summary__heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 12px;
}
.settings-certificate-summary--embedded {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.settings-certificate-summary__actions {
  flex-shrink: 0;
}
.settings-certificate-summary__name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  line-height: 20px;
}
.settings-certificate-summary__name > .el-icon {
  flex: 0 0 auto;
  font-size: 14px;
  color: var(--color-text-secondary);
}
.settings-certificate-summary__name strong {
  display: block;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-certificate-summary__metadata {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 12px;
  line-height: 20px;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}
.settings-certificate-summary__heading-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.settings-certificate-summary__status {
  flex-shrink: 0;
  color: var(--color-text-secondary);
}
.settings-certificate-summary__item-name {
  margin: 14px 0 0;
  overflow-wrap: anywhere;
}
.settings-certificate-summary dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 16px;
  margin: 14px 0 0;
}
.settings-certificate-summary dt {
  color: var(--color-text-secondary);
}
.settings-certificate-summary dd {
  min-width: 0;
  margin: 0;
  word-break: normal;
  overflow-wrap: anywhere;
}
.settings-certificate-summary__validity-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.settings-certificate-summary__fingerprint {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.settings-certificate-summary code {
  font-size: 12px;
  color: inherit;
  background: none;
  padding: 0;
}
.settings-certificate-summary__fingerprint .el-button {
  height: 24px;
  padding: 4px;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-color-primary);
}
.settings-certificate-summary details {
  margin-top: 10px;
}
.settings-certificate-summary summary {
  cursor: pointer;
  color: var(--color-text-secondary);
}
.settings-certificate-summary__invalid {
  color: var(--el-color-danger);
  margin: 10px 0 0;
}
@container certificate-summary (max-width: 360px) {
  .settings-certificate-summary__heading {
    grid-template-columns: minmax(0, 1fr);
  }
  .settings-certificate-summary__metadata {
    grid-row: 2;
  }
  .settings-certificate-summary__heading-actions {
    grid-row: 3;
  }
  .settings-certificate-summary__actions {
    margin-inline-start: auto;
  }
  .settings-certificate-summary dl {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }
  .settings-certificate-summary dd {
    margin-bottom: 6px;
  }
}
</style>

<template>
  <div class="risk-review">
    <div ref="items" class="risk-items">
      <section v-for="r in iRows" :key="r.id" class="risk-item">
        <el-card shadow="never" :header="$t('BasicInfo')">
          <dl class="risk-fields">
            <dt>{{ $t('Account') }}</dt>
            <dd>{{ r.account?.username || r.username || '-' }}</dd>
            <dt>{{ $t('Asset') }}</dt>
            <dd>{{ r.account?.asset?.name || r.asset?.name || '-' }}</dd>
            <dt>{{ $t('Risk') }}</dt>
            <dd>
              <el-tag size="small" type="danger" effect="plain">
                {{ r.risk.label || r.risk.value }}
              </el-tag>
            </dd>
            <dt>{{ $t('DateCreated') }}</dt>
            <dd>{{ r.date_created ? formatTimestamp(r.date_created) : '-' }}</dd>
            <template v-if="rows">
              <dt>{{ $t('Status') }}</dt>
              <dd>{{ statusLabels[r.status?.value] || r.status?.label || '-' }}</dd>
            </template>
          </dl>
        </el-card>
        <el-card shadow="never" :header="$t('HistoryRecord')">
          <el-timeline v-if="r.details?.length" :reverse="true">
            <el-timeline-item
              v-for="(detail, index) in r.details"
              :key="index"
              :timestamp="formatTimestamp(detail.datetime || detail.date)"
              :type="getDetailType(detail)"
            >
              <template v-if="detail.type === 'process'">
                {{ actionMap[detail.action]?.label || detail.action }}
                <span v-if="detail.processor" class="processor">
                  <svg-icon icon-class="user-o" /> {{ detail.processor }}
                </span>
                <div v-if="detail.comment" class="comment">{{ detail.comment }}</div>
              </template>
              <template v-else-if="detail.diff">
                {{ $t('Diff') }}
                <pre>{{ detail.diff }}</pre>
              </template>
              <span v-else>{{ detail.message || getDetectionText(r.risk, detail) }}</span>
            </el-timeline-item>
          </el-timeline>
          <div v-else class="empty-history">{{ $t('NoData') }}</div>
        </el-card>
      </section>
    </div>
    <form
      v-if="showButtons && !isRootOrg && (!rows || isPending)"
      class="risk-review-footer el-form jms-form-controls"
      @submit.prevent
    >
      <el-input
        v-if="isPending"
        v-model="comment"
        :aria-label="$t('PleaseEnterReason')"
        :autosize="{ minRows: 4, maxRows: 6 }"
        resize="none"
        :disabled="!!pendingAction"
        :placeholder="$t('PleaseEnterReason')"
        type="textarea"
      />
      <div class="form-buttons">
        <template v-if="isPending">
          <el-button
            class="form-submit-button"
            size="default"
            type="primary"
            :loading="pendingAction === 'close'"
            :disabled="!!pendingAction"
            @click="handleClose"
          >
            {{ $t('ConfirmRisk') }}
          </el-button>
          <el-button
            class="form-secondary-button ignore-alert"
            :loading="pendingAction === 'ignore'"
            :disabled="!!pendingAction"
            @click="handleIgnore"
          >
            {{ $t('IgnoreAlert') }}
          </el-button>
        </template>
        <el-button
          v-else
          class="form-secondary-button"
          :loading="pendingAction === 'reopen'"
          @click="handleReopen"
        >
          {{ $t('Reopen') }}
        </el-button>
      </div>
    </form>
  </div>
</template>

<script>
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { riskActions } from './const'

export default {
  name: 'ReviewDrawer',
  emits: ['handle'],
  props: {
    statusLabels: {
      type: Object,
      default: () => ({})
    },
    pendingAction: {
      type: String,
      default: ''
    },
    row: {
      type: Object,
      default: () => ({})
    },
    showButtons: {
      type: Boolean,
      default: true
    },
    rows: {
      type: Array,
      default: null
    }
  },
  data() {
    return {
      comment: ''
    }
  },
  computed: {
    actionMap() {
      return riskActions.reduce((acc, cur) => {
        acc[cur.name] = cur
        return acc
      }, {})
    },
    iRows() {
      return this.rows ?? [this.row]
    },
    isPending() {
      if (this.pendingAction) return this.pendingAction !== 'reopen'
      return this.iRows.some((risk) => risk.status?.value === '0')
    },
    isRootOrg() {
      return this.$store.getters.currentOrgIsRoot
    }
  },
  watch: {
    isPending() {
      this.comment = ''
      this.$nextTick(() => {
        this.$refs.items?.querySelector('.el-timeline-item')?.scrollIntoView({ block: 'center' })
      })
    }
  },
  methods: {
    handleClose() {
      this.$emit('handle', { action: 'close', comment: this.comment })
    },
    formatTimestamp(datetime) {
      return toSafeLocalDateStr(datetime)
    },
    handleReopen() {
      this.$emit('handle', { action: 'reopen' })
    },
    handleIgnore() {
      this.$emit('handle', { action: 'ignore', comment: this.comment })
    },
    getDetailType(detail) {
      if (detail.type !== 'process') {
        return 'warning'
      }
      switch (detail.action) {
        case 'ignore':
          return 'danger'
        case 'reopen':
          return 'primary'
        default:
          return 'success'
      }
    },
    getDetectionText(risk, detail) {
      const label = risk.label || risk.value
      if (detail.type === 'init') {
        return this.$t('RiskFirstDetected', { risk: label })
      }
      if (detail.type === 'refind') {
        return this.$t('RiskDetectedAgain', { risk: label })
      }
      if (risk.value === 'long_time_no_login' && detail.date) {
        return this.$t('LastLoginTime') + ': ' + this.formatTimestamp(detail.date)
      }
      if (risk.value === 'long_time_password' && detail.date) {
        return this.$t('LastChangeTime') + ': ' + this.formatTimestamp(detail.date)
      }
      return label
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.risk-review {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--page-background-color);
  color: var(--el-text-color-regular);
}

.risk-items {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  padding: 10px var(--page-inline-padding, 30px) var(--page-content-bottom-padding, 22px);
}

.risk-item {
  display: flex;
  flex-direction: column;
  gap: var(--page-section-gap, 8px);

  + .risk-item {
    margin-top: 16px;
  }

  .el-card {
    --el-card-border-color: var(--panel-border-color, var(--el-border-color));
  }

  :deep(.el-card__header) {
    padding: 10px 20px;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.32;
  }
}

.risk-fields {
  display: grid;
  grid-template-columns: min(33%, 164px) minmax(0, 1fr);
  margin: 0;
  line-height: 1.5;

  dt,
  dd {
    display: flex;
    align-items: center;
    min-height: 34px;
    margin: 0;
    border-bottom: 1px dashed var(--el-border-color-lighter);
    padding-block: 5px;
  }

  dt {
    padding-inline-end: 8px;
    color: var(--color-icon-primary);
    font-size: 12px;
  }

  dd {
    color: var(--color-text-primary);
    font-size: 13px;
  }

  .el-tag {
    height: auto;
    white-space: normal;
    line-height: 1.5;
  }
}

.empty-history {
  padding-block: 16px;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.processor {
  color: var(--el-text-color-regular);
  font-size: 12px;
  margin-inline-start: 8px;
}

.el-timeline {
  padding-left: 2px;
  margin: 0;
  line-height: 1.5;

  .el-timeline-item:last-child {
    padding-bottom: 0;
  }
}

.comment,
pre {
  margin: 6px 0 0;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
}

pre {
  padding: 8px 12px;
  background: var(--el-fill-color-light);
  border-radius: var(--list-corner-radius, 4px);
}

.risk-review-footer {
  margin: 0;
  border-top: 1px solid var(--el-border-color-lighter);
  padding: 12px var(--page-inline-padding, 30px);
  background: var(--panel-background-color);
}

.form-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.el-textarea + .form-buttons {
  margin-top: 16px;
}

.ignore-alert:enabled:not(.is-loading, .is-disabled, [aria-disabled='true']) {
  @include mixin.table-action-colors;
  --el-button-hover-text-color: var(--el-button-text-color);
  --el-button-hover-border-color: var(--el-button-border-color);
  --el-button-hover-bg-color: var(--el-button-bg-color);

  @include mixin.table-action-feedback {
    color: var(--el-color-danger);
    border-color: var(--action-edge);
    background-color: var(--action-bg);
  }
}
</style>

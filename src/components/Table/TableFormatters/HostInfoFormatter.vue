<template>
  <DetailFormatter :col="col" :row="row">
    <TableInfoPopover :title="$t('HardwareInfo')" popper-class="host-info-popover">
      <dl>
        <template v-for="(item, key) of items" :key="key">
          <dt>{{ col.formatterArgs?.info?.[key] || key }}</dt>
          <dd>{{ item ?? '-' }}</dd>
        </template>
      </dl>
      <template #reference="{ hide }">
        <span @click="hide">{{ viewText }}</span>
      </template>
    </TableInfoPopover>
  </DetailFormatter>
</template>

<script>
import TableInfoPopover from '../TableInfoPopover.vue'
import DetailFormatter from './DetailFormatter.vue'
import BaseFormatter from './base.vue'

export default {
  name: 'HostInfoFormatter',
  components: { DetailFormatter, TableInfoPopover },
  extends: BaseFormatter,
  computed: {
    items() {
      const cellValue = { ...this.cellValue }
      const memory = this.cellValue?.memory
      cellValue['memory'] = memory ? (memory / 1 || 0).toFixed(2) : '-'
      return cellValue
    },
    viewText() {
      const cpuCount = Number(this.items['cpu_count'] || 0)
      const cpuCores = Number(this.items['cpu_cores'] || 0)
      const cpuVcpus = Number(this.items['cpu_vcpus'] || 0)
      const memory = Number(this.items['memory'] || 0)
      const diskTotal = Number(this.items['disk_total'] || 0)
      const rawCpuModel = this.items['cpu_model']
      const rawGpuModel = this.items['gpu_model']

      let summary = ''

      if (cpuCount) {
        const coreCount = cpuVcpus || cpuCores * cpuCount
        summary = `${coreCount} Core`

        if (memory) {
          summary += ` ${Math.round(memory)}G`
        }

        if (diskTotal) {
          summary += ` ${Math.round(diskTotal)}G`
        }

        const cpuModel = this.formatCpuModel(rawCpuModel)
        if (cpuModel) {
          summary += ` (${cpuModel})`
        }

        if (rawGpuModel) {
          const gpu = this.formatGpuModel(rawGpuModel)
          summary += ` ${gpu}`
        }

        return summary
      }

      return this.items?.distribution || '-'
    }
  },
  methods: {
    formatCpuModel(raw) {
      if (!raw) return ''

      const match = raw.match(/^([^\s]+)\s*(x\d+)?$/)
      let base = match?.[1] || raw
      const suffix = match?.[2] || ''

      base = base
        .replace(/GenuineIntel/i, '')
        .replace(/\b\d+(st|nd|rd|th)? Gen\b/i, '')
        .replace(/\(R\)/g, '')
        .replace(/\(TM\)/g, '')
        .replace(/\s+/g, ' ')
        .trim()

      return `${base}${suffix}`
    },
    formatGpuModel(raw) {
      if (!raw) return ''

      const match = raw.match(/(.+?),\s*(\d+),\s*([\d.]+)(?:\s*x(\d+))?/)
      if (match) {
        const [, model, vramMb, driverVersion, countStr] = match
        const count = countStr ? parseInt(countStr) : 1
        const vramGb = Math.round(parseInt(vramMb) / 1024)
        const label = `${model} (${vramGb}GB, Driver ${driverVersion})`
        return count > 1 ? `${label} x${count}` : label
      }
      return raw // fallback
    }
  }
}
</script>

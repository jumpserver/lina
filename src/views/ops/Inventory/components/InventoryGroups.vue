<template>
  <Dialog
    visible
    :title="$t('OpsInventory.ManageGroups') + ' · ' + title"
    width="780px"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    @update:visible="!$event && !saving && $emit('cancel')"
  >
    <p class="group-help">{{ $t('OpsInventory.GroupSourceHelp') }}</p>
    <div class="group-tools">
      <el-radio-group v-model="mode" :disabled="busy">
        <el-radio-button value="manual">{{ $t('OpsInventory.ChooseManually') }}</el-radio-button>
        <el-radio-button value="labels">{{ $t('Tags') }}</el-radio-button>
        <el-radio-button value="nodes">{{ $t('Nodes') }}</el-radio-button>
      </el-radio-group>
      <el-button v-if="mode === 'manual'" icon="Plus" :disabled="busy || !capacity" @click="add()">
        {{ $t('Add') }}
      </el-button>
      <template v-else>
        <div class="group-source">
          <TargetPicker
            :key="mode"
            v-model="selected"
            :kind="mode"
            :disabled="busy || !capacity"
            :placeholder="$t('PleaseSelect')"
            @options="remember"
          />
        </div>
        <el-button
          :loading="loading"
          :disabled="busy || !selected.length || selected.length > capacity"
          @click="load"
        >
          {{ $t('Import') }}
        </el-button>
      </template>
    </div>
    <div v-if="groups.length" class="group-fields">
      <div class="group-head">
        <span>{{ $t('Name') }}</span>
        <span>{{ $t('Assets') }}</span>
      </div>
      <div v-for="(group, index) in groups" :key="group.key" class="group-row">
        <div>
          <el-input
            v-model="group.name"
            size="default"
            :aria-label="$t('Name')"
            :placeholder="$t('OpsInventory.GroupNamePlaceholder')"
            :disabled="busy"
            maxlength="64"
          />
          <span v-if="errors[index]" class="group-error">{{
            $t('OpsInventory.GroupNameErrors.' + errors[index])
          }}</span>
          <small v-if="group.source">{{ group.source }}</small>
        </div>
        <el-select-v2
          v-model="group.assets"
          multiple
          filterable
          clearable
          collapse-tags
          :max-collapse-tags="2"
          :options="assets"
          :disabled="busy"
          :aria-label="$t('Assets')"
          :placeholder="$t('SelectAsset')"
        />
        <el-button
          link
          icon="Delete"
          :aria-label="$t('Remove') + ' ' + group.name"
          :disabled="busy"
          @click="remove(group)"
        />
      </div>
    </div>
    <el-empty v-else :image-size="60" :description="$t('OpsInventory.EmptyGroup')" />
    <template #footer>
      <div class="group-footer">
        <span>{{ $t('OpsInventory.GroupsCount', { count: groups.length }) }} / {{ max }}</span>
        <el-button :disabled="saving" @click="$emit('cancel')">{{ $t('Cancel') }}</el-button>
        <el-button
          type="primary"
          :disabled="busy || !changed || errors.some(Boolean)"
          :loading="saving"
          @click="save"
        >
          {{ $t('TicketSaveDraft') }}
        </el-button>
      </div>
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import { groupNameError, INVENTORIES_URL, MAX_GROUPS } from '@/utils/jms/targets'
import TargetPicker from './TargetPicker.vue'
import { groupSuggestion } from './targetRows'

export default {
  name: 'InventoryGroups',
  components: { Dialog, TargetPicker },
  props: {
    title: String,
    definition: { type: Object, required: true },
    assets: { type: Array, required: true },
    saving: Boolean
  },
  emits: ['cancel', 'save'],
  data() {
    const members = new Map((this.definition.groups || []).map((g) => [g.name, new Set(g.assets)]))
    for (const range of this.definition.ranges || []) {
      if (range.group) {
        if (!members.has(range.group)) members.set(range.group, new Set())
        for (const id of range.ids) members.get(range.group).add(id)
      }
    }
    const previous = Array.from(members, ([name, ids]) => ({ name, assets: [...ids].sort() }))
    return {
      max: MAX_GROUPS,
      previous,
      groups: previous.map(({ name, assets }, key) => ({
        key,
        name,
        original: name,
        assets: [...assets]
      })),
      nextKey: previous.length,
      mode: 'manual',
      selected: [],
      labels: new Map(),
      loading: false,
      controller: null
    }
  },
  computed: {
    busy() {
      return this.loading || this.saving
    },
    capacity() {
      return this.max - this.groups.length
    },
    errors() {
      const names = []
      return this.groups.map((group) => {
        const name = group.name.trim()
        const error = groupNameError(name, names)
        names.push(name)
        return error
      })
    },
    changed() {
      return (
        this.groups.length !== this.previous.length ||
        this.groups.some(
          (group, i) =>
            group.name.trim() !== this.previous[i].name ||
            [...group.assets].sort().join() !== this.previous[i].assets.join()
        )
      )
    }
  },
  watch: {
    mode() {
      this.selected = []
      this.labels.clear()
    }
  },
  beforeUnmount() {
    this.controller?.abort()
  },
  methods: {
    remember(options) {
      for (const option of options || []) this.labels.set(option.value, option.label)
    },
    add(name = '', assets = [], source = '') {
      if (!this.capacity) return
      this.groups.push({ key: this.nextKey++, name, assets, source })
    },
    async load() {
      if (this.busy || !this.selected.length || this.selected.length > this.capacity) return
      this.loading = true
      this.controller = new AbortController()
      const { signal } = this.controller
      try {
        const available = new Set(this.assets.map((asset) => asset.value))
        const incoming = []
        const names = new Set(this.groups.map((group) => group.name.trim()))
        for (const id of this.selected) {
          const source = this.labels.get(id) || id
          const { assets } = await this.$axios.post(
            INVENTORIES_URL + 'resolve-' + this.mode + '/',
            { [this.mode]: [id] },
            { signal }
          )
          if (signal.aborted) return
          const ids = assets.map((asset) => asset.id).filter((pk) => available.has(pk))
          if (!ids.length) {
            this.$message.warning(source + ' · ' + this.$t('OpsInventory.NoHosts'))
            continue
          }
          const base = groupSuggestion(source) || (this.mode === 'labels' ? 'label' : 'node')
          let name = base
          for (let n = 2; names.has(name); n++) {
            const suffix = '_' + n
            name = base.slice(0, 64 - suffix.length) + suffix
          }
          names.add(name)
          incoming.push({ name, ids, source })
        }
        for (const { name, ids, source } of incoming) this.add(name, ids, source)
        this.selected = []
      } catch (error) {
        if (!signal.aborted) throw error
      } finally {
        this.controller = null
        this.loading = false
      }
    },
    async remove(group) {
      if (group.original) {
        try {
          await this.$confirm(
            this.$t('DeleteConfirmMessage'),
            this.$t('OpsInventory.GroupField', { name: group.original }),
            { type: 'warning' }
          )
        } catch {
          return
        }
      }
      this.groups = this.groups.filter((item) => item !== group)
    },
    save() {
      if (this.busy || !this.changed || this.errors.some(Boolean)) return
      this.$emit('save', {
        previous_groups: this.previous,
        groups: this.groups.map(({ name, assets, original }) => ({
          name: name.trim(),
          assets,
          ...(original && { original })
        }))
      })
    }
  }
}
</script>

<style scoped lang="scss">
.group-help,
.group-row small,
.group-footer span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.group-help {
  margin: 0 0 12px;
}
.group-tools,
.group-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.group-source {
  flex: 1 1 180px;
  min-width: 0;
}
.group-footer span {
  margin-right: auto;
}
.group-footer .el-button {
  margin-left: 0;
}
.group-fields {
  max-height: 44vh;
  overflow: auto;
  margin-top: 14px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.group-head,
.group-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) 28px;
  align-items: start;
  gap: 10px;
  padding: 8px 0;
}
.group-head {
  color: var(--el-text-color-regular);
  font-weight: 500;
}
.group-row .el-button {
  min-height: 32px;
}
.group-error {
  display: block;
  color: var(--el-color-danger);
  font-size: 12px;
}
@media (max-width: 560px) {
  .group-head {
    display: none;
  }
  .group-row {
    grid-template-columns: minmax(0, 1fr) 28px;
    .el-button {
      grid-area: 1 / 2;
    }
  }
}
</style>

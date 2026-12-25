<template>
  <Dialog
    v-model:visible="iVisible"
    :confirm-title="$t('Execute')"
    :title="$t('OpsRevision.RunVersionTitle')"
    width="560px"
    @confirm="submit"
  >
    <el-radio-group v-model="mode" class="run-version">
      <el-radio :disabled="!latest" value="latest" class="run-version__option">
        <span>{{ $t('OpsRevision.RunLatest', { version: latest || '-' }) }}</span>
      </el-radio>
      <el-radio :disabled="!revisions.length" value="revision" class="run-version__option">
        <span>{{ $t('OpsRevision.RunRevision') }}</span>
        <el-select
          v-model="version"
          :disabled="mode !== 'revision'"
          class="run-version__select"
          size="small"
          @click.stop
        >
          <el-option
            v-for="item in revisions"
            :key="item.version"
            :label="item.changelog ? `v${item.version} · ${item.changelog}` : `v${item.version}`"
            :value="item.version"
          />
        </el-select>
      </el-radio>
      <el-radio v-if="draftAllowed" value="draft" class="run-version__option">
        <span>{{ $t('OpsRevision.RunDraft') }}</span>
        <el-tag v-if="changed" size="small" type="warning" disable-transitions>
          {{ $t('OpsRevision.Unpublished') }}
        </el-tag>
      </el-radio>
    </el-radio-group>
    <div class="run-version__help">{{ help }}</div>
  </Dialog>
</template>

<script>
import { rowRequest } from '@/utils/jms/opsWorkspace'
import Dialog from '@/components/Dialog'
import { useVModel } from '@/utils/vue/useVModel'
import {
  canRunDraft,
  revisionLabel,
  revisionState,
  revisionsUrl
} from '@/utils/jms/resourceRevisions'

/**
 * Which version of a job template a run uses: the latest published one, an earlier
 * one, or (for editors, when there are unpublished changes) the draft. Emits
 * `submit` with the fields to add to the run: `{}`, `{ revision }` or `{ draft: true }`.
 */
export default {
  name: 'RunVersionDialog',
  components: { Dialog },
  props: {
    visible: { type: Boolean, default: false },
    item: { type: Object, required: true },
    canEdit: { type: Boolean, default: false }
  },
  emits: ['update:visible', 'submit'],
  setup(props, { emit }) {
    return { iVisible: useVModel(props, emit, 'visible') }
  },
  data() {
    const draftAllowed = canRunDraft(this.item, { canEdit: this.canEdit })
    return {
      revisions: [],
      version: this.item.latest_revision?.version || null,
      // Editors with unpublished changes most likely want to try them.
      mode: draftAllowed && revisionState(this.item) === 'changed' ? 'draft' : 'latest',
      draftAllowed
    }
  },
  computed: {
    latest() {
      return revisionLabel(this.item.latest_revision)
    },
    changed() {
      return revisionState(this.item) === 'changed'
    },
    help() {
      if (this.mode === 'draft') return this.$t('OpsRevision.RunDraftHelp')
      if (this.mode === 'revision') return this.$t('OpsRevision.RunRevisionHelp')
      return this.$t('OpsRevision.RunLatestHelp')
    }
  },
  async mounted() {
    this.revisions = await this.$axios.get(
      revisionsUrl('jobTemplate', this.item.id),
      rowRequest(this.item.workspace_id)
    )
  },
  methods: {
    submit() {
      let choice = {}
      if (this.mode === 'draft') choice = { draft: true }
      else if (this.mode === 'revision' && this.version) choice = { revision: this.version }
      this.iVisible = false
      this.$emit('submit', choice)
    }
  }
}
</script>

<style lang="scss" scoped>
.run-version {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.run-version__option {
  height: auto;
  margin-right: 0;

  :deep(.el-radio__label) {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
}

.run-version__select {
  width: 240px;
}

.run-version__help {
  margin-top: 16px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}
</style>

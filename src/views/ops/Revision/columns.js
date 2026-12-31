import { h } from 'vue'
import { ElTag } from 'element-plus'
import { translator } from '@/layout/components/GenericDetailPage/heading'
import { revisionLabel, revisionState } from '@/utils/jms/resourceRevisions'
import { isGitProject, revisionCommitLabel } from '@/utils/jms/gitProjects'

// List column with the published version of a script, project or job template, marked
// when its draft has unpublished changes.
export function revisionColumnMeta(vm) {
  const t = translator(vm)
  return {
    label: t('OpsRevision.PublishedColumn'),
    width: '150px',
    formatter: (row) => {
      // Git projects publish by syncing: their version is the commit, never a draft.
      if (isGitProject(row)) {
        const revision = row.latest_revision && { ...row.latest_revision, commit: row.git_commit }
        return h(
          'span',
          { title: row.git_commit || undefined },
          revisionCommitLabel(revision) || '-'
        )
      }
      const state = revisionState(row)
      const tag =
        state === 'published'
          ? null
          : h(
              ElTag,
              {
                type: 'warning',
                size: 'small',
                disableTransitions: true,
                title: t('OpsRevision.UnpublishedTip')
              },
              () =>
                state === 'never' ? t('OpsRevision.NeverPublished') : t('OpsRevision.Unpublished')
            )
      return h('span', { style: 'display: inline-flex; align-items: center; gap: 6px' }, [
        h('span', revisionLabel(row.latest_revision) || '-'),
        tag
      ])
    }
  }
}

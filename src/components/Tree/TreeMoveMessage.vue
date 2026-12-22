<template>
  <div
    class="tree-move-message"
    role="group"
    :aria-label="$t('NodeMoveConfirmMessage', { src, dst })"
  >
    <svg-icon icon-class="nav-network" aria-hidden="true" />
    <i18n-t keypath="NodeMoveConfirmHint" tag="span" scope="global" aria-hidden="true">
      <template #path>
        <span class="tree-move-path">
          <bdi>{{ src }}</bdi>
          <span>→</span>
          <bdi>{{ dst }}</bdi>
        </span>
      </template>
    </i18n-t>
  </div>
</template>

<script setup>
defineProps({
  src: { type: String, required: true },
  dst: { type: String, required: true }
})
</script>

<style scoped>
.tree-move-message {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  line-height: 28px;
  text-wrap: pretty;
}

.tree-move-message .svg-icon {
  flex: none;
  margin-top: 5px;
  color: var(--el-color-primary);
  font-size: 18px;
}

.tree-move-path bdi {
  padding: 3px 7px;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-primary);
  background: var(--el-fill-color);
  white-space: pre-wrap;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

.tree-move-path bdi:last-child {
  background: color-mix(in srgb, var(--el-color-primary) 16%, var(--el-bg-color));
}

.tree-move-path span {
  margin: 0 6px;
  color: var(--el-text-color-regular);
  font-size: 18px;
  line-height: 1;
  vertical-align: -1px;
}
</style>

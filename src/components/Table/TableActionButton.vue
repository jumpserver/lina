<template>
  <el-button v-button-tooltip="label" :aria-label="label" class="table-action-btn" size="small">
    <svg-icon :icon-class="icon" />
  </el-button>
</template>

<script setup>
defineProps({
  label: { type: String, required: true },
  icon: { type: String, required: true }
})
</script>

<template>
  <svg
    class="svg-icon"
    aria-hidden="true"
    width="1em"
    height="1em"
    viewBox="0 0 20 20"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    :fill="pinned ? 'currentColor' : 'none'"
  >
    <g :transform="pinned ? undefined : 'rotate(45 10 10)'">
      <path
        d="M6.6 2.2h6.8a1 1 0 0 1 .62 1.78l-1.1.87.55 3.43 1.86 1.83a1 1 0 0 1-.7 1.71H5.37a1 1 0 0 1-.7-1.71l1.86-1.83.55-3.43-1.1-.87a1 1 0 0 1 .62-1.78Z"
      />
      <path d="M10 11.9v7" />
    </g>
  </svg>
</template>

<script setup>
defineProps({ pinned: Boolean })
</script>

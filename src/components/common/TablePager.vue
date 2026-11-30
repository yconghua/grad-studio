<template>
  <div class="pager">
    <button type="button" class="btn btn-sm" :disabled="disabled || page <= 1" @click="emit('change', page - 1)">上一页</button>
    <span>第 {{ page }} / {{ totalPages || 1 }} 页</span>
    <button type="button" class="btn btn-sm" :disabled="disabled || page >= (totalPages || 1)" @click="emit('change', page + 1)">下一页</button>
    <span>共 {{ total }} {{ unit }}</span>
  </div>
</template>

<script setup>
// 通用分页条：与全站表格分页保持同一文案、顺序与右对齐样式
defineProps({
  page: { type: Number, default: 1 },
  totalPages: { type: Number, default: 1 },
  total: { type: Number, default: 0 },
  unit: { type: String, default: '条' },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['change'])
</script>

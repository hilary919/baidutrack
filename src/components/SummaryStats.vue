<template>
  <ul class="result-show">
    <li v-for="(item, index) in items" :key="index">
      {{ item.label }}
      <span class="count">{{ item.value }}</span>
    </li>
  </ul>
</template>

<script setup>
defineProps({
  items: { type: Array, required: true },
})
</script>

<style scoped lang="less">
.result-show {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  padding-bottom: 24px;
  border-bottom: 1px solid #f0f0f0;
  margin-bottom: 20px;
  li {
    list-style: none;
    margin: 8px 24px;
    font-size: 14px;
    color: #666;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }
  .count {
    font-size: 28px;
    font-weight: 700;
    color: #1a1a1a;
  }
}
</style>

<template>
  <div class="container">
    <div class="query-card">
      <el-form :inline="true" label-width="80px">
        <el-form-item label="对比模式">
          <el-radio-group v-model="compareMode" @change="onModeChange">
            <el-radio-button label="m-o-m">环比</el-radio-button>
            <el-radio-button label="y-o-y">同比</el-radio-button>
            <el-radio-button label="custom">自定义</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <template v-if="compareMode === 'custom'">
          <el-form-item label="当期">
            <el-date-picker v-model="customA" type="daterange" range-separator="至"
              start-placeholder="开始" end-placeholder="结束"
              value-format="YYYYMMDD" format="YYYY-MM-DD" />
          </el-form-item>
          <el-form-item label="对比期">
            <el-date-picker v-model="customB" type="daterange" range-separator="至"
              start-placeholder="开始" end-placeholder="结束"
              value-format="YYYYMMDD" format="YYYY-MM-DD" />
          </el-form-item>
        </template>
        <el-form-item v-else>
          <span class="period-display">
            <span class="period-tag current">{{ periodLabel.current }}</span>
            <span class="vs-text">vs</span>
            <span class="period-tag compare">{{ periodLabel.compare }}</span>
          </span>
        </el-form-item>
        <el-form-item label="活动名称">
          <el-select v-model="selectedActivity" placeholder="请选择活动" clearable style="width: 220px">
            <el-option v-for="a in activityList" :key="a.id" :label="a.name" :value="a.id">
              <div class="activity-option">
                <span class="activity-option-name">{{ a.name }}</span>
                <el-icon class="activity-option-edit" @mousedown.stop.prevent @click.stop="openEditActivity(a)">
                  <Edit />
                </el-icon>
              </div>
            </el-option>
            <li class="activity-action-item" @mousedown.stop.prevent @click.stop="openAddActivity">
              <el-icon><Plus /></el-icon> 添加活动
            </li>
            <li class="activity-action-item" @mousedown.stop.prevent @click.stop="resetActivities">
              <el-icon><RefreshRight /></el-icon> 恢复默认
            </li>
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">查询</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div v-if="summary.length" class="compare-grid">
      <div class="compare-card" v-for="m in summary" :key="m.key">
        <div class="cc-header">{{ m.label }}</div>
        <div class="cc-body">
          <div class="cc-period current">
            <span class="cc-val">{{ m.current }}</span>
            <span class="cc-tag">当期</span>
          </div>
          <div class="cc-period compare">
            <span class="cc-val">{{ m.compare }}</span>
            <span class="cc-tag">对比期</span>
          </div>
        </div>
        <div class="cc-footer" :class="m.trend">
          <el-icon :size="18">
            <CaretTop v-if="m.trend === 'up'" />
            <CaretBottom v-else-if="m.trend === 'down'" />
            <Minus v-else />
          </el-icon>
          <span class="cc-diff">{{ m.diffText }}</span>
          <span class="cc-rate">{{ m.rateText }}</span>
        </div>
      </div>
    </div>

    <div v-else-if="!loading" class="empty-hint">选择对比模式后点击查询</div>

    <el-dialog
      v-model="activityDialogVisible"
      :title="activityDialogMode === 'add' ? '添加活动' : '编辑活动'"
      width="440px"
    >
      <el-form :model="activityForm" label-width="100px">
        <el-form-item label="活动名称">
          <el-input v-model="activityForm.name" placeholder="如：618大促" />
        </el-form-item>
        <el-form-item label="URL 关键字">
          <el-input v-model="activityForm.keyword" placeholder="用于匹配页面 URL 的关键字" />
          <div class="form-tip">页面 URL 包含该关键字时归入此活动</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="activityDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveActivity">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script>
import dayjs from 'dayjs'
import store from '@/store'
import api from '@/http/api'
import { VISITED_PAGE_METRICS, aggregateByKeyword, isRatioMetric, isTimeMetric, formatDuration } from '@/utils/metrics'
import { parseReportResult } from '@/utils/report'
import { ElMessage } from 'element-plus'
import { CaretTop, CaretBottom, Minus, Edit, Plus, RefreshRight } from '@element-plus/icons-vue'
import activitySelector from '@/mixins/activitySelector'

// 按活动对比时按关键字过滤 URL 明细，需全量拉取（接口 max_results 有上限，设大值覆盖更多匹配）
const ACTIVITY_MAX_RESULTS = 200

export default {
  name: 'ComparisonPage',
  mixins: [activitySelector],
  components: { CaretTop, CaretBottom, Minus, Edit, Plus, RefreshRight },
  data() {
    return {
      compareMode: 'm-o-m',
      periodA: [],
      periodB: [],
      customA: [],
      customB: [],
      summary: [],
      loading: false,
    }
  },
  computed: {
    periodLabel() {
      const fmt = 'YYYY年MM月'
      if (this.compareMode === 'm-o-m') {
        const prev = dayjs().subtract(1, 'month')
        return { current: prev.format(fmt), compare: prev.subtract(1, 'month').format(fmt) }
      }
      if (this.compareMode === 'y-o-y') {
        const prev = dayjs().subtract(1, 'month')
        return { current: prev.format(fmt), compare: prev.subtract(1, 'year').format(fmt) }
      }
      return { current: '', compare: '' }
    },
  },
  created() {
    this.onModeChange('m-o-m')
  },
  methods: {
    onModeChange(mode) {
      this.summary = []
      const prevMonth = dayjs().subtract(1, 'month')
      if (mode === 'm-o-m') {
        this.periodA = [prevMonth.startOf('month').format('YYYYMMDD'), prevMonth.endOf('month').format('YYYYMMDD')]
        this.periodB = [prevMonth.subtract(1, 'month').startOf('month').format('YYYYMMDD'), prevMonth.subtract(1, 'month').endOf('month').format('YYYYMMDD')]
      } else if (mode === 'y-o-y') {
        this.periodA = [prevMonth.startOf('month').format('YYYYMMDD'), prevMonth.endOf('month').format('YYYYMMDD')]
        this.periodB = [prevMonth.subtract(1, 'year').startOf('month').format('YYYYMMDD'), prevMonth.subtract(1, 'year').endOf('month').format('YYYYMMDD')]
      }
    },
    onSearch() {
      const siteId = store.state.site.site_id
      if (!siteId) return
      this.loading = true
      const metrics = VISITED_PAGE_METRICS.map(m => m.name).join(',')
      // 选中活动时按关键字过滤 URL 明细做聚合对比，需全量拉取；未选中沿用接口 sum
      const keyword = this.selectedActivityObj?.keyword
      const base = { site_id: siteId, metrics, method: 'visit/toppage/a', start_index: 0, max_results: keyword ? ACTIVITY_MAX_RESULTS : 1 }
      const a = this.compareMode === 'custom' ? this.customA : this.periodA
      const b = this.compareMode === 'custom' ? this.customB : this.periodB
      if (!a[0] || !a[1]) { ElMessage.warning('请选择当期日期范围'); this.loading = false; return }
      if (!b[0] || !b[1]) { ElMessage.warning('请选择对比期日期范围'); this.loading = false; return }
      const pA = { ...base, start_date: a[0], end_date: a[1] }
      const pB = { ...base, start_date: b[0], end_date: b[1] }

      Promise.all([api.getData(pA), api.getData(pB)]).then(([resA, resB]) => {
        this.loading = false
        if (!resA || !resB) return
        const parsedA = parseReportResult(resA)
        const parsedB = parseReportResult(resB)
        const sumA = keyword ? aggregateByKeyword(parsedA.result, keyword) : parsedA.sum
        const sumB = keyword ? aggregateByKeyword(parsedB.result, keyword) : parsedB.sum
        this.summary = VISITED_PAGE_METRICS.map((m, i) => {
          const aVal = Number(sumA[i]) || 0
          const bVal = Number(sumB[i]) || 0
          const diff = aVal - bVal
          const rate = bVal ? ((diff / bVal) * 100) : (aVal ? 100 : 0)
          const trend = diff > 0 ? 'up' : diff < 0 ? 'down' : ''
          return {
            key: m.name,
            label: m.label,
            current: this.fmtVal(aVal, m.name),
            compare: this.fmtVal(bVal, m.name),
            trend,
            diffText: this.fmtDiff(diff, m.name),
            rateText: this.fmtRate(rate),
          }
        })
      }).catch(() => { this.loading = false })
    },
    fmtVal(v, name) {
      if (isRatioMetric(name)) return v.toFixed(1) + '%'
      if (isTimeMetric(name)) return formatDuration(v, '0秒')
      return v.toLocaleString('zh-CN')
    },
    fmtDiff(diff, name) {
      const sign = diff >= 0 ? '+' : ''
      if (isRatioMetric(name)) return sign + diff.toFixed(2) + '%'
      if (isTimeMetric(name)) return sign + formatDuration(Math.abs(diff), '0秒')
      return sign + Math.abs(diff).toLocaleString('zh-CN')
    },
    fmtRate(rate) {
      const sign = rate >= 0 ? '+' : ''
      return sign + rate.toFixed(1) + '%'
    },
  },
}
</script>

<style scoped lang="less">
@import "@/assets/less/report.less";
.container {
  gap: 20px;
}
.query-card {
  padding: 16px 24px;
}
.period-display {
  display: flex; align-items: center; gap: 10px; font-size: 14px;
  .period-tag {
    padding: 5px 14px; border-radius: 4px; font-weight: 600;
    &.current { background: @primary-light; color: @primary; }
    &.compare { background: #fef0f0; color: @trend-up; }
  }
  .vs-text { color: @text-weak; font-weight: 700; font-size: 16px; }
}
.compare-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}
.compare-card {
  background: @bg-card;
  border-radius: @radius-lg;
  box-shadow: @shadow-card;
  padding: 20px 24px;
  display: flex; flex-direction: column; gap: 16px;
  transition: box-shadow 0.2s;
  &:hover { box-shadow: @shadow-hover; }
  .cc-header {
    font-size: 14px; font-weight: 600; color: @text-secondary;
  }
  .cc-body {
    display: flex; gap: 16px;
    .cc-period {
      flex: 1; display: flex; flex-direction: column; gap: 4px;
      .cc-val { font-size: 28px; font-weight: 700; color: @text-main; line-height: 1.1; }
      .cc-tag { font-size: 11px; color: @text-weak; }
      &.compare .cc-val { color: @text-secondary; }
    }
  }
  .cc-footer {
    display: flex; align-items: center; gap: 8px;
    padding-top: 12px; border-top: 1px solid @border;
    font-size: 14px; font-weight: 600;
    .cc-diff { font-size: 16px; }
    .cc-rate { font-size: 13px; margin-left: auto; }
    &.up   { color: @trend-up; }
    &.down { color: @trend-down; }
    color: @text-weak;
  }
}
.empty-hint {
  text-align: center; padding: 60px 0; color: @text-weak; font-size: 15px;
}
.activity-option {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;
  .activity-option-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .activity-option-edit {
    flex-shrink: 0; cursor: pointer; color: @text-weak;
    &:hover { color: @primary; }
  }
}
.activity-action-item {
  display: flex; align-items: center; gap: 6px;
  height: 34px; line-height: 34px; padding: 0 20px;
  margin-top: 4px; border-top: 1px solid @border;
  font-size: 14px; color: @primary; cursor: pointer;
  list-style: none;
  &:hover { background: @bg-hover; }
}
.form-tip { font-size: 12px; color: @text-weak; line-height: 1.5; }
</style>

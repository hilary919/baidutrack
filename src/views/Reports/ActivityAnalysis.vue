<template>
  <div class="container">
    <div class="query-card">
      <el-form :inline="true" label-width="80px">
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
        <el-form-item label="统计日期">
          <el-date-picker
            v-model="date"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            format="YYYY-MM-DD"
            value-format="YYYYMMDD"
          />
        </el-form-item>
        <el-form-item>
          <MetricSelector storage-key="activityanalysis" :metrics="pageMetrics" @change="onMetricsChange" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :disabled="!configLoaded" @click="onSearch">查询</el-button>
        </el-form-item>
        <el-form-item>
          <el-button type="success" @click="exportData">导出</el-button>
        </el-form-item>
      </el-form>
    </div>
    <div class="result-card">
      <SummaryStats :items="summaryItems" />
      <el-table v-loading="loading" :data="tableData" style="width: 100%">
        <el-table-column type="index" label="序号" width="50"></el-table-column>
        <template v-if="isAggregate">
          <el-table-column type="expand">
            <template #default="{ row }">
              <div class="expand-wrap">
                <el-table :data="row.urls" size="small">
                  <el-table-column prop="url" label="页面URL"></el-table-column>
                  <el-table-column
                    v-for="item in searchItems"
                    :key="item.name"
                    :prop="item.name"
                    :label="item.label"
                  >
                    <template #default="{ row: urlRow }">
                      {{ fmtVal(item.name, urlRow[item.name]) }}
                    </template>
                  </el-table-column>
                </el-table>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="activityName" label="活动名称"></el-table-column>
          <el-table-column prop="urlCount" label="URL数" width="90"></el-table-column>
        </template>
        <el-table-column v-else prop="url" label="页面URL"></el-table-column>
        <el-table-column
          v-for="item in searchItems"
          :key="item.name"
          :prop="item.name"
          :label="item.label"
        >
          <template #default="{ row }">
            {{ fmtVal(item.name, row[item.name]) }}
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!isAggregate" class="pagination-wrap">
        <el-pagination
          @current-change="handleCurrentChange"
          @size-change="handleSizeChange"
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          :total="totalNum"
        ></el-pagination>
      </div>
    </div>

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
import store from "@/store";
import api from "@/http/api";
import { ElMessage } from "element-plus";
import { Edit, Plus, RefreshRight } from "@element-plus/icons-vue";
import { exportExcel } from "@/utils/export";
import { loadMetrics, VISITED_PAGE_METRICS, formatMetricValue } from "@/utils/metrics";
import { parseReportResult, getDefaultDateRange } from "@/utils/report";
import SummaryStats from "@/components/SummaryStats.vue";
import MetricSelector from "@/components/MetricSelector.vue";
import activitySelector from "@/mixins/activitySelector";

const ALL_METRIC_NAMES = VISITED_PAGE_METRICS.map(m => m.name);
const COUNT_METRICS = ["pv_count", "visitor_count", "ip_count", "visit1_count", "outward_count", "exit_count"];
const AVG_STAY_INDEX = VISITED_PAGE_METRICS.findIndex(x => x.name === "average_stay_time");

function emptyGroup(name) {
  // 字段名 activityName 与表格 prop、导出列保持一致
  const g = { activityName: name, urlCount: 0, exitCount: 0, stayWeighted: 0, urls: [] };
  VISITED_PAGE_METRICS.forEach(m => { g[m.name] = 0; });
  return g;
}

export default {
  name: "ActivityAnalysis",
  components: { SummaryStats, MetricSelector, Edit, Plus, RefreshRight },
  mixins: [activitySelector],
  data() {
    return {
      pageMetrics: VISITED_PAGE_METRICS,
      searchItems: loadMetrics("activityanalysis", VISITED_PAGE_METRICS),
      date: [],
      tableData: [],
      totalNum: 0,
      currentPage: 1,
      pageSize: 20,
      loading: false,
      detailRows: [], // 明细模式过滤后的全部匹配行，供本地分页
      autoSiteId: null,
    };
  },
  computed: {
    isAggregate() {
      return !this.selectedActivity;
    },
    summaryItems() {
      return this.searchItems.map((m) => ({ label: m.label, value: this.fmtVal(m.name, m.value) }));
    },
  },
  created() {
    this.date = [...getDefaultDateRange()];
  },
  watch: {
    // 站点或配置加载完成后自动查询一次（autoSiteId 保证同一站点只查一次）
    siteId() {
      this.tryAutoQuery();
    },
    projectConfig() {
      this.tryAutoQuery();
    },
  },
  methods: {
    // 活动配置变更后重新查询（活动分析页会按活动聚合）
    onActivitiesChanged() {
      this.autoSiteId = null;
      this.tryAutoQuery();
    },
    tryAutoQuery() {
      const siteId = store.state.site.site_id;
      if (!siteId || !this.configLoaded || this.autoSiteId === siteId) return;
      this.autoSiteId = siteId;
      this.onSearch();
    },
    fmtVal(name, val) {
      return formatMetricValue(name, val);
    },
    onMetricsChange(metrics) {
      this.searchItems = metrics.map(m => ({ ...m }));
    },
    onSearch() {
      if (!this.date[0] || !this.date[1]) {
        ElMessage.warning("请选择统计日期");
        return;
      }
      this.currentPage = 1;
      this.totalNum = 0;
      this.tableData.length = 0;
      if (this.isAggregate) {
        this.fetchAggregate();
      } else {
        this.fetchDetail();
      }
    },
    // ---------- 聚合模式 ----------
    fetchAggregate() {
      const base = {
        site_id: store.state.site.site_id,
        start_date: this.date[0],
        end_date: this.date[1],
        metrics: ALL_METRIC_NAMES.join(","),
        method: "visit/toppage/a",
        start_index: 0,
        max_results: this.pageSize,
      };
      this.loading = true;
      api.getData(base).then(res => {
        if (!res) { this.loading = false; return; }
        const { total } = parseReportResult(res);
        if (total > this.pageSize) {
          api.getData({ ...base, max_results: total }).then(res2 => {
            if (!res2) { this.loading = false; return; }
            this.buildAggregate(res2);
          });
        } else {
          this.buildAggregate(res);
        }
      });
    },
    buildAggregate(res) {
      const { total, names, rows } = parseReportResult(res);
      if (total === 0) {
        // 站点无数据：清空表格显示空态，汇总归零
        this.tableData = [];
        this.buildSummary();
        this.loading = false;
        return;
      }
      const groups = this.activityList.map(a => emptyGroup(a.name));
      const other = emptyGroup("其他");
      for (let i = 0; i < names.length; i++) {
        const url = String(names[i][0].name || "");
        const lower = url.toLowerCase();
        const values = rows[i];
        let target = other;
        for (let j = 0; j < this.activityList.length; j++) {
          if (lower.indexOf(this.activityList[j].keyword.toLowerCase()) !== -1) {
            target = groups[j];
            break;
          }
        }
        this.addToGroup(target, url, values);
      }
      const list = groups.concat(other.urlCount ? [other] : []);
      list.forEach(g => {
        g.exit_ratio = g.pv_count ? ((g.exitCount / g.pv_count) * 100) : 0;
        g.average_stay_time = g.pv_count ? (g.stayWeighted / g.pv_count) : 0;
      });
      this.tableData = list;
      this.buildSummary();
      this.loading = false;
    },
    addToGroup(group, url, values) {
      group.urlCount++;
      const row = { url };
      VISITED_PAGE_METRICS.forEach((m, idx) => {
        const v = Number(values[idx]) || 0;
        group[m.name] += v;
        row[m.name] = v;
        if (m.name === "exit_count") group.exitCount += v;
        if (m.name === "pv_count") group.stayWeighted += (Number(values[AVG_STAY_INDEX]) || 0) * v;
      });
      group.urls.push(row);
    },
    buildSummary() {
      const sum = emptyGroup("汇总");
      this.tableData.forEach(g => {
        COUNT_METRICS.forEach(name => { sum[name] += g[name]; });
        sum.exitCount += g.exitCount;
        sum.stayWeighted += g.stayWeighted;
      });
      sum.exit_ratio = sum.pv_count ? ((sum.exitCount / sum.pv_count) * 100) : 0;
      sum.average_stay_time = sum.pv_count ? (sum.stayWeighted / sum.pv_count) : 0;
      this.searchItems.forEach(item => {
        item.value = sum[item.name] || 0;
      });
    },
    // ---------- 明细模式 ----------
    fetchDetail() {
      const keyword = this.selectedActivityObj.keyword;
      const base = {
        site_id: store.state.site.site_id,
        start_date: this.date[0],
        end_date: this.date[1],
        metrics: this.searchItems.map(m => m.name).join(","),
        method: "visit/toppage/a",
        start_index: 0,
        max_results: this.pageSize,
      };
      this.loading = true;
      api.getData(base).then(res => {
        if (!res) { this.loading = false; return; }
        const { total, sum, names, rows } = parseReportResult(res);
        this.searchItems.forEach((item, index) => {
          item.value = sum[index];
        });
        if (base.max_results !== total) {
          api.getData({ ...base, max_results: total }).then(res2 => {
            if (!res2) { this.loading = false; return; }
            const parsed = parseReportResult(res2);
            this.detailRows = this.filterDetailRows(parsed.names, parsed.rows, keyword);
            this.applyDetailPage();
          });
        } else {
          this.detailRows = this.filterDetailRows(names, rows, keyword);
          this.applyDetailPage();
        }
      });
    },
    filterDetailRows(names, rows, keyword) {
      const matches = [];
      names.forEach((url, index) => {
        if (String(url[0].name).toLowerCase().indexOf(keyword.toLowerCase()) !== -1) {
          const row = { url: url[0].name };
          this.searchItems.forEach((search, index2) => {
            row[search.name] = rows[index][index2];
          });
          matches.push(row);
        }
      });
      return matches;
    },
    applyDetailPage() {
      this.totalNum = this.detailRows.length;
      const start = (this.currentPage - 1) * this.pageSize;
      this.tableData = this.detailRows.slice(start, start + this.pageSize);
      this.loading = false;
    },
    handleCurrentChange(num) {
      this.currentPage = num;
      this.applyDetailPage();
    },
    handleSizeChange(size) {
      this.pageSize = size;
      this.currentPage = 1;
      this.applyDetailPage();
    },
    // ---------- 导出 ----------
    exportData() {
      const exportRows = this.tableData.map(row => {
        const obj = {};
        if (this.isAggregate) {
          obj["活动名称"] = row.activityName;
          obj["URL数"] = row.urlCount;
        } else {
          obj["页面URL"] = row.url;
        }
        this.searchItems.forEach(item => {
          obj[item.label] = row[item.name];
        });
        return obj;
      });
      if (!exportRows.length) { ElMessage.warning("暂无数据可导出"); return; }
      const name = this.isAggregate
        ? `活动分析_${this.date.join("_")}`
        : `活动分析_${this.selectedActivityObj.name}_${this.date.join("_")}`;
      exportExcel(exportRows, name);
    },
  },
};
</script>

<style scoped lang="less">
@import "@/assets/less/report.less";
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

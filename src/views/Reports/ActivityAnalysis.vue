<template>
  <div class="container">
    <div class="query-card">
      <el-form :inline="true" label-width="80px">
        <el-form-item label="活动名称">
          <el-select v-model="selectedActivity" placeholder="请选择活动" clearable style="width: 220px">
            <el-option label="全部活动" value="" />
            <el-option v-for="a in activityList" :key="a.id" :label="a.name" :value="a.id" />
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
      <ul class="result-show">
        <li v-for="(item, index) in searchItems" :key="index">
          {{ item.label }}
          <span class="count">{{ fmtVal(item.name, item.value) }}</span>
        </li>
      </ul>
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
                    <template v-if="isFormattedMetric(item.name)" #default="{ row: urlRow }">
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
          <template v-if="isFormattedMetric(item.name)" #default="{ row }">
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
  </div>
</template>

<script>
import dayjs from "dayjs";
import store from "@/store";
import api from "@/http/api";
import { ElMessage } from "element-plus";
import { exportExcel } from "@/utils/export";
import { loadMetrics, VISITED_PAGE_METRICS, formatMetricValue } from "@/utils/metrics";
import { loadProjectConfig, getSiteActivities } from "@/utils/projectConfig";
import MetricSelector from "@/components/MetricSelector.vue";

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
  components: { MetricSelector },
  data() {
    return {
      pageMetrics: VISITED_PAGE_METRICS,
      searchItems: loadMetrics("activityanalysis", VISITED_PAGE_METRICS),
      activityList: [],
      configLoaded: false,
      selectedActivity: "",
      date: [],
      tableData: [],
      totalNum: 0,
      currentPage: 1,
      pageSize: 20,
      loading: false,
      detailRows: [], // 明细模式过滤后的全部匹配行，供本地分页
      projectConfig: null,
      autoSiteId: null,
    };
  },
  computed: {
    isAggregate() {
      return !this.selectedActivity;
    },
    selectedActivityObj() {
      return this.activityList.find(a => a.id === this.selectedActivity) || null;
    },
    // 不能直接 watch "store.state.site.site_id"：Options API 字符串路径基于组件实例解析，模块级 store 不会被监听
    siteId() {
      return store.state.site.site_id;
    },
  },
  created() {
    this.date = [
      dayjs().startOf("month").format("YYYYMMDD"),
      dayjs().subtract(1, "day").format("YYYYMMDD"),
    ];
    loadProjectConfig().then(cfg => {
      this.projectConfig = cfg;
      this.configLoaded = true;
      this.refreshActivities();
      this.tryAutoQuery();
    });
  },
  watch: {
    siteId() {
      this.refreshActivities();
      this.tryAutoQuery();
    },
  },
  methods: {
    // 当前站点的活动列表：从配置按 siteId 取值；切换站点后已选活动若不属于新站点则重置为全部活动
    refreshActivities() {
      this.activityList = this.projectConfig
        ? getSiteActivities(this.projectConfig, store.state.site.site_id)
        : [];
      if (this.selectedActivity && !this.activityList.some(a => a.id === this.selectedActivity)) {
        this.selectedActivity = "";
      }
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
    // 表格中这两列展示格式化值（退出率保留1位小数、平均停留时长转分秒）
    isFormattedMetric(name) {
      return name === "exit_ratio" || name === "average_stay_time";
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
        const result = res.body.data[0].result;
        if (result.total > this.pageSize) {
          api.getData({ ...base, max_results: result.total }).then(res2 => {
            if (!res2) { this.loading = false; return; }
            this.buildAggregate(res2);
          });
        } else {
          this.buildAggregate(res);
        }
      });
    },
    buildAggregate(res) {
      const result = res.body.data[0].result;
      if (result.total === 0) {
        // 站点无数据：清空表格显示空态，汇总归零
        this.tableData = [];
        this.buildSummary();
        this.loading = false;
        return;
      }
      const groups = this.activityList.map(a => emptyGroup(a.name));
      const other = emptyGroup("其他");
      const urlNames = result.items[0];
      const urlValues = result.items[1];
      for (let i = 0; i < urlNames.length; i++) {
        const url = String(urlNames[i][0].name || "");
        const lower = url.toLowerCase();
        const values = urlValues[i];
        let target = other;
        for (let j = 0; j < this.activityList.length; j++) {
          if (lower.indexOf(this.activityList[j].keyword.toLowerCase()) !== -1) {
            target = groups[j];
            break;
          }
        }
        this.addToGroup(target, url, values);
      }
      const rows = groups.concat(other.urlCount ? [other] : []);
      rows.forEach(g => {
        g.exit_ratio = g.pv_count ? ((g.exitCount / g.pv_count) * 100) : 0;
        g.average_stay_time = g.pv_count ? (g.stayWeighted / g.pv_count) : 0;
      });
      this.tableData = rows;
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
        const result = res.body.data[0].result;
        this.searchItems.forEach((item, index) => {
          item.value = result.sum[0][index];
        });
        if (base.max_results !== result.total) {
          api.getData({ ...base, max_results: result.total }).then(res2 => {
            if (!res2) { this.loading = false; return; }
            this.detailRows = this.filterDetailRows(res2.body.data[0].result, keyword);
            this.applyDetailPage();
          });
        } else {
          this.detailRows = this.filterDetailRows(result, keyword);
          this.applyDetailPage();
        }
      });
    },
    filterDetailRows(result, keyword) {
      const rows = [];
      result.items[0].forEach((url, index) => {
        if (String(url[0].name).toLowerCase().indexOf(keyword.toLowerCase()) !== -1) {
          const row = { url: url[0].name };
          this.searchItems.forEach((search, index2) => {
            row[search.name] = result.items[1][index][index2];
          });
          rows.push(row);
        }
      });
      return rows;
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
.container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.query-card, .result-card {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
  padding: 20px 24px;
}
.query-card {
  :deep(.el-form) { margin-bottom: 0; }
  :deep(.el-form-item) { margin-bottom: 0; }
}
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
    .count {
      font-size: 28px;
      font-weight: 700;
      color: #1a1a1a;
    }
  }
}
.expand-wrap {
  padding: 8px 16px;
  background: #fafbfc;
}
.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid #f0f0f0;
}
:deep(.el-table) {
  --el-table-border-color: #f0f0f0;
  .el-table__header th {
    background: #fafafa;
    font-weight: 600;
    color: #333;
  }
}
</style>

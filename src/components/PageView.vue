<template>
  <div class="container">
    <div class="query-card">
      <el-form :inline="true" ref="form" label-width="80px">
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
        <el-form-item label="url关键字">
          <el-input v-model="filterKeyword" clearable placeholder="输入URL关键字过滤" />
        </el-form-item>
        <el-form-item>
          <MetricSelector :storage-key="metricsKey" :metrics="pageMetrics" @change="onMetricsChange" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">查询</el-button>
        </el-form-item>
        <el-form-item>
          <el-button type="success" @click="exportData">导出</el-button>
        </el-form-item>
      </el-form>
    </div>
    <div class="result-card">
      <SummaryStats :items="summaryItems" />
      <SummaryStats v-if="filterKeyword" :items="filterSummaryItems" />
      <el-table v-loading="loading" :data="tableData" style="width: 100%">
        <el-table-column type="index" label="序号" width="50"> </el-table-column>
        <el-table-column prop="url" label="页面URL"> </el-table-column>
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
      <div v-if="!filterKeyword" class="pagination-wrap">
        <el-pagination
          @current-change="handleCurrentChange"
          @size-change="handleSizeChange"
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          :total="totalNum"
        >
        </el-pagination>
      </div>
    </div>
  </div>
</template>

<script>
import store from "@/store";
import api from "@/http/api";
import { exportExcel } from "@/utils/export";
import { loadMetrics, VISITED_PAGE_METRICS, formatMetricValue } from "@/utils/metrics";
import { parseReportResult, getDefaultDateRange } from "@/utils/report";
import SummaryStats from "@/components/SummaryStats.vue";
import MetricSelector from "@/components/MetricSelector.vue";
export default {
  name: "PageView",
  components: { SummaryStats, MetricSelector },
  props: {
    metricsKey: {
      type: String,
      default: 'visitedpage',
    },
  },
  data() {
    return {
      date: [],
      filterKeyword: "",
      pageMetrics: VISITED_PAGE_METRICS,
      searchItems: loadMetrics(this.metricsKey, VISITED_PAGE_METRICS),
      tableData: [],
      totalNum: 0,
      currentPage: 1,
      pageSize: 20,
      params: {
        site_id: store.state.site.site_id,
        start_date: "",
        end_date: "",
        metrics: "",
        method: "visit/toppage/a",
        start_index: 0,
        max_results: 20,
      },
      filterData: {
        pv_count: 0,
        visitor_count: 0,
      },
      loading: false,
    };
  },
  computed: {
    summaryItems() {
      return this.searchItems.map((m) => ({ label: m.label, value: this.fmtVal(m.name, m.value) }));
    },
    filterSummaryItems() {
      const items = [];
      Object.entries(this.filterData).forEach(([key, count]) => {
        const label = this.getMetricLabel(key);
        if (count !== 0 && label) items.push({ label: `关键字${label}`, value: count });
      });
      return items;
    },
  },
  created() {
    this.date = [...getDefaultDateRange()];
  },
  methods: {
    fmtVal(name, val) {
      return formatMetricValue(name, val);
    },
    getMetricLabel(name) {
      const m = this.pageMetrics.find(item => item.name === name);
      return m ? m.label : '';
    },
    onMetricsChange(metrics) {
      this.searchItems = metrics.map(m => ({ ...m }));
    },
    onSearch() {
      let that = this;
      that.params.site_id = store.state.site.site_id;
      let _metrics = [];
      that.searchItems.forEach((item) => {
        _metrics.push(item.name);
      });
      that.params.metrics = _metrics.join(",");
      that.params.start_date = that.date[0];
      that.params.end_date = that.date[1];
      that.params.start_index = 0;
      that.params.max_results = that.pageSize;
      that.currentPage = 1;
      that.getData();
    },
    getData() {
      let that = this;
      that.tableData.length = 0;
      that.filterData = {
        pv_count: 0,
        visitor_count: 0,
      };
      that.loading = true;
      api.getData(that.params).then((res) => {
        if (!res) { that.loading = false; return; }
        const { total, sum, names, rows } = parseReportResult(res);
        that.totalNum = total;
        // 数据总览
        that.searchItems.map((item, index) => {
          return (item.value = sum[index]);
        });
        if (that.filterKeyword) {
          // 关键字模式下全量拉取（接口分页上限固定），再按关键字过滤
          if (that.params.max_results !== total) {
            that.params.start_index = 0;
            that.params.max_results = total;
            that.getData();
          } else {
            names.forEach((url, index) => {
              if (
                url[0].name
                  .toLowerCase()
                  .indexOf(that.filterKeyword.toLowerCase()) !== -1
              ) {
                let searchs = {};
                that.searchItems.forEach((search, index2) => {
                  searchs[search.name] = rows[index][index2];
                  if (
                    ["pv_count", "visitor_count"].indexOf(search.name) !== -1
                  ) {
                    that.filterData[search.name] += rows[index][index2];
                  }
                });
                that.tableData.push({ url: url[0].name, ...searchs });
              }
            });
            that.loading = false;
          }
        } else {
          // 表格数据格式化
          names.forEach((url) => {
            that.tableData.push({ url: url[0].name });
          });
          rows.forEach((item, index) => {
            that.searchItems.forEach((search, index2) => {
              that.tableData[index][search.name] = item[index2];
            });
          });
          that.loading = false;
        }
      });
    },
    handleCurrentChange(num) {
      this.params.start_index = (num - 1) * this.params.max_results;
      this.getData();
    },
    handleSizeChange(size) {
      this.pageSize = size;
      this.params.max_results = size;
      this.params.start_index = 0;
      this.currentPage = 1;
      this.getData();
    },
    exportData() {
      const exportArr = this.tableData.map(row => {
        const obj = { 页面URL: row.url };
        this.searchItems.forEach(item => {
          obj[item.label] = row[item.name];
        });
        return obj;
      });
      exportExcel(exportArr, `受访页面_${this.date.join('_')}`);
    },
  },
};
</script>

<style scoped lang="less">
@import "@/assets/less/report.less";
</style>

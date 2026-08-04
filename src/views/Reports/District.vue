<template>
  <div class="container">
    <div class="query-card">
      <el-form :inline="true" ref="form" label-width="80px">
        <el-form-item label="统计日期">
          <el-date-picker
            v-model="date"
            type="daterange"
            align="center"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            format="YYYY-MM-DD"
            value-format="YYYYMMDD"
          >
          </el-date-picker>
        </el-form-item>
        <el-form-item label="统计维度">
          <el-radio-group v-model="viewMode" @change="onViewModeChange">
            <el-radio-button label="province">按省份</el-radio-button>
            <el-radio-button label="city">按城市</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <MetricSelector storage-key="district" :metrics="districtMetrics" @change="onMetricsChange" />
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
      <el-table v-loading="loading" :data="tableData" :row-key="viewMode === 'province' ? 'areaCode' : undefined" style="width: 100%" @expand-change="onExpandChange">
        <el-table-column type="index" label="序号" width="50">
        </el-table-column>
        <el-table-column v-if="viewMode === 'province'" type="expand">
          <template #default="{ row }">
            <div class="expand-wrap" v-loading="row.cityLoading">
              <el-table :data="row.cities" size="small">
                <el-table-column prop="area" label="城市"></el-table-column>
                <el-table-column
                  v-for="item in searchItems"
                  :key="item.name"
                  :prop="item.name"
                  :label="item.label"
                >
                  <template #default="{ row: cityRow }">
                    {{ fmtVal(item.name, cityRow[item.name]) }}
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column v-if="viewMode === 'city'" prop="province" label="省份" width="120">
        </el-table-column>
        <el-table-column prop="area" :label="viewMode === 'province' ? '省份' : '城市'">
        </el-table-column>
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
    </div>
  </div>
</template>

<script>
import store from "@/store";
import api from "@/http/api";
import { exportExcel } from "@/utils/export";
import { loadMetrics, DISTRICT_METRICS, formatMetricValue } from "@/utils/metrics";
import { parseReportResult, getDefaultDateRange, sortByMetric } from "@/utils/report";
import SummaryStats from "@/components/SummaryStats.vue";
import MetricSelector from "@/components/MetricSelector.vue";
export default {
  name: "DistrictPage",
  components: { SummaryStats, MetricSelector },
  data() {
    return {
      date: [],
      districtMetrics: DISTRICT_METRICS,
      searchItems: loadMetrics('district', DISTRICT_METRICS),
      tableData: [],
      totalNum: 0,
      params: {
        site_id: store.state.site.site_id,
        start_date: "",
        end_date: "",
        metrics: "pv_count,visitor_count",
        method: "visit/district/a",
        start_index: 0,
        max_results: 40,
        viewType: "",
        area: "",
      },
      current: 0,
      loading: false,
      viewMode: 'province',
    };
  },
  computed: {
    summaryItems() {
      return this.searchItems.map((m) => ({ label: m.label, value: this.fmtVal(m.name, m.value) }));
    },
  },
  created() {
    this.date = [...getDefaultDateRange()];
  },
  methods: {
    fmtVal(name, val) {
      return formatMetricValue(name, val);
    },
    onMetricsChange(metrics) {
      this.searchItems = metrics.map(m => ({ ...m }));
    },
    onViewModeChange() {
      this.tableData.length = 0;
    },
    onSearch() {
      this.params.site_id = store.state.site.site_id;
      this.params.metrics = this.searchItems.map(m => m.name).join(',');
      this.params.start_index = 0;
      this.totalNum = 0;
      this.current = 0;
      this.tableData.length = 0;
      this.getData();
    },
    getData(areaItem) {
      const that = this;
      that.params.start_date = that.date[0];
      that.params.end_date = that.date[1];
      that.loading = true;

      if (that.viewMode === 'province') {
        // 按省份：只查 visit/district/a
        that.params.method = "visit/district/a";
        that.params.viewType = "";
        that.params.area = "";
        api.getData(that.params).then((res) => {
          if (!res) { that.loading = false; return; }
          const { sum, names, rows } = parseReportResult(res);
          that.searchItems.map((item, index) => {
            return (item.value = sum[index]);
          });
          names.forEach((item) => {
            that.tableData.push({
              area: item[0].name || item[0].area,
              areaCode: item[0].area,
              cities: [],
              cityLoading: false,
              cityLoaded: false,
            });
          });
          rows.forEach((dataRow, index) => {
            that.searchItems.forEach((search, index2) => {
              that.tableData[index][search.name] = dataRow[index2];
            });
          });
          that.tableData = sortByMetric(that.tableData, "pv_count");
          that.loading = false;
        });
        return;
      }

      // 按城市：先查省份再递归查城市
      if (!areaItem) {
        that.params.method = "visit/district/a";
        that.params.viewType = "";
        that.params.area = "";
      } else {
        that.params.method = "visit/district/top";
        that.params.viewType = "city";
        that.params.area = areaItem.area;
      }
      api.getData(that.params).then((res) => {
        if (!res) { that.loading = false; return; }
        const { total, sum, names, rows } = parseReportResult(res);
        if (!areaItem) {
          that.totalNum += total;
          that.searchItems.map((item, index) => {
            return (item.value = sum[index]);
          });
          names.forEach((item) => {
            that.getData(item[0]);
          });
        } else {
          let len = that.tableData.length;
          names.forEach((item) => {
            that.tableData.push({
              province: areaItem.name,
              area: item[0].name,
            });
          });
          rows.forEach((item) => {
            that.searchItems.forEach((search, index2) => {
              that.tableData[len][search.name] = item[index2];
            });
            len++;
          });
          that.current++;
          if (that.current === that.totalNum) {
            that.tableData = sortByMetric(that.tableData, "pv_count");
            that.loading = false;
          }
        }
      });
    },
    onExpandChange(row, expandedRows) {
      // 省份行展开时加载该省城市数据（已加载则复用，避免重复请求）。
      // 依赖表格 row-key（areaCode）：el-table 深监听 data，任意行属性变更都会重算展开行，
      // 没有 row-key 会清空全部展开状态（首次点击不展开、展开其他省份时收起已展开的）
      if (expandedRows.indexOf(row) !== -1 && !row.cityLoaded && !row.cityLoading) {
        this.loadCities(row);
      }
    },
    loadCities(row) {
      const that = this;
      row.cityLoading = true;
      const params = {
        ...that.params,
        method: "visit/district/top",
        viewType: "city",
        // 接口 area 参数需要区域编码（同按城市查询 areaItem.area），不是展示名
        area: row.areaCode,
        start_index: 0,
      };
      api.getData(params).then((res) => {
        row.cityLoading = false;
        row.cityLoaded = true;
        if (!res) return;
        const { names, rows } = parseReportResult(res);
        const cities = [];
        names.forEach((item, index) => {
          const cityRow = { area: item[0].name || item[0].area };
          that.searchItems.forEach((search, index2) => {
            cityRow[search.name] = rows[index][index2];
          });
          cities.push(cityRow);
        });
        row.cities = cities;
      });
    },
    exportData() {
      exportExcel(this.tableData, `访问地区TOP10_${this.date.join("_")}`);
    },
  },
};
</script>

<style scoped lang="less">
@import "@/assets/less/report.less";
.expand-wrap {
  min-height: 100px;
}
</style>

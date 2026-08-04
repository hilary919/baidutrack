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
      <ul class="result-show">
        <li v-for="(item, index) in searchItems" :key="index">
          {{ item.label }}
          <span class="count">{{ fmtVal(item.name, item.value) }}</span>
        </li>
      </ul>
      <ul v-if="filterKeyword" class="result-show">
        <li v-for="(count, key) in filterData" v-show="count !== 0 && getMetricLabel(key)" :key="key">
          关键字{{ getMetricLabel(key) }}
          <span class="count">{{ count }}</span>
        </li>
      </ul>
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
import dayjs from "dayjs";
import store from "@/store";
import api from "@/http/api";
import { exportExcel } from "@/utils/export";
import { loadMetrics, VISITED_PAGE_METRICS, formatMetricValue } from "@/utils/metrics";
import MetricSelector from "@/components/MetricSelector.vue";
// 关键字查询模式的全量拉取上限（接口 max_results 有上限，超出截断，设大值覆盖更多匹配）
const KEYWORD_MAX_RESULTS = 200;
export default {
  name: "PageView",
  components: { MetricSelector },
  emits: ["updateKeyword"],
  props: {
    metricsKey: {
      type: String,
      default: 'visitedpage',
    },
    keyword: {
      type: String,
    },
  },
  data() {
    return {
      date: "",
      filterKeyword: this.keyword || "",
      pageMetrics: VISITED_PAGE_METRICS,
      searchItems: loadMetrics(this.metricsKey, VISITED_PAGE_METRICS),
      json_fields: {},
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
  created() {
    let that = this;
    // // 初始化日期
    let now = new Date();
    let nowTime = now.getTime();
    let oneDayTime = 24 * 60 * 60 * 1000;
    // 月初
    let FirstTime = new Date(nowTime - (now.getDate() - 1) * oneDayTime);
    let yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    this.date = [
      dayjs(FirstTime).format("YYYYMMDD"),
      dayjs(yesterday).format("YYYYMMDD"),
    ];

    // 初始化表格标题
    let _json = {};
    that.searchItems.forEach((item) => {
      _json[item.label] = item.name;
    });
    that.json_fields = { 页面URL: "url", ..._json };

    // 页面初始化查询
    // that.getData();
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
        if (res.header.desc === "success") {
          let resData = res.body.data[0].result;
          that.totalNum = resData.total;
          // 数据总览
          that.searchItems.map((item, index) => {
            return (item.value = resData.sum[0][index]);
          });
          if (that.filterKeyword) {
            if (
              that.params.max_results < resData.total &&
              that.params.max_results !== KEYWORD_MAX_RESULTS
            ) {
              that.params.start_index = 0;
              that.params.max_results = KEYWORD_MAX_RESULTS;
              that.getData();
            } else {
              // 按关键词筛选
              resData.items[0].forEach((url, index) => {
                if (
                  url[0].name
                    .toLowerCase()
                    .indexOf(that.filterKeyword.toLowerCase()) !== -1
                ) {
                  let searchs = {};
                  that.searchItems.forEach((search, index2) => {
                    searchs[search.name] = resData.items[1][index][index2];
                    if (
                      ["pv_count", "visitor_count"].indexOf(search.name) !== -1
                    ) {
                      that.filterData[search.name] +=
                        resData.items[1][index][index2];
                    }
                  });
                  that.tableData.push({ url: url[0].name, ...searchs });
                }
              });
              that.loading = false;
            }
          } else {
            // 表格数据格式化
            resData.items[0].forEach((url) => {
              that.tableData.push({ url: url[0].name });
            });
            resData.items[1].forEach((item, index) => {
              that.searchItems.forEach((search, index2) => {
                that.tableData[index][search.name] = item[index2];
              });
            });
            that.loading = false;
          }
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

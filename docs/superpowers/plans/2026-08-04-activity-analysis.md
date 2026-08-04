# 活动分析页面 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增「活动分析」页面，按 public 配置文件中的活动路径关键字聚合站点流量数据，并提供 URL 参数 → 配置文件 → localStorage 三层认证回退。

**Architecture:** 新建 `src/utils/projectConfig.ts` 统一加载 `public/project-config.json`（fetch + 内存缓存 + 容错；activities 以 siteId 为键），路由守卫新增配置文件凭证回退层；新建 `src/views/Reports/ActivityAnalysis.vue` 参考 `PageView.vue` 的接口模式（`getData` + `visit/toppage/a`），按当前站点活动配置聚合（聚合模式拉全量 URL 客户端按关键字归组并重算 ratio/平均时长指标，明细模式复刻 PageView 关键字过滤逻辑）。路由、菜单、iconMap 同步注册。

**Tech Stack:** Vue 3 (Options API, 与现有 Reports 页面一致) / Element Plus / Vuex / dayjs / axios / vue-cli 5

**验证方式说明（偏离 TDD）:** 本项目无任何测试框架（package.json 无 test script、无 jest/vitest 配置），已批准的设计文档第 8 节明确测试方式为 `npx tsc --noEmit` + 手工验证。本计划所有任务以 tsc + 本地 dev server 手工清单验证。

**Spec:** `docs/superpowers/specs/2026-08-04-activity-analysis-design.md`

**工作区前置状态（重要）：** 此前已把既有改动单独提交（`ae775dd feat: URL参数登录校验与skipAuthRedirect`）。**需求变更（2026-08-04 用户确认）：** 配置文件改名统一为项目配置 `project-config.json`，`activities` 以 siteId 为键；加载器文件 `src/utils/projectConfig.ts`。Task 1/2 早期提交（`7b87ebc`、`12e4c2a`，旧文件名）已存在，本次按新结构重做并新建提交覆盖（不重写历史）。

---

## 文件结构

| 文件 | 动作 | 职责 |
|------|------|------|
| `public/project-config.json` | 新增 | 统一项目配置：可选凭证 + activities（**以 siteId 为键**，值为该站点活动数组），随 public 目录部署 |
| `src/utils/projectConfig.ts` | 新增 | 配置加载：fetch + 模块级缓存 + 解析容错（空凭证视为缺省）+ `getSiteActivities` 取当前站点活动 |
| `src/views/Reports/ActivityAnalysis.vue` | 新增 | 页面主体：查询条件、聚合/明细双模式、汇总条、表格、导出 |
| `src/router/index.ts` | 修改 | 路由注册 + 认证回退（URL → 配置文件 → localStorage → 登录页） |
| `src/store/index.ts` | 修改 | 菜单项「活动分析」 |
| `src/components/layout.vue` | 修改 | `iconMap` 注册 `Aim` 图标 |

---

### Task 1: 配置文件 `public/project-config.json`

**Files:**
- Create: `public/project-config.json`
- Delete: `public/activity-config.json`（旧文件，已被 7b87ebc 提交，本次删除）

- [ ] **Step 1: 创建配置文件**

```json
{
  "userName": "",
  "accessToken": "",
  "activities": {
    "123456": [
      { "id": "1", "name": "618大促", "keyword": "618" },
      { "id": "2", "name": "双11", "keyword": "shuang11" }
    ]
  }
}
```

凭证留空字符串（加载器会视为缺省，跳过认证补位，保证拿到仓库的默认配置不会触发校验失败回登录页）。`activities` 以 **siteId 为键**（示例站点 id `123456` 为占位，部署方替换为真实站点 id），值为该站点下的活动数组。部署方按需填写。

- [ ] **Step 2: 删除旧文件并提交**

```bash
git rm public/activity-config.json
git add public/project-config.json
git commit -m "feat: 项目配置文件（站点维度活动配置）"
```

---

### Task 2: 配置加载器 `src/utils/projectConfig.ts`

**Files:**
- Create: `src/utils/projectConfig.ts`
- Delete: `src/utils/activityConfig.ts`（旧文件，已被 12e4c2a 提交，本次删除）

- [ ] **Step 1: 实现加载器**

```typescript
export interface ActivityItem {
  id: string
  name: string
  keyword: string
}

export interface ProjectConfig {
  userName?: string
  accessToken?: string
  activities: Record<string, ActivityItem[]>
}

const EMPTY_CONFIG: ProjectConfig = { activities: {} }

let cached: Promise<ProjectConfig> | null = null

// 空字符串凭证视为缺省，避免默认配置触发无效校验
function parseConfig(raw: any): ProjectConfig {
  const pick = (v: any) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const rawActivities = raw?.activities && typeof raw.activities === 'object' ? raw.activities : {}
  const activities: Record<string, ActivityItem[]> = {}
  Object.keys(rawActivities).forEach((siteId) => {
    if (!Array.isArray(rawActivities[siteId])) return
    const list = rawActivities[siteId]
      .map((a: any) => ({
        id: String(a?.id ?? ''),
        name: String(a?.name ?? ''),
        keyword: String(a?.keyword ?? ''),
      }))
      .filter((a: any) => a.name && a.keyword)
    if (list.length) activities[String(siteId)] = list
  })
  return {
    userName: pick(raw?.userName),
    accessToken: pick(raw?.accessToken),
    activities,
  }
}

// 模块级缓存：成功失败都只加载一次，失败降级为空配置
export function loadProjectConfig(): Promise<ProjectConfig> {
  if (!cached) {
    cached = fetch(`${process.env.BASE_URL}project-config.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`project-config fetch failed: ${res.status}`)
        return res.json()
      })
      .then(parseConfig)
      .catch(() => EMPTY_CONFIG)
  }
  return cached
}

// 取指定站点（当前站点）的活动列表；未配置返回空数组
export function getSiteActivities(config: ProjectConfig, siteId: number | string): ActivityItem[] {
  return config.activities[String(siteId)] || []
}
```

注意：`.filter((a: any) => ...)` 必须显式标注 `any`——本仓库 TypeScript 4.5.5 + strict 下，`.map` 结果推断为 `any[]` 导致回调参数隐式 any（TS7006）。

- [ ] **Step 2: 类型检查**

Run: `npx tsc --noEmit`
Expected: 无输出（退出码 0）

- [ ] **Step 3: 删除旧文件并提交**

```bash
git rm src/utils/activityConfig.ts
git add src/utils/projectConfig.ts
git commit -m "feat: 项目配置加载器（站点维度）"
```

---

### Task 3: 路由守卫认证回退

**Files:**
- Modify: `src/router/index.ts`

当前守卫结构（需在 URL 分支之后、localStorage 分支之前插入配置分支）：

1. `to.path === '/login'` → 放行
2. URL 有 `userName` + `token`/`accessToken` → 写入 localStorage → `getSiteList({skipAuthRedirect:true})` 校验 → 通过放行 / 失败清态回登录页
3. （新增）配置文件有凭证 → 记录 prevLoginUser → 写入 localStorage → 校验 → 失败恢复 prevLoginUser
4. localStorage 有 `loginUser` → 放行
5. 都没有 → 保存 site 参数 → 跳登录页

- [ ] **Step 1: 加入加载器 import**

在文件顶部 import 区（现有第 1-3 行 `createRouter` / `store` / `api` 之后）增加：

```typescript
import { loadProjectConfig } from '@/utils/projectConfig'
```

- [ ] **Step 2: 插入配置凭证回退分支**

在 URL 参数分支（`if (urlUser && urlToken) { ... return }`）之后、`if (localStorage.getItem('loginUser'))` 之前插入：

```typescript
  // URL 无凭证时，尝试配置文件账号补位（project 配置，供无 URL 参数访问时使用）
  const config = await loadProjectConfig()
  if (config.userName && config.accessToken) {
    const configLogin = JSON.stringify({ userName: config.userName, accessToken: config.accessToken })
    const prevLoginUser = localStorage.getItem('loginUser')
    if (prevLoginUser !== configLogin) {
      localStorage.setItem('loginUser', configLogin)
      const res = await api.getSiteList({ skipAuthRedirect: true }).catch(() => null)
      if (!res) {
        // 配置凭证无效：恢复原登录态（有则写回，无则移除），继续走 localStorage 判断
        if (prevLoginUser) localStorage.setItem('loginUser', prevLoginUser)
        else localStorage.removeItem('loginUser')
      }
    }
  }
```

行为要点：

- `prevLoginUser === configLogin` 时跳过校验（首次成功登录后 localStorage 即等于配置凭证，后续导航免 API 校验，与 URL 分支/原 localStorage 分支行为一致）
- 校验失败恢复原状态：不 fail-open（配置凭证无效不放行）、不误杀已有会话

- [ ] **Step 3: 类型检查**

Run: `npx tsc --noEmit`
Expected: 无输出（退出码 0）

- [ ] **Step 4: 手工验证认证回退（dev server）**

Run: `npm run dev`

| 场景 | 操作 | 预期 |
|------|------|------|
| localStorage 清空 + 配置凭证为空 | 访问 `/#/home` | 跳登录页 |
| localStorage 清空 + 配置凭证有效（临时填真实账号） | 访问 `/#/home` | 直接进入首页（自动登录） |
| localStorage 清空 + 配置凭证无效（填错 token） | 访问 `/#/home` | 弹错误提示后跳登录页（fail-closed） |
| 已有有效登录态 + 配置凭证无效 | 先正常登录，再填错配置凭证刷新 | 保持原登录态进入首页（不误杀） |
| URL 带 `userName`+`token` | 访问 `/#/home?userName=xxx&token=yyy` | URL 凭证生效（原逻辑回归） |

验证后**把配置凭证恢复为空字符串**再提交（勿把真实凭证提交进仓库）。

- [ ] **Step 5: 提交**

```bash
git add src/router/index.ts
git commit -m "feat: 路由守卫支持配置文件凭证回退"
```

---

### Task 4: 路由、菜单、图标注册

**Files:**
- Modify: `src/router/index.ts`（routes 数组）
- Modify: `src/store/index.ts`（menuRouter）
- Modify: `src/components/layout.vue`（iconMap）

- [ ] **Step 1: 注册路由**

在 `src/router/index.ts` 的 children 数组末尾（`/comparison` 路由之后）追加：

```typescript
      {
        path: '/activityanalysis',
        name: 'activityAnalysis',
        component: () => import('../views/Reports/ActivityAnalysis.vue'),
        meta: {
          title: '活动分析'
        }
      },
```

- [ ] **Step 2: 注册菜单**

在 `src/store/index.ts` 的 `menuRouter` 数组末尾（`数据对比` 项之后）追加：

```typescript
      {
        title: '活动分析',
        path: '/activityanalysis',
        icon: 'Aim'
      },
```

- [ ] **Step 3: 注册图标**

在 `src/components/layout.vue`：

1. 第 85 行 import 语句追加 `Aim`：`import { ArrowDown, Fold, Expand, HomeFilled, View, Location, DataAnalysis, Aim } from "@element-plus/icons-vue";`
2. 第 103-108 行 `iconMap` 追加：`Aim,`

- [ ] **Step 4: 类型检查 + 手工验证**

Run: `npx tsc --noEmit`
Expected: 无输出

Run: `npm run dev` → 侧边栏出现「活动分析」菜单项（图标为瞄准镜样式），点击跳转 `/#/activityanalysis`，页面标题显示「活动分析」。（页面此时可能为空白/报错——Task 5 未完成属预期，仅验证路由与菜单不报错即可）

- [ ] **Step 5: 提交**

```bash
git add src/router/index.ts src/store/index.ts src/components/layout.vue
git commit -m "feat: 注册活动分析路由与菜单"
```

---

### Task 5: 活动分析页面 `src/views/Reports/ActivityAnalysis.vue`

**Files:**
- Create: `src/views/Reports/ActivityAnalysis.vue`

- [ ] **Step 1: 创建页面组件（完整代码）**

```vue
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
          <el-table-column prop="activityName" label="活动名称"></el-table-column>
          <el-table-column prop="urlCount" label="URL数" width="90"></el-table-column>
        </template>
        <el-table-column v-else prop="url" label="页面URL"></el-table-column>
        <el-table-column
          v-for="item in searchItems"
          :key="item.name"
          :prop="item.name"
          :label="item.label"
        ></el-table-column>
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
  const g = { activityName: name, urlCount: 0, exitCount: 0, stayWeighted: 0 };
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
        this.addToGroup(target, values);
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
    addToGroup(group, values) {
      group.urlCount++;
      VISITED_PAGE_METRICS.forEach((m, idx) => {
        const v = Number(values[idx]) || 0;
        group[m.name] += v;
        if (m.name === "exit_count") group.exitCount += v;
        if (m.name === "pv_count") group.stayWeighted += (Number(values[AVG_STAY_INDEX]) || 0) * v;
      });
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
```

实现要点（与设计文档一一对应）：

- **查询条件**：活动下拉（全部活动 value="" + **当前站点**配置项 value=活动 id 字符串，数据来自 `getSiteActivities(projectConfig, site_id)`）、统计日期默认当月 1 号~昨日（YYYYMMDD）、列配置复用 MetricSelector（storage-key `activityanalysis`）
- **聚合模式**（`isAggregate`，未选活动）：无条件请求 `ALL_METRIC_NAMES` 全 8 项；先以 pageSize 查询拿 total，total > pageSize 时全量重查；客户端按关键字（大小写不敏感、配置顺序首个命中）归组，未匹配归「其他」（无未匹配则不显示该行）；`exit_ratio` 用 `exitCount/pv_count×100` 重算，`average_stay_time` 按 PV 加权平均；汇总条 = 全部行（含其他）之和，同规则重算，不取接口 sum
- **明细模式**（选中活动）：复刻 PageView 关键字过滤路径（先查 pageSize 拿 total → 全量重查 → 客户端过滤全部匹配行存入 `detailRows`）；汇总取接口 `resData.sum`；匹配行本地分页（`applyDetailPage` 切片，翻页/改页大小不发请求）
- **分页**：仅明细模式显示；聚合模式行数少不分页
- **站点维度活动**：`refreshActivities()` 按当前 `site_id` 从配置取活动列表；站点切换时下拉选项更新、已选活动若不属于新站点自动重置为「全部活动」
- **自动查询**：config 加载完成且站点就绪后自动执行一次；站点切换（site_id 变化）自动重查；`autoSiteId` 防重复。站点监听用 `siteId` computed（Options API 字符串路径 watch 解析的是组件实例属性，模块级 store 监听不到）
- **空态**：`total === 0` 时清空表格显示 el-table 默认空态，汇总归零
- **导出**：聚合导出聚合表、明细导出明细表，文件名含日期（明细含活动名）

- [ ] **Step 2: 类型检查 + lint**

注意：`tsc` 不检查 .vue 文件（vue-cli 项目仅编译 .ts），SFC 的静态检查靠 lint。

Run: `npx tsc --noEmit`
Expected: 无输出（退出码 0）

Run: `npm run lint`
Expected: 无新增错误（如报既有文件无关错误可忽略）

- [ ] **Step 3: 手工验证（dev server，需真实站点账号）**

Run: `npm run dev`

**场景 A — 聚合模式（默认）**：
1. 登录后进入「活动分析」，统计日期默认当月 1 号~昨日
2. 页面自动加载：表格每行 = 配置中的活动名 + URL 数 + 勾选指标列；URL 含活动关键字（大小写不敏感）归入对应活动
3. 顶部汇总条 = 聚合行（含「其他」）之和；退出率/平均时长按重算规则展示（可与明细模式手工核对：某活动明细行各 URL 退出次数之和 / PV 之和 ≈ 聚合行的退出率）
4. 未匹配关键字的 URL 归入「其他」行
5. 列配置：取消勾选退出率列 → 表格不显示该列，但聚合行退出率值仍正确（内部计算不受影响）；刷新页面列配置保持（localStorage `metrics_activityanalysis`）

**场景 B — 明细模式**：
6. 选择某活动 → 查询：表格只含关键字匹配的 URL 明细，顶部汇总为接口全站 sum
7. 切换日期查询、分页正常

**场景 C — 边界**：
8. 当前站点在配置中无 activities（或配置文件为空对象）→ 下拉仅「全部活动」，聚合模式仅「其他」行
9. 站点无数据（total=0）→ 表格空态（el-table 默认「暂无数据」），汇总条为 0
10. 导出：聚合/明细两种，文件名含日期（明细含活动名），xlsx 内容与表格一致（明细模式导出当前页数据，与受访页面行为一致）

**场景 D — 站点切换**：
11. 顶栏切换站点 → 活动分析自动按新站点重新聚合查询（`siteId` computed + watch 生效）；活动下拉变为新站点配置的活动，若原选中活动不在新站点列表则重置为「全部活动」

验证后恢复 `public/project-config.json` 的示例内容（勿提交真实凭证/真实活动列表）。

- [ ] **Step 4: 提交**

```bash
git add src/views/Reports/ActivityAnalysis.vue
git commit -m "feat: 活动分析页面"
```

---

### Task 6: 最终回归验证

- [ ] **Step 1: 全量类型检查 + lint**

Run: `npx tsc --noEmit`
Expected: 无输出

Run: `npm run lint`（如报既有文件无关错误可忽略，仅确认无新增错误）
Expected: 无新增错误

- [ ] **Step 2: 回归既有页面**

Run: `npm run dev`，逐一确认：首页看板、受访页面、区域分布、数据对比均正常（路由守卫改动影响全局，重点回归登录与切换页面）；受访页面不受影响（未改动 PageView）

- [ ] **Step 3: 确认无真实凭证入库**

Run: `git status && git diff public/project-config.json`
Expected: `project-config.json` 为示例内容（凭证为空字符串）

- [ ] **Step 4: 提交收尾（如验证过程有临时改动）**

```bash
git add -A
git commit -m "chore: 活动分析回归验证调整"
```

（无改动则跳过）

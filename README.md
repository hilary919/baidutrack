# 百度统计看板 (baidutrack)

基于 Vue 3 的百度统计数据分析看板，对接[百度统计 API](https://tongji.baidu.com/) 获取网站流量数据，支持实时看板、多维度报表、数据对比和活动分析。

## 功能

| 页面 | 路由 | 说明 |
|------|------|------|
| 首页 | `/home` | 今日实时看板：PV / UV / IP / 跳出率 / 平均访问时长（今日 vs 昨日），随站点切换自动刷新 |
| 受访页面 | `/visitedpage` | 页面级 PV/UV/IP 等指标，支持 URL 关键字过滤、分页、列配置、导出 |
| 区域分布 | `/district` | 按省份/城市查看访问分布，省份行可展开城市明细 |
| 数据对比 | `/comparison` | 环比 / 同比 / 自定义周期两段数据对比，可指定活动名称按关键字聚合 |
| 活动分析 | `/activityanalysis` | 按活动（URL 关键字分组）聚合页面数据，默认展示当月所有活动概览 |

公共能力：

- **列配置** — 自定义指标展示列，选择自动持久化到 localStorage
- **汇总栏** — 各报表顶部展示所选指标的合计值
- **数据导出** — 全部报表页支持 Excel 导出（xlsx 格式）
- **站点切换** — 顶部下拉切换站点，所有报表自动重新查询

## 快速开始

### 环境要求

Node.js >= 14

### 安装 / 开发 / 构建

```bash
npm install
npm run dev      # 开发服务器 http://localhost:8080，/api 代理至百度统计接口
npm run build    # 打包构建
```

## 登录与认证

支持三种方式（优先级从高到低）：

1. **URL 参数** — 访问链接带 `userName` + `token`（或 `accessToken`）时自动登录并校验
2. **配置文件** — 无 URL 参数时，`public/project-config.json` 中配置的账号自动补位登录
3. **页面登录** — 兜底显示登录页，输入用户名和 Access Token

> 百度统计 Access Token 获取方式：登录 [百度统计](https://tongji.baidu.com/) → 个人中心 → API 管理

## URL 参数

| 参数 | 说明 |
|------|------|
| `userName` | 百度统计 API 用户名，中文需 URL 编码 |
| `token` / `accessToken` | 访问凭证，两者等价，`token` 优先 |
| `site` | 锁定站点 ID，登录后自动选中该站点；失效时回登录页会保留该值用于下次登录恢复 |
| `hideNav` | `hideNav=1` 时隐藏顶部导航、侧边菜单和面包屑，只显示页面主体（用于内嵌 iframe 场景） |

示例：

```
http://localhost:8080/#/?userName=xxx&token=xxx&site=123456&hideNav=1
```

## 配置文件 `public/project-config.json`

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

| 字段 | 说明 |
|------|------|
| `userName` / `accessToken` | 无 URL 参数时的默认登录账号（可为空） |
| `activities` | 各站点（key 为 site_id）的活动列表 |
| `activities[].id` | 活动 ID |
| `activities[].name` | 活动名称（下拉框展示） |
| `activities[].keyword` | URL 关键字，用于匹配页面 URL 聚合到该活动 |

## 页面查询参数

### 首页 `/home`

- 无查询表单，进入自动请求今日与昨日数据
- 指标：浏览量 (PV)、访客数 (UV)、IP 数、跳出率、平均访问时长

### 受访页面 `/visitedpage`

| 参数 | 说明 |
|------|------|
| 统计日期 | 日期范围，默认当月 1 日至昨日 |
| URL 关键字 | 输入关键字后只展示 URL 中包含该关键字的行（此时隐藏分页器，全量过滤） |
| 列配置 | 自定义指标列（localStorage key: `visitedpage`），默认 浏览量/访客数/IP数/跳出率/平均访问时长 |

分页：每页 10/20/50/100，默认 20。

### 区域分布 `/district`

| 参数 | 说明 |
|------|------|
| 统计日期 | 日期范围，默认当月 1 日至昨日 |
| 统计维度 | 按省份 / 按城市 |
| 列配置 | localStorage key: `district` |

省份模式下点击行可展开该省的城市明细（懒加载，首次点击即展开）。

### 数据对比 `/comparison`

| 参数 | 说明 |
|------|------|
| 对比模式 | 环比（上一月 vs 上上月）/ 同比（上一月 vs 去年同期）/ 自定义 |
| 当期 / 对比期 | 自定义模式下选择两段日期范围 |
| 活动名称 | 可选；选中后按活动关键字过滤 URL 明细并聚合对比，未选中用接口合计值 |

对比卡片：浏览量、访客数、IP 数、跳出率、平均访问时长（含差值、涨跌幅）。

### 活动分析 `/activityanalysis`

| 参数 | 说明 |
|------|------|
| 活动名称 | 不选时聚合展示当月所有活动分组及"其他"；选中时展示该活动的 URL 明细 |
| 统计日期 | 日期范围，默认当月 1 日至昨日 |
| 列配置 | localStorage key: `activityanalysis` |

聚合模式每行展示：活动名称、URL 数、各指标合计，可展开查看明细 URL；选中活动时按关键字过滤 URL 并本地分页。

## 项目结构

```
src/
├── main.ts                 # 入口（引入 less 全局样式）
├── App.vue                 # 根组件
├── router/index.ts         # 路由 + 登录守卫（URL 参数/配置文件认证回退）
├── store/index.ts          # Vuex：站点、菜单、面包屑
├── http/
│   ├── request.ts          # Axios 实例 + 拦截器（失败返回 null）
│   └── api.ts              # getSiteList / getData
├── utils/
│   ├── export.ts           # Excel 导出工具
│   ├── metrics.ts          # 指标配置 + 格式化 + 列配置持久化
│   ├── report.ts           # 报表解析（parseReportResult）、默认日期、排序
│   └── projectConfig.ts    # public/project-config.json 加载器
├── mixins/
│   └── activitySelector.js # 活动列表共享逻辑（加载配置、按站点过滤、选中项）
├── components/
│   ├── layout.vue          # 主布局（头部 + 侧栏 + 标签页，单 router-view + keep-alive）
│   ├── PageView.vue        # 通用报表表格（受访页面）
│   ├── SummaryStats.vue    # 汇总栏组件
│   └── MetricSelector.vue  # 列配置选择器
├── views/
│   ├── Login.vue           # 登录页
│   ├── HomeView.vue        # 首页实时看板
│   └── Reports/
│       ├── VisitedPage.vue # 受访页面
│       ├── District.vue    # 区域分布
│       ├── Comparison.vue  # 数据对比
│       └── ActivityAnalysis.vue # 活动分析
└── assets/
    ├── less/
    │   ├── reset.less      # 全局样式重置
    │   └── report.less     # 报表页公共样式
    └── images/             # 图片资源
```

## 技术栈

| 技术 | 说明 |
|------|------|
| Vue 3 | Composition API + Options API |
| TypeScript | 类型支持 |
| Vue Router 4 | Hash 路由 |
| Vuex 4 | 状态管理 |
| Element Plus | UI 组件库 |
| Axios | HTTP 请求 |
| dayjs | 日期处理 |
| less | 样式预处理 |
| xlsx + file-saver | Excel 导出 |

## License

MIT

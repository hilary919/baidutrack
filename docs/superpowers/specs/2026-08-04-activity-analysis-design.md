# 活动分析页面设计文档

日期：2026-08-04
状态：已批准（等待实现规划）

## 1. 背景与目标

在百度统计工具中新增「活动分析」页面。用户可通过配置文件维护一批活动（活动 id、名称、URL 路径关键字），页面按关键字聚合站点流量数据，展示每个活动的表现。

- 查询条件：活动名称（下拉）、统计日期起止、列配置
- 数据接口：与受访页面相同（`getData` + `visit/toppage/a`），按路径关键字过滤 URL
- 默认展示：当前站点当月（月初 ~ 昨日）所有活动信息概览（按活动聚合）
- 认证：URL 参数 → 配置文件 → localStorage → 登录页

## 2. 配置文件

位置：`public/project-config.json`（public 静态资源，运行时 fetch 加载，不参与打包；统一项目配置，后期其他配置信息也放此文件）

```json
{
  "userName": "xxx",
  "accessToken": "xxx",
  "activities": {
    "123456": [
      { "id": "1", "name": "618大促", "keyword": "618" },
      { "id": "2", "name": "双11", "keyword": "shuang11" }
    ]
  }
}
```

说明：

- `userName` / `accessToken` 可缺省（缺省时跳过配置文件认证补位，走原有逻辑）
- `activities` 以 **siteId 为键** 的 JSON 对象，值为该站点下的活动数组；可缺省或为空对象（当前站点下拉只有「全部活动」，聚合模式仍可用但无归组映射）
- 页面展示的活动名称 = **当前站点**（`store.state.site.site_id`）对应的活动数组；切换站点后活动下拉与聚合归组随之切换
- 活动 id 读取时统一 `String(id)` 转换（兼容 JSON 数字 id），保证与下拉 value 的字符串约定一致
- 加载方式：新建 `src/utils/projectConfig.ts` 统一负责 fetch + 内存缓存 + 解析容错，路由守卫与活动页共用；提供 `getSiteActivities(config, siteId)` 取当前站点活动列表
- 加载失败（404 / 解析错误）：降级为空配置，不阻塞页面与认证流程

## 3. 认证回退（路由守卫改造）

改造 `src/router/index.ts` 的 `beforeEach`，优先级：

1. **URL 参数**：`userName` + `token`/`accessToken`（现有逻辑，不变）→ 写入 localStorage → `getSiteList` 校验 → 通过放行 / 失败清态回登录页
2. **配置文件**：URL 无凭证时，尝试加载 `project-config.json`，若配置了 `userName` 且 `accessToken` → 写入 localStorage `loginUser` → `getSiteList` 校验 → 通过放行 / 失败继续走后续逻辑
3. **localStorage**：已有 `loginUser` → 放行（现有逻辑，不变）
4. 都没有 → 保存 URL 的 site 参数 → 跳登录页（现有逻辑，不变）

实现细节：

- 配置文件只加载一次（模块级缓存），加载失败按空配置处理
- URL 参数优先于配置文件，URL 存在凭证时不再尝试加载配置文件
- **配置凭证校验失败时的状态恢复（关键规则）**：写入配置凭证前先记录 `prevLoginUser = localStorage.getItem('loginUser')`；若 `getSiteList` 校验失败，先恢复 `prevLoginUser`（有则写回，无则移除），再继续走第 3 步 localStorage 判断。这样：配置凭证无效时不会 fail-open 放行，也不会误杀此前正常登录的会话（fail-closed 于配置凭证、无损于已有登录态）
- 安全提示：配置文件中的 accessToken 会随 public 目录对外可访问，仅适用于内部工具场景；如凭证泄露风险不可接受，应改为仅配置 activities 并在部署侧注入凭证

## 4. 活动分析页面

新建 `src/views/Reports/ActivityAnalysis.vue`，参考 `src/components/PageView.vue` 的结构（查询卡片 / 汇总条 / 表格 / 分页 / 导出），独立实现，不改动 PageView。

### 4.1 查询条件

- **活动名称**：el-select，选项 = 「全部活动」（value 为空）+ **当前站点**的 activities 列表（value 为活动 id 字符串，label 为 name）。当前站点无配置时仅「全部活动」；切换站点后下拉选项随之切换，若已选活动不属于新站点则重置为「全部活动」
- **统计日期**：el-date-picker daterange，默认当月 1 号 ~ 昨日，格式 `YYYYMMDD`
- **列配置**：复用 `MetricSelector`（storage-key 用 `activityanalysis`），指标沿用 `VISITED_PAGE_METRICS`
- **查询 / 导出**按钮

### 4.2 数据查询（模式）

复用 PageView 的接口调用模式：`api.getData(params)`，`method: 'visit/toppage/a'`，`metrics` 取列配置。

**聚合模式（默认，未选具体活动）**：

- 拉取所选日期范围内全量 URL：`max_results` 设为接口 total（与 PageView 关键字过滤一致，先查一次拿 total 再全量拉取）
- 客户端按关键字归组：URL 含活动 keyword（大小写不敏感）→ 归入该活动；未匹配任何活动的 URL 归入「其他」行；同一 URL 命中多个关键字时按配置顺序取第一个
- 每行：活动名、匹配 URL 数、各指标求和
- **指标重算规则（关键）**：聚合模式下**无条件请求完整指标集**（`VISITED_PAGE_METRICS` 全部 8 项，与列配置无关），按行聚合时：
  - 计数类指标（pv_count、visitor_count、ip_count、visit1_count、outward_count、exit_count）：直接求和
  - ratio 类指标（exit_ratio）：按行内 `exit_count / pv_count × 100` 重算，不直接相加
  - 平均时长（average_stay_time）：按 pv_count 加权平均 `Σ(时长×pv) / Σpv`，不直接相加
  - 列配置只决定**展示哪些列**；未勾选的指标仅参与内部计算（重算所需分子/分母始终有数据）
- 汇总条（顶部概览）：取聚合结果全部行（含「其他」）之和，计数类求和、ratio/时长按上述规则重算，**不**直接取接口 `resData.sum`（sum 是全站口径，与活动聚合口径不一致）

**明细模式（选中具体活动）**：

- 按该活动 keyword 过滤 URL，展示匹配 URL 明细 + 顶部汇总（汇总取接口 `resData.sum`，与 PageView 一致）
- 分页逻辑同 PageView（start_index / max_results）

### 4.3 表格与分页

- 聚合模式：每行一个活动（活动名 + URL 数 + 指标列），活动数量少，不分页
- 明细模式：同受访页面分页（10/20/50/100）
- 导出：聚合模式导出聚合表，明细模式导出明细表，文件名含日期与活动名

### 4.4 边界情况

- 配置文件无 activities：聚合模式仅「其他」行，明细模式不可选（下拉只有全部活动）
- URL 不匹配任何活动关键字：归入「其他」行（保证概览完整）
- 关键字匹配多个活动：按配置顺序取第一个匹配
- 站点数据为空：表格空态提示

## 5. 路由与菜单

- 路由：`/activityanalysis`，name `activityAnalysis`，标题「活动分析」，挂载在 layout 下（children）
- 菜单：`src/store/index.ts` 的 `menuRouter` 增加一项，icon 用现有图标（如 `DataAnalysis` 或 `Aim`），layout.vue 的 `iconMap` 同步注册

## 6. 文件清单

| 文件 | 动作 |
|------|------|
| `public/project-config.json` | 新增（统一项目配置：示例站点活动与可空凭证） |
| `src/utils/projectConfig.ts` | 新增（fetch + 缓存 + 解析 + getSiteActivities） |
| `src/views/Reports/ActivityAnalysis.vue` | 新增（页面主体） |
| `src/router/index.ts` | 修改（新增路由 + 认证回退） |
| `src/store/index.ts` | 修改（菜单） |
| `src/components/layout.vue` | 修改（iconMap） |

## 7. 错误处理

- 配置加载失败：静默降级为空配置，控制台不报错、页面可正常使用
- getData 失败：沿用现有拦截器行为（ElMessage 提示）
- 凭证校验失败：遵循第 3 节优先级，不误删已有登录态

## 8. 测试

- 认证优先级四层回退（URL → 配置文件 → localStorage → 登录页）手工验证；含配置凭证无效时恢复已有登录态、无登录态时回登录页两个分支
- 聚合模式：含多个活动关键字、含未匹配 URL 的场景；ratio/平均时长重算正确性（未勾选退出率列时聚合结果仍正确）
- 站点切换：切换站点后活动下拉变为新站点配置、聚合按新站点活动归组、已选活动自动重置
- 明细模式：关键字过滤 + 分页
- 列配置持久化（localStorage `metrics_activityanalysis`）
- 导出功能（聚合/明细两种）
- `npx tsc --noEmit` 通过

## 9. 不做的事（YAGNI）

- 不做活动维度的百度专用接口（`visit/topactivity/a` 等）
- 不做关键字编辑界面（仅配置文件维护）
- 不做多站点对比、不做图表
- 不改动 PageView / 受访页面逻辑

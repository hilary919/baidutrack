import store from "@/store";
import { ElMessage } from "element-plus";
import {
  loadProjectConfig,
  getSiteActivities,
  loadLocalActivities,
  saveLocalActivities,
  clearLocalActivities,
} from "@/utils/projectConfig";

// 活动名称下拉公共逻辑：加载项目配置、按当前站点刷新活动列表、站点切换自动刷新
export default {
  data() {
    return {
      activityList: [],
      selectedActivity: "",
      projectConfig: null,
      configLoaded: false,
      activityDialogVisible: false,
      activityDialogMode: "add",
      activityForm: { id: "", name: "", keyword: "" },
    };
  },
  computed: {
    selectedActivityObj() {
      return this.activityList.find((a) => a.id === this.selectedActivity) || null;
    },
    // 不能直接 watch "store.state.site.site_id"：Options API 字符串路径基于组件实例解析，模块级 store 不会被监听
    siteId() {
      return store.state.site.site_id;
    },
  },
  watch: {
    siteId() {
      this.refreshActivities();
    },
  },
  created() {
    loadProjectConfig().then((cfg) => {
      this.projectConfig = cfg;
      this.configLoaded = true;
      this.refreshActivities();
    });
  },
  methods: {
    // 当前站点的活动列表：本地覆盖优先；切换站点后已选活动若不属于新站点则重置为全部活动
    refreshActivities() {
      this.activityList = getSiteActivities(this.projectConfig || { activities: {} }, store.state.site.site_id);
      if (this.selectedActivity && !this.activityList.some((a) => a.id === this.selectedActivity)) {
        this.selectedActivity = "";
      }
    },
    // 新增活动：打开弹窗
    openAddActivity() {
      this.activityDialogMode = "add";
      this.activityForm = { id: "", name: "", keyword: "" };
      this.activityDialogVisible = true;
    },
    // 编辑活动：打开弹窗并回填
    openEditActivity(activity) {
      this.activityDialogMode = "edit";
      this.activityForm = { ...activity };
      this.activityDialogVisible = true;
    },
    // 保存活动配置到 localStorage（按站点全量覆盖），并刷新列表
    saveActivity() {
      const name = (this.activityForm.name || "").trim();
      const keyword = (this.activityForm.keyword || "").trim();
      if (!name || !keyword) {
        ElMessage.warning("请填写活动名称和 URL 关键字");
        return;
      }
      const siteId = store.state.site.site_id;
      if (!siteId) {
        ElMessage.warning("请先选择站点");
        return;
      }
      const local = loadLocalActivities();
      const list = this.activityList.map((a) => ({ ...a }));
      if (this.activityDialogMode === "add") {
        const id = String(Date.now());
        list.push({ id, name, keyword });
        this.selectedActivity = id;
      } else {
        const idx = list.findIndex((a) => a.id === this.activityForm.id);
        if (idx === -1) {
          ElMessage.warning("活动不存在，请刷新后重试");
          return;
        }
        list[idx] = { ...list[idx], name, keyword };
      }
      local[String(siteId)] = list;
      saveLocalActivities(local);
      this.activityDialogVisible = false;
      this.refreshActivities();
      this.notifyActivitiesChanged();
      ElMessage.success("活动配置已保存到本地");
    },
    // 恢复 project-config.json 的默认配置
    resetActivities() {
      clearLocalActivities();
      this.selectedActivity = "";
      this.refreshActivities();
      this.notifyActivitiesChanged();
      ElMessage.success("已恢复默认活动配置");
    },
    notifyActivitiesChanged() {
      if (typeof this.onActivitiesChanged === "function") this.onActivitiesChanged();
    },
  },
};

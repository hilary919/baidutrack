import store from "@/store";
import { loadProjectConfig, getSiteActivities } from "@/utils/projectConfig";

// 活动名称下拉公共逻辑：加载项目配置、按当前站点刷新活动列表、站点切换自动刷新
export default {
  data() {
    return {
      activityList: [],
      selectedActivity: "",
      projectConfig: null,
      configLoaded: false,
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
    // 当前站点的活动列表：从配置按 siteId 取值；切换站点后已选活动若不属于新站点则重置为全部活动
    refreshActivities() {
      this.activityList = this.projectConfig
        ? getSiteActivities(this.projectConfig, store.state.site.site_id)
        : [];
      if (this.selectedActivity && !this.activityList.some((a) => a.id === this.selectedActivity)) {
        this.selectedActivity = "";
      }
    },
  },
};

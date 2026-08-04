<template>
  <div class="home" :class="{ 'hide-nav': hideNav }">
    <el-header v-if="!hideNav">
      <div class="header-left">
        <el-icon class="collapse-btn" @click="isCollapse = !isCollapse">
          <fold v-if="!isCollapse" />
          <expand v-else />
        </el-icon>
        <h1>百度统计工具</h1>
      </div>
      <div class="toolbar">
        <span v-if="lockedSite" class="site-fixed">{{ curSite.domain }}</span>
        <el-dropdown v-else @command="changeSite">
          <span class="el-dropdown-link">
            {{ curSite.domain
            }}<el-icon class="el-icon--right"><arrow-down /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="item in siteList"
                :key="item.site_id"
                :command="item"
                >{{ item.domain }}</el-dropdown-item
              >
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-dropdown @command="changeUser">
          <span class="el-dropdown-link">
            {{ userName
            }}<el-icon class="el-icon--right"><arrow-down /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="exit">退出</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </el-header>
    <el-container>
      <el-aside v-if="!hideNav" :width="isCollapse ? '64px' : '200px'">
        <el-menu
          :default-active="menuActive"
          mode="vertical"
          :collapse="isCollapse"
          :collapse-transition="false"
          @select="menuClick"
        >
          <el-menu-item
            v-for="item in $store.state.menuRouter"
            :index="item.path"
            :key="item.path"
          >
            <el-icon><component :is="iconMap[item.icon]" /></el-icon>
            <template #title>{{ item.title }}</template>
          </el-menu-item>
        </el-menu>
      </el-aside>
      <el-main>
        <!-- 只保留一个 router-view：el-tabs 会挂载所有 pane 的内容，若每个 tab 内放 router-view，
             开 N 个标签页就会创建 N 个页面组件实例，自动查询的页面会发 N 倍请求 -->
        <el-tabs
          v-model="active_name"
          @tab-click="tabClick"
          @tab-remove="tabRemove"
          :class="{ 'hide-tabs-header': hideNav }"
        >
          <el-tab-pane
            :key="item.path"
            v-for="item in $store.state.routerMeunMessage"
            :label="item.title"
            :name="item.path"
            :closable="item.title !== '首页'"
          ></el-tab-pane>
        </el-tabs>
        <div class="page-content">
          <router-view v-slot="{ Component }">
            <Transition name="page-fade" mode="out-in">
              <keep-alive>
                <component :is="Component" />
              </keep-alive>
            </Transition>
          </router-view>
        </div>
      </el-main>
    </el-container>
  </div>
</template>

<script lang="ts" setup>
import { ArrowDown, Fold, Expand, HomeFilled, View, Location, DataAnalysis, Aim } from "@element-plus/icons-vue";
import { ref, onMounted, watch, computed } from "vue";
import store from "@/store";
import router from "@/router";
import api from "@/http/api";
import { useRoute } from "vue-router";

const SITE_LOCK_KEY = 'allowedSiteId'

const siteList = ref([]);
const curSite = ref({});
const userName = ref("");
const lockedSite = ref(false);
const isCollapse = ref(false);
const menuActive = ref("/home");
const active_name = ref("/home");
const route = useRoute();
// URL 参数 hideNav=1 时隐藏菜单/导航/面包屑，只显示页面主体
const hideNav = computed(() => route.query.hideNav === "1");

const iconMap: Record<string, any> = {
  HomeFilled,
  View,
  Location,
  DataAnalysis,
  Aim,
};

const getSiteList = () => {
  api.getSiteList().then((res) => {
    if (res) {
      const list = res.body.data[0].list;
      siteList.value = list;

      // URL参数 ?site=xxx 优先，其次 localStorage
      const urlSite = route.query.site as string
      const storedSite = localStorage.getItem(SITE_LOCK_KEY)
      const allowedSiteId = urlSite || storedSite

      if (allowedSiteId) {
        const found = list.find((s) => String(s.site_id) === String(allowedSiteId))
        if (found) {
          curSite.value = found
          lockedSite.value = true
          if (urlSite) {
            localStorage.setItem(SITE_LOCK_KEY, String(found.site_id))
          }
        } else {
          // 未找到匹配站点，取第一个并清除锁定
          curSite.value = list[0]
          lockedSite.value = false
          localStorage.removeItem(SITE_LOCK_KEY)
        }
      } else {
        curSite.value = list[0]
        lockedSite.value = false
      }
      store.commit("setSite", curSite.value);
    }
  });
};

const changeSite = (command) => {
  curSite.value = command;
  store.commit("setSite", command);
};

const changeUser = (command: string | number | object) => {
  if (command === "exit") {
    localStorage.removeItem("loginUser");
    store.commit("setSite", {});
    store.commit("initRouterMeunMessage");
    router.push("/login");
  }
};

const menuClick = (path: string) => {
  menuActive.value = path;
  const menurouters = store.state.routerMeunMessage;
  const menuIndex = menurouters.findIndex((item) => item.path === path);

  if (menuIndex !== -1) {
    active_name.value = menurouters[menuIndex].path;
  } else {
    store.commit("pushRouterMeunMessage", path);
    active_name.value = path;
  }
  router.push(path);
};

const tabClick = (nowTabMessage) => {
  const path = nowTabMessage.props.name;
  if (path === route.path) return;
  router.push(path);
};

const tabRemove = (path) => {
  store.commit("removeRouterMeunMessage", path);
  const messages = store.state.routerMeunMessage;
  const prevpath = messages[messages.length - 1].path;
  router.push(prevpath);
};

watch(
  () => route.path,
  (newRoute) => {
    menuActive.value = newRoute;
    active_name.value = newRoute;
  }
);

onMounted(() => {
  getSiteList();
  const user = localStorage.getItem("loginUser");
  if (user) {
    try {
      userName.value = JSON.parse(user).userName || "";
    } catch {
      userName.value = "";
    }
  }
});
</script>
<style scoped lang="less">
@import "@/assets/less/variables.less";
.home {
  &.hide-nav {
    :deep(.el-container) { height: 100vh; }
    :deep(.el-tabs.hide-tabs-header .el-tabs__header) { display: none; }
    .page-content {
      height: 100vh;
      overflow: auto;
    }
  }
  .el-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: @bg-card;
    border-bottom: 1px solid @border-strong;
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.06);
    padding: 0 20px;
    font-size: 18px;
    z-index: 10;
    height: 56px;
  }
  .header-left {
    display: flex;
    align-items: center;
    gap: 14px;
    .collapse-btn {
      font-size: 20px;
      cursor: pointer;
      color: @text-secondary;
      &:hover { color: @primary; }
    }
    h1 {
      font-size: 18px;
      font-weight: 600;
      color: @text-main;
      white-space: nowrap;
    }
  }
  .el-aside {
    transition: width 0.25s;
    overflow: hidden;
    background: @bg-card;
    box-shadow: 2px 0 8px rgba(0, 0, 0, 0.04);
  }
  .el-menu {
    height: 100%;
    border-right: none;
    &:not(.el-menu--collapse) {
      padding: 8px;
    }
    .el-menu-item {
      border-radius: @radius-sm;
      margin-bottom: 4px;
      height: 44px;
      line-height: 44px;
      &.is-active {
        background: @primary-light;
        color: @primary;
        font-weight: 600;
      }
    }
  }
  .el-main {
    padding: 0;
    background: @bg-page;
  }
  .toolbar {
    display: inline-flex;
    align-items: center;
    gap: 16px;
    height: 100%;
    font-size: 14px;
    .el-dropdown { cursor: pointer; }
    .site-fixed {
      color: @text-main; font-weight: 500;
    }
  }
  :deep(.el-container) {
    height: calc(100vh - 56px);
  }
  :deep(.el-tabs) {
    .el-tabs__header {
      margin: 0;
      background: @bg-card;
      padding: 0;
      border-bottom: 1px solid @border;
    }
    .el-tabs__nav-wrap {
      padding: 0 20px;
      &::after { display: none; }
    }
    .el-tabs__nav { border: none !important; }
    .el-tabs__item {
      height: 44px;
      line-height: 44px;
      font-size: 13px;
      color: @text-muted;
      border: none !important;
      padding: 0 16px !important;
      position: relative;
      &.is-active {
        color: @text-main;
        font-weight: 600;
        &::after {
          content: '';
          position: absolute;
          bottom: 0;
          left: 12px;
          right: 12px;
          height: 2px;
          background: @primary;
          border-radius: 1px 1px 0 0;
        }
      }
      &:hover { color: @primary; }
    }
  }
  .page-content {
    padding: 16px;
  }
  .page-fade-enter-active,
  .page-fade-leave-active {
    transition: opacity 0.16s ease;
  }
  .page-fade-enter-from,
  .page-fade-leave-to {
    opacity: 0;
  }
}
</style>

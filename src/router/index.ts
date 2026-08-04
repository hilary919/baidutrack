import { createRouter, createWebHashHistory, RouteRecordRaw } from 'vue-router'
import store from '@/store'
import api from '@/http/api'
import { loadProjectConfig } from '@/utils/projectConfig'

// vue-router 已对 query 解码一次，外部系统可能双重编码（如中文用户名），这里再安全解码一次
function decodeUserName(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
const routes: Array<RouteRecordRaw> = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: {
      title: '登录'
    }
  },
  {
    path: '/',
    name: '_home',
    redirect: '/home',
    component: () => import('../components/layout.vue'),
    meta: {
      title: '首页'
    },
    children: [
      {
        path: '/home',
        name: 'home',
        component: () => import('../views/HomeView.vue'),
        meta: {
          title: '首页'
        }
      },
      {
        path: '/visitedpage',
        name: 'visitedPage',
        component: () => import('../views/Reports/VisitedPage.vue'),
        meta: {
          title: '受访页面'
        }
      },
      {
        path: '/district',
        name: 'district',
        component: () => import('../views/Reports/District.vue'),
        meta: {
          title: '区域分布'
        }
      },
      {
        path: '/comparison',
        name: 'comparison',
        component: () => import('../views/Reports/Comparison.vue'),
        meta: {
          title: '数据对比'
        }
      },
      {
        path: '/activityanalysis',
        name: 'activityAnalysis',
        component: () => import('../views/Reports/ActivityAnalysis.vue'),
        meta: {
          title: '活动分析'
        }
      },
    ]
  },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})
router.beforeEach(async (to, from, next) => {
  if (to.path === '/login') {
    next()
    return
  }

  // URL 参数携带用户名和 token 时优先使用，并校验登录是否有效
  const urlUser = to.query.userName as string
  const urlToken = (to.query.token as string) || (to.query.accessToken as string)
  if (urlUser && urlToken) {
    localStorage.setItem('loginUser', JSON.stringify({ userName: decodeUserName(urlUser), accessToken: urlToken }))
    const res = await api.getSiteList({ skipAuthRedirect: true }).catch(() => null)
    if (res) {
      next()
    } else {
      // 登录失效或未登录：清理并回登录页
      localStorage.removeItem('loginUser')
      store.commit('setSite', {})
      store.commit('initRouterMeunMessage')
      const siteParam = to.query.site as string
      if (siteParam) {
        localStorage.setItem('allowedSiteId', siteParam)
      }
      next('/login')
    }
    return
  }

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

  if (localStorage.getItem('loginUser')) {
    const title: any = to.meta.title
    const index = store.state.routerMeunMessage.findIndex((item) => { return item.title === title })
    if (index === -1) {
      store.commit("pushRouterMeunMessage", to.path)
    }
    next()
  } else {
    // 保存 URL 中的 site 参数到 localStorage，登录后恢复
    const siteParam = to.query.site as string
    if (siteParam) {
      localStorage.setItem('allowedSiteId', siteParam)
    }
    next('/login')
  }
});

router.onError((err) => {
  console.log(err)
})
export default router

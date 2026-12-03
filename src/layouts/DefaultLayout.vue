<template>
  <div class="layout-wrapper">
    <!-- 侧边栏 -->
    <aside class="layout-sidebar" :class="{ visible: sidebarVisible }">
      <!-- Logo 区域 -->
      <div class="sidebar-logo">
        <img src="@/assets/images/logo.png" alt="" style="width:91px;height:29px">
      </div>
     
      <!-- 菜单列表 --> 
      <nav class="sidebar-nav">
        <div
          v-for="item in menuList"
          :key="item.path"
          class="nav-item"
          :class="{ active: activeMenu === item.path }"
          @click="goTo(item.path)"
          @mouseenter="hoveredMenu = item.path"
          @mouseleave="hoveredMenu = null"
        >
          <div class="nav-icon">
            <img
              :src="(activeMenu === item.path || hoveredMenu === item.path) ? item.activeIcon : item.icon"
              :alt="item.title"
            />
          </div>
          <span class="nav-label">{{ item.title }}</span>
        </div>
      </nav>

      <!-- 底部：设置 / 用户头像 -->
      <div class="sidebar-footer">
        <div
          class="nav-icon_last"
          :class="{ active: activeMenu === setPath }"
          @click="goTo(setPath)"
        >
          <div class="nav-icon_img" >
            <img v-if="avatar" :src="avatar" class="nav-icon_img_img" alt="头像">
            <div v-else class="nav-icon_img_placeholder">{{ (realName || '').slice(-2) }}</div>
            <span class="nav-icon_img_badge" :class="role === 'TEACHER' ? 'teacher' : 'student'">
              {{ role === 'TEACHER' ? '老师' : role === 'STUDENT' ? '学生' : role === 'VISITOR' ? '访客' : '用户' }}
            </span>
          </div>
          
          <!-- <span class="nav-icon_last-label">{{ realName || '设置' }}</span> -->
          <span class="nav-icon_last-label">{{ '设置' }}</span>
        </div>
      </div>
    </aside>

    <!-- 移动端遮罩 -->
    <div v-if="isMobile && sidebarVisible" class="sidebar-mask" @click="sidebarVisible = false" />

    <!-- 主内容区 -->
    <div class="layout-main">
      <!-- 顶部导航栏 -->
      <header class="layout-header">
        <div class="header-left">
          <!-- 移动端汉堡按钮 -->
          <el-button
            v-if="isMobile"
            type="text"
            class="toggle-btn"
            @click="sidebarVisible = !sidebarVisible"
          >
            <i class="el-icon-menu" />
          </el-button>

          <!-- 面包屑 -->
          <el-breadcrumb separator="/" class="breadcrumb">
            <el-breadcrumb-item
              v-for="(crumb, index) in breadcrumbs"
              :key="index"
              :to="crumb.path"
            >
              {{ crumb.title }}
            </el-breadcrumb-item>
          </el-breadcrumb>
        </div>

        <div class="header-right">
          <el-dropdown trigger="click" @command="handleCommand">
            <div class="user-info">
              <el-avatar :size="30" :src="avatar" icon="el-icon-user-solid" />
              <!-- <span class="user-name">{{ realName }}</span> -->
              <span class="user-name">设置</span>
              <i class="el-icon-arrow-down" />
            </div>
            <el-dropdown-menu slot="dropdown">
              <el-dropdown-item command="profile">
                <i class="el-icon-user" /> 个人中心
              </el-dropdown-item>
              <el-dropdown-item divided command="logout">
                <i class="el-icon-switch-button" /> 退出登录
              </el-dropdown-item>
            </el-dropdown-menu>
          </el-dropdown>
        </div>
      </header>

      <!-- 页面内容 -->
      <main class="layout-content">
        <keep-alive :include="cachedViews" :key="cacheKey">
          <!-- 缓存页面使用 name 避免重复缓存；听记页不缓存，切换课堂或课件模式时
               按 fullPath 重建，清理旧播放器、请求状态和回放计时器。 -->
          <router-view :key="$route.name === 'AIListening' ? $route.fullPath : $route.name" />
        </keep-alive>
      </main>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapActions } from 'vuex'

export default {
  name: 'DefaultLayout',
  data() {
    return {
      sidebarVisible: false,
      hoveredMenu: null,
      cacheKey: Date.now(),
      // 仅用于驱动 cachedViews 重算，避免误改 keep-alive 的 key
      keepAliveTick: 0,
      lastUserId: null
    }
  },
  computed: {
    ...mapGetters('app', ['isMobile']),
    ...mapGetters('user', ['userName', 'avatar', 'role', 'realName']),

    menuList() {
      if (this.role === 'VISITOR') return []
      if (this.role === 'STUDENT') {
        return [
          {
            path: '/student/home',
            title: '首页',
            icon: require('@/assets/icons/menu/new_zy.png'),
            activeIcon: require('@/assets/icons/menu/new_zy_active.png')
          },
            {
          path: '/student/online',
          title: '在线课堂',
          icon: require('@/assets/icons/menu/new_zxkt.png'),
          activeIcon: require('@/assets/icons/menu/new_zxkt_active.png')
        },
        
          // {
          //   path: '/student/class',
          //   title: '班级',
          //   icon: require('@/assets/icons/menu/class.png'),
          //   activeIcon: require('@/assets/icons/menu/class-active.png')
          // },
          // {
          //   path: '/student/live-class',
          //   title: '实时课堂',
          //   icon: require('@/assets/icons/menu/live-class.png'),
          //   activeIcon: require('@/assets/icons/menu/live-class-active.png')
          // },
          // {
          //   path: '/student/course',
          //   title: '课程',
          //   icon: require('@/assets/icons/menu/course.png'),
          //   activeIcon: require('@/assets/icons/menu/course-active.png')
          // },
           {
          path: '/student/schedule',
          title: '课程表',
          icon: require('@/assets/icons/menu/new_kcb.png'),
          activeIcon: require('@/assets/icons/menu/new_kcb_active.png')
        },
        {
          path: '/student/notes',
          title: '知构笔记',
          icon: require('@/assets/icons/menu/new_zgbj.png'),
          activeIcon: require('@/assets/icons/menu/new_zgbj_active.png')
        },
          {
            path: '/student/message',
            title: '消息',
            icon: require('@/assets/icons/menu/new_xx.png'),
            activeIcon: require('@/assets/icons/menu/new_xx_active.png')
          }
        ]
      }
      return [
        {
          path: '/home',
          title: '首页',
          icon: require('@/assets/icons/menu/new_zy.png'),
          activeIcon: require('@/assets/icons/menu/new_zy_active.png')
        },
        {
          path: '/online',
          title: '在线课堂',
          icon: require('@/assets/icons/menu/new_zxkt.png'),
          activeIcon: require('@/assets/icons/menu/new_zxkt_active.png')
        },
        
        {
          path: '/resources',
          title: '资源库',
          icon: require('@/assets/icons/menu/new_zyk.png'),
          activeIcon: require('@/assets/icons/menu/new_zyk_active.png')
        },
        {
          path: '/schedule',
          title: '课程表',
          icon: require('@/assets/icons/menu/new_kcb.png'),
          activeIcon: require('@/assets/icons/menu/new_kcb_active.png')
        },
        {
          path: '/notes',
          title: '知构笔记',
          icon: require('@/assets/icons/menu/new_zgbj.png'),
          activeIcon: require('@/assets/icons/menu/new_zgbj_active.png')
        },
        {
          path: '/message',
          title: '消息',
          icon: require('@/assets/icons/menu/new_xx.png'),
          activeIcon: require('@/assets/icons/menu/new_xx_active.png')
        }
      ]
    },

    setPath() {
      if (this.role === 'VISITOR') return '/visitorLogin'
      return this.role === 'STUDENT' ? '/student/set' : '/set'
    },

    activeMenu() {
      return this.$route.path
    },

    breadcrumbs() {
      return this.$route.matched
        .filter(r => r.meta && r.meta.title)
        .map(r => ({ title: r.meta.title, path: r.path }))
    },

    cachedViews() {
      // 依赖 keepAliveTick，保证运行时修改 meta.keepAlive 后 include 列表能更新
      void this.keepAliveTick
      return this.$router.options.routes
        .flatMap(r => r.children || [])
        .filter(r => r.meta?.keepAlive)
        .map(r => r.name)
    }
  },
  methods: {
    ...mapActions('app', ['updateDevice']),

    /** 临时关闭主布局子路由 keepAlive，返回被关闭的路由记录以便之后恢复 */
    disableMainRoutesKeepAlive() {
      const mainRoute = this.$router.options.routes.find(r => r.path === '/')
      const aliveRoutes = []
      if (!mainRoute?.children) return aliveRoutes
      mainRoute.children.forEach(r => {
        if (r.meta?.keepAlive) {
          r.meta.keepAlive = false
          aliveRoutes.push(r)
        }
      })
      this.keepAliveTick++
      return aliveRoutes
    },

    restoreMainRoutesKeepAlive(aliveRoutes = []) {
      aliveRoutes.forEach(r => {
        if (r.meta) r.meta.keepAlive = true
      })
      if (aliveRoutes.length) this.keepAliveTick++
    },

    goTo(path) {
      if (this.$route.path !== path) {
        const aliveRoutes = this.disableMainRoutesKeepAlive()
        this.$router.push(path).finally(() => {
          this.restoreMainRoutesKeepAlive(aliveRoutes)
        })
      }
      if (this.isMobile) this.sidebarVisible = false
    },

    handleCommand(command) {
      if (command === 'profile') {
        this.$router.push('/profile')
      } else if (command === 'logout') {
        this.$confirm('确定要退出登录吗？', '提示', {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          this.cacheKey = Date.now()
          this.$store.dispatch('user/logout').then(() => {
            this.$router.push('/login')
          })
        })
      }
    },

  },
  activated() {
    const currentUserId = this.$store.getters['user/userId']
    if (this.lastUserId && this.lastUserId !== currentUserId) {
      this.cacheKey = Date.now()
    }
    this.lastUserId = currentUserId
  },
  mounted() {
    this.lastUserId = this.$store.getters['user/userId']
    this.updateDevice()
    window.addEventListener('resize', this.updateDevice)
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.updateDevice)
  }
}
</script>

<style lang="scss" scoped>
$nav-width: 160px;
$header-h: $header-height;

// ─── 整体布局 ─────────────────────────────────────────────────
.layout-wrapper {
  display: flex;
  width: 100%;
  height: 100vh;
  // min-width: 1280px;
  // min-height: 720px;
  overflow: hidden;
  background: $bg-base;
}

// ─── 侧边栏 ───────────────────────────────────────────────────
.layout-sidebar {
  width: $nav-width;
  // padding: 119px 16px 45px;
  padding: 34px 16px 45px;
  box-sizing: border-box;
  height: 100%;
  background: #ffffff;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  // border-right: 1px solid #EBEEF5;
  z-index: $z-fixed;
  @include scrollbar(4px, #e4e7ed);
}

// Logo
.sidebar-logo {
  @include flex-column;
  align-items: center;
  justify-content: center;
  padding: 0 0 40px;
  // border-bottom: 1px solid #F2F3F7;
  flex-shrink: 0;

  .logo-icon-wrap {
    @include flex-center;
    width: 44px;
    height: 44px;
    background: linear-gradient(135deg, $color-primary, #66b1ff);
    border-radius: 12px;
    margin-bottom: 6px;

    i {
      font-size: 22px;
      color: #fff;
    }
  }

  .logo-name {
    font-size: 14px;
    color: $text-secondary;
    letter-spacing: 1px;
    white-space: nowrap;
  }
}

// 导航主体
.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  @include scrollbar(3px, #e4e7ed);
}

// 通用菜单项
.nav-item {
  margin-bottom: 8px;
  // @include flex-column;
  gap: 5px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: flex-start;
  padding: 14px 12px;
  border-radius: 18px;
  cursor: pointer;
  transition: background $transition-fast, color $transition-fast;
  position: relative;

  .nav-icon {
    @include flex-center;
    width: 21px;
    height: 21px;
    border-radius: 10px;
    margin-bottom: 4px;
    transition: background $transition-fast;

    img {
      width: 21px;
      height: 21px;
      object-fit: contain;
      display: block;
      -webkit-user-drag: none;
      pointer-events: none;
    }
  }

  .nav-label {
    font-size: 14px;
    color: #62748E;
    text-align: center;
    white-space: nowrap;
    font-weight: 500;
    line-height: 1;
    position: relative;
    top: -2px;
    transition: color $transition-fast;
  }

  .nav-arrow {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    font-size: 10px;
    color: #C0C4CC;
  }

  &:hover:not(.active) {
    background: #EFF6FF;

    .nav-label { color: $color-primary; font-weight: 600; }
  }

  // 激活
  &.active {
    background: #EFF6FF;

    .nav-icon {
      i { color: $color-primary; }
    }

    .nav-label { color: $color-primary; font-weight: 600; }

    // 左侧激活指示线
    &::before {
      content: '';
      position: absolute;
      left: -8px;
      top: 50%;
      transform: translateY(-50%);
      width: 3px;
      height: 24px;
      background: $color-primary;
      border-radius: 0 3px 3px 0;
    }
  }
}

// 底部区域
.sidebar-footer {
  flex-shrink: 0;
  padding: 8px 0 16px;
  // border-top: 1px solid #F2F3F7;

  .nav-item {
    .nav-icon {
      width: 59px;
      height: 59px;
      border-radius: 50%;
      overflow: hidden;
    }
  }
}

// 移动端遮罩
.sidebar-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: $z-fixed - 1;
}

// ─── 主区域 ───────────────────────────────────────────────────
.layout-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.layout-header {
  display: none !important;
  @include flex-between;
  height: $header-h;
  padding: 0 20px;
  background: #fff;
  border-bottom: 1px solid #EBEEF5;
  flex-shrink: 0;
  z-index: $z-sticky;

  .header-left {
    @include flex($align: center);
    gap: 12px;
    min-width: 0;
    flex: 1;
  }

  .toggle-btn {
    font-size: 14px;
    padding: 4px;
    color: $text-regular;
    flex-shrink: 0;
  }

  .breadcrumb { min-width: 0; }

  .header-right {
    @include flex($align: center);
    gap: 16px;
    flex-shrink: 0;
  }

  .user-info {
    @include flex($align: center);
    gap: 8px;
    cursor: pointer;
    padding: 4px 10px;
    border-radius: $border-radius-md;
    transition: background $transition-fast;

    &:hover { background: $bg-base; }
  }

  .user-name {
    font-size: 13px;
    color: $text-regular;
    max-width: 100px;
    @include ellipsis;

    @include mobile { display: none; }
  }
}

.layout-content {
  flex: 1;
  overflow-y: auto;
  @include scrollbar;
  background: #F7FBFF;
}

.nav-icon_last {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  gap: 11px;
  cursor: pointer;
}

.nav-icon_img {
  width: 59px !important;
  height: 59px !important;
  border-radius: 50%;
  border: 1px solid transparent;
  padding: 1px;
  box-sizing: border-box;
  position: relative;
}
.nav-icon_img_img{
  width: 100%;
  height: 100%;
    border-radius: 50%;
    object-fit: cover;
}
.nav-icon_img_placeholder{
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background-color: #0049FF;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: bold;
}
.nav-icon_img_badge{
  position: absolute;
  top: -4px;
  right: -11px;
  min-width: 34px;
  height: 19px;
  padding: 0 7px;
  border-radius: 10px 10px 10px 2px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  line-height: 19px;
  white-space: nowrap;
  border: 2px solid #fff;
  box-shadow: 0 4px 10px rgba(0, 73, 255, 0.18);
}
.nav-icon_img_badge.teacher{
  background: linear-gradient(135deg, #0049FF 0%, #2F7BFF 100%);
}
.nav-icon_img_badge.student{
  background: linear-gradient(135deg, #00A870 0%, #26C58A 100%);
  box-shadow: 0 4px 10px rgba(0, 168, 112, 0.18);
}
.nav-icon_img:hover{
    border: 1px solid #0049FF!important;
    box-sizing: border-box;
}
.nav-icon_last-label {
  font-weight: 500;
  font-size: 14px;
  color: #787F8D;
  transition: color $transition-fast, font-weight $transition-fast;
}

.nav-icon_last:hover .nav-icon_last-label,
.nav-icon_last.active .nav-icon_last-label {
  color: $color-primary;
  font-weight: 600;
}

</style>

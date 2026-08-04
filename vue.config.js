const { defineConfig } = require('@vue/cli-service')
module.exports = defineConfig({
  transpileDependencies: false,
  lintOnSave: false,
  productionSourceMap: false,
  assetsDir: 'asset',
  css: {
    extract: {
      filename: 'asset/css/[name].[contenthash:8].css',
      chunkFilename: 'asset/css/[name].[contenthash:8].css',
    },
  },
  chainWebpack: (config) => {
    config.output.filename('asset/js/[name].[contenthash:8].js')
    config.output.chunkFilename('asset/js/[name].[contenthash:8].js')
    // 启用文件系统缓存，二次打包大幅提速
    config.cache({
      type: 'filesystem',
      buildDependencies: {
        config: [__filename],
      },
    })
  },
  devServer: {
    client: {
      overlay: false,
    },
    proxy: {
      '/api': {
        target: 'https://api.baidu.com', // 你要跨域的网址 比如 'http://news.baidu.com',
        secure: true, // 如果是https接口，需要配置这个参数
        changeOrigin: true,
        pathRewrite: {
          '^/api': ''
        },
        onProxyReq (proxyReq) {
          proxyReq.removeHeader('origin')
        }
      }
    },
  },
})

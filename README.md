# 星环地球 · Gesture Earth

一个使用原生 HTML / CSS / JavaScript、Three.js 与 MediaPipe Hands 构建的粒子地球手势交互网站。

**在线演示**：https://arong5.github.io/stellar-earth/ ｜ **源码**：https://github.com/arong5/stellar-earth

## 直接上线

已上线 GitHub Pages。也可以用 Netlify Drop 另建一份：

1. 打开 [Netlify Drop](https://app.netlify.com/drop)。
2. 将 `stellar-earth-website.zip` 拖入页面。
3. 等待上传完成，Netlify 会提供一个公开的 `https://...netlify.app` 地址。
4. 手机和电脑均可访问；手势功能需要 HTTPS 与摄像头权限。

也可以上传 `dist/` 文件夹中的全部文件到任意静态网站服务。GitHub Pages 用户可以直接启用仓库中的 `.github/workflows/pages.yml` 工作流。

## 本地预览

需要安装 Node.js 18 或更高版本。在本目录运行：

```powershell
node .\serve.mjs
```

然后打开 `http://127.0.0.1:8080`。

## 构建与打包

```powershell
node .\check.mjs
node .\build.mjs
node .\package-site.mjs
```

- `dist/`：可直接部署的生产网站。
- `stellar-earth-website.zip`：可拖拽上传的网站压缩包。

## 地点搜索\n\n- 顶部搜索框支持中文和英文地点名称。\n- 右侧国家选择器支持“先选国家，再搜索地区”。\n- 选择搜索结果后，地球会自动旋转到对应经纬度，并显示脉冲目标标记。\n- 左侧天气面板会显示当前温度、体感、湿度、风速以及未来三天预报。\n- 也可以直接点击地球上的首都、城市或地区标签，自动定位并打开该地点天气。\n- 也可以使用链接参数直接定位，例如 `?search=北京`。\n\n## 手势

- 移动手掌：像翻动地球仪一样带动地球转向。
- 握拳并向后移动：视角先慢后快远离地球。
- 五指张开并靠近镜头：视角先快后慢靠近地球。
- 鼠标备用操作：拖拽旋转，滚轮缩放。

## 数据与依赖

- Three.js 通过 ES Module CDN 引入。
- MediaPipe Hands / Camera Utils 使用 CDN 官方经典脚本，以 `window.Hands` 和 `window.Camera` 的常规全局变量方式接入。
- 国家边界与洲际轮廓来自 `world-atlas` 的低分辨率 TopoJSON 数据。\n- 生态地球会根据当前季节调整植被颜色、海洋色和大气光晕。\n- 全球主要城市索引来自 GeoNames 派生的 `all-the-cities` 数据；为提升加载速度，每个国家保留人口最多的一部分城市，只在最大放大级别按视野加载。\n- 右上角季节徽章会根据当前视野所在的南北半球和日期实时切换春夏秋冬。
- 首都标识与天气数据：金色脉冲点标出首都位置；国家卡片显示首都、实时温度和天气状态。
- 实时天气来自 Open-Meteo，按首都坐标分批请求，页面每 10 分钟自动刷新。\n- 中英文地点联想搜索来自 Photon / OpenStreetMap。
- 摄像头画面只在本机浏览器内用于实时手部识别，不会上传。









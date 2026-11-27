# 喵喵账本 Android 独立版

由原小程序复制到独立目录制作，版本 1.0.4。原小程序在相邻的 `../meow-ledger` 目录。后续 Android 修改只在本目录进行。

## 安装

将 `release/meow-ledger-1.0.4.apk` 发送到安卓手机，在手机文件管理器中打开；如系统提示，允许当前文件管理器安装应用，再完成安装。应用名为「喵喵账本」，包名 `com.meowledger.app`。

支持 Android 8.0 及以上；界面依赖较新的 Android System WebView / Chrome（建议 90 或更新版本）。APK 内含全部界面、图标、字体回退和记账逻辑，无需启动电脑服务或登录微信，无联网权限，无需申请通讯录或存储权限。安装包不适用于 iPhone。

首次打开两个账本均为空，不提供示例账单或示例入口，月预算默认未设置。页面上方可切换「个人消费」和「公账」，两本的收支、统计、预算、搜索、导出和清空分别进行；录入面板会显示当前账本名称。保留原来的餐饮、交通、购物等收支小类。支持首页、收支录入、修改删除、搜索筛选、统计、预算、CSV 导出。系统返回键依次关闭确认框、关闭编辑面板、返回首页，在首页询问退出。

## 数据与导出

Android 账单保存在应用私有 SharedPreferences 中，保存失败会保留原账本并提示。公账同样是本机独立账本，不提供多人共享。覆盖升级 1.0.3 时，带示例标记的旧账本会移除生成的 demo 记录；已有真实记录及其预算会迁入「个人消费」。请直接覆盖安装，无需卸载旧版。与微信小程序、浏览器预览的数据各自独立，不自动迁移、互通或云同步。

先选择要导出的账本，再进入「我的 → 导出当前账本」打开 Android 系统文件保存窗口，可选择「下载」等位置。保存成功后才提示成功；取消不会提示导出完成。每份文件只含所选账本的记录，包含「账本」列，文件名区分 personal 和 public。文件为带 UTF-8 BOM 的 CSV，可使用 Excel / WPS 打开。CSV 当前只供查阅和备份，不支持重新导入。

清除应用数据或卸载会丢失账本；请定期导出。相同包名、相同签名且版本号递增的 APK 可以覆盖升级。升级前请保留备份。

## 构建

构建脚本为 `scripts/build-android.cjs`，不依赖 Gradle。使用 Android SDK 的 aapt、D8、zipalign、apksigner 和 JDK 17。当前已配置本机独立工具目录 `../.android-tools`，未改变系统 Java 安装和 PATH。

```sh
npm run build:apk
```

在其他电脑上可设置以下环境变量到已安装的相应组件：

- `MEOW_JAVA_HOME`：JDK 17 根目录。
- `ANDROID_SDK_ROOT`：Android SDK 根目录。
- `MEOW_BUILD_TOOLS`：含 aapt.exe、zipalign.exe、lib/d8.jar、lib/apksigner.jar 的 Build Tools 35.0.0 目录。
- `MEOW_ANDROID_JAR`：API 35 的 android.jar 文件。

本机构建组件来自 Google 官方 SDK 仓库和 Eclipse Temurin，下载包已按官方仓库 SHA-1 / SHA-256 校验。SDK 和 JDK 仅用于构建，不被包含进安装包。

签名密钥及密码文件位于 `android/signing/`，已被 .gitignore 排除，未包含在 APK 中。**请私下备份整个 signing 文件夹**；后续覆盖升级必须继续使用同一密钥，不能丢失或公开。脚本在已有密钥但缺失密码等情况会停止，避免生成不同签名。

## 验证

```sh
npm test
npm install
npx playwright install chromium
```

浏览器测试需先在独立终端将 PORT 设置为 4183，然后执行 `npm run preview`。访问 `http://127.0.0.1:4183/android/index.html`。若预览服务使用其他端口，可通过 `MEOW_BASE_URL` 设置测试入口。

```sh
npm run test:browser
npm run test:android
```

也可使用 `MEOW_CHROME_PATH` 指定已安装的 Chrome 可执行文件。

当前版本验证结果和限制见 `release/验证说明-1.0.4.md`；`release/验证说明.md` 保留上一版的记录。`source-snapshot.json` 是转换前原项目 104 个文件的 SHA-256 记录，用于核对原项目没有改动，不含签名密钥。

参考：[Android 本地 WebView 内容](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content)、[Android 命令行构建工具](https://developer.android.com/tools)、[APK 签名验证](https://developer.android.com/tools/apksigner)。

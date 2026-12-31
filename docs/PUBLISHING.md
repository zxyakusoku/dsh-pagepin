# 发布与校验

## 已发布内容

- GitHub 仓库：[zxyakusoku/dsh-pagepin](https://github.com/zxyakusoku/dsh-pagepin)
- Release：[v0.1.1](https://github.com/zxyakusoku/dsh-pagepin/releases/tag/v0.1.1)
  - 附件：`dsh-pagepin-0.1.1.tgz`（`npm pack --ignore-scripts` 生成；SHA256 见 Release 页面与 `release/RELEASE_NOTES.md`）
- DSH 自定义插件索引（format 1）：`market/index.json`
  - 索引地址：`https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json`
  - 固定到插件代码提交（`source.commit`）；索引文件本身在代码提交之后单独提交，见 `market/index.json`
  - 目前索引使用 GitHub Git 源；npm 包作为独立分发渠道同时可用
- npm：已发布 [`dsh-pagepin@0.1.1`](https://www.npmjs.com/package/dsh-pagepin)（当前 `latest`）
  - registry：`https://registry.npmjs.org`
  - tarball：`https://registry.npmjs.org/dsh-pagepin/-/dsh-pagepin-0.1.1.tgz`
  - 已验证 `npm install dsh-pagepin@0.1.1 --registry=https://registry.npmjs.org` 可安装

## 校验自定义索引

`market/index.json` 已用 DSH 0.4.1-alpha.1 自带的 `@deepseek-ai/dsh-plugin-market-index` 的 `parseMarketIndex()` 校验通过；索引中的版本、commit、图标路径和 `engines.dsh` 与仓库内容一致。

手动复核时，可在安装 DSH 的机器上用 Electron 的 Node 模式运行校验器（路径按实际安装位置调整）：

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& "$env:DSH_NODE_EXECUTABLE" scripts/validate-market.mjs
```

`scripts/validate-market.mjs` 会读取 `market/index.json`、检查图标文件存在，并在能定位到 DSH 的 `dsh-plugin-market-index` 时调用官方解析器。

## 发布新版本

1. 更新 `package.json` 的 `version`（例如 `0.1.1`）。
2. `npm install` 同步 `package-lock.json`，`npm run build` 重新生成 `client.js`。
3. `npm test` 全部通过；确认 `git diff -- client.js` 无未提交变化。
4. 提交并推送 `main`，创建并推送 tag（如 `v0.1.1`）。
5. 发布到 npm：

   ```powershell
   npm publish --registry=https://registry.npmjs.org --access public
   ```

   如账号已开启 2FA，按提示追加 `--otp=123456`。首次发布或新包可能需要几分钟后台处理；期间 registry 可能出现 `0.0.0-stage` 占位版本，处理完成后正式版本才会出现。`0.1.0` 首次发布约 6 分钟后生效；`0.1.1` 是 README 与 npm 元数据更新，发布后约 5 分钟生效。
6. `npm pack --ignore-scripts` 生成 `dsh-pagepin-0.1.1.tgz`，在 GitHub 创建 Release 并上传附件。
7. 用 Release 对应的完整 commit SHA 与发布时间更新 `market/index.json`：
   - `versions[0].version`、`publishTimestamp`（Unix 秒）、`source.commit`；
   - 若版本范围变化，同步 `engines.dsh` 与 `package.json`。
8. 重新运行校验，提交并推送 `market/index.json`。索引在 `main` 上即可被用户读取；版本固定到 Release commit，不受后续 `main` 改动影响。
9. 在干净的 DSH profile 中分别验证：自定义索引安装、`github:zxyakusoku/dsh-pagepin#vX.Y.Z` 安装、npm 精确版本安装、Release tarball 安装，以及停用/卸载。

## npm 发布说明

- 本机 `.npmrc` 默认 registry 是 `https://registry.npmmirror.com`（只读镜像）。发布和查询 npm 官方源时必须显式加 `--registry=https://registry.npmjs.org`，或先登录官方源。
- 账号 `zxyakusoku` 当前未开启 2FA。npm 现在要求发布时使用 2FA 或开启 “Bypass 2FA” 的 granular access token；本次 `0.1.0` 首次发布和 `0.1.1` 更新使用的是 7 天有效、可发布所有包的短期 token（发布后已写入用户 `.npmrc`，不会进入仓库）。
- npm 已提示：**bypass 2FA token 将在 2027 年 1 月被撤销**。后续版本建议：
  - 在 npm 账号开启 2FA（authenticator app / passkey），发布时用 `--otp`；或
  - 在 npmjs.com 配置 **Trusted Publishing**（GitHub Actions OIDC），由工作流发布，不在本机保存长期 token。
- 发布成功后可用以下命令确认：

  ```powershell
  npm view dsh-pagepin version --registry=https://registry.npmjs.org
  npm view dsh-pagepin dist.tarball --registry=https://registry.npmjs.org
  ```

- `market/index.json` 当前仍指向 GitHub commit（已验证）；npm 版本是额外渠道。若要把索引源切换为 npm，需把版本的 `source` 改为 `{ "type": "npm" }` 并验证 DSH 能解析 `dsh-pagepin@<version>`（刚发布的版本可能需要固定版本号，避开 pnpm 的 24 小时发布年龄策略）。

## 提交到社区目录（awesome-dsh-plugin）

规则（2026-12-31 核对 [contributing.md](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)）：

- 仓库公开且创建满 **1 天**；
- 仓库有真实可用代码与 `dsh.bundle` 清单；
- 添加 `dsh-plugin` topic（已添加）；
- 新增一个文件 `data/plugins/zxyakusoku__dsh-pagepin.yml`，分类 `browser`，中英文描述与实际功能一致；
- 描述不使用营销词、不夸大。

仓库创建于 2026-12-31，满足 1 天规则后（2027-01-01 及以后）提交：

```powershell
git clone https://github.com/<your-account>/awesome-dsh-plugin.git
cd awesome-dsh-plugin
git remote add upstream https://github.com/awesome-dsh-plugin/awesome-dsh-plugin.git
git fetch upstream
git checkout -b add-dsh-pagepin upstream/main
Copy-Item '<本仓库>\market\awesome-dsh-plugin-entry.yml' 'data/plugins\zxyakusoku__dsh-pagepin.yml'
# 按该仓库 README/脚本重新生成 README 并跑 lint，然后提交 PR
```

社区目录当前以 `awesome-dsh-plugin` 的贡献规则为准；若维护者调整规则，以仓库最新说明为准。
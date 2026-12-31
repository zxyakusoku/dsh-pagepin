# 发布与校验

## 已发布内容

- GitHub 仓库：[zxyakusoku/dsh-pagepin](https://github.com/zxyakusoku/dsh-pagepin)
- Release：[v0.1.0](https://github.com/zxyakusoku/dsh-pagepin/releases/tag/v0.1.0)
  - 附件：`dsh-pagepin-0.1.0.tgz`（`npm pack --ignore-scripts` 生成）
  - SHA256：`e3f41d26e5f4f7515c0f44244d283bf88ef5ac50b1d1786aa8f04cbb39ba5b1d`
- DSH 自定义插件索引（format 1）：`market/index.json`
  - 索引地址：`https://raw.githubusercontent.com/zxyakusoku/dsh-pagepin/main/market/index.json`
  - 固定到 Release 对应提交：`3246bd32626ca150783039ed0c4bc922c33cf87a`
- npm：**尚未发布**（当前环境没有 npm 登录凭据）。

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
5. `npm pack --ignore-scripts` 生成 `dsh-pagepin-0.1.1.tgz`，在 GitHub 创建 Release 并上传附件。
6. 用 Release 对应的完整 commit SHA 与发布时间更新 `market/index.json`：
   - `versions[0].version`、`publishTimestamp`（Unix 秒）、`source.commit`；
   - 若版本范围变化，同步 `engines.dsh` 与 `package.json`。
7. 重新运行校验，提交并推送 `market/index.json`。索引在 `main` 上即可被用户读取；版本固定到 Release commit，不受后续 `main` 改动影响。
8. 在干净的 DSH profile 中分别验证：自定义索引安装、`github:zxyakusoku/dsh-pagepin#vX.Y.Z` 安装、Release tarball 安装，以及停用/卸载。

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

## npm 发布（可选）

`package.json` 已包含 `name`、`version`、`license`、`repository`、`homepage`、`bugs`、`files` 与 `dsh` 字段。具备 npm 凭据后：

```powershell
npm login
npm publish --access public
```

发布后可在 `market/index.json` 增加或替换为 `source: { "type": "npm" }` 的版本条目。

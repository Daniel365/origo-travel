# 圈子发布表单重构：Wot 组件 + 自由发布 + #话题

> 目标页面：`http://localhost:5174/#/subCircle/publish/index`（`origo-travel-app/src/subCircle/publish/index.vue`）

## 一、现场问题（实测 + 读码）

| # | 问题 | 证据 |
|---|---|---|
| 1 | 表单控件全是原生标签 `input / textarea / picker / image`，不是 Wot 组件 | `publish/index.vue` 第 158–212 行 |
| 2 | H5 下原生输入框不可用：标题 `<input>` 尺寸为 0（`rect 324x0`），点不进去、拿不到焦点 | ego-browser 点击报 `Selector input matched 1 elements, but none can receive input; element has a zero-sized bounding box (rect 324x0 at 790,236)` |
| 3 | 推文类型被写死成后台配置的 `circleTypes`（只有「旅游计划 / 旅游拍照」两选一），发什么都得先挑类型 | 第 14 行 `type = ref(circleTypes.value[0]?.code \|\| 'plan')`，提交时必传 `type`；后端 `circle.service.create` 校验 `allowedTypes.includes(dto.type)` |
| 4 | 没有话题能力：正文写 `#xxx` 只是普通文字，后端已有 `tags: string[]`（上限 10）完全没有用上 | `CreatePostDto` 有 `tags?: string[]`，前端从未传 |
| 5 | 关联行程无数据时仍渲染成可点的下拉框（显示「还没有行程，先去规划一趟」），点开是空 picker；未登录时行程接口 401 静默失败 | 浏览器快照 selects = `["还没有行程，先去规划一趟", "目的地"]` |
| 6 | 目的地选择器不显示占位态：未选择时值和占位文案一模一样（都是「目的地」），且选中后无法清除 | 第 190 行 `... \|\| i18nText('circles.selectDestination')` |
| 7 | 图片上传中还能点发布：`images` 可能在请求未回来时就把旧数组提交出去；图片不能删除、不能预览；上传失败只弹一个 toast | `choosePhotos` 循环 `await` 中 `uploading` 与 `submitting` 互不阻塞 |
| 8 | 主题色、圆角与 Wot 体系不统一：提交按钮是手写 `view`，不是 `wd-button` / `NcButton` | 第 214–220 行 |

## 二、方案

### 1. 表单全部换 Wot 组件

| 字段 | 组件 | 关键属性 |
|---|---|---|
| 标题 | `wd-input` | `clearable`、`show-word-limit`、`:maxlength="80"`、`:placeholder` |
| 正文 | `wd-textarea` | `auto-height`、`clearable`、`show-word-limit`、`:maxlength="2000"`、`:placeholder` |
| 图片 | `wd-upload` | `accept="image"`、`:limit="9"`、`:multiple="true"`、`:upload-method="uploadPhoto"`（内部走 `Apis.circleUpload.upload`，自己读 dataUrl） |
| 关联行程 | `wd-select-picker`（`type="radio"`）+ `wd-cell` 触发 | 仅在登录且`trips.length > 0` 时出现，带「清除关联」 |
| 目的地 | `wd-select-picker`（`type="radio"`）+ `wd-cell` 触发 | 占位文案与已选文案分离，可清除 |
| 话题 | `wd-tag`（`round`、`variant="light"`） | 实时预览正文解析出的 `#话题` |
| 提交 | `nc-button`（基于 `wd-button`） | `block`、`:loading="submitting"`、`:disabled="!content.trim() \|\| uploading \|\| submitting"`，loading 文案「发布中…」 |

### 2. 不再定死推文类型（自由发布）

- 发布页**删掉类型选择器**，前端提交时不再传 `type`。
- 后端 `CreatePostDto.type` 改为可选；`circle.service.create` 在没有传 `type` 时落为自由类型 `general`（`CirclePostType` 枚举新增 `general`）。显式传了 `type` 且不在后台启用列表里仍按原逻辑拒绝，兼容旧接口/旧端。
- DB 列是 `varchar(16)`，无需迁移。
- `CirclePostCard`：`type` 找不到对应配置时（即自由帖 `general`），meta 行只显示日期，不裸露 code。
- 圈子列表 tab 不变：「全部」包含自由帖；「旅游计划 / 旅游拍照」只筛各自类型（历史帖与显式带类型的帖）。

### 3. 话题：正文里用 `#xxx`

- 语法：`#` 紧跟 1–24 位中英文、数字、下划线、连字符；正文以纯文本保存，原样展示。
- 发布页实时解析 → 去重，最多 10 个（与后端 `ArrayMaxSize(10)` 一致），在正文下方用 `wd-tag` 展示；超过 10 个给提示（仅取前 10 个提交）。
- 提交时把解析结果作为 `tags` 传给后端。
- `CirclePostCard` 渲染 `post.tags` 为话题标签（`#xxx` 用 `wd-tag` light/round）；点击话题触发 `topic` 事件。
- 圈子列表页监听 `topic` → 把关键词设为 `tag`（不带 `#`：查询串里的 `#` 会被当成 URL fragment 截掉，实测 `keyword=#海边日落` 后端收不到；正文里含 `#tag`，`ILIKE '%tag%'` 仍能命中）并重新加载。
- 详情页同样监听 `topic`：写一个「待筛选话题」到 `sessionStorage`/store？→ 采用轻量方案：`circle list` 页 `onShow` 读取 `uni.getStorageSync('circlePendingTopic')`，有则清掉并作为关键词加载。详情页点击话题时写入并 `router.pushTab({ name: 'circles' })`。
- 三语 i18n 新增键（`zh-Hans.json` / `zh-Hant.json` / `en.json` 的 `circles` 段同步）：`topicHint`、`tripOptional`、`destinationOptional`、`clear`、`publishing`、`uploadingPhotos`、`uploadOversize`；`publishSubtitle` 同步改为「随心分享旅途见闻，带 #话题 让同路人找到你」三语版本。

### 4. 其他表单修复

- 上传中/提交中禁用发布按钮；`uploading` 由 `fileList` 中 `status === 'pending' | 'loading'` 推导。
- 图片列表用 `wd-upload` 自带删除、预览；上传成功把 `response.url` 写回，提交时只取成功的上传结果。
- 行程为空/未登录时不显示行程选择器；目的地选择器显示独立的占位「请选择目的地（可选）」并支持清除。
- 提交成功：toast「已发布到圈子」→ 跳圈子列表（`router.pushTab`），列表页 `onShow` 自动刷新。
- 行程回填目的地时，仅当该 `destinationCode` 在当前可选目的地列表里才回填，避免出现「有值但无文案」的空选择器。
- 顺带修复详情页点不开（与本需求相关，话题从详情页点击需要页面先能渲染）：`subCircle/detail/index.vue` 原来从 `route.params.id` 取 id，H5 实际在 `route.query.id`，已改为 `onLoad(query)` 取 id。
- 后端注意：`@travel/middleground` 的枚举是编译产物 `libs/middleground/dist`，`nest start --watch` 不会因 libs dist 变化重启子进程；改枚举后需重启 `backend:app` 进程，否则运行中的旧进程 `CirclePostType.general` 为 `undefined`，帖子会落到 DB 默认值 `photo`。

## 三、接口契约

`POST /api/v1/circle/posts/create`

```ts
interface CreatePostDto {
  type?: string        // 不传 = 自由发布，服务端落 'general'；传了则必须是后台启用的 circleType（旧端兼容）
  title?: string       // 0–160
  content?: string     // 0–3000（前端上限 2000）
  tripId?: string
  destinationCode?: string
  images?: string[]    // ≤ 9
  tags?: string[]      // ≤ 10，来自正文 #话题
}
```

前端 `src/api/globals.d.ts` 的 `CreatePostDto.type` 同步改为可选。

## 四、验收

1. `origo-travel-app`：`pnpm type-check`、`pnpm lint`（只跑改动文件）。
2. `origo-travel-backend`：`pnpm build`（或确认 dev watch 重新编译）。
3. 浏览器（ego-browser）打开发布页：
   - 标题/正文可正常聚焦输入（零尺寸问题消失）；字数统计显示。
   - 类型选择器消失；正文输入 `#海边日落 #攻略` → 下方出现两个话题标签。
   - 上传图片、删除图片可用；上传中发布按钮禁用。
   - 提交（登录态下）成功跳回圈子列表；新帖卡片显示正文、话题标签与日期（无类型标签）。
   - 直接 curl 创建不带 `type` 的帖子 → 返回 `type: "general"`, `tags: [...]`。
4. 圈子列表点击卡片上的话题 → 关键词筛选生效（实测：关键词「海边日落」、tab「全部」、命中 2 条）。
5. 详情页正常渲染；点击详情页话题 → 返回列表并自动按话题筛选。
6. 实测记录（2026-01-01）：标题/正文真实键入、话题解析去重 [海边日落, 攻略]、行程/目的地 picker 选择、上传 PNG 成功、发布成功跳列表且新帖 `type=general` 只显示日期、图片已落库、详情页话题跳转筛选生效；测试帖已全部删除，列表恢复 3 条种子数据。

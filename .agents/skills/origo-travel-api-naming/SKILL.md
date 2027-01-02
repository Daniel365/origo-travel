---
name: origo-travel-api-naming
description: 沅弈游 OrigoTravel 后端接口命名规范（参考 shen-quan）。新增接口时强制 basic 五动作 list/details/create/update/delete，其余结构只作建议不强制。用户提到接口命名、路由后缀、新增 controller、对齐 shen-quan 规范时加载。
---

# origo-travel 接口命名规范

本技能脱胎于 `/Applications/MyWork/shen-quan/.agents/skills/shenquan-pro-orchestrator/references/backend.md` §4–5 与 `shen-quan-pro-backend/apps` 的实测路由统计（133 `list` / 89 `details` / 60 `delete` / 51 `create` / 51 `update` / 8 `batch-update` / 7 `save`）。

**定位：约束强在「动作语义」，松在「工程形态」。** 只有下面的「强制基本原则」是硬要求；分层、查询体、返回值包装、Service 写法都是建议，按本仓现状执行即可，不为了对齐而大改存量。

## 1. 强制基本原则（MUST）

新增任何业务接口，动作后缀与语义必须从这五个里选，且一一对应：

| 动作 | 路由后缀 | HTTP 方法 | 语义 | 返回 |
|---|---|---|---|---|
| 列表 | `/list` | `GET`（推荐）或 `POST`（shen-quan 风格，Body 传查询） | 分页 / 筛选 / 排序 | 分页对象：`{ items, total, page, pageSize }`（兼容 `list` 字段） |
| 详情 | `/details` | `GET` | 单条详情 | 单对象；不存在返回明确错误码或 404 |
| 新建 | `/create` | `POST` | 创建一条资源 | 新对象或 `{ id }` |
| 更新 | `/update` | `PUT` / `PATCH` | 更新已有资源 | 更新后的对象 |
| 删除 | `/delete` | `DELETE` | 删除一条资源（优先软删） | `{ id }` 或空 |

配套硬规则：

1. **后缀即动作**：动作名放在路由末尾，路径用 kebab-case 资源名，例如 `GET /api/v1/console/routes/list`、`POST /api/v1/console/routes/create`、`PUT /api/v1/console/routes/update/:id`。不在 controller 前缀里塞动词（禁止 `@Controller('get-routes')`）。
2. **语义唯一**：上述五个语义已经被覆盖时，不得再造同义后缀（`get` / `info` / `fetch` / `remove` / `add` / `save` 混用）。一个资源只允许一套动作词。
3. **跨端同词**：同一资源在 `apps/app` 与 `apps/console` 共用同一动作后缀；差异只体现在鉴权、字段可见性和附加审核动作，不另起一套动词。
4. **前端 API 对齐**：前端 API 客户端由后端 Swagger 经 `alova gen` 生成（`origo-travel-app/src/api/apiDefinitions.ts`、`origo-travel-console/src/api/apiDefinitions.ts`，生成物禁止手改），新增方法名使用 `list / details / create / update / delete`，与后端后缀一一对应；禁止同一 resource 里 `list` 与 `getXxx`、`remove` 混用。
5. **领域动作另起具名后缀**：点赞、收藏、发布、审核、上传等不属于 CRUD 五动作的行为，用「资源 + 动宾」kebab-case 后缀，例如 `/circle/posts/:id/like`、`/circle/admin/posts/:id/status`、`/circle/uploads`。这类动作不套五动作名，但命名仍须动宾清晰、幂等语义写明。

## 2. 建议层（SHOULD，不强制）

以下来自 shen-quan，能少踩坑，但本仓允许按现状保留差异：

- **分层**：`apps/{app,console}` 放 controller，`libs/middleground` 放 service / entity，双应用共用同一 service，差异在鉴权和字段可见性。
- **Service 主入口**：shen-quan 用 `onSave`（有 `uuid` 即更新，否则创建）+ `getList` / `getDetails` / `onDelete` 四件套；本仓拆 `create` / `update` 两个 service 方法也可，只要对外路由动作名固定。
- **查询体**：shen-quan console 侧统一 `POST /list` + DTO Body，app 侧按 `GET` query；本仓当前全用 `GET` query，新增可继续沿用。
- **返回包装**：显式返回类型，成功/失败统一从一处出口构造；错误带可辨识 `code`，便于前端分支引导。
- **显式公开**：免登录接口标注 `@Public()`；需要登录态时不要匿名抛 401（本仓已有 `OptionalCurrentUser` 处理公开但需识别用户的场景）。
- **批量与状态**：批量用 `batch-update` / `batch-delete`，纯状态流转用 `update-status`，不用 `/list` 之类通用动作硬塞批量语义。
- **注释**：JSDoc 写「口径与为什么」，不写「获取列表」这类复述。

## 3. 兼容与迁移口径

- **存量不强改**：本仓既有 `/trips`、`/auth/me`、`/circle/posts`、`/destinations` 等 RESTful 路由保持可用；不要为了统一命名开大 refactoring 批次。
- **新增即合规**：从本技能落地起，所有新模块、新资源、新 controller 按强制五动作命名。
- **渐进收敛**：对确实需要统一的存量资源，先加规范后缀别名（双路由共存），前端切完再下线旧路由；禁止一刀切破坏已上线端。
- **争议裁决**：新动作是否属于「CRUD 五动作」拿不准时，先问「能否用 `/list` `/details` `/create` `/update` `/delete` 表达」；能，就用五动作；不能，才立具名领域动作。

## 4. 落地检查清单

- [ ] 新路由后缀属于 `list / details / create / update / delete` 或清晰的动宾领域动作
- [ ] 同义动词没有混用；app / console 同资源动作词一致
- [ ] 前端 API  namespace 方法名与后端后缀一一对应
- [ ] 公开接口显式标注，匿名访问不误报 401
- [ ] 存量接口没有被顺手重构

当前存量接口与规范后缀的对照见 [references/route-mapping.md](references/route-mapping.md)。

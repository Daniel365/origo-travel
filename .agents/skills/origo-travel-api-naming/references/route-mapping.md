# 存量接口与规范后缀对照

2026-12-31 已按本表完成渐进收敛：后端所有 CRUD 资源新增规范五动作路由（与旧 RESTful 路由双路由共存），两端前端经 `alova gen` 生成的 `origo-travel-console/src/api/apiDefinitions.ts` 与 `origo-travel-app/src/api/apiDefinitions.ts` 已全部切到规范路由；旧路由保留兼容外部/历史调用。

## console 端（`/api/v1/console`）

| 资源 | 现有路由 | 规范后缀建议 | 状态 |
|---|---|---|---|
| 系统用户 | `GET /system-users/list`、`POST /system-users/create`、`PUT /system-users/update/:id`、`DELETE /system-users/delete/:id` | 五动作 | 已收敛 |
| 站点用户 | `GET /users/list`、`PATCH /users/:id/status`、`PATCH /users/:id/plan` | `/list` + 领域动作 | 已收敛 |
| 内容路线 | `GET /routes/list`、`POST /routes/create`、`PUT /routes/update/:id`、`DELETE /routes/delete/:id` | 五动作 | 已收敛 |
| 内容提示词 | `GET /prompts/list`、`POST /prompts/create`、`PUT /prompts/update/:id`、`DELETE /prompts/delete/:id` | 五动作 | 已收敛 |
| 内容景点 | `GET /attractions/list`、`POST /attractions/create`、`PUT /attractions/update/:id`、`DELETE /attractions/delete/:id` | 五动作 | 已收敛 |
| 目的地 | `GET /destinations/list`、`GET /destinations/details/:id`、`POST /destinations/create`、`PUT /destinations/update/:id`、`DELETE /destinations/delete/:id` | 五动作 | 已收敛 |
| 圈子审核 | `GET /circle/admin/posts/list`、`PATCH /circle/admin/posts/update-status/:id`、`DELETE /circle/admin/posts/delete/:id`、`GET /circle/admin/comments/list`、`DELETE /circle/admin/comments/delete/:id` | 五动作 + 领域动作 | 已收敛 |
| 会员配置 | `GET /membership/plans/list` 等 | 五动作 + `savePlans` 全量事务 | 已收敛 |
| 站点配置 | `GET /site-config/details`、`PUT /site-config/update` | `/details` + `/update` | 已收敛 |
| 上传 | `GET /upload/get-cos-upload-config` | 领域动作（对齐 shen-quan） | 已收敛 |

## app 端（`/api/v1`）

| 资源 | 现有路由 | 规范后缀建议 | 状态 |
|---|---|---|---|
| 行程 | `GET /trips/list`、`GET /trips/details/:id`、`DELETE /trips/delete/:id` | 五动作（generate/optimize 为领域动作） | 已收敛 |
| 行程生成/优化 | `POST /trips/generate`、`POST /trips/:id/optimize` | 领域动作，保持 | 合规 |
| 内容主库 | `GET /content/routes/list`、`/content/prompts/list`、`/content/attractions/list` | `/list` | 已收敛 |
| 圈子动态 | `GET /circle/posts/list`、`GET /circle/posts/details/:id`、`POST /circle/posts/create`、`DELETE /circle/posts/delete/:id`、`GET /circle/favorites/list` | 五动作 | 已收敛 |
| 圈子互动 | `POST/DELETE /circle/posts/:id/like`、`/favorite`、`POST /circle/posts/:id/comments/create`、`DELETE /circle/comments/delete/:id` | 领域动作 + 五动作 | 已收敛 |
| 目的地/站点配置/会员 | `GET /destinations/list`、`GET /site-config/details`、`GET /membership/list`、`GET /membership/details/me` | 五动作 | 已收敛 |
| 鉴权 | `POST /auth/login`、`/auth/register`、`GET /auth/me` | 会话/身份动作，保持 | 合规 |

## 新增模块模板（直接照抄）

```ts
@Controller('content/routes')
export class ContentRoutesController {
  @Get('list')                 // 列表
  list(@Query() query: ListRoutesDto) {}

  @Get('details')              // 详情，?id=...
  details(@Query('id') id: string) {}

  @Post('create')              // 新建
  create(@Body() body: CreateRouteDto) {}

  @Put('update')               // 更新，body.id 或 ?id=
  update(@Body() body: UpdateRouteDto) {}

  @Delete('delete')            // 删除，?id=
  delete(@Query('id') id: string) {}
}
```

前端 `origo-travel-app/src/api/index.ts`：

```ts
export const contentRouteApi = {
  list: (params?: ...) => alovaInstance.Get('/content/routes/list', { params }),
  details: (id: string) => alovaInstance.Get('/content/routes/details', { params: { id } }),
  create: (data: ...) => alovaInstance.Post('/content/routes/create', data),
  update: (data: ...) => alovaInstance.Put('/content/routes/update', data),
  delete: (id: string) => alovaInstance.Delete('/content/routes/delete', { params: { id } }),
}
```

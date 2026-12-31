# 存量接口与规范后缀对照

本表只做**渐进收敛参考**，不构成立即改造任务。存量路由保持可用；新增模块按 `SKILL.md` 的强制五动作命名，重构时先加规范后缀别名再下线旧路由。

## console 端（`/api/v1/console`）

| 资源 | 现有路由 | 规范后缀建议 | 状态 |
|---|---|---|---|
| 系统用户 | `GET /system-users`、`POST /system-users`、`PUT /system-users/:id`、`DELETE /system-users/:id` | `/list`、`/create`、`/update`、`/delete` | 待收敛 |
| 站点用户 | `GET /users`、`PATCH /users/:id/status`、`PATCH /users/:id/plan` | `/list`、`/update-status`、`/update-plan` | 待收敛 |
| 内容路线 | `GET/POST /routes`、`PUT/DELETE /routes/:id` | `/list`、`/create`、`/update`、`/delete` | 待收敛 |
| 内容提示词 | `GET/POST /prompts`、`PUT/DELETE /prompts/:id` | 同上 | 待收敛 |
| 内容景点 | `GET/POST /attractions`、`PUT/DELETE /attractions/:id` | 同上 | 待收敛 |
| 目的地 | `GET/POST /destinations`、`GET/PUT/DELETE /destinations/:id` | 同上 + `/details` | 待收敛 |
| 圈子审核 | `GET /circle/admin/posts`、`PATCH /circle/admin/posts/:id/status`、`DELETE /circle/admin/posts/:id` | `/circle/admin/posts/list`、`/circle/admin/posts/:id/update-status`、`/circle/admin/posts/:id/delete` | 待收敛 |

## app 端（`/api/v1`）

| 资源 | 现有路由 | 规范后缀建议 | 状态 |
|---|---|---|---|
| 行程 | `GET /trips`、`GET /trips/:id`、`DELETE /trips/:id` | `/trips/list`、`/trips/details`、`/trips/delete` | 待收敛 |
| 行程生成/优化 | `POST /trips/generate`、`POST /trips/:id/optimize` | 领域动作，保持 | 合规 |
| 内容主库 | `GET /content/routes`、`/content/prompts`、`/content/attractions` | `/content/routes/list` 等 | 待收敛 |
| 圈子动态 | `GET/POST /circle/posts`、`GET/DELETE /circle/posts/:id` | `/circle/posts/list`、`/create`、`/details`、`/delete` | 待收敛 |
| 圈子互动 | `POST/DELETE /circle/posts/:id/like`、`/favorite`、`POST /circle/posts/:id/comments`、`DELETE /circle/comments/:id` | 领域动作，保持 | 合规 |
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

前端 `meta-travel-app/src/api/index.ts`：

```ts
export const contentRouteApi = {
  list: (params?: ...) => alovaInstance.Get('/content/routes/list', { params }),
  details: (id: string) => alovaInstance.Get('/content/routes/details', { params: { id } }),
  create: (data: ...) => alovaInstance.Post('/content/routes/create', data),
  update: (data: ...) => alovaInstance.Put('/content/routes/update', data),
  delete: (id: string) => alovaInstance.Delete('/content/routes/delete', { params: { id } }),
}
```

# iLabel++ React 前端

基于产品参考资料重新实现的 React + TypeScript 前端。当前范围包含登录页、统一应用框架、工作台、项目管理、标签管理、团队与成员及 VLA 视频标注工作台。`VLA数据标注平台` 目录仅作为只读产品与接口参考，不属于本前端源码。

## 本地启动

```bash
npm install
npm run dev
```

打开终端显示的地址，默认进入 `#/login`。当前只启用真实 API 模式，登录后使用 Django session cookie 访问后续接口。

## 连接真实 API

开发服务器会将同源 `/api` 请求代理到 `http://47.108.78.62:18081`，避免浏览器跨域和 session cookie 域不一致。可直接执行：

```bash
npm run dev:real
```

需要更换地址时修改 `.env` 和 `.env.real` 中的代理目标：

```dotenv
VITE_API_MODE=real
VITE_API_BASE_URL=
VITE_PROXY_TARGET=http://47.108.78.62:18081
```

页面通过 `src/services` 下的请求模块访问后端。Mock 启动脚本和环境入口已关闭；仓库内保留的 mock 数据只作为历史开发夹具，不会被当前环境加载。

## 检查与构建

```bash
npm run lint
npm run build
npm run build:real
```

实际后端接口契约以根目录 [backend-api.md](backend-api.md) 为准。`docs/frontend-api-contract.md` 是后端定稿前的历史前端草案，不应再用于实现接口。

## 生产项目与数据集

项目管理采用「生产项目 Product → 数据集 Project → 视频 TaskVideo」三级结构。`#/products` 管理生产项目，进入 `#/products/{productId}/datasets` 管理旗下数据集，视频列表及标注仍使用原 `/projects/{projectId}/...` 页面和 API。

生产项目通过 `/api/products/` 配置团队、负责人、标签库、对象库和交付时间；数据集创建带 `product_id`，配置只能选所属生产项目的关联项，交付日期不能晚于生产项目。生产项目状态不自动级联数据集。

上线前需由后端创建首个生产项目，并执行文档中的 `python manage.py attach_legacy_projects --product-id <ID>` 迁移历史数据集；前端不自动挂载或更改历史数据归属。

### 数据复制

数据列表的“更多操作 → 复制”和“批量复制”共用复制弹窗，批量沿用跨页勾选。管理员可选可见生产项目，项目经理按负责人查询管理的生产项目；目标数据集沿用项目下可见列表，仅未启动、进行中允许接收。

复制调用 `POST /api/projects/{target_project_id}/videos/copy`，每批最多 200 条，串行提交。逐条成功项不会因部分失败而重试；请求结果不明时停止后续批次并提示检查目标数据集。`copy_annotation` 复制最新已提交标注，`run_pre_annotation` 仅对原始数据复制生效。

当前接口未提供重复检查、跳过重复项和“副本N”文件命名参数，这部分尚未实现，需补充后端协议；前端不发送推测的重复处理字段。接口来源字段 `is_copy`、`source_video_id`、`source_fleet_video_id`、`copy_reason`、`copied_at` 用于副本展示。

### 数据列表页签与筛选

视频列表按全部、AI 预处理、人工作业、AI 描述、视频切分、已完成、已作废、异常排列，列及筛选由 `src/utils/projectVideoList.ts` 定义。异常查询使用 `stage_status=failed`，再限制为三个机器阶段，不再强制 `stage=pre_annotation`。作业节点、分配状态、作业状态和流转类型筛选仅在人工作业阶段显示；预作废徽标独立展示。

列表接口支持的条件直接服务端分页；ID 模糊查询、作业节点、更新时间（北京时间自然日）、多选 OR 条件以及严格的“未设样例”（存在无效区间且无样例）会先按服务端可用条件缩小范围，再分页读取全部候选记录统一过滤和分页。读取中显示进度，切换查询会停止后续读取；结果快照缓存到本页实例，刷新或操作后失效。未实现只筛当前页，也不发送后端会忽略的猜测参数；大量数据场景建议后端补充对应筛选及人员候选接口。

三个机器环节最近一轮状态分别读取并查询 `pre_annotation_status`、`model_description_status`、`cutting_status`；各机器阶段页签提供对应的执行状态筛选。全部页签不展示作业节点、分配状态、流转类型、三个机器执行状态、无效原因和样例状态筛选。异常页签组合 `stage_status=failed` 与三个机器阶段查询，不展示执行状态、无效原因和样例状态筛选；视频切分页签不展示无效原因和样例状态筛选；已完成页签不展示三个机器执行状态筛选。空值显示 `-`，仅旧响应未提供新字段时回退到当前阶段的 `stage_status`。列表未返回 `atomic_task_count` / `atomic_action_count` 时对应统计显示 `-`，不假设为零。后端 `work_type` 是当前返修口径，不是历史发生过退回；页面沿用接口口径。

已有查看、人工处理、完成后无效区间修订、复制、AI 预处理重试、作废及释放接口已接入。释放使用 `POST /api/projects/{project_id}/videos/{video_id}/release`，在人工作业已分配且处于待处理或处理中的数据操作列提供，二次确认后执行并刷新列表。删除使用 `DELETE /api/projects/{project_id}/videos/{video_id}`，各页签每条数据均在“更多操作”中提供删除入口，前端不按角色隐藏删除，不按阶段或执行状态在前端限制，由后端判断是否可删除，失败时展示接口错误，确认成功后移除勾选并刷新列表。AI 预处理失败数据在全部、AI 预处理、异常页签提供“重试 AI 预处理”，使用 `pre_annotation_job_id` 调用 `POST /api/pre-annotation-jobs/{job_id}/retry`。视频切分失败数据在全部、异常页签提供“重新切割”，使用视频记录 `id` 调用 `POST /api/cutting/videos/{video_id}/force-recut`，成功后提示已提交并刷新列表，失败展示接口错误；执行期间禁止重复提交。人工作业未分配数据支持“分配”，弹窗通过 `GET /api/projects/{project_id}/node-members` 加载当前节点人员并按 ID 去重；选定处理人后调用 `POST /api/projects/{project_id}/videos/{video_id}/assign`，请求体为 `{"assignee_id": 27}`。重新生成及机器阶段人工修改缺少本次交接协议，相应条件下显示禁用入口并说明原因，未发送推测的写接口。

### 管理端分配、AI 开关及队列操作

- 单条分配按视频当前节点提交 `node` 声明；节点已变更时提示后端错误并刷新列表。是否已分配以 `current_assignee_id` 为准；分配后仍为 `pending`，打开作业页后才为 `in_progress`。
- 勾选数据后显示批量操作栏，支持跨页选择。批量分配、释放先加载所选数据的最新状态，显示不符合条件的跳过数量。分配按节点选择对应的可分配人员；提交自动拆成不超过 200 条的批次，逐条统计成功、失败，不把 HTTP 200 当成全量成功。单条释放使用单条接口，支持处理人本人、管理员、项目经理或数据集负责人。单条和批量释放均支持待处理和处理中的已分配人工任务。释放会删除未提交的人工草稿，并将数据放回当前节点的待分配池。
- 项目、数据集创建时默认开启 AI 预处理和 AI 描述。编辑时用 AI 开关 GET 接口回填自身开关，通用保存接口传 `pre_annotation_enabled` / `model_description_enabled`；关闭描述时描述节点置灰。关闭时先确认，取消保留编辑表单。由于文档未提供范围加急数量查询，当前对所有“开启→关闭”操作确认，不猜测是否存在加急任务。
- AI 功能生效状态由全局、生产项目和数据集三层开关共同决定。加急开关由生产项目和数据集两层设置共同决定，数据集的生效值由 `effective_*_urgent_enabled` 返回。
- 视频列表中的“批量加急”和“批量取消加急”弹窗支持勾选 AI 预处理、AI 描述。确认后分别调用 `/videos/ai-urgent` 和 `/videos/ai-urgent/cancel`，仅提交勾选的 AI 环节，按最多 200 条分批，由接口判断任务资格并返回各环节计数。视频名称前根据 `pre_annotation_urgent_at` / `model_description_urgent_at` 显示加急标签。
- 网络或整批错误时停止后续批次，刷新已提交数据并展示结果，避免盲目重试。批量返回的节点不一致等逐条错误保留明细。
- 生产项目和数据集的“更多操作 → 加急”提供 AI 预处理、AI 描述两个可独立勾选的选项。打开弹窗时从详情接口读取自身开关，保存由对应的 `PATCH /ai-urgent-switches` 响应确认。两级列表在 `has_urgent_pre_annotation`、`has_urgent_model_description`、`pre_annotation_urgent_enabled`、`model_description_urgent_enabled` 任一为 `true` 时，在名称前显示加急标签。
- AI 预处理排队中或等待重试的任务可以跳过。批量确认弹窗显示可跳过数量，单独列出正在执行、无法跳过的任务数量，仅提交符合条件的任务。单条跳过调用 `POST /api/projects/{pid}/videos/{vid}/pre-annotation/skip`，可选填最多 500 字原因。批量跳过调用 `POST /api/projects/{pid}/pre-annotation/skip`，每批最多 200 条，按 `items[].ok` 逐条统计。
- 失败 / 已取消的预标注通过单条“跳过 AI 预处理”按钮进入失败放行确认弹窗，调用 `POST /api/projects/{pid}/videos/{vid}/pre-annotation/advance`，保留失败记录。混合批量跳过时，失败或已取消的预标注任务单独统计并逐条放行。
- AI 描述支持批量跳过排队中、等待重试和失败的任务。混合选择时，弹窗按阶段统计可跳过数量，排除执行中的任务。AI 描述调用 `POST /api/projects/{pid}/model-description/skip`，以 `video_ids` 提交每批最多 200 条视频 ID。仅清除接口逐条确认成功的视频勾选。

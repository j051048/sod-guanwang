# 官网咨询接收

`GET /api/inquiries` 只返回可用模式。线上提交到同一路径的 `POST`，收到咨询编号即表示已保存。站点不提供公开读取咨询记录的接口，咨询编号也不能用作查询凭证。

| 模式 | 所需条件 | 数据去向 |
| --- | --- | --- |
| 关闭 | 默认，或缺少必要配置 | 不接受提交。联系页仍可复制咨询内容，显示已配置的联系方式。 |
| 本地演示 | 进程变量 `INQUIRY_MODE=local`，浏览器直连本机回环地址，不经过代理 | 仅保存到项目目录 `.data/inquiries/<requestId>.json`。不发邮件，只用虚构数据。 |
| 正式接收 | `INQUIRY_MODE=postgres`、`DATABASE_URL`、`PUBLIC_SITE_URL`，主机名与 HTTPS 主域一致 | 写入 PostgreSQL。若配置 SMTP，后台将通知企业邮箱。 |

## 本机验证

在项目根目录用 PowerShell 启动本地演示。请勿将演示模式用于生产。

```powershell
$env:INQUIRY_MODE = 'local'
npm.cmd run dev -- --host 127.0.0.1
```

访问终端显示的本地网址，进入“商务合作”页，用 `example@example.test` 提交。核对页面编号和本地记录的 `reference`。停止服务后可在当前终端运行 `Remove-Item Env:INQUIRY_MODE` 取消设置。

`npm.cmd run test:backend` 会验证禁用模式、本机限制、同源、请求体大小和格式、字段校验、限流、去重、通知失败重试。测试文件放在临时目录，数据库和通知采用模拟调用。

## 首次启用正式接收

1. 在 Coolify 与官网相同的私有目标网络创建独立 PostgreSQL 业务库。保留持久卷，不发布数据库端口。由数据库管理员在该业务库执行 [db/inquiries.sql](../db/inquiries.sql)。
2. 使用独立的业务账号，授予目标库连接、`public` 模式使用和 `public.inquiries` 表的 `SELECT`、`INSERT`、`UPDATE` 权限即可。另给经过授权的客服和运营人员创建只读账号。不要把数据库管理员账号交给应用。
3. 在 Coolify 中配置变量并重新部署。域名设为正式 HTTPS 主域，www 等别名在代理层先统一跳转。代理应保留原始 Host，清理外部客户端传入的代理地址头并设置可信的客户端 IP，确保分访客限流。
4. 在 Coolify 配置 `GET /healthz` 健康检查。首次检查会启动未完成的邮件投递，健康响应仅表明应用在线。数据库和邮箱需分别做可用性检查。
5. 先用测试数据库和测试收件箱完成验收，再允许正式接收。确认负责人、权限、留存与删除期限、异机备份和恢复流程。请只在企业批准的环境处理联系信息。

| 变量 | 配置要求 |
| --- | --- |
| `PUBLIC_SITE_URL` | 构建与运行时均设置，例如 `https://example.com`。 |
| `INQUIRY_MODE` | 运行时设置为 `postgres`。 |
| `DATABASE_URL` | 仅运行时。使用业务账号的内部连接地址。 |
| `SMTP_HOST`、`SMTP_PORT` | 可选邮件服务。默认 465 使用 TLS，其他端口如 587 强制 STARTTLS。 |
| `SMTP_USER`、`SMTP_PASS` | 邮件服务认证信息。仅运行时注入。 |
| `SMTP_FROM`、`INQUIRY_TO` | 已授权发件地址和企业业务收件地址，各一个邮箱地址，不带显示名。 |

SMTP 配置不完整时，已保存的咨询维持待通知状态。**首次启用 SMTP 将处理库中全部符合条件的待通知记录。** 若不使用邮件，须由业务负责人通过受控的只读数据库连接定期查收。请勿将内部连接串、邮件凭据或咨询内容写入前端环境变量、构建参数、日志或 Git。

## 核对和补发

由有权限的人员在内网数据库会话中核对。例如，只列出最近 50 条咨询的状态，按编号查看联系信息时使用参数化查询。

```sql
SELECT reference, intent, created_at, notified_at, mail_attempts, next_attempt_at
FROM public.inquiries
ORDER BY created_at DESC LIMIT 50;
```

- 提交要求浏览器 Origin 与主域一致，正文最大 8 KiB。应用在每个进程内按来源地址每分钟限制 10 次提交。表单保留同一请求编号重试时返回原回执，不重复写入。
- 邮件由站点进程异步处理。未投递成功时按 1、2、4、8、16 分钟间隔重试，约每 30 秒检查一次。第六次仍失败时需人工核查。邮件已发出但未记录成功就重启时可能重复通知，按咨询编号合并处理。
- 检查 `notified_at IS NULL` 且 `mail_attempts >= 6`、`next_attempt_at <= now()` 的记录。核实邮箱未收到、排除 SMTP 故障并取得授权后，可由管理员按具体编号把该条记录的 `mail_attempts` 设为 0、`next_attempt_at` 设为当前时间。不要批量重置已成功的通知。
- 生产记录的删除由企业授权的数据库管理员按留存策略执行，并同步管理邮件和备份。隐私说明变更时同步维护数据库的 `consent_version` 默认值。

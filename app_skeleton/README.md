# 绩枢本地运行

## 初始化或升级 MySQL 8

验收使用独立的全新 MySQL 实例。脚本在该实例内创建固定库名 `jishu`。客户端和应用 JDBC URL 使用该独立实例的端口。以下脚本可以重复运行，已存在的演示成绩状态会保留。

| 脚本 | 类型 | 用途 |
| --- | --- | --- |
| [01-schema.sql](./db/01-schema.sql) | 建库、建表 | 创建 `jishu` 和账号表 |
| [02-demo-data.sql](./db/02-demo-data.sql) | 虚构数据 | 两位教师和三位学生 |
| [03-scores-schema.sql](./db/03-scores-schema.sql) | 建表 | 学期、课程、授课、选课和成绩 |
| [04-scores-demo.sql](./db/04-scores-demo.sql) | 虚构数据 | 两学期、两个教师的授课关系及两条已发布成绩 |
| [05-training-plan-schema.sql](./db/05-training-plan-schema.sql) | 建表 | 培养方案和学生绑定 |
| [06-warning-demo.sql](./db/06-warning-demo.sql) | 可选虚构数据 | 预警用课程、选课、20 学分方案及一条待发布样例，R2、R3 验收需要执行 |

新演示库顺序执行 `01 → 02 → 03 → 04 → 05 → 06`。只初始化表结构时执行 `01 → 03 → 05`。已有演示成绩的库可选另一条尚未录分的选课，固定基线用独立新库复现。

### 新建本机独立实例

如果还没有独立实例，在一个 PowerShell 窗口使用新的数据目录启动 MySQL。这里使用 3307，端口已占用时选择其他空闲端口。

```powershell
$mysqlHome = Read-Host 'MySQL 安装目录（包含 bin）'
$mysqld = Join-Path $mysqlHome 'bin\mysqld.exe'
$demoData = Join-Path $env:TEMP ('jishu-demo-' + [guid]::NewGuid().ToString('N'))
$demoPort = 3307
& $mysqld --no-defaults --initialize-insecure "--basedir=$mysqlHome" "--datadir=$demoData"
& $mysqld --no-defaults --console "--basedir=$mysqlHome" "--datadir=$demoData" --bind-address=127.0.0.1 --mysqlx=OFF "--port=$demoPort"
```

保留上述窗口。在另一个 PowerShell 从下面的命令连接。新建的实例首次提示 root 密码时按回车，进入客户端后先用 `ALTER USER 'root'@'localhost' IDENTIFIED BY '<你设置的临时密码>';` 设置本地密码，再导入脚本。

在**克隆或解压后的仓库根目录**开始执行这些命令。

```powershell
Set-Location '.\app_skeleton'
$mysql = Join-Path (Read-Host 'MySQL 安装目录（包含 bin）') 'bin\mysql.exe'
$dbPort = Read-Host '独立 MySQL 实例端口'
& $mysql -h 127.0.0.1 -P $dbPort -u root -p --default-character-set=utf8mb4
```

在 MySQL 客户端执行下列脚本。

```sql
source db/01-schema.sql
source db/02-demo-data.sql
source db/03-scores-schema.sql
source db/04-scores-demo.sql
source db/05-training-plan-schema.sql
source db/06-warning-demo.sql
```

## 启动

使用 JDK 17 和 Maven。应用账号需要 `jishu` 的查询权限及 `jishu.scores` 的插入、更新权限。退出 MySQL 客户端后，在同一个项目目录运行。

```powershell
$env:JISHU_DB_URL = "jdbc:mysql://127.0.0.1:$dbPort/jishu"
$env:JISHU_DB_USER = Read-Host 'MySQL 应用账号'
$env:JISHU_DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL 应用密码' -AsSecureString)).Password
mvn spring-boot:run
```

默认打开 [登录页](http://localhost:8080/login)。已有应用占用 8080 时，可以打包并指定其他端口。

```powershell
mvn package
java -jar target/jishu-0.1.0.jar --server.address=127.0.0.1 --server.port=8083
```

| 角色 | 虚构账号 | 演示登录密码 | 用途 |
| --- | --- | --- | --- |
| 学生 | `stu001` | `123456` | 演示学生甲，验证成绩发布与学分进度 |
| 学生 | `stu002` | `123456` | 演示学生乙，验证本人查询及缺培养方案 |
| 学生 | `stu003` | `123456` | 演示学生丙，关联教师乙及一条待发布样例 |
| 教师 | `tea001` | `123456` | 演示教师甲，验证工作台和录分发布 |
| 教师 | `tea002` | `123456` | 演示教师乙，核对授课范围隔离 |

上表账号由 MySQL 初始化脚本提供，应用的 HTTP 端口只决定登录地址。旧库使用新版演示脚本前，先迁移已有账号及关联记录，避免重复导入。详见 [项目登录账号](../docs/项目登录账号.md)。

当前 10 个接口中有 4 个 POST。受保护的 JSON 接口使用 `Authorization: Bearer <token>`，退出会作废当前会话。[接口契约](../docs/接口契约.md#已实现接口清单)

## V1.3 学生端导航复现

1. 用本页初始化步骤启动独立虚构 MySQL 库。执行 01 至 06 后，使用上方账号表中的登录账号和身份。
2. 用 `stu001` 和 `stu002` 分别登录。底栏按「首页」「成绩」「学习休息」「我的」排列，地址分别为 `/student`、`/student/scores`、`/student/rest`、`/student/me`。在 Chrome 390、768、1440 px 检查四页的切换、直达、刷新和后退。
3. 在成绩页选 `2025-02`、按学分从低到高排序。带参数刷新后打开大学英语详情，种子数据为 81.25 分。滚到底确认详情完整可见。「我的」页底的退出按钮也应完整可操作。
4. 在学习休息选择两款游戏，分别点击「返回学习休息」。在「我的」点击「成绩统计」和「学业预警」。要复现本轮截图中的大学物理 58.25 分、线性代数 86 分，在独立新库用 `tea001` 为 `stu001` 保存并发布这两门课的 `2026-01` 成绩。用已经发布过的验收库时直接查询。
5. 返回「我的」，取消退出并刷新，仍保留会话。再次确认退出，`POST /api/logout` 返回 HTTP 200，直达 `/student/me` 被送到登录页。教师从工作台确认退出。

本轮验收地址为 [8087 登录页](http://127.0.0.1:8087/login)。自行启动时使用实际的 `SERVER_PORT`。[验收结果与证据](../docs/绩枢开发交接与实施流程.md#v13-学生端导航验收)

## R2 工作台、查分与统计复现

1. 用教师甲进入工作台。新演示库的 `2026-01` 有 3 门课、2 个任教班级、3 人次待录入、1 条待发布。从大学物理的「去录入」进入 P10，默认定位演示学生甲。
2. 保存演示学生甲的大学物理 **58.25** 分，记录成绩编号。回到 P7 核对待录入为 2、待发布为 2，再从对应待发布待办进入 P10 发布。发布后台账恢复为 1 条待发布，待录入保持 2。
3. 用演示学生甲回到 P2，从最新成绩打开 P4 大学物理详情。P5 的 `0–59` 计数由 0 增至 1。P6 显示同一门课的风险提醒，及格学分维持 3。
4. 用教师乙核对自己的工作台和录分选项，只列出离散数学。用学生身份调用 API-10 时返回 403，未登录返回 401。

[验收证据索引](../docs/绩枢开发交接与实施流程.md#r2-验收记录) · [P7 响应发布后](./evidence/r2-teacher-workbench/05-api10-published.png) · [P4 读回](./evidence/r2-teacher-workbench/07-p4-score-detail.png) · [P5 统计](./evidence/r2-teacher-workbench/08-p5-echarts.png)

## R3 最终验收复现

在独立新库执行 `01 → 02 → 03 → 04 → 05 → 06`。R3 初验从 R2 演示 ZIP 解压后的新目录构建，使用 MySQL 8.4.9。最终包的本地验收地址为 [127.0.0.1:8083/login](http://127.0.0.1:8083/login)，其中保留了本轮的两条演示成绩。重新验证初始计数时使用另一套新库。

1. 用演示教师甲从 P7 的大学物理「去录入」进入 P10。输入 `100.01` 并保存，核对提示与 Network 中的 `POST /api/scores` 计数 `0`。库中成绩总数仍为 3。
2. 对演示学生甲保存 `2026-01` 的大学物理 `58.25`，使用返回的 `scoreId` 执行下方 SQL。审核中时，用学生账号看 P4 和 P5。P4 分值为 null，P5 的 `0–59` 桶维持为 0。
3. 回到教师甲的 P7，从「待发布成绩」进入 P10 发布，再按同一编号执行 SQL。学生登录后从 P2 最新成绩打开 P4。两页同为大学物理 `58.25` 分，P5 的 `0–59` 桶增至 1。
4. 记录 P6 的 3/20 学分和 15% 进度。为同一名学生录入并发布线性代数 `86` 分。刷新 P6 后，API-09 和页面都显示 8/20 学分、40%，Canvas 弧线同步重绘。

```sql
SELECT s.score_id, s.student_account, c.course_id, c.course_name,
       o.semester, c.credit, s.score, s.status
FROM scores s
JOIN course_offerings o ON o.offering_id = s.offering_id
JOIN courses c ON c.course_id = o.course_id
WHERE s.score_id = '<保存响应中的 scoreId>';
```

[六项实测与证据](../docs/绩枢开发交接与实施流程.md#r3-最终验收记录) · [多端汇总](./evidence/r3-final-acceptance/01-viewports.png) · [十个接口实调](./evidence/r3-final-acceptance/16-interface-audit.png) · [同一编号查库](./evidence/r3-final-acceptance/05-mysql-readback.png)

## 学习休息路径

- `/student/rest` 选择页
- `/student/rest/breakout` 打砖块
- `/student/rest/bubbles` 贪吃泡泡龙

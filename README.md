# 绩枢

绩枢是一个移动端成绩管理项目。学生可以查询成绩、查看 GPA 趋势和学业预警，教师可以录入并发布成绩。项目使用 Spring Boot、MySQL、Bootstrap、ECharts 和 Canvas，演示库使用虚构数据。

## 本地启动

1. 准备 JDK 17、Maven 和 MySQL 8。
2. 在 MySQL 初始化 `jishu` 演示库，按顺序执行 `app_skeleton/db` 下的 01 至 06 脚本，并配置 `JISHU_DB_URL`、`JISHU_DB_USER`、`JISHU_DB_PASSWORD`。[Windows 启动说明](./docs/项目启动说明.md)
3. 在仓库根目录运行 `mvn -f app_skeleton/pom.xml spring-boot:run`，启动后打开 [本地登录页](http://127.0.0.1:8080/login)。

学生演示账号为 `stu001`，教师演示账号为 `tea001`，浏览器演示登录密码均为 `123456`。[演示账号表](./docs/项目登录账号.md)

## 目录

```text
app_skeleton/
  pom.xml          Maven 构建配置
  src/             后端源码、页面和静态资源
  db/              MySQL 表结构和虚构演示数据
  evidence/        使用虚构数据的验收截图
docs/
  prototype/       页面原型、画板截图和导出脚本
  *.md             启动说明、接口契约和开发记录
  *.docx           项目需求规格说明书
```

- 数据库初始化、成绩发布复现和游戏路径见 [应用 README](./app_skeleton/README.md)。
- 请求、响应和权限约定见 [接口契约](./docs/接口契约.md#已实现接口清单)。
- 页面设计见 [原型目录](./docs/prototype/) 和 [需求规格说明书](./docs/软件需求规格说明书-绩枢.docx)。
- 验收记录见 [开发交接](./docs/绩枢开发交接与实施流程.md)、[外框第 1 轮截图](./app_skeleton/evidence/page-frame-r1/) 和 [外框第 2 轮截图](./app_skeleton/evidence/page-frame-r2/)。

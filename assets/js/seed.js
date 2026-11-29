/* 种子数据：八股题库、示例需求、示例流水、常用命令片段、默认设置 */
window.LSD = window.LSD || {};
(function (LSD) {
  'use strict';
  const U = LSD.util;

  /* 需求状态流转 */
  const STATUS = [
    { key: 'todo', name: '待评估', color: '#6b7793' },
    { key: 'dev', name: '开发中', color: '#4c8dff' },
    { key: 'test', name: '待联调', color: '#e3a008' },
    { key: 'done', name: '已上线', color: '#3fb950' },
    { key: 'hold', name: '挂起', color: '#f778ba' }
  ];

  /* 面试题库：a 为参考答案要点，follow 为追问方向 */
  const QUESTIONS = [
    { role: '后端', level: '进阶', q: 'JVM 的 GC 算法有哪些?CMS 到 G1 到 ZGC 的演进解决了什么问题?',
      a: '基础算法:标记清除、标记整理、复制、分代收集。CMS 是低停顿的并发收集器,问题是碎片与并发模式失败;G1 把堆拆成 Region 做可预测停顿,靠 SATB 写屏障与 Remembered Set 处理跨代引用;ZGC 用着色指针与读屏障实现并发转移,停顿接近恒定。',
      follow: 'CMS 的浮动垃圾是什么?G1 的 SATB 屏障代价在哪?ZGC 为什么不能压缩指针?' },
    { role: '后端', level: '中级', q: 'HashMap 的底层结构、扩容过程,为什么容量总是 2 的幂?',
      a: '数组加链表(Java8 后链表长度超过 8 转红黑树)。put 时用 (n-1) & hash 定位,容量为 2 的幂才能用位运算替代取模。扩容为 2 倍,旧容量为 16 则拆成 8+8,保证同一条链的元素分别落在低位和高位。',
      follow: '为什么用 2 的幂而不是 2 的幂减 1 的质数?红黑树何时退化回链表?并发下会出什么问题?' },
    { role: '后端', level: '中级', q: 'synchronized 与 ReentrantLock 有什么区别?AQS 是怎么实现的?',
      a: 'synchronized 是关键字,不可超时、可中断、只能一条路径等待,自动释放;ReentrantLock 支持 tryLock、超时、可中断、公平锁和多条件队列。AQS 用一个 volatile int state 表示同步状态,CAS 修改,加锁时先尝试 CAS 抢占,失败则入 CLH 变体队列挂起,释放时唤醒后继。',
      follow: 'AQS 的独占与共享模式差别?CLH 队列在取消节点时的细节?公平锁与非公平锁在哪一步有差异?' },
    { role: '后端', level: '中级', q: 'Spring 事务在哪些情况下会失效?',
      a: '1 方法非 public;2 异常类型不匹配(默认只回滚 RuntimeException 与 Error);3 抛了检查异常没配 rollbackFor;4 同类内部方法自调用不经过代理;5 数据库引擎是 MyISAM;6 被代理对象不是 Spring 管理的 Bean;7 多线程中事务不传递。',
      follow: '同类内部调用怎么解决?事务传播行为有哪些?分布式场景下本地事务够用吗?' },
    { role: '后端', level: '中级', q: 'MySQL 索引最左前缀原则,哪些写法会让索引失效?',
      a: '最左前缀:联合索引 (a,b,c) 只有从 a 开始连续匹配才走索引。失效场景:对索引列做函数或运算;隐式类型转换(字符串列传数字);LIKE 以 % 开头;OR 连接非索引列;优化器判断全表扫描更快;ORDER BY 顺序与索引不一致且需要排序。',
      follow: '范围查询之后的列还能用吗?覆盖索引是什么?索引下推优化你了解吗?' },
    { role: '后端', level: '进阶', q: 'MySQL 的四种隔离级别和 MVCC 原理?幻读是怎么处理的?',
      a: '读未提交、读已提交、可重复读、串行化。MVCC 用 undo log 版本链 + read view 实现快照读:事务读到的行版本由可见性规则决定。RR 级别通过间隙锁与临键锁在很大程度上阻止幻读;RC 级别无间隙锁,会出现幻读。',
      follow: 'read view 的可见性判断规则?当前读和快照读的区别?长事务为什么危险?' },
    { role: '后端', level: '中级', q: '深分页(offset 很大)怎么优化?',
      a: 'offset 过大时数据库要先扫描并丢弃前 N 行,成本线性增长。三种方案:1 覆盖索引 + 延迟关联,先在覆盖索引上拿 id 再回表;2 游标分页(where id > last_id order by id limit n),性能稳定但不支持跳页;3 业务侧限制最大页数或改用搜索式查询。',
      follow: '游标分页怎么做二级排序?Redis 能不能帮忙?分页数据频繁变动怎么处理?' },
    { role: '后端', level: '中级', q: 'Redis 的 RDB 与 AOF 有什么区别?主从、哨兵、Cluster 分别解决什么?',
      a: 'RDB 是全量快照,恢复快但可能丢最后一次写入;AOF 记录写命令,数据更全可 everysec 折中,恢复慢。主从解决读扩展与数据备份;哨兵在主节点故障时自动选主并通知客户端;Cluster 通过 16384 个槽分片实现水平扩展与去中心化路由。',
      follow: 'AOF 重写是什么?主从切换时数据丢了怎么办?槽迁移怎么做?' },
    { role: '后端', level: '中级', q: '缓存穿透、击穿、雪崩分别是什么?怎么解决?',
      a: '穿透:查询不存在的 key,每次都打到数据库。解:缓存空值、布隆过滤器、参数校验。击穿:某个热点 key 过期瞬间大量请求涌入。解:互斥锁重建、逻辑过期、永不过期加后台刷新。雪崩:大量 key 同时过期或 Redis 宕机。解:过期时间加随机扰动、多级缓存、集群与熔断降级。',
      follow: '布隆过滤器误判率怎么算?热点 key 怎么预热?怎么监控缓存命中率?' },
    { role: '后端', level: '进阶', q: 'Redisson 的分布式锁是怎么实现的?它有哪些坑?',
      a: '基于 Redis SET key value NX PX 加看门狗续期;释放时用 Lua 脚本比对 value 再删除,防止误删别人的锁。坑:看门狗续期依赖客户端存活,客户端崩溃会残留锁;主从切换可能丢锁;业务执行超过锁过期时间仍会并发。',
      follow: '为什么要用 Lua?RLock 和 RMultiLock 区别?分布式锁能不能保证绝对安全?' },
    { role: '后端', level: '进阶', q: '分布式事务有哪些方案?你项目里为什么选那个?',
      a: '2PC 强一致但阻塞;TCC 需要每个服务实现 try/confirm/cancel 三段接口,可控但侵入;Seata AT 模式靠 undo_log 自动补偿,对业务侵入小;本地消息表 + 定时补偿是最终一致性的常用低成本方案; saga 适合长流程。',
      follow: 'TCC 的空回滚和幂等怎么处理?Seata AT 脏写怎么防?什么场景其实用不上一致性方案?' },
    { role: '后端', level: '进阶', q: '怎么保证消息队列的消息不丢、不重复、不乱序?',
      a: '不丢:生产端 confirm 回调 + 重试,Broker 落盘用同步刷盘与主从,消费端手动 ACK 成功后确认。重复:消费端做幂等(唯一键、去重表、状态机)。乱序:同一业务键路由到同一分区,或业务侧按版本号/时间戳做顺序校验。',
      follow: '消费端 ACK 失败怎么办?幂等表的清理策略?分区数怎么定?' },
    { role: '后端', level: '进阶', q: '线上 CPU 飙高或内存持续增长,你怎么排查?',
      a: 'CPU 高:top -Hp 找到线程,再 jstack 看线程栈,区分死循环、GC 线程、锁竞争。用 arthas 的 thread/top/profiler 采样。内存高:jmap -histo 看对象分布,jmap -dump 导 heap dump 用 MAT 找 GC Root 引用链,重点查无界缓存、静态集合与监听器未注销。',
      follow: 'Arthas 有哪些常用命令?火焰图怎么读?容器里没有 jstack 怎么办?' },
    { role: '后端', level: '中级', q: '限流有哪些算法?分别适合什么场景?',
      a: '固定窗口计数器实现简单但有临界突刺;滑动窗口按时间片统计,平滑但内存随窗口增大;漏桶以恒定速率出水,输出均匀但不允许突发;令牌桶按速率生成令牌,桶容量允许一定突发,是主流选择。',
      follow: '分布式限流怎么实现?限流维度按 IP 还是按用户?被限流后返回什么?' },
    { role: '后端', level: '中级', q: '接口幂等一般怎么设计?',
      a: '前端防重:按钮置灰 + token。服务端:1 请求携带唯一业务 id,服务端用唯一索引或 Redis SETNX 占位;2 数据库唯一键 + 捕获唯一键冲突;3 状态机,只允许合法状态跃迁;4 乐观锁版本号。',
      follow: '唯一业务 id 从哪来?Redis 挂了怎么兜底?幂等记录保留多久?' },
    { role: '后端', level: '中级', q: '微服务架构包含哪些组件?服务治理要解决什么问题?',
      a: '组件:注册中心、配置中心、网关、RPC 框架、熔断限流、链路追踪、消息队列、分布式事务。治理解决:服务发现与健康检查、流量入口统一鉴权限流、故障隔离与熔断、灰度发布与可观测性。',
      follow: '注册中心选型对比?网关和高可用怎么设计?灰度怎么按用户分流?' },
    { role: '前端', level: '中级', q: 'JS 事件循环的执行顺序?宏任务与微任务有哪些?',
      a: '一次循环:执行同步代码,清空微任务队列(全部执行完),再取一个宏任务执行,再清空微任务。宏任务:script、setTimeout、setInterval、I/O、UI 渲染;微任务:Promise.then、MutationObserver、queueMicrotask。',
      follow: 'requestAnimationFrame 属于哪一类?Node 里的事件循环有哪几个阶段?nextTick 和 Promise.then 谁先?' },
    { role: '前端', level: '中级', q: '闭包会造成内存泄漏吗?常见的前端内存泄漏有哪些?',
      a: '闭包本身不泄漏,但闭包持有大对象且长期不释放会泄漏。常见:未移除的事件监听、定时器未清除、游离的 DOM 引用(缓存了未从文档移除的节点)、全局变量持有对象、闭包持有 React/Vue 实例、无限增长的数组或 Map。',
      follow: '怎么用 DevTools 定位泄漏?WeakMap 什么时候用?为什么闭包不能自动回收?' },
    { role: '前端', level: '初级', q: '原型链和继承怎么理解?',
      a: '每个对象有内部 [[Prototype]] 指针指向原型对象,属性查找沿原型链向上,直到 null。继承通过 Object.create(proto) 建立。ES6 class 是语法糖,底层仍是原型机制,extends 会把父类的原型作为子类的 [[Prototype]]。',
      follow: '构造函数里 prototype 有什么坑?instanceof 是怎么实现的?箭头函数有 prototype 吗?' },
    { role: '前端', level: '中级', q: 'HTTP 缓存策略有哪些?强缓存和协商缓存怎么用?',
      a: '强缓存:Cache-Control(max-age/no-cache/no-store/private)与 Expires,命中时不发请求。协商缓存:If-None-Match/ETag 与 If-Modified-Since/Last-Modified,304 表示资源未修改。实际项目用强缓存 + 内容哈希文件名,HTML 用协商缓存。',
      follow: 'no-cache 和 no-store 区别?打包后为什么 hash 变了要清缓存?CDN 回源怎么配?' },
    { role: '前端', level: '中级', q: '跨域有哪些解决方案?预检请求是什么?',
      a: 'CORS 是标准方案:服务端设置 Access-Control-Allow-Origin/Methods/Headers,带凭证时不能为 *,需配合 Allow-Credentials。预检:非简单请求(自定义头、PUT/DELETE、Content-Type 非简单值)浏览器先发 OPTIONS 询问,服务端要正确响应且缓存预检结果。',
      follow: '哪些是简单请求?预检结果怎么缓存?为什么 post 简单请求也会被拦?' },
    { role: '前端', level: '中级', q: 'React Hooks 里常见的闭包陷阱是什么?怎么解决?',
      a: 'useEffect/useCallback 捕获的是渲染那一刻的 state 快照,异步回调里读到的还是旧值。解:1 用函数式更新 setState(prev => ...);2 把依赖加入数组;3 用 useRef 保存最新值;4 提升状态位置或改用 reducer。',
      follow: '为什么不能手动改依赖数组?useEffect 里频繁触发怎么排查?' },
    { role: '前端', level: '中级', q: '前端性能优化你会从哪些方向入手?',
      a: '加载:代码分割、路由懒加载、Tree Shaking、图片 WebP/AVIF、CDN、预加载关键资源。渲染:减少重渲染(React.memo、useMemo、useCallback、状态就近提升)、虚拟列表。体验:骨架屏、避免布局抖动(CLS)、长任务拆分。度量:用 LCP、INP、CLS 三个核心指标驱动。',
      follow: 'INP 怎么优化?虚拟列表的实现难点?怎么衡量优化效果?' },
    { role: '测试', level: '中级', q: '自动化测试应该怎么分层?落地的关键是什么?',
      a: '分层:单元测试(函数/类,快而稳)> 集成测试(模块间与中间件交互)> 接口测试(契约验证)> E2E(关键链路,少而精)。关键:测试要跟着需求走而不是事后补;核心链路覆盖 + 变更相关用例;用例可读、独立、可重复;纳入 CI 卡住回归。',
      follow: '怎么给项目定覆盖率目标?接口测试依赖环境怎么解决?E2E 怎么控制不稳定?' },
    { role: '测试', level: '中级', q: '性能压测关注哪些指标?怎么设计压测场景?',
      a: '指标:吞吐量 TPS/QPS、平均响应与 P99 分位、错误率、并发连接数、资源利用率(CPU/内存/GC/连接池)。场景:单接口逐级加压找拐点、混合场景按真实流量比例、稳定性测试长时间压测查内存泄漏与性能衰减、峰值场景验证弹性。',
      follow: 'P99 比平均值好在哪?压测机和被压机同网段有什么问题?怎么分析压测报告?' },
    { role: '运维', level: '初级', q: 'Docker 镜像与容器的区别?写 Dockerfile 有什么要注意的?',
      a: '镜像是只读分层模板,容器是镜像的运行实例,叠加可写层。注意点:多阶段构建减小体积、优先用小基础镜像、按需拷贝依赖、利用层缓存、.dockerignore 排除无关文件、以非 root 用户运行、ENTRYPOINT 用 exec 形式保证信号能传到进程。',
      follow: '分层缓存什么时候失效?容器里进程不响应 SIGTERM 怎么排查?' },
    { role: '运维', level: '中级', q: 'Kubernetes 里 Pod 和 Deployment 什么关系?常见排障思路?',
      a: 'Pod 是最小调度单元,Deployment 管理一组相同 Pod 的副本与滚动更新。排障:先看状态与事件(Describe),再看容器日志(kubectl logs),再看 Pod 内环境与配置、资源限制;Pending 看调度与资源,CrashLoopBackOff 看容器退出日志与探针配置。',
      follow: 'liveness 与 readiness 探针区别?滚动更新怎么保证不中断?Pod 被驱逐怎么排查?' },
    { role: '运维', level: '初级', q: '排查线上问题时,常用哪些 Linux 命令?',
      a: 'top/H 找高 CPU 进程,free -h 看内存,df -h / du -sh 看磁盘,iostat 看 IO,ss/netstat 看连接,ps aux 找进程,dmesg 看内核日志,cat /proc/<pid>/ 下的 status、fd、stack。Java 场景:jstack、jstat、jmap、jcmd。',
      follow: '进程占用文件句柄怎么查?文件句柄耗尽是什么现象?容器里怎么看宿主机进程?' },
    { role: '通用', level: '进阶', q: '设计一个秒杀系统,你会怎么做?',
      a: '1 前端按钮防刷 + 答题/验证码延迟;2 网关层限流按用户与 IP;3 库存 Redis 预扣减 + Lua 保证原子性;4 请求异步化入 MQ 削峰,按资格校验后扣库存;5 DB 层用唯一索引防超卖,最终对账补偿;6 结果查询走 Redis 或轮询,前端展示结果页;7 全链路降级预案,数据库不可用时直接返回售罄。',
      follow: 'Redis 挂了怎么办?预热怎么做?如何做库存一致性对账?' },
    { role: '通用', level: '中级', q: '设计一个短链服务,关键点有哪些?',
      a: '1 发号策略:自增 ID(Base62 编码)、哈希取模、或预生成号段池;2 存储:MySQL 持久化 + Redis 缓存热点;3 跳转:302 而非 301(301 会被浏览器永久缓存)、加过期时间;4 统计:异步上报 + 消息队列批量落库;5 防刷:限流与黑名单;6 自定义短码要唯一且可预测,需加校验。',
      follow: '301 和 302 的区别与影响?号段池怎么设计?怎么统计 PV 又不影响主链路?' },
    { role: '通用', level: '进阶', q: '对账系统怎么设计才能可靠?',
      a: '1 明确对账口径:金额、笔数、时间窗、状态;2 数据源:业务库与第三方流水双向拉取;3 差异分类:漏单、金额不符、状态不符、重复;4 处理:差异落差异表 + 告警 + 自动补偿任务;5 幂等与可重跑;6 对账结果可追溯,留原始快照。',
      follow: '长事务跨天怎么处理?自动补偿会不会二次出错?差异表怎么设计?' },
    { role: '通用', level: '中级', q: 'HTTP 与 HTTPS 的握手过程?HTTPS 为什么不会被中间人攻击?',
      a: 'TCP 三次握手后,客户端发 ClientHello(含支持的密码套件与随机数),服务端回 ServerHello + 证书 + 随机数,双方协商出对称密钥,之后用对称加密传输。安全性来自:证书链验证 + 域名校验防伪造,以及握手过程中的随机数协商密钥防窃听重放。',
      follow: '对称与非对称加密各自负责什么?会话复用与 TLS 握手优化?中间人拿到了证书会怎样?' },
    { role: '通用', level: '初级', q: '常见的数据结构与时间复杂度?怎么选型?',
      a: '数组/链表 O(1)/O(n) 随机访问;哈希表平均 O(1) 但最坏 O(n) 且无序;平衡树 O(log n) 保序;堆 O(log n) 维护极值;跳表 O(log n) 实现简单适合范围查询。选型看:是否需要有序、是否频繁按范围查、内存是否敏感、是否要求最坏复杂度。',
      follow: '为什么 Redis 用跳表而不是红黑树?哈希冲突怎么解决?链表插入 O(1) 为什么还要树?' }
  ];

  /* 示例需求（首屏演示用） */
  const DEMO_TASKS = [
    { title: '订单查询接口 P0 治理,消除慢查询', status: 'dev', priority: 'P0', risk: 'high', due: U.addDays(U.todayKey(), 1), desc: '订单列表页超过 3 秒,需要补联合索引并做分页改造' },
    { title: '支付回调幂等改造,防止重复入账', status: 'dev', priority: 'P0', risk: 'high', due: U.addDays(U.todayKey(), 3), desc: '第三方支付回调存在重试,需引入业务流水号做幂等校验' },
    { title: '对账报表导出功能', status: 'todo', priority: 'P1', risk: 'mid', due: U.addDays(U.todayKey(), 5), desc: '运营侧需要按日导出对账差异明细' },
    { title: '优惠券规则下线与存量订单兼容', status: 'hold', priority: 'P1', risk: 'mid', due: U.addDays(U.todayKey(), 8), desc: '产品侧规则未定,等业务确认后启动', blocked: '等业务方确认规则口径' },
    { title: '用户中心响应耗时优化', status: 'test', priority: 'P2', risk: 'low', due: U.addDays(U.todayKey(), 2), desc: '聚合接口耗时 800ms,拆分后已提测' },
    { title: '埋点 SDK 升级,兼容新版采集协议', status: 'done', priority: 'P2', risk: 'low', due: U.addDays(U.todayKey(), -1), desc: '已灰度发布,核心指标无异常' }
  ];

  /* 示例流水：让周报页一进去就有原料 */
  const DEMO_LOGS = [
    { d: 0, text: '修复了订单重复提交导致库存超卖的问题' },
    { d: 0, text: '排查了一个缓存击穿引发的线上告警,加了互斥锁' },
    { d: 1, text: '优化了下单接口慢查询,补了联合索引' },
    { d: 1, text: '和测试联调了对账接口,打通了上下游数据' },
    { d: 2, text: '完成了支付回调幂等改造的开发' },
    { d: 2, text: '参加需求评审会,明确了下周排期' },
    { d: 3, text: '上线了用户中心改版,包含头像上传功能' },
    { d: 3, text: '学习了 Kafka 的分区消费机制' },
    { d: 4, text: '优惠券规则还在等业务确认,暂时卡住' }
  ];

  /* 常用命令片段（剪贴板收纳的初始内容） */
  const DEMO_SNIPPETS = [
    { title: 'Java 线上排查三板斧', lang: 'shell', tags: ['java', '排障'],
      code: '# 找高 CPU 线程\ntop -Hp <pid>\nprintf \"%x\\n\" <tid>\n# 打印线程栈\njstack <pid> | grep -A 20 <tid-hex>\n# 导出堆快照\njmap -dump:live,format=b,file=/tmp/heap.hprof <pid>' },
    { title: 'Kubernetes 常用排查命令', lang: 'shell', tags: ['k8s', '排障'],
      code: 'kubectl get pods -o wide\nkubectl describe pod <pod> | tail -30\nkubectl logs <pod> --tail=200 -f\nkubectl logs <pod> --previous\nkubectl exec -it <pod> -- sh\nkubectl top pod --sort-by=cpu' },
    { title: 'MySQL 慢查询排查', lang: 'sql', tags: ['mysql', '性能'],
      code: '-- 打开慢查询\nSET GLOBAL slow_query_log = ON;\nSET GLOBAL long_query_time = 1;\n\n-- 查看执行计划\nEXPLAIN SELECT * FROM orders WHERE user_id = 1 ORDER BY created_at DESC LIMIT 20;\n\n-- 锁等待\nSHOW ENGINE INNODB STATUS\\G\nSHOW PROCESSLIST;' },
    { title: 'Git 撤销三连', lang: 'shell', tags: ['git'],
      code: '# 撤销已暂存的改动（保留工作区）\ngit restore --staged <file>\n# 撤销工作区改动\ngit restore <file>\n# 撤销最近一次提交但保留改动\ngit reset --soft HEAD~1\n# 已经 push 的,用 revert 生成反向提交\ngit revert <commit>' },
    { title: 'Docker 清理', lang: 'shell', tags: ['docker', '运维'],
      code: '# 清理悬挂镜像\ndocker image prune -f\n# 清理所有未使用镜像\ndocker system prune -a\n# 查看容器内存\ndocker stats --no-stream\n# 进入容器看磁盘\ndocker exec -it <container> df -h' }
  ];

  /* 述职素材示例 */
  const DEMO_PROMOTION = [
    { period: '本季度', title: '订单核心链路稳定性治理', content: '主导订单查询与库存扣减链路治理,慢查询与超卖问题清零,支撑大促零资损', impact: '核心接口 P99 由 1.8s 降至 300ms 内' },
    { period: '本季度', title: '支付链路幂等改造', content: '设计并落地业务流水号幂等方案,覆盖支付、退款、对账三条链路', impact: '重复入账工单归零' },
    { period: '本季度', title: '团队技术规范建设', content: '牵头制定代码评审与上线检查清单,推动研发流程标准化', impact: '线上事故数环比下降 50%' }
  ];

  LSD.seed = {
    STATUS: STATUS,
    QUESTIONS: QUESTIONS,
    DEMO_TASKS: DEMO_TASKS,
    DEMO_LOGS: DEMO_LOGS,
    DEMO_SNIPPETS: DEMO_SNIPPETS,
    DEMO_PROMOTION: DEMO_PROMOTION,
    AI_QUICK_ASKS: [
      '帮我写这周的周报',
      '把这段话改得体面一点',
      '生成事故对外话术',
      'MySQL 和 PG 怎么选',
      '出一道八股题',
      '贴报错帮我看',
      '我好累'
    ]
  };
})(window.LSD);

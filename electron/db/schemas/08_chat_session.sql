-- 聊天会话表：支持一对一私聊与多人群聊
-- 私聊：任意两个启用用户之间唯一一个会话（A 找 B 与 B 找 A 为同一条）；
-- 群聊：user_low / user_high 为 NULL，标题 / 群主 / 全员禁言状态记录在本表。
-- 幂等：重复执行无副作用。
-- 说明：会话永久保留，不主动删除；所有成员都被删除时由应用层在同一事务内硬删本表与成员、消息。
-- user_low / user_high 存小/大用户 ID，配合复合唯一索引避免字符串拼接歧义（如 12+34 与 1+234）；
-- 群聊两列为 NULL，MySQL 唯一索引允许多行 NULL，因此不冲突。
CREATE TABLE IF NOT EXISTS `chat_session` (
  `id`                BIGINT   NOT NULL AUTO_INCREMENT COMMENT '会话ID',
  `session_type`      TINYINT  NOT NULL DEFAULT 1 COMMENT '会话类型：1私聊，2群聊',
  `title`             VARCHAR(60) NOT NULL DEFAULT '' COMMENT '群聊名称（私聊为空）',
  `owner_id`          BIGINT   DEFAULT NULL COMMENT '群主用户ID（仅群聊）',
  `muted_all`         TINYINT  NOT NULL DEFAULT 0 COMMENT '全员禁言：0关闭，1开启（群主不受限）',
  `user_low`          BIGINT   DEFAULT NULL COMMENT '私聊中小用户ID（群聊为NULL）',
  `user_high`         BIGINT   DEFAULT NULL COMMENT '私聊中大用户ID（群聊为NULL）',
  `last_message_id`   BIGINT   DEFAULT NULL COMMENT '最后一条消息ID',
  `last_message_time` DATETIME DEFAULT NULL COMMENT '最后一条消息时间（会话列表排序）',
  `created_at`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `change_ts`         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '行变更时间戳（全局刷新指纹检测用）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_pair` (`user_low`, `user_high`),
  KEY `idx_owner` (`owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='聊天会话表';

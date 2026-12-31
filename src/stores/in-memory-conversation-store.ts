import { Conversation, ConversationStore } from '../types/sdk-types';

/**
 * 默认的内存会话存储实现，按 `messageId` 保存消息浅拷贝，适用于单进程多轮对话。
 */
export class InMemoryConversationStore implements ConversationStore {
  private readonly messageStore = new Map<string, Conversation>();

  /**
   * 根据消息 ID 读取已保存的会话消息。
   *
   * @param messageId 目标消息 ID
   * @returns 命中的消息对象，不存在时返回 `undefined`
   */
  public async get(messageId: string): Promise<Conversation | undefined> {
    return this.messageStore.get(messageId);
  }

  /**
   * 写入或覆盖一条会话消息（保存浅拷贝以隔离外部对象修改）。
   *
   * @param message 待保存的会话消息
   */
  public async set(message: Conversation): Promise<void> {
    this.messageStore.set(message.messageId, { ...message });
  }

  /**
   * 清空当前内存中的所有会话消息。
   */
  public async clear(): Promise<void> {
    this.messageStore.clear();
  }
}

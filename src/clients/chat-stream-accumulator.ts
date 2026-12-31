import {
  AssistantConversation,
  ChatResponse,
  FunctionCall,
  FunctionCallDelta,
  Role,
  ToolCall,
  ToolCallDelta,
} from '../types/sdk-types';

/**
 * 流式或非流式响应完成后交付给 `ChatClient` 的聚合结果。
 */
export interface ChatStreamResult {
  /** 面向调用方返回的助手消息（`content` 已按配置执行转换）。 */
  assistantMessage: AssistantConversation;
  /** 写入会话存储的原始文本；纯工具/函数调用轮次为 `null`，与非流式语义一致。 */
  historyContent: string | null;
}

/**
 * 将 Chat Completions SSE 增量分片聚合为无稀疏空洞、快照不可变的助手消息。
 */
export class ChatStreamAccumulator {
  private messageId = '';
  private role: Role = 'assistant';
  private rawContent = '';
  private hasTextContent = false;
  private detail: ChatResponse | null = null;
  private readonly toolCalls = new Map<number, ToolCall>();
  private lastUnindexedKey?: number;
  private functionCall?: FunctionCall;

  /**
   * @param parentMessageId 本次助手回复关联的上游用户/工具消息 ID
   * @param transformContent 对累积文本执行展示层转换的函数（如 Markdown 转 HTML）
   */
  constructor(
    private readonly parentMessageId: string | undefined,
    private readonly transformContent: (text: string) => string,
  ) {}

  /**
   * 合入单个 SSE 分片响应。
   * - 仅在分片携带有效 `id` 时更新 `messageId`，避免尾帧无 `id` 覆盖已有值
   * - `choices` 为空但含 `usage` 的尾帧仍返回 `true`，以便通知 `onProgress`
   *
   * @param chunk 单个解析后的 Chat Completions SSE 分片
   * @returns 本分片是否包含需要通知 `onProgress` 的有效更新
   */
  public push(chunk: ChatResponse): boolean {
    if (chunk.id) {
      this.messageId = chunk.id;
    }

    this.detail = chunk;

    const delta = chunk.choices?.[0]?.delta;
    if (!delta) {
      return Boolean(chunk.usage);
    }

    if (delta.role) {
      this.role = delta.role;
    }

    if (typeof delta.content === 'string' && delta.content.length > 0) {
      this.rawContent += delta.content;
      this.hasTextContent = true;
    }

    if (delta.tool_calls?.length) {
      this.mergeToolCalls(delta.tool_calls);
    }

    if (delta.function_call) {
      this.mergeFunctionCall(delta.function_call);
    }

    return true;
  }

  /**
   * 生成当前聚合状态的独立快照，确保后续分片不会原地篡改调用方已持有的引用。
   *
   * @returns 当前助手消息快照
   */
  public getSnapshot(): AssistantConversation {
    const snapshot: AssistantConversation = {
      role: this.role,
      messageId: this.messageId,
      parentMessageId: this.parentMessageId,
      content: this.hasTextContent ? this.transformContent(this.rawContent) : '',
      detail: this.detail,
    };

    if (this.toolCalls.size > 0) {
      snapshot.tool_calls = this.materializeToolCalls();
    }

    if (this.functionCall) {
      snapshot.function_call = { ...this.functionCall };
    }

    return snapshot;
  }

  /**
   * 结束流式聚合，生成最终返回结果与待持久化的历史内容。
   * - 网关全程未返回 `id` 时，使用兜底回调生成唯一 `messageId`
   * - 若未收到任何文本增量但存在工具/函数调用，则 `historyContent` 置为 `null`
   *
   * @param createFallbackMessageId 缺失 `messageId` 时的兜底 ID 生成函数
   * @returns 最终助手消息及历史记录原始文本
   */
  public finalize(createFallbackMessageId: () => string): ChatStreamResult {
    const assistantMessage = this.getSnapshot();
    assistantMessage.messageId = this.messageId || createFallbackMessageId();
    assistantMessage.content = (assistantMessage.content ?? '').trim();

    const historyContent =
      this.hasTextContent || (this.toolCalls.size === 0 && !this.functionCall)
        ? this.rawContent
        : null;

    return {
      assistantMessage,
      historyContent,
    };
  }

  /**
   * 按槽位合并当前分片中的 `tool_calls` 增量，并保持输出结构不含协议级 `index` 字段。
   *
   * @param deltaToolCalls 当前 SSE 分片携带的工具调用增量列表
   */
  private mergeToolCalls(deltaToolCalls: ReadonlyArray<ToolCallDelta>): void {
    const batchSize = deltaToolCalls.length;

    deltaToolCalls.forEach((toolCall, position) => {
      const key = this.resolveToolCallKey(toolCall, position, batchSize);
      const existing = this.toolCalls.get(key);

      if (!existing) {
        this.toolCalls.set(key, {
          id: toolCall.id || '',
          type: toolCall.type || 'function',
          function: {
            name: toolCall.function?.name || '',
            arguments: toolCall.function?.arguments || '',
          },
        });
        return;
      }

      if (toolCall.id) {
        existing.id = toolCall.id;
      }

      if (toolCall.type) {
        existing.type = toolCall.type;
      }

      if (toolCall.function?.name) {
        existing.function.name += toolCall.function.name;
      }

      if (toolCall.function?.arguments) {
        existing.function.arguments += toolCall.function.arguments;
      }
    });
  }

  /**
   * 解析工具调用增量对应的稳定槽位键：
   * 1. 优先使用合法的非负整数 `index`
   * 2. 无 `index` 但携带 `id` 时，复用已有同 `id` 槽位，否则使用空余位置或追加新键
   * 3. 无 `index` 且无 `id` 时，单条增量续接最近一次无索引键，多条增量按数组下标匹配
   *
   * @param toolCall 单条工具调用增量
   * @param position 当前增量在分片数组中的下标
   * @param batchSize 当前分片内工具调用增量总数
   * @returns 对应的 `toolCalls` Map 键
   */
  private resolveToolCallKey(toolCall: ToolCallDelta, position: number, batchSize: number): number {
    if (
      typeof toolCall.index === 'number' &&
      Number.isInteger(toolCall.index) &&
      toolCall.index >= 0
    ) {
      return toolCall.index;
    }

    if (toolCall.id) {
      for (const [key, existing] of this.toolCalls.entries()) {
        if (existing.id === toolCall.id) {
          if (batchSize === 1) {
            this.lastUnindexedKey = key;
          }
          return key;
        }
      }

      const occupied = this.toolCalls.get(position);
      const resolvedKey =
        !occupied || !occupied.id
          ? position
          : this.toolCalls.size > 0
            ? Math.max(...this.toolCalls.keys()) + 1
            : 0;

      if (batchSize === 1) {
        this.lastUnindexedKey = resolvedKey;
      }

      return resolvedKey;
    }

    if (batchSize === 1 && this.lastUnindexedKey !== undefined) {
      return this.lastUnindexedKey;
    }

    return position;
  }

  /**
   * 合并旧版 `function_call` 增量字段（函数名与参数字符串）。
   *
   * @param deltaFunctionCall 当前分片携带的函数调用增量
   */
  private mergeFunctionCall(deltaFunctionCall: FunctionCallDelta): void {
    if (!this.functionCall) {
      this.functionCall = {
        name: deltaFunctionCall.name || '',
        arguments: deltaFunctionCall.arguments || '',
      };
      return;
    }

    if (deltaFunctionCall.name) {
      this.functionCall.name += deltaFunctionCall.name;
    }

    if (deltaFunctionCall.arguments) {
      this.functionCall.arguments += deltaFunctionCall.arguments;
    }
  }

  /**
   * 按槽位键升序物化为新的密集深拷贝数组，防止稀疏空洞和快照引用共享。
   *
   * @returns 新的工具调用列表
   */
  private materializeToolCalls(): Array<ToolCall> {
    return Array.from(this.toolCalls.entries())
      .sort(([left], [right]) => left - right)
      .map(([, toolCall]) => ({
        id: toolCall.id,
        type: toolCall.type,
        function: {
          name: toolCall.function.name,
          arguments: toolCall.function.arguments,
        },
      }));
  }
}

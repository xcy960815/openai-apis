import {
  ChatClientOptions,
  ChatRequestParams,
  ChatResponse,
  ChatSendMessageOptions,
  AssistantConversation,
  FetchRequestInit,
  ChatRequestMessage,
  Conversation,
} from '../types/sdk-types';
import { ClientCore } from '../core/client-core';
import { ChatStreamAccumulator, ChatStreamResult } from './chat-stream-accumulator';

type ChatClientAssistantConversationAlias = import('../types/sdk-types').AssistantConversation;
type ChatClientOptionsAlias = import('../types/sdk-types').ChatClientOptions;

const MODEL = 'gpt-5-mini';

/**
 * 面向 OpenAI-compatible Chat Completions 接口的对话客户端，支持普通响应、SSE 流式响应、
 * Tool Calling 与可插拔会话存储。
 */
export class ChatClient extends ClientCore {
  /** 默认请求参数（不包含每轮动态生成的 `messages`、`n`、`stream`） */
  private requestParams: Partial<Omit<ChatRequestParams, 'messages' | 'n' | 'stream'>>;

  /**
   * 创建 `ChatClient` 实例。
   *
   * @param options 客户端配置与默认请求参数
   */
  constructor(options: ChatClientOptions) {
    const { requestParams, ...coreOptions } = options;
    super(coreOptions);
    this.requestParams = {
      model: MODEL,
      ...requestParams,
    };
  }

  /**
   * Chat Completions 接口相对路径。
   */
  protected get completionsPath(): string {
    return '/chat/completions';
  }

  /**
   * 组装单次请求所需的 `fetch` 初始化参数，并按 Token 预算裁剪历史消息。
   *
   * @param currentMessage 本轮要发送的消息实体
   * @param options 单次调用选项
   * @returns 包含序列化请求体的 `FetchRequestInit`
   */
  private async getFetchRequestInit(
    currentMessage: Conversation,
    options: ChatSendMessageOptions = {},
  ): Promise<FetchRequestInit> {
    const { onProgress, stream = onProgress ? true : false, requestParams } = options;
    const mergedRequestParams = {
      ...this.requestParams,
      ...requestParams,
    };
    // 获取用户和gpt历史对话记录
    const { messages, maxTokens } = await this.getConversationHistory(
      currentMessage,
      options,
      mergedRequestParams.model,
    );
    const body = {
      ...mergedRequestParams,
      messages,
      stream,
      max_tokens: maxTokens,
    };
    const requestInit: FetchRequestInit = {
      method: 'POST',
      body: JSON.stringify(body),
    };
    return requestInit;
  }

  /**
   * 发送一条消息并获取助手响应；传入 `onProgress` 时默认启用流式响应。
   *
   * @param question 本轮发送的文本内容（或 `role: 'tool'` 时的工具结果 JSON 字符串）
   * @param options 上下文串联、流式回调、角色与请求参数覆盖选项
   * @returns 完成后的助手会话消息
   */
  public async sendMessage(
    question: string,
    options: ChatSendMessageOptions = {},
  ): Promise<AssistantConversation> {
    const { onProgress, stream = Boolean(onProgress) } = options;
    // 构建用户消息
    const role = options.role || 'user';
    const userMessage = this.buildConversation(role, question, options);
    if (!userMessage) {
      throw new Error('Failed to build conversation message');
    }
    // 保存用户对话
    await this.upsertConversation(userMessage);

    return this.clearablePromise(
      this.executeMessageRequest(userMessage, options, stream, onProgress),
      {
        milliseconds: this.milliseconds,
        message: undefined,
      },
    );
  }

  /**
   * 编排请求发送、响应解析（流式/非流式）与助手原始消息持久化。
   *
   * @param userMessage 已保存的本轮发送消息
   * @param options 单次调用选项
   * @param stream 是否使用 SSE 流式响应
   * @param onProgress 流式进度回调
   * @returns 面向调用方返回的助手消息
   */
  private async executeMessageRequest(
    userMessage: Conversation,
    options: ChatSendMessageOptions,
    stream: boolean,
    onProgress?: (partialResponse: AssistantConversation) => void,
  ): Promise<AssistantConversation> {
    const requestInit = await this.getFetchRequestInit(userMessage, options);
    const { assistantMessage, historyContent } = stream
      ? await this.requestStreamResponse(requestInit, userMessage.messageId, onProgress)
      : await this.requestJsonResponse(requestInit, userMessage.messageId);

    await this.upsertConversation({
      ...assistantMessage,
      content: historyContent,
    });

    return assistantMessage;
  }

  /**
   * 消费 SSE 流式响应并聚合分片；收到 `[DONE]` 或连接正常关闭时均会结束。
   *
   * @param requestInit 请求参数
   * @param parentMessageId 关联的本轮用户/工具消息 ID
   * @param onProgress 每次收到有效分片时触发的不可变快照回调
   * @returns 流式聚合完成结果
   */
  private requestStreamResponse(
    requestInit: FetchRequestInit,
    parentMessageId: string,
    onProgress?: (partialResponse: AssistantConversation) => void,
  ): Promise<ChatStreamResult> {
    const accumulator = new ChatStreamAccumulator(parentMessageId, (text) =>
      this.transformContent(text),
    );

    return new Promise<ChatStreamResult>((resolve, reject) => {
      let settled = false;

      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(accumulator.finalize(() => this.uuid));
      };

      const fail = (error: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        reject(error);
      };

      requestInit.onMessage = (data: string) => {
        if (settled) {
          return;
        }

        const payload = data.trim();
        if (!payload) {
          return;
        }

        if (payload === '[DONE]') {
          finish();
          return;
        }

        try {
          const chunk = JSON.parse(payload) as ChatResponse;
          if (accumulator.push(chunk)) {
            onProgress?.(accumulator.getSnapshot());
          }
        } catch (error) {
          fail(error);
        }
      };

      this.request<ChatResponse>(this.completionsPath, requestInit).then(finish, fail);
    });
  }

  /**
   * 发起非流式请求并将 JSON 响应规范化为统一的聚合结果结构。
   *
   * @param requestInit 请求参数
   * @param parentMessageId 关联的本轮用户/工具消息 ID
   * @returns 规范化后的响应与历史原始文本
   */
  private async requestJsonResponse(
    requestInit: FetchRequestInit,
    parentMessageId: string,
  ): Promise<ChatStreamResult> {
    const assistantMessage = this.buildConversation('gpt-assistant', '', {
      messageId: parentMessageId,
    });
    const response = await this.request<ChatResponse>(this.completionsPath, requestInit);
    const data = await response?.json();
    const message = data?.choices?.[0]?.message;
    const historyContent = message?.content ?? null;

    assistantMessage.messageId = data?.id || this.uuid;
    assistantMessage.detail = data;

    if (message) {
      assistantMessage.content = this.transformContent(historyContent ?? '');
      assistantMessage.role = message.role || 'assistant';
      if (message.tool_calls) {
        assistantMessage.tool_calls = message.tool_calls;
      }
      if (message.function_call) {
        assistantMessage.function_call = message.function_call;
      }
    }

    return {
      assistantMessage,
      historyContent,
    };
  }

  /**
   * 将内部会话消息转换为 Chat Completions 请求体中的 `messages` 元素。
   *
   * @param message 会话消息对象
   * @returns 去除内部标识字段后的请求消息
   */
  private toChatRequestMessage(message: Conversation): ChatRequestMessage {
    const requestMessage: ChatRequestMessage = {
      role: message.role,
      content: message.content,
    };

    if (message.name) {
      requestMessage.name = message.name;
    }

    if (message.tool_call_id) {
      requestMessage.tool_call_id = message.tool_call_id;
    }

    if (message.tool_calls) {
      requestMessage.tool_calls = message.tool_calls;
    }

    if (message.function_call) {
      requestMessage.function_call = message.function_call;
    }

    return requestMessage;
  }

  /**
   * 按 `parentMessageId` 回溯会话历史，并在 `maxModelTokens - maxResponseTokens` 预算内组装请求消息与 `max_tokens`。
   *
   * @param currentMessage 本轮要发送的消息
   * @param options 含 `systemMessage` 与 `parentMessageId` 的发送选项
   * @param model 用于选择 Tokenizer 的目标模型名
   * @returns 裁剪后的消息列表与本次允许的最大输出 Token 数
   */
  private async getConversationHistory(
    currentMessage: Conversation,
    options: ChatSendMessageOptions = {},
    model = this.requestParams.model,
  ): Promise<{ messages: Array<ChatRequestMessage>; maxTokens: number }> {
    const { systemMessage } = options;
    const maxTokenCount = this.maxModelTokens - this.maxResponseTokens;
    // 上次的会话id
    let parentMessageId = options.parentMessageId;

    // 当前系统和用户消息
    const messages: Array<ChatRequestMessage> = [];
    const resolvedSystemMessage = systemMessage ?? this.systemMessage;
    if (currentMessage.role !== 'system' && resolvedSystemMessage) {
      messages.push({
        role: 'system',
        content: resolvedSystemMessage,
      });
    }
    messages.push(this.toChatRequestMessage(currentMessage));

    let tokenCount = 0;
    for (const message of messages) {
      tokenCount += await this.getTokenCount(this.serializeConversationForTokenCount(message), {
        model,
      });
    }

    const conversationStore = parentMessageId ? this.requireConversationStore() : undefined;
    const historyInsertIndex = messages[0]?.role === 'system' ? 1 : 0;

    while (true) {
      // 如果基础 Token 已经超过限制，直接跳出（虽然理论上不应该发生，除非 system/user 极其长）
      if (tokenCount > maxTokenCount) {
        break;
      }

      if (!parentMessageId) {
        break;
      }

      if (!conversationStore) {
        break;
      }

      const parentMessage = await conversationStore.get(parentMessageId);

      if (!parentMessage) {
        break;
      }

      const historyConversation = this.toChatRequestMessage(parentMessage);

      // 计算当前历史消息的 Token
      const historyTokenCount = await this.getTokenCount(
        this.serializeConversationForTokenCount(historyConversation),
        { model },
      );

      // 如果加上这条历史消息会超出限制，则停止添加
      if (tokenCount + historyTokenCount > maxTokenCount) {
        break;
      }

      // 累加 Token 并插入消息
      tokenCount += historyTokenCount;
      messages.splice(historyInsertIndex, 0, historyConversation);

      // 上次对话id
      parentMessageId = parentMessage.parentMessageId;
    }

    const maxTokens = Math.max(
      1,
      Math.min(this.maxModelTokens - tokenCount, this.maxResponseTokens),
    );

    return { messages, maxTokens };
  }
}

/**
 * `ChatClient` 关联类型命名空间。
 */
export namespace ChatClient {
  export type RequestMessage = import('../types/sdk-types').ChatRequestMessage;
  export type RequestParams = import('../types/sdk-types').ChatRequestParams;
  export type ResponseMessage = import('../types/sdk-types').ChatResponseMessage;
  export type ResponseDelta = import('../types/sdk-types').ChatResponseDelta;
  export type ResponseChoice = import('../types/sdk-types').ChatResponseChoice;
  export type Response = import('../types/sdk-types').ChatResponse;
  export type AssistantConversation = ChatClientAssistantConversationAlias;
  export type SendMessageOptions = import('../types/sdk-types').ChatSendMessageOptions;
  export type ChatClientOptions = ChatClientOptionsAlias;
}

import {
  ClientCoreOptions,
  Conversation,
  Role,
  BaseSendMessageOptions,
  BuildConversationReturns,
  FetchRequestInit,
  AnswerResponse,
  ClearablePromiseOptions,
  ListModelsResponse,
  ConversationStore,
  OpenAITransport,
  TokenCountOptions,
  TokenCounter,
} from '../types/sdk-types';
import { v4 as uuidv4 } from 'uuid';
import { InMemoryConversationStore } from '../stores/in-memory-conversation-store';
import { createContentTransformer } from './content-transformer';
import { ChatgptError } from '../errors/chatgpt-error';
import { Gpt3TokenizerTokenCounter } from '../tokenizers/js-tiktoken-token-counter';
import { FetchOpenAITransport } from '../transports/fetch-openai-transport';

/**
 * 客户端核心运行时，负责组合传输层、会话存储、Token 计数器、内容转换与请求超时控制等公共能力。
 */
export class ClientCore {
  /** 是否输出调试日志 */
  protected debug: boolean;
  /** 可选会话存储；未配置时为无状态模式 */
  protected conversationStore?: ConversationStore;
  /** 用于历史裁剪的模型总 Token 上限 */
  protected maxModelTokens: number;
  /** 单次回复最大 Token 上限 */
  protected maxResponseTokens: number;
  /** 默认系统提示词 */
  protected systemMessage?: string;
  /** 用于取消当前请求的控制句柄 */
  protected abortController: AbortController;
  /** 请求超时时间（毫秒） */
  protected milliseconds: number;
  /** OpenAI-compatible 传输实现 */
  protected transport: OpenAITransport;
  /** 响应内容转换器 */
  private readonly contentTransformer: (text: string) => string;
  /** Token 计数器 */
  private readonly tokenCounter: TokenCounter;

  /**
   * 创建 `ClientCore` 实例。
   *
   * @param options 核心运行时配置项
   */
  constructor(options: ClientCoreOptions) {
    const {
      apiKey,
      apiBaseUrl,
      baseURL,
      organization,
      debug,
      withContent,
      conversationStore,
      tokenCounter,
      transport,
      maxModelTokens,
      maxResponseTokens,
      systemMessage,
      milliseconds,
      markdown2Html,
      transformResponseContent,
    } = options;

    this.debug = !!debug;

    this.conversationStore =
      conversationStore === false
        ? undefined
        : (conversationStore ?? (withContent ? new InMemoryConversationStore() : undefined));

    this.maxModelTokens = maxModelTokens ?? 4096;

    this.maxResponseTokens = maxResponseTokens ?? 1000;

    this.tokenCounter = tokenCounter ?? new Gpt3TokenizerTokenCounter();

    this.systemMessage = systemMessage?.trim() ? systemMessage : undefined;

    this.abortController = new AbortController();

    this.milliseconds = milliseconds ?? 1000 * 60;

    this.transport =
      transport ??
      new FetchOpenAITransport({
        apiKey,
        apiBaseUrl,
        baseURL,
        organization,
      });

    this.contentTransformer = createContentTransformer({
      markdown2Html,
      transformResponseContent,
    });
  }

  /**
   * 按配置的转换器处理响应文本（默认原样返回）。
   *
   * @param text 原始响应文本
   * @returns 转换后的文本
   */
  protected transformContent(text: string): string {
    return this.contentTransformer(text);
  }

  /**
   * 生成随机 UUID 字符串，用于消息 ID 兜底。
   */
  protected get uuid(): string {
    return uuidv4();
  }

  /**
   * 通过当前传输层发起 OpenAI-compatible HTTP 或 SSE 请求。
   *
   * @param path 相对于 `/v1` 的接口路径
   * @param requestInit 请求配置与可选流式回调
   * @returns 非流式模式下返回响应对象；流式模式下返回 `void`
   */
  protected async request<R extends object>(
    path: string,
    requestInit: FetchRequestInit,
  ): Promise<AnswerResponse<R> | void> {
    return this.transport.request<R>(path, requestInit, this.abortController.signal);
  }

  /**
   * 调用配置的 Token 计数器估算文本 Token 数。
   *
   * @param _text 待估算文本
   * @param options 含可选模型名的计数选项
   * @returns 估算的 Token 数量
   */
  protected async getTokenCount(_text: string, options?: TokenCountOptions): Promise<number> {
    return this.tokenCounter.count(_text, options);
  }

  /**
   * 判断当前客户端是否启用了会话存储。
   *
   * @returns 是否已配置 `conversationStore`
   */
  protected hasConversationStore(): boolean {
    return !!this.conversationStore;
  }

  /**
   * 获取会话存储实例；未启用时抛出 `ChatgptError`。
   *
   * @returns 已配置的 `ConversationStore`
   */
  protected requireConversationStore(): ConversationStore {
    if (!this.conversationStore) {
      throw new ChatgptError(
        'parentMessageId requires a conversationStore. Pass conversationStore or withContent: true to enable history.',
      );
    }

    return this.conversationStore;
  }

  /**
   * 构建标准会话消息或待填充的助手响应占位消息。
   *
   * @param role 消息角色；传入 `'gpt-assistant'` 时构建 `role: 'assistant'` 的响应占位对象
   * @param content 消息文本内容
   * @param option 消息 ID、父消息 ID、工具元数据等选项
   * @returns 与 `role` 对应的消息对象
   */
  protected buildConversation<R extends Role | 'gpt-assistant'>(
    role: R,
    content: string,
    option: BaseSendMessageOptions,
  ): BuildConversationReturns<R> {
    if (
      role === 'user' ||
      role === 'assistant' ||
      role === 'tool' ||
      role === 'function' ||
      role === 'system'
    ) {
      return {
        role: role as Role,
        messageId: option.messageId || this.uuid,
        parentMessageId: option.parentMessageId,
        content,
        tool_call_id: option.tool_call_id,
        name: option.name,
      } as BuildConversationReturns<R>;
    } else if (role === 'gpt-assistant') {
      return {
        role: 'assistant',
        messageId: '',
        parentMessageId: option.messageId || this.uuid,
        content,
        detail: null,
      } as BuildConversationReturns<R>;
    } else {
      return undefined as unknown as BuildConversationReturns<R>;
    }
  }

  /**
   * 从会话存储中读取指定消息；无存储时返回 `undefined`。
   *
   * @param id 消息 ID
   * @returns 会话消息对象或 `undefined`
   */
  protected getConversation(id: string): Promise<Conversation | undefined> {
    return this.conversationStore?.get(id) ?? Promise.resolve(undefined);
  }
  /**
   * 写入或更新一条会话消息；无存储时为空操作。
   *
   * @param message 待保存的会话消息
   */
  protected upsertConversation(message: Conversation): Promise<void> {
    return this.conversationStore?.set(message) ?? Promise.resolve();
  }
  /**
   * 清空会话存储中的所有历史消息；无存储时为空操作。
   */
  protected clearMessage(): Promise<void> {
    return this.conversationStore?.clear() ?? Promise.resolve();
  }
  /**
   * 在开启 `debug` 时输出带前缀的调试日志。
   *
   * @param action 日志动作标签
   * @param args 附加日志参数
   */
  protected debugLog(action: string, ...args: unknown[]) {
    if (this.debug) {
      console.log(`OpenAI-apis:DEBUG:${action}`, ...args);
    }
  }

  /**
   * 将消息序列化为 JSON 字符串用于 Token 估算，覆盖 `tool_calls` 与 `function_call` 元数据。
   *
   * @param message 待估算的会话消息
   * @returns 序列化后的 JSON 字符串
   */
  protected serializeConversationForTokenCount(message: Partial<Conversation>): string {
    return JSON.stringify({
      role: message.role,
      content: message.content ?? '',
      name: message.name,
      tool_call_id: message.tool_call_id,
      tool_calls: message.tool_calls,
      function_call: message.function_call,
    });
  }

  /**
   * 为异步任务附加超时控制：超时后中止当前 `abortController` 并以 `ChatgptError` 拒绝，
   * 任务完成或失败时自动清理定时器。
   *
   * @param inputPromise 待包装的异步任务
   * @param options 超时时间与自定义错误信息
   * @returns 带超时控制与定时器清理的 Promise
   */
  protected clearablePromise<V = unknown>(
    inputPromise: PromiseLike<V>,
    options: ClearablePromiseOptions,
  ) {
    const { milliseconds, message } = options;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wrappedPromise = new Promise<V>((resolve, reject) => {
      if (milliseconds === Number.POSITIVE_INFINITY) {
        inputPromise.then(resolve, reject);
        return;
      }
      try {
        timer = setTimeout.call(
          undefined,
          () => {
            // 终止请求
            this.abortController.abort();
            this.abortController = new AbortController();
            const errorMessage =
              message && message.trim()
                ? message
                : `Promise timed out after ${milliseconds} milliseconds`;
            const timeoutError = new ChatgptError(errorMessage);
            reject(timeoutError);
          },
          milliseconds,
        );
      } catch (error) {
        reject(error);
      } finally {
        inputPromise.then(
          (inputPromiseResult) => {
            resolve(inputPromiseResult);
          },
          (error) => {
            reject(error);
          },
        );
      }
    });

    /**
     * @desc 默认清除定时器
     */
    const cancelablePromise = wrappedPromise.then(
      (value) => {
        clearTimeout.call(undefined, timer);
        timer = undefined;
        return value;
      },
      (error) => {
        clearTimeout.call(undefined, timer);
        timer = undefined;
        throw error;
      },
    );

    return cancelablePromise;
  }
  /**
   * 取消当前进行中的请求，并重置 `abortController` 以供后续请求使用。
   *
   * @param reson 可选的取消原因说明
   */
  public cancelConversation(reson?: string) {
    this.abortController.abort(reson);
    this.abortController = new AbortController();
  }

  /**
   * 调用 `/models` 接口获取当前网关可用的模型列表。
   *
   * @returns 包含模型列表 JSON 的响应对象
   */
  public getModels() {
    return this.request<ListModelsResponse>('/models', { method: 'GET' });
  }
}

export { ClientCore as ClientBase };
export { ChatgptError } from '../errors/chatgpt-error';

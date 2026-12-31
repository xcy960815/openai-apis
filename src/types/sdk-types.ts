/**
 * 异步请求超时包装配置。
 */
export type ClearablePromiseOptions = {
  /** 超时时间（毫秒）；传 `Infinity` 时禁用超时 */
  milliseconds: number;
  /** 可选的自定义超时错误信息 */
  message?: string;
};

/**
 * `ChatgptError` 可选的 HTTP 上下文元数据。
 */
export interface ChatgptErrorOption {
  /** HTTP 状态码 */
  status?: number;
  /** HTTP 状态文本 */
  statusText?: string;
  /** 触发错误的请求 URL */
  url?: string;
}

/**
 * 传给传输层的 `fetch` 请求配置，扩展可选的 SSE 消息回调。
 */
export interface FetchRequestInit extends RequestInit {
  /** 流式 SSE 模式下每收到一条 `event` 数据时触发 */
  onMessage?: (message: string) => void;
}

/**
 * 响应文本转换器签名（如将 Markdown 转为 HTML）。
 */
export type ContentTransformer = (text: string) => string;

/**
 * 可插拔的会话存储接口，用于按 `messageId` 存取多轮对话历史。
 */
export interface ConversationStore {
  /** 读取指定 ID 的消息，不存在时返回 `undefined` */
  get(messageId: string): Promise<Conversation | undefined>;
  /** 写入或覆盖一条会话消息 */
  set(message: Conversation): Promise<void>;
  /** 清空全部已保存消息 */
  clear(): Promise<void>;
}

/**
 * 可插拔的 Token 计数器接口，用于上下文窗口预算估算。
 */
export interface TokenCounter {
  /** 计算文本在指定选项（如目标模型）下的 Token 数量 */
  count(text: string, options?: TokenCountOptions): Promise<number>;
}

/**
 * Token 计数时的可选参数。
 */
export interface TokenCountOptions {
  /** 目标模型名称，用于选择对应的分词编码器 */
  model?: string;
}

/**
 * 可插拔的 OpenAI-compatible 传输层接口。
 */
export interface OpenAITransport {
  /** 发起 HTTP 或 SSE 请求 */
  request<R extends object>(
    path: string,
    requestInit: FetchRequestInit,
    abortSignal: AbortSignal,
  ): Promise<AnswerResponse<R> | void>;
}

/**
 * 默认传输层 `FetchOpenAITransport` 初始化配置。
 */
export interface OpenAITransportOptions {
  /** API Key */
  apiKey: string;
  /** 请求地址，支持 `https://api.openai.com` 和 `https://api.openai.com/v1` */
  apiBaseUrl?: string;
  /** `apiBaseUrl` 的别名，与官方 SDK 配置风格保持一致 */
  baseURL?: string;
  /** 可选的组织 ID（对应请求头 `OpenAI-Organization`） */
  organization?: string;
}

/**
 * 客户端核心公共配置项。
 */
export interface ClientBaseOptions {
  /** API Key */
  apiKey: string;
  /** 请求地址，支持 `https://api.openai.com` 和 `https://api.openai.com/v1` */
  apiBaseUrl?: string;
  /** `apiBaseUrl` 的别名，与官方 SDK 配置风格保持一致 */
  baseURL?: string;
  /** 可选的组织 ID（对应请求头 `OpenAI-Organization`） */
  organization?: string;
  /** 是否开启 debug 日志模式 */
  debug?: boolean;
  /** 用于上下文裁剪的模型总 Token 上限 @defaultValue 4096 */
  maxModelTokens?: number;
  /** 单次回复最大 Token 上限 @defaultValue 1000 */
  maxResponseTokens?: number;
  /** 兼容旧用法：传 `true` 时启用默认内存会话存储；推荐直接传 `conversationStore` */
  withContent?: boolean;
  /** 显式提供会话存储，传 `false` 或不传时默认无状态 */
  conversationStore?: ConversationStore | false;
  /** 自定义 Token 计数器 */
  tokenCounter?: TokenCounter;
  /** 自定义 OpenAI-compatible 传输实现 */
  transport?: OpenAITransport;
  /** 默认系统提示词 */
  systemMessage?: string;
  /** 请求超时时间（毫秒） @defaultValue 60000 */
  milliseconds?: number;
  /** 兼容旧用法：是否将响应 Markdown 转换为 HTML */
  markdown2Html?: boolean;
  /** 自定义响应内容转换器（优先级高于 `markdown2Html`） */
  transformResponseContent?: ContentTransformer;
}

/**
 * `ClientCore` 配置项类型（`ClientBaseOptions` 的现代命名别名）。
 */
export type ClientCoreOptions = ClientBaseOptions;

/**
 * 响应中的 Token 用量统计。
 */
export interface ResponseUsage {
  /** 生成内容消耗的 Token 数 */
  completion_tokens: number;
  /** 输入提示词消耗的 Token 数 */
  prompt_tokens: number;
  /** 本次请求总消耗 Token 数 */
  total_tokens: number;
}

/**
 * 助手回复消息对象，在 `Conversation` 基础上附带原始响应详情。
 */
export interface AssistantConversation extends Conversation {
  /** 非流式完整响应或流式最后一条分片（如含 `usage` 的尾帧） */
  detail?: ChatResponse | null;
}

/**
 * 根据传入角色推导 `ClientCore.buildConversation` 的返回类型。
 */
export type BuildConversationReturns<R extends Role | 'gpt-assistant'> = R extends 'user'
  ? Conversation
  : R extends 'assistant'
    ? Conversation
    : R extends 'gpt-assistant'
      ? AssistantConversation
      : R extends 'system'
        ? Conversation
        : R extends 'tool'
          ? Conversation
          : R extends 'function'
            ? Conversation
            : undefined;

/**
 * Chat Completions 响应公共元信息。
 */
export interface BaseResponse {
  /** 响应 ID */
  id: string;
  /** 对象类型，如 `"chat.completion"` 或 `"chat.completion.chunk"` */
  object: string;
  /** 创建时间（Unix 时间戳，秒） */
  created: number;
  /** 本次回答所使用的模型名称 */
  model: string;
  /** Token 用量统计；流式模式下默认不返回，开启 `stream_options.include_usage` 时会在尾帧返回 */
  usage?: ResponseUsage;
}

/**
 * Chat Completions 公共请求参数。
 */
export interface BaseRequestParams {
  /** 模型名称 */
  model: string;
  max_tokens?: number;
  temperature?: number | null;
  top_p?: number | null;
  n?: number | null;
  stream?: boolean | null;
  stop?: Array<string> | string;
  logit_bias?: Record<string, number>;
  presence_penalty?: number | null;
  frequency_penalty?: number | null;
  user?: string;
  prompt_cache_key?: string;
  prompt_cache_retention?: string;
  reasoning_effort?: 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
  verbosity?: 'low' | 'medium' | 'high';
  tools?: Array<Tool>;
  tool_choice?: string | { type: 'function'; function: { name: string } };
  parallel_tool_calls?: boolean;
  store?: boolean | null;
  metadata?: Record<string, string>;
  response_format?:
    | { type: 'text' }
    | { type: 'json_object' }
    | {
        type: 'json_schema';
        json_schema: {
          name: string;
          description?: string;
          schema?: Record<string, unknown>;
          strict?: boolean;
        };
      };
  stream_options?: {
    include_usage?: boolean;
  };
  modalities?: Array<'text' | 'audio'> | string[];
  audio?: {
    format: 'wav' | 'mp3' | 'flac' | 'opus' | 'pcm16';
    voice: string | { id: string };
  } | null;
  prediction?: Record<string, unknown>;
  service_tier?: 'auto' | 'default' | 'flex' | 'priority' | string;
  safety_identifier?: string;
  web_search_options?: Record<string, unknown>;
}

/**
 * 响应 `choices` 项公共字段。
 */
export interface BaseResponseChoice {
  /** 候选项下标 */
  index?: number;
  /** 生成结束原因（如 `"stop"`、`"tool_calls"`、`"length"`） */
  finish_reason?: string | null;
  /** 内容安全审核过滤结果（部分网关如 Azure OpenAI 返回） */
  content_filter_results?: {
    hate: { filtered: boolean; severity: string };
    self_harm: { filtered: boolean; severity: string };
    sexual: { filtered: boolean; severity: string };
    violence: { filtered: boolean; severity: string };
  };
}

/**
 * 存储在会话中的单条对话消息。
 */
export interface Conversation {
  /** 消息角色 */
  role: Role;
  /** 消息文本内容；仅包含工具/函数调用时可能为 `null` */
  content: string | null;
  /** 当前消息唯一 ID */
  messageId: string;
  /** 上一条关联消息 ID，用于串联多轮上下文 */
  parentMessageId?: string;
  /** 可选的工具名、函数名或发送者名称 */
  name?: string;
  /** 助手请求执行的工具调用列表 */
  tool_calls?: Array<ToolCall>;
  /** `role: 'tool'` 消息对应的工具调用 ID */
  tool_call_id?: string;
  /** 旧版助手函数调用信息 */
  function_call?: FunctionCall;
}

/**
 * 发送消息的公共选项。
 */
export interface BaseSendMessageOptions {
  /** 上一轮助手/工具消息 ID，传入时将回溯历史上下文 */
  parentMessageId?: string;
  /** 自定义本轮用户/工具消息 ID */
  messageId?: string;
  /** 是否显式启用 SSE 流式响应 */
  stream?: boolean;
  /** 覆盖客户端默认的系统提示词 */
  systemMessage?: string;
  /** 本轮发送消息的角色（默认 `'user'`） */
  role?: Role;
  /** 回传工具结果时的 `tool_call_id` */
  tool_call_id?: string;
  /** 回传工具/函数结果时的名称 */
  name?: string;
}

/**
 * 常用会话角色枚举。
 */
export enum RoleEnum {
  System = 'system',
  User = 'user',
  Assistant = 'assistant',
}

/**
 * Chat Completions 支持的全部消息角色联合类型。
 */
export type Role = 'system' | 'user' | 'assistant' | 'tool' | 'function';

/**
 * 函数工具定义。
 */
export interface FunctionDef {
  /** 函数名称 */
  name: string;
  /** 函数用途说明 */
  description?: string;
  /** JSON Schema 格式的函数参数定义 */
  parameters?: Record<string, unknown>;
}

/**
 * 工具定义（当前仅支持 `function` 类型）。
 */
export interface Tool {
  /** 工具类型 */
  type: 'function';
  /** 函数定义详情 */
  function: FunctionDef;
}

/**
 * 完整的工具调用对象（用于非流式响应、聚合完成结果及回传历史）。
 */
export interface ToolCall {
  /** 工具调用唯一 ID */
  id: string;
  /** 工具类型 */
  type: 'function';
  /** 函数名与 JSON 字符串参数 */
  function: {
    name: string;
    arguments: string;
  };
}

/**
 * 流式 SSE 分片中的工具调用增量对象（字段均为可选，并携带协议级 `index`）。
 */
export interface ToolCallDelta {
  /** 并行工具调用在当前响应中的槽位索引 */
  index?: number;
  /** 工具调用 ID（通常仅在首帧出现） */
  id?: string;
  /** 工具类型（通常仅在首帧出现） */
  type?: 'function';
  /** 增量的函数名或参数片段 */
  function?: {
    name?: string;
    arguments?: string;
  };
}

/**
 * 完整的旧版函数调用对象。
 */
export interface FunctionCall {
  /** 函数名称 */
  name: string;
  /** JSON 字符串格式的函数参数 */
  arguments: string;
}

/**
 * 流式 SSE 分片中的旧版函数调用增量对象。
 */
export interface FunctionCallDelta {
  /** 增量的函数名片段 */
  name?: string;
  /** 增量的参数字符串片段 */
  arguments?: string;
}

/**
 * 带泛型 `json()` 返回类型标注的 `fetch` 响应接口。
 */
export interface AnswerResponse<T = unknown> extends globalThis.Response {
  /** 将响应体解析为指定类型的 JSON 对象 */
  json(): Promise<T>;
}

/**
 * 发送给 Chat Completions 接口的单条请求消息（去除内部 `messageId` 与 `parentMessageId`）。
 */
export interface ChatRequestMessage extends Omit<Conversation, 'messageId' | 'parentMessageId'> {}

/**
 * Chat Completions 请求体参数。
 */
export interface ChatRequestParams extends BaseRequestParams {
  /** 按时间顺序排列的对话消息列表 */
  messages: Array<ChatRequestMessage>;
}

/**
 * 非流式响应中的完整助手消息。
 */
export interface ChatResponseMessage {
  /** 消息角色 */
  role: Role;
  /** 文本内容；仅含工具/函数调用时可能为 `null` */
  content: string | null;
  /** 工具调用列表 */
  tool_calls?: Array<ToolCall>;
  /** 旧版函数调用信息 */
  function_call?: FunctionCall;
}

/**
 * 流式 SSE 响应分片中的增量消息对象（所有字段均为可选）。
 */
export interface ChatResponseDelta {
  /** 角色增量（通常仅在首帧出现） */
  role?: Role;
  /** 文本内容增量 */
  content?: string | null;
  /** 工具调用增量列表 */
  tool_calls?: Array<ToolCallDelta>;
  /** 旧版函数调用增量 */
  function_call?: FunctionCallDelta;
}

/**
 * Chat Completions 单个候选项（非流式含 `message`，流式分片含 `delta`）。
 */
export interface ChatResponseChoice extends BaseResponseChoice {
  /** 非流式完整消息 */
  message?: ChatResponseMessage;
  /** 流式增量消息 */
  delta?: ChatResponseDelta;
}

/**
 * Chat Completions 响应体结构，同时用于非流式完整响应与流式单个 SSE 分片。
 */
export interface ChatResponse extends BaseResponse {
  /** 候选项列表；启用 `stream_options.include_usage` 时的统计尾帧可能为空数组 */
  choices: Array<ChatResponseChoice>;
}

/**
 * `ChatClient.sendMessage` 方法选项。
 */
export interface ChatSendMessageOptions extends BaseSendMessageOptions {
  /** 流式输出回调函数；传入时默认自动开启 `stream: true` */
  onProgress?: (partialResponse: AssistantConversation) => void;
  /** 覆盖客户端默认的请求参数 */
  requestParams?: Partial<Omit<ChatRequestParams, 'messages' | 'n' | 'stream'>>;
}

/**
 * `ChatClient` 构造函数配置项。
 */
export interface ChatClientOptions extends ClientBaseOptions {
  /** 默认请求参数（不含动态生成的 `messages`、`n`、`stream`） */
  requestParams?: Partial<Omit<ChatRequestParams, 'messages' | 'n' | 'stream'>>;
}

/**
 * `/models` 接口返回的单条模型元数据。
 */
export interface Model {
  /** 模型唯一 ID */
  id: string;
  /** 对象类型（通常为 `"model"`） */
  object: string;
  /** 模型所属组织或提供方 */
  owned_by: string;
}

/**
 * `/models` 接口响应体。
 */
export interface ListModelsResponse {
  /** 对象类型（通常为 `"list"`） */
  object: string;
  /** 可用模型列表 */
  data: Array<Model>;
}

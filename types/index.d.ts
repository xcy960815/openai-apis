/**
 * 异步请求超时包装配置。
 */
type ClearablePromiseOptions = {
    /** 超时时间（毫秒）；传 `Infinity` 时禁用超时 */
    milliseconds: number;
    /** 可选的自定义超时错误信息 */
    message?: string;
};
/**
 * `ChatgptError` 可选的 HTTP 上下文元数据。
 */
interface ChatgptErrorOption {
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
interface FetchRequestInit extends RequestInit {
    /** 流式 SSE 模式下每收到一条 `event` 数据时触发 */
    onMessage?: (message: string) => void;
}
/**
 * 响应文本转换器签名（如将 Markdown 转为 HTML）。
 */
type ContentTransformer = (text: string) => string;
/**
 * 可插拔的会话存储接口，用于按 `messageId` 存取多轮对话历史。
 */
interface ConversationStore {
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
interface TokenCounter {
    /** 计算文本在指定选项（如目标模型）下的 Token 数量 */
    count(text: string, options?: TokenCountOptions): Promise<number>;
}
/**
 * Token 计数时的可选参数。
 */
interface TokenCountOptions {
    /** 目标模型名称，用于选择对应的分词编码器 */
    model?: string;
}
/**
 * 可插拔的 OpenAI-compatible 传输层接口。
 */
interface OpenAITransport {
    /** 发起 HTTP 或 SSE 请求 */
    request<R extends object>(path: string, requestInit: FetchRequestInit, abortSignal: AbortSignal): Promise<AnswerResponse<R> | void>;
}
/**
 * 默认传输层 `FetchOpenAITransport` 初始化配置。
 */
interface OpenAITransportOptions {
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
interface ClientBaseOptions {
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
type ClientCoreOptions = ClientBaseOptions;
/**
 * 响应中的 Token 用量统计。
 */
interface ResponseUsage {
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
interface AssistantConversation extends Conversation {
    /** 非流式完整响应或流式最后一条分片（如含 `usage` 的尾帧） */
    detail?: ChatResponse | null;
}
/**
 * 根据传入角色推导 `ClientCore.buildConversation` 的返回类型。
 */
type BuildConversationReturns<R extends Role | 'gpt-assistant'> = R extends 'user' ? Conversation : R extends 'assistant' ? Conversation : R extends 'gpt-assistant' ? AssistantConversation : R extends 'system' ? Conversation : R extends 'tool' ? Conversation : R extends 'function' ? Conversation : undefined;
/**
 * Chat Completions 响应公共元信息。
 */
interface BaseResponse {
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
interface BaseRequestParams {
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
    tool_choice?: string | {
        type: 'function';
        function: {
            name: string;
        };
    };
    parallel_tool_calls?: boolean;
    store?: boolean | null;
    metadata?: Record<string, string>;
    response_format?: {
        type: 'text';
    } | {
        type: 'json_object';
    } | {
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
        voice: string | {
            id: string;
        };
    } | null;
    prediction?: Record<string, unknown>;
    service_tier?: 'auto' | 'default' | 'flex' | 'priority' | string;
    safety_identifier?: string;
    web_search_options?: Record<string, unknown>;
}
/**
 * 响应 `choices` 项公共字段。
 */
interface BaseResponseChoice {
    /** 候选项下标 */
    index?: number;
    /** 生成结束原因（如 `"stop"`、`"tool_calls"`、`"length"`） */
    finish_reason?: string | null;
    /** 内容安全审核过滤结果（部分网关如 Azure OpenAI 返回） */
    content_filter_results?: {
        hate: {
            filtered: boolean;
            severity: string;
        };
        self_harm: {
            filtered: boolean;
            severity: string;
        };
        sexual: {
            filtered: boolean;
            severity: string;
        };
        violence: {
            filtered: boolean;
            severity: string;
        };
    };
}
/**
 * 存储在会话中的单条对话消息。
 */
interface Conversation {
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
interface BaseSendMessageOptions {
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
declare enum RoleEnum {
    System = "system",
    User = "user",
    Assistant = "assistant"
}
/**
 * Chat Completions 支持的全部消息角色联合类型。
 */
type Role = 'system' | 'user' | 'assistant' | 'tool' | 'function';
/**
 * 函数工具定义。
 */
interface FunctionDef {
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
interface Tool {
    /** 工具类型 */
    type: 'function';
    /** 函数定义详情 */
    function: FunctionDef;
}
/**
 * 完整的工具调用对象（用于非流式响应、聚合完成结果及回传历史）。
 */
interface ToolCall {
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
interface ToolCallDelta {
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
interface FunctionCall {
    /** 函数名称 */
    name: string;
    /** JSON 字符串格式的函数参数 */
    arguments: string;
}
/**
 * 流式 SSE 分片中的旧版函数调用增量对象。
 */
interface FunctionCallDelta {
    /** 增量的函数名片段 */
    name?: string;
    /** 增量的参数字符串片段 */
    arguments?: string;
}
/**
 * 带泛型 `json()` 返回类型标注的 `fetch` 响应接口。
 */
interface AnswerResponse<T = unknown> extends globalThis.Response {
    /** 将响应体解析为指定类型的 JSON 对象 */
    json(): Promise<T>;
}
/**
 * 发送给 Chat Completions 接口的单条请求消息（去除内部 `messageId` 与 `parentMessageId`）。
 */
interface ChatRequestMessage extends Omit<Conversation, 'messageId' | 'parentMessageId'> {
}
/**
 * Chat Completions 请求体参数。
 */
interface ChatRequestParams extends BaseRequestParams {
    /** 按时间顺序排列的对话消息列表 */
    messages: Array<ChatRequestMessage>;
}
/**
 * 非流式响应中的完整助手消息。
 */
interface ChatResponseMessage {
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
interface ChatResponseDelta {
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
interface ChatResponseChoice extends BaseResponseChoice {
    /** 非流式完整消息 */
    message?: ChatResponseMessage;
    /** 流式增量消息 */
    delta?: ChatResponseDelta;
}
/**
 * Chat Completions 响应体结构，同时用于非流式完整响应与流式单个 SSE 分片。
 */
interface ChatResponse extends BaseResponse {
    /** 候选项列表；启用 `stream_options.include_usage` 时的统计尾帧可能为空数组 */
    choices: Array<ChatResponseChoice>;
}
/**
 * `ChatClient.sendMessage` 方法选项。
 */
interface ChatSendMessageOptions extends BaseSendMessageOptions {
    /** 流式输出回调函数；传入时默认自动开启 `stream: true` */
    onProgress?: (partialResponse: AssistantConversation) => void;
    /** 覆盖客户端默认的请求参数 */
    requestParams?: Partial<Omit<ChatRequestParams, 'messages' | 'n' | 'stream'>>;
}
/**
 * `ChatClient` 构造函数配置项。
 */
interface ChatClientOptions extends ClientBaseOptions {
    /** 默认请求参数（不含动态生成的 `messages`、`n`、`stream`） */
    requestParams?: Partial<Omit<ChatRequestParams, 'messages' | 'n' | 'stream'>>;
}
/**
 * `/models` 接口返回的单条模型元数据。
 */
interface Model {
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
interface ListModelsResponse {
    /** 对象类型（通常为 `"list"`） */
    object: string;
    /** 可用模型列表 */
    data: Array<Model>;
}

/**
 * SDK 统一错误类，附带可选的 HTTP 响应状态与请求 URL 信息。
 */
declare class ChatgptError extends Error {
    /** HTTP 状态码（如 400、401、500） */
    status?: number;
    /** HTTP 状态文本 */
    statusText?: string;
    /** 触发错误的请求地址 */
    url?: string;
    /**
     * 创建 `ChatgptError` 实例。
     *
     * @param message 错误描述信息
     * @param option 可选的 HTTP 状态与地址元数据
     */
    constructor(message: string, option?: ChatgptErrorOption);
}

/**
 * 客户端核心运行时，负责组合传输层、会话存储、Token 计数器、内容转换与请求超时控制等公共能力。
 */
declare class ClientCore {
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
    private readonly contentTransformer;
    /** Token 计数器 */
    private readonly tokenCounter;
    /**
     * 创建 `ClientCore` 实例。
     *
     * @param options 核心运行时配置项
     */
    constructor(options: ClientCoreOptions);
    /**
     * 按配置的转换器处理响应文本（默认原样返回）。
     *
     * @param text 原始响应文本
     * @returns 转换后的文本
     */
    protected transformContent(text: string): string;
    /**
     * 生成随机 UUID 字符串，用于消息 ID 兜底。
     */
    protected get uuid(): string;
    /**
     * 通过当前传输层发起 OpenAI-compatible HTTP 或 SSE 请求。
     *
     * @param path 相对于 `/v1` 的接口路径
     * @param requestInit 请求配置与可选流式回调
     * @returns 非流式模式下返回响应对象；流式模式下返回 `void`
     */
    protected request<R extends object>(path: string, requestInit: FetchRequestInit): Promise<AnswerResponse<R> | void>;
    /**
     * 调用配置的 Token 计数器估算文本 Token 数。
     *
     * @param _text 待估算文本
     * @param options 含可选模型名的计数选项
     * @returns 估算的 Token 数量
     */
    protected getTokenCount(_text: string, options?: TokenCountOptions): Promise<number>;
    /**
     * 判断当前客户端是否启用了会话存储。
     *
     * @returns 是否已配置 `conversationStore`
     */
    protected hasConversationStore(): boolean;
    /**
     * 获取会话存储实例；未启用时抛出 `ChatgptError`。
     *
     * @returns 已配置的 `ConversationStore`
     */
    protected requireConversationStore(): ConversationStore;
    /**
     * 构建标准会话消息或待填充的助手响应占位消息。
     *
     * @param role 消息角色；传入 `'gpt-assistant'` 时构建 `role: 'assistant'` 的响应占位对象
     * @param content 消息文本内容
     * @param option 消息 ID、父消息 ID、工具元数据等选项
     * @returns 与 `role` 对应的消息对象
     */
    protected buildConversation<R extends Role | 'gpt-assistant'>(role: R, content: string, option: BaseSendMessageOptions): BuildConversationReturns<R>;
    /**
     * 从会话存储中读取指定消息；无存储时返回 `undefined`。
     *
     * @param id 消息 ID
     * @returns 会话消息对象或 `undefined`
     */
    protected getConversation(id: string): Promise<Conversation | undefined>;
    /**
     * 写入或更新一条会话消息；无存储时为空操作。
     *
     * @param message 待保存的会话消息
     */
    protected upsertConversation(message: Conversation): Promise<void>;
    /**
     * 清空会话存储中的所有历史消息；无存储时为空操作。
     */
    protected clearMessage(): Promise<void>;
    /**
     * 在开启 `debug` 时输出带前缀的调试日志。
     *
     * @param action 日志动作标签
     * @param args 附加日志参数
     */
    protected debugLog(action: string, ...args: unknown[]): void;
    /**
     * 将消息序列化为 JSON 字符串用于 Token 估算，覆盖 `tool_calls` 与 `function_call` 元数据。
     *
     * @param message 待估算的会话消息
     * @returns 序列化后的 JSON 字符串
     */
    protected serializeConversationForTokenCount(message: Partial<Conversation>): string;
    /**
     * 为异步任务附加超时控制：超时后中止当前 `abortController` 并以 `ChatgptError` 拒绝，
     * 任务完成或失败时自动清理定时器。
     *
     * @param inputPromise 待包装的异步任务
     * @param options 超时时间与自定义错误信息
     * @returns 带超时控制与定时器清理的 Promise
     */
    protected clearablePromise<V = unknown>(inputPromise: PromiseLike<V>, options: ClearablePromiseOptions): Promise<V>;
    /**
     * 取消当前进行中的请求，并重置 `abortController` 以供后续请求使用。
     *
     * @param reson 可选的取消原因说明
     */
    cancelConversation(reson?: string): void;
    /**
     * 调用 `/models` 接口获取当前网关可用的模型列表。
     *
     * @returns 包含模型列表 JSON 的响应对象
     */
    getModels(): Promise<void | AnswerResponse<ListModelsResponse>>;
}

type ChatClientAssistantConversationAlias = AssistantConversation;
type ChatClientOptionsAlias = ChatClientOptions;
/**
 * 面向 OpenAI-compatible Chat Completions 接口的对话客户端，支持普通响应、SSE 流式响应、
 * Tool Calling 与可插拔会话存储。
 */
declare class ChatClient extends ClientCore {
    /** 默认请求参数（不包含每轮动态生成的 `messages`、`n`、`stream`） */
    private requestParams;
    /**
     * 创建 `ChatClient` 实例。
     *
     * @param options 客户端配置与默认请求参数
     */
    constructor(options: ChatClientOptions);
    /**
     * Chat Completions 接口相对路径。
     */
    protected get completionsPath(): string;
    /**
     * 组装单次请求所需的 `fetch` 初始化参数，并按 Token 预算裁剪历史消息。
     *
     * @param currentMessage 本轮要发送的消息实体
     * @param options 单次调用选项
     * @returns 包含序列化请求体的 `FetchRequestInit`
     */
    private getFetchRequestInit;
    /**
     * 发送一条消息并获取助手响应；传入 `onProgress` 时默认启用流式响应。
     *
     * @param question 本轮发送的文本内容（或 `role: 'tool'` 时的工具结果 JSON 字符串）
     * @param options 上下文串联、流式回调、角色与请求参数覆盖选项
     * @returns 完成后的助手会话消息
     */
    sendMessage(question: string, options?: ChatSendMessageOptions): Promise<AssistantConversation>;
    /**
     * 编排请求发送、响应解析（流式/非流式）与助手原始消息持久化。
     *
     * @param userMessage 已保存的本轮发送消息
     * @param options 单次调用选项
     * @param stream 是否使用 SSE 流式响应
     * @param onProgress 流式进度回调
     * @returns 面向调用方返回的助手消息
     */
    private executeMessageRequest;
    /**
     * 消费 SSE 流式响应并聚合分片；收到 `[DONE]` 或连接正常关闭时均会结束。
     *
     * @param requestInit 请求参数
     * @param parentMessageId 关联的本轮用户/工具消息 ID
     * @param onProgress 每次收到有效分片时触发的不可变快照回调
     * @returns 流式聚合完成结果
     */
    private requestStreamResponse;
    /**
     * 发起非流式请求并将 JSON 响应规范化为统一的聚合结果结构。
     *
     * @param requestInit 请求参数
     * @param parentMessageId 关联的本轮用户/工具消息 ID
     * @returns 规范化后的响应与历史原始文本
     */
    private requestJsonResponse;
    /**
     * 将内部会话消息转换为 Chat Completions 请求体中的 `messages` 元素。
     *
     * @param message 会话消息对象
     * @returns 去除内部标识字段后的请求消息
     */
    private toChatRequestMessage;
    /**
     * 按 `parentMessageId` 回溯会话历史，并在 `maxModelTokens - maxResponseTokens` 预算内组装请求消息与 `max_tokens`。
     *
     * @param currentMessage 本轮要发送的消息
     * @param options 含 `systemMessage` 与 `parentMessageId` 的发送选项
     * @param model 用于选择 Tokenizer 的目标模型名
     * @returns 裁剪后的消息列表与本次允许的最大输出 Token 数
     */
    private getConversationHistory;
}
/**
 * `ChatClient` 关联类型命名空间。
 */
declare namespace ChatClient {
    type RequestMessage = ChatRequestMessage;
    type RequestParams = ChatRequestParams;
    type ResponseMessage = ChatResponseMessage;
    type ResponseDelta = ChatResponseDelta;
    type ResponseChoice = ChatResponseChoice;
    type Response = ChatResponse;
    type AssistantConversation = ChatClientAssistantConversationAlias;
    type SendMessageOptions = ChatSendMessageOptions;
    type ChatClientOptions = ChatClientOptionsAlias;
}

/**
 * 默认的内存会话存储实现，按 `messageId` 保存消息浅拷贝，适用于单进程多轮对话。
 */
declare class InMemoryConversationStore implements ConversationStore {
    private readonly messageStore;
    /**
     * 根据消息 ID 读取已保存的会话消息。
     *
     * @param messageId 目标消息 ID
     * @returns 命中的消息对象，不存在时返回 `undefined`
     */
    get(messageId: string): Promise<Conversation | undefined>;
    /**
     * 写入或覆盖一条会话消息（保存浅拷贝以隔离外部对象修改）。
     *
     * @param message 待保存的会话消息
     */
    set(message: Conversation): Promise<void>;
    /**
     * 清空当前内存中的所有会话消息。
     */
    clear(): Promise<void>;
}

/**
 * 基于 `js-tiktoken/lite` 的默认 Token 计数器，按模型名称自动在 `o200k_base` 与 `cl100k_base` 间切换。
 */
declare class JsTiktokenTokenCounter implements TokenCounter {
    private readonly cl100kTokenizer;
    private readonly o200kTokenizer;
    /**
     * 计算给定文本在目标模型下的 Token 数量。
     *
     * @param text 待估算文本
     * @param options 含可选模型名的计数选项
     * @returns 估算的 Token 数量
     */
    count(text: string, options?: TokenCountOptions): Promise<number>;
    /**
     * 按模型名称选择分词器：未指定模型或匹配 `gpt-5` / `gpt-4o` / `gpt-4.1` / `o1–o9` 时使用 `o200k_base`，
     * 其余模型回退至 `cl100k_base`。
     *
     * @param model 模型名称
     * @returns 对应的 `Tiktoken` 实例
     */
    private getTokenizer;
}
/**
 * @deprecated Use `JsTiktokenTokenCounter` instead.
 */
declare class Gpt3TokenizerTokenCounter extends JsTiktokenTokenCounter {
}

/**
 * 基于标准 `fetch` 与 `eventsource-parser` 的默认 OpenAI-compatible 传输层实现，
 * 兼顾 Node.js 与浏览器环境。
 */
declare class FetchOpenAITransport implements OpenAITransport {
    private readonly apiKey;
    private readonly apiBaseUrl;
    private readonly organization?;
    /**
     * 创建 `FetchOpenAITransport` 实例。
     *
     * @param options 鉴权密钥、服务地址与可选组织配置
     */
    constructor(options: OpenAITransportOptions);
    /**
     * 发起 HTTP 请求；非 2xx 响应会封装为 `ChatgptError` 抛出。
     * 传入 `onMessage` 时按 SSE 事件流消费，并使用带 `{ stream: true }` 的有状态 `TextDecoder`
     * 正确解码跨网络分片的多字节 UTF-8 字符。
     *
     * @param path 相对于 `/v1` 的接口路径
     * @param requestInit `fetch` 请求参数与可选 SSE 回调
     * @param abortSignal 用于中止请求的 `AbortSignal`
     * @returns 非流式模式下返回响应对象；流式模式下消费完成后返回 `void`
     */
    request<R extends object>(path: string, requestInit: FetchRequestInit, abortSignal: AbortSignal): Promise<AnswerResponse<R> | void>;
    /**
     * 拼接完整请求 URL，兼容 `apiBaseUrl` 带或不带 `/v1` 后缀的两种写法。
     *
     * @param path 接口相对路径
     * @returns 归一化后的完整请求 URL
     */
    private buildApiUrl;
    /**
     * 构建默认鉴权与 JSON 请求头，并合并调用方附加头信息。
     *
     * @param extraHeaders 额外请求头（同名键会覆盖默认值）
     * @returns 合并后的 `Headers` 实例
     */
    private buildHeaders;
    /**
     * 将浏览器 `ReadableStream` 或 Node.js `AsyncIterable` 统一适配为字节块异步迭代。
     *
     * @param stream HTTP 响应体流
     * @returns 逐块产出的 `Uint8Array` 异步可迭代对象
     */
    private streamAsyncIterable;
}

export { ChatClient, ChatgptError, ClientCore as ClientBase, ClientCore, FetchOpenAITransport, Gpt3TokenizerTokenCounter, InMemoryConversationStore, JsTiktokenTokenCounter, RoleEnum };
export type { AnswerResponse, AssistantConversation, BaseRequestParams, BaseResponse, BaseResponseChoice, BaseSendMessageOptions, BuildConversationReturns, ChatClientOptions, ChatRequestMessage, ChatRequestParams, ChatResponse, ChatResponseChoice, ChatResponseDelta, ChatResponseMessage, ChatSendMessageOptions, ChatgptErrorOption, ClearablePromiseOptions, ClientBaseOptions, ClientCoreOptions, ContentTransformer, Conversation, ConversationStore, FetchRequestInit, FunctionCall, FunctionCallDelta, FunctionDef, ListModelsResponse, Model, OpenAITransport, OpenAITransportOptions, ResponseUsage, Role, TokenCountOptions, TokenCounter, Tool, ToolCall, ToolCallDelta };

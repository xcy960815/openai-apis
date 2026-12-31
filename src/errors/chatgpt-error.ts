import { ChatgptErrorOption } from '../types/sdk-types';

/**
 * SDK 统一错误类，附带可选的 HTTP 响应状态与请求 URL 信息。
 */
export class ChatgptError extends Error {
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
  constructor(message: string, option?: ChatgptErrorOption) {
    super(message);

    if (option) {
      const { status, statusText, url } = option;
      this.status = status;
      this.statusText = statusText;
      this.url = url;
    }
  }
}

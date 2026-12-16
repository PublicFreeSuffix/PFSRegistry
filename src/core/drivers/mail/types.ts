export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string;
}

export interface MailSendResult {
  status: 'sent' | 'failed' | 'skipped';
  messageId?: string;
  error?: string;
}

export interface MailDriver {
  readonly name: string;
  send(message: MailMessage): Promise<MailSendResult>;
}

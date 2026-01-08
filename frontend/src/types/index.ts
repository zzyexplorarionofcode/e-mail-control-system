export interface Folder {
  id: number;
  name: string;
  path: string;
}

export interface EmailSummary {
  id: number;
  subject: string;
  sender: string;
  date: string;
  is_read: boolean;
  has_attachments: boolean;
  preview: string;
  folder_id: number;
}

export interface Attachment {
  id: number;
  filename: string;
  size: number;
  content_type: string;
}

export interface EmailDetail extends EmailSummary {
  recipient: string;
  body_html?: string;
  body_text?: string;
  attachments: Attachment[]; // <--- NEW
}

export interface Folder { /* ... existing ... */ }
export interface EmailSummary { /* ... existing ... */ }
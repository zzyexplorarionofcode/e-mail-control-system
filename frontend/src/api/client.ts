import { Folder, EmailSummary } from "../types";

const BASE_URL = "http://localhost:8000";

export const api = {
  // 1. Updated Login (Accepts 5 arguments)
  async login(email: string, password: string, imapHost: string, smtpHost: string, smtpPort: number) {
    const res = await fetch(`${BASE_URL}/settings/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        email, 
        password, 
        host: imapHost, 
        smtp_host: smtpHost, 
        smtp_port: smtpPort 
      }),
    });
    if (!res.ok) throw new Error("Login failed");
    return res.json();
  },

  // 2. Get Folders (This was missing)
  async getFolders(): Promise<Folder[]> {
    const res = await fetch(`${BASE_URL}/folders`);
    return res.json();
  },

  // 3. Get Emails (List)
  async getEmails(folderId?: number, search?: string): Promise<EmailSummary[]> {
    const params = new URLSearchParams();
    if (folderId) params.append("folder_id", folderId.toString());
    if (search) params.append("search", search);

    const res = await fetch(`${BASE_URL}/emails?${params.toString()}`);
    return res.json();
  },

  // 4. Get Email Details (Body)
  async getEmailDetail(id: number): Promise<any> {
    const res = await fetch(`${BASE_URL}/emails/${id}`);
    if (!res.ok) throw new Error("Failed to fetch email");
    return res.json();
  },

  async deleteEmail(id: number) {
    const res = await fetch(`${BASE_URL}/emails/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete");
    return res.json();
  },

  // 5. Send Email -> Updated from JSON to MIME to support attachments
  async sendEmail(to: string, subject: string, body: string, files: File[]) {
    const formData = new FormData();
    formData.append("to", to);
    formData.append("subject", subject);
    formData.append("body", body);
    
    // Append files
    files.forEach(file => {
      formData.append("files", file);
    });

    const res = await fetch(`${BASE_URL}/emails/send`, {
      method: "POST",
      // Note: Do NOT set Content-Type header manually for FormData. 
      // The browser sets it automatically with the correct "boundary".
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to send");
    }
    return res.json();
  },

  async markAsRead(id: number) {
    await fetch(`${BASE_URL}/emails/${id}/read`, { method: "PUT" });
  },

  async moveEmail(id: number, targetFolderId: number) {
    const res = await fetch(`${BASE_URL}/emails/${id}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_folder_id: targetFolderId }),
    });
    if (!res.ok) throw new Error("Failed to move email");
    return res.json();
  },

  // 6. Trigger Sync
  async sync() {
    await fetch(`${BASE_URL}/sync/refresh`, { method: "POST" });
  }
};
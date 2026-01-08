import { useEffect, useRef, useState } from "react";
import { Attachment, Folder } from "../types";

const BASE_URL = "http://localhost:8000";

interface Props {
  email: any; 
  folders: Folder[]; // <--- Ensure this is passed from App.tsx
  onClose: () => void;
  onReply: () => void;
  onForward: () => void;
  onDelete: () => void;
  onMove: (folderId: number) => void;
}

export default function EmailDetail({ email, folders, onClose, onReply, onForward, onDelete, onMove }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [statusMsg, setStatusMsg] = useState<{text: string, type: 'success' | 'error'} | null>(null);

  useEffect(() => {
    setStatusMsg(null);
    if (iframeRef.current) {
        const doc = iframeRef.current.contentWindow?.document;
        if (doc) {
          doc.open();
          const content = email.body_html || `<pre>${email.body_text || ""}</pre>`;
          const baseStyle = `<style>body { font-family: sans-serif; padding: 10px; color: #333; margin: 0; }</style>`;
          doc.write(baseStyle + content);
          doc.close();
        }
      }
  }, [email]);

  const handleDownload = async (att: Attachment) => {
    try {
      setStatusMsg({ text: `Downloading ${att.filename}...`, type: 'success' });
      document.body.style.cursor = "wait";
      const response = await fetch(`${BASE_URL}/attachments/${att.id}`);
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = att.filename;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(link);
      setStatusMsg({ text: `Saved "${att.filename}" to Downloads.`, type: 'success' });
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (e) {
      setStatusMsg({ text: "Failed to download.", type: 'error' });
    } finally {
      document.body.style.cursor = "default";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "white", position: "relative" }}>
      
      {/* Toast Notification */}
      {statusMsg && (
        <div style={{
          position: "absolute", bottom: "20px", left: "50%", transform: "translateX(-50%)",
          background: statusMsg.type === 'success' ? "#4caf50" : "#f44336",
          color: "white", padding: "10px 20px", borderRadius: "4px", boxShadow: "0 2px 10px rgba(0,0,0,0.2)",
          zIndex: 100, fontSize: "0.9rem"
        }}>
          {statusMsg.text}
        </div>
      )}

      {/* Toolbar */}
      <div style={{ padding: "10px", borderBottom: "1px solid #ddd", background: "#f9f9f9", display: "flex", gap: "10px", alignItems: "center" }}>
        <button onClick={onClose} style={{cursor: "pointer", border: "1px solid #ccc", background: "white", padding: "5px 10px", borderRadius: "4px"}}>&larr; Back</button>
        <button onClick={onReply} style={{cursor: "pointer", border: "1px solid #ccc", background: "white", padding: "5px 10px", borderRadius: "4px"}}>↩ Reply</button>
        <button onClick={onForward} style={{cursor: "pointer", border: "1px solid #ccc", background: "white", padding: "5px 10px", borderRadius: "4px"}}>↪ Forward</button>
        
        {/* Move Dropdown */}
        <select 
             onChange={(e) => { if (e.target.value) onMove(parseInt(e.target.value)); }}
             style={{ marginLeft: "10px", padding: "5px", borderRadius: "4px", border: "1px solid #ccc" }}
             defaultValue=""
        >
             <option value="" disabled>Move to...</option>
             {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
             ))}
        </select>

        <button 
            style={{color: "white", background: "#ff4d4f", marginLeft: "auto", cursor: "pointer", border: "none", padding: "5px 10px", borderRadius: "4px"}} 
            onClick={() => { if(confirm("Delete this email?")) onDelete(); }}
        >
            🗑 Delete
        </button>
      </div>

      {/* HEADER SECTION (Restored) */}
      <div style={{ padding: "20px", borderBottom: "1px solid #eee" }}>
        <h2 style={{ margin: "0 0 10px 0", fontSize: "1.4rem" }}>{email.subject}</h2>
        <div style={{ display: "flex", justifyContent: "space-between", color: "#555", fontSize: "0.95rem" }}>
           <div>
             <strong>From:</strong> {email.sender}<br/>
             <strong>To:</strong> {email.recipient}
           </div>
           <div style={{ textAlign: "right" }}>
             {new Date(email.date).toLocaleString()}
           </div>
        </div>
      </div>

      {/* Attachments */}
      {email.attachments && email.attachments.length > 0 && (
        <div style={{ padding: "10px 20px", background: "#f0f8ff", borderBottom: "1px solid #d6e4ff", display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <strong style={{ alignSelf: "center", fontSize: "0.9em" }}>📎 Attachments:</strong>
          {email.attachments.map((att: Attachment) => (
            <div 
              key={att.id}
              onClick={() => handleDownload(att)}
              style={{ 
                background: "white", padding: "5px 10px", borderRadius: "4px", border: "1px solid #ccc", cursor: "pointer", fontSize: "0.9em", display: "flex", alignItems: "center", gap: "5px" 
              }}
            >
              <span>{att.filename}</span>
              <span style={{ color: "#999", fontSize: "0.8em" }}>({Math.round(att.size / 1024)} KB)</span>
            </div>
          ))}
        </div>
      )}

      {/* Body */}
      <iframe 
        ref={iframeRef} 
        title="Email Content"
        style={{ flex: 1, border: "none", width: "100%", background: "white" }} 
        sandbox="allow-same-origin"
      />
    </div>
  );
}
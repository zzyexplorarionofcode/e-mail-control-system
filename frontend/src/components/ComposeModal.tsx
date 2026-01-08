import { useState, useEffect } from "react";
import { api } from "../api/client";

// Define what data we can pass in when opening the modal
export interface ComposeData {
  to?: string;
  subject?: string;
  body?: string;
}

interface Props {
  onClose: () => void;
  initialData?: ComposeData | null; // <--- NEW PROP
}

export default function ComposeModal({ onClose, initialData }: Props) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  
  // File State
  const [files, setFiles] = useState<File[]>([]);
  
  const [sending, setSending] = useState(false);

  // Pre-fill data when component mounts
  useEffect(() => {
    if (initialData) {
      if (initialData.to) setTo(initialData.to);
      if (initialData.subject) setSubject(initialData.subject);
      if (initialData.body) setBody(initialData.body);
    }
  }, [initialData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      // Convert FileList to Array
      setFiles(Array.from(e.target.files));
    }
  };

  const handleSend = async () => {
    setSending(true);
    try {
      await api.sendEmail(to, subject, body, files);
      alert("Sent!");
      onClose();
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
      background: "rgba(0,0,0,0.5)", display: "flex", justifyContent: "center", alignItems: "center",
      zIndex: 1000
    }}>
      <div style={{ background: "white", width: "600px", padding: "20px", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "10px", boxShadow: "0 4px 20px rgba(0,0,0,0.2)" }}>
        <h3>{initialData?.subject?.startsWith("Fwd") ? "Forward Message" : (initialData?.subject?.startsWith("Re") ? "Reply" : "New Message")}</h3>
        
        <input placeholder="To" value={to} onChange={e => setTo(e.target.value)} style={{padding: "8px", width: "100%", boxSizing: "border-box"}} />
        <input placeholder="Subject" value={subject} onChange={e => setSubject(e.target.value)} style={{padding: "8px", width: "100%", boxSizing: "border-box"}} />
        
        {/* Attachment Picker */}
        <div style={{background: "#f0f0f0", padding: "10px", borderRadius: "4px"}}>
          <input type="file" multiple onChange={handleFileChange} />
          {files.length > 0 && (
            <div style={{marginTop: "5px", fontSize: "0.85em", color: "#555"}}>
              Selected: {files.map(f => f.name).join(", ")}
            </div>
          )}
        </div>

        <textarea 
          placeholder="Write your message..." 
          rows={12} 
          value={body} 
          onChange={e => setBody(e.target.value)}
          style={{padding: "8px", fontFamily: "sans-serif", width: "100%", boxSizing: "border-box", resize: "vertical"}} 
        />
        
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button onClick={onClose} disabled={sending}>Cancel</button>
          <button onClick={handleSend} disabled={sending} style={{background: "#007acc", color: "white", border: "none", padding: "8px 16px", borderRadius: "4px", cursor: "pointer"}}>
            {sending ? "Sending..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}
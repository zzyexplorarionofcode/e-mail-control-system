import { EmailSummary } from "../types";

interface EmailListProps {
  emails: EmailSummary[];
  loading: boolean;
  onEmailClick: (id: number) => void;
  selectedEmailId: number | null;
}

export default function EmailList({ emails, loading, onEmailClick, selectedEmailId }: EmailListProps) {
  if (loading) return <div style={{ padding: "20px" }}>Loading emails...</div>;
  if (emails.length === 0) return <div style={{ padding: "20px", color: "#666" }}>No emails found.</div>;

  return (
    <div style={{ flex: 1, overflowY: "auto", background: "white" }}>
      {emails.map(email => {
        // Helper: Determine font weight based on read status
        const fontWeight = email.is_read ? "normal" : "bold";
        
        return (
          <div 
            key={email.id} 
            onClick={() => onEmailClick(email.id)} 
            style={{ 
              borderBottom: "1px solid #eee", 
              padding: "15px", 
              cursor: "pointer",
              // Background: Selected = Blueish Highlight, Unread = Light Blue, Read = White
              background: selectedEmailId === email.id ? "#e6f7ff" : (email.is_read ? "white" : "#f0f8ff"),
              // Left Border: Blue indicator if selected
              borderLeft: selectedEmailId === email.id ? "4px solid #1890ff" : "4px solid transparent"
            }}
          >
            {/* Header Row: Sender + Date */}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
              <span style={{ fontWeight: fontWeight, fontSize: "1rem", color: "#333" }}>
                {email.sender}
              </span>
              <span style={{ fontSize: "0.85em", color: "#666" }}>
                {new Date(email.date).toLocaleDateString()}
              </span>
            </div>

            {/* Subject Row */}
            <div style={{ fontWeight: fontWeight, marginBottom: "4px", fontSize: "0.95rem", color: "#222" }}>
              {email.subject || "(No Subject)"}
            </div>

            {/* Preview Row (Always normal weight, grey color) */}
            <div style={{ color: "#666", fontSize: "0.9em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {email.preview}
            </div>
          </div>
        );
      })}
    </div>
  );
}
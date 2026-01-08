import { useState } from "react";
import { api } from "../api/client";

interface Props {
  onLoginSuccess: () => void;
}

export default function Login({ onLoginSuccess }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  
  // IMAP Settings
  const [imapHost, setImapHost] = useState("imap.gmail.com"); 
  
  // SMTP Settings
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("587"); // Text input, convert to int later

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      // Parse port to number
      await api.login(email, password, imapHost, smtpHost, parseInt(smtpPort));
      onLoginSuccess();
    } catch (err) {
      setError("Login failed. Check credentials and Server settings.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "2rem", maxWidth: "450px", margin: "0 auto", fontFamily: "sans-serif" }}>
      <h2 style={{textAlign: "center"}}>Connect Account</h2>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
        
        {/* Credentials */}
        <div style={{background: "#f9f9f9", padding: "15px", borderRadius: "8px"}}>
            <label style={{display: "block", marginBottom: "5px", fontWeight: "bold"}}>Credentials</label>
            <input 
                style={{width: "100%", padding: "8px", marginBottom: "10px", boxSizing: "border-box"}}
                placeholder="Email (e.g. user@gmail.com)" 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                required
            />
            <input 
                type="password" 
                style={{width: "100%", padding: "8px", boxSizing: "border-box"}}
                placeholder="App Password" 
                value={password} 
                onChange={e => setPassword(e.target.value)} 
                required
            />
        </div>

        {/* Server Settings */}
        <div style={{display: "flex", gap: "10px"}}>
            {/* IMAP Column */}
            <div style={{flex: 1}}>
                <label style={{display: "block", marginBottom: "5px", fontSize: "0.9em"}}>Incoming (IMAP)</label>
                <input 
                    style={{width: "100%", padding: "8px", boxSizing: "border-box"}}
                    placeholder="imap.gmail.com" 
                    value={imapHost} 
                    onChange={e => setImapHost(e.target.value)} 
                    required
                />
            </div>
            
            {/* SMTP Column */}
            <div style={{flex: 1}}>
                <label style={{display: "block", marginBottom: "5px", fontSize: "0.9em"}}>Outgoing (SMTP)</label>
                <input 
                    style={{width: "100%", padding: "8px", boxSizing: "border-box", marginBottom: "5px"}}
                    placeholder="smtp.gmail.com" 
                    value={smtpHost} 
                    onChange={e => setSmtpHost(e.target.value)} 
                    required
                />
                <input 
                    style={{width: "100%", padding: "8px", boxSizing: "border-box"}}
                    placeholder="Port (587)" 
                    value={smtpPort} 
                    onChange={e => setSmtpPort(e.target.value)} 
                    required
                />
            </div>
        </div>

        <button 
            type="submit" 
            disabled={loading}
            style={{marginTop: "10px", padding: "12px", cursor: "pointer", background: "#007acc", color: "white", border: "none", borderRadius: "4px", fontSize: "1rem"}}
        >
            {loading ? "Connecting..." : "Login"}
        </button>
      </form>
      {error && <p style={{ color: "red", marginTop: "10px", textAlign: "center" }}>{error}</p>}
    </div>
  );
}
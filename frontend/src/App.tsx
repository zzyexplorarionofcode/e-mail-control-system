import { useEffect, useState, useCallback } from "react";
import { api } from "./api/client";
import Login from "./components/Login";
import Sidebar from "./components/Sidebar";
import EmailList from "./components/EmailList";
import EmailDetail from "./components/EmailDetail";
import ComposeModal from "./components/ComposeModal";
import { ComposeData } from "./components/ComposeModal";
import { Folder, EmailSummary } from "./types";

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  
  // Data State
  const [folders, setFolders] = useState<Folder[]>([]);
  const [emails, setEmails] = useState<EmailSummary[]>([]);
  
  // UI Selection State
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [selectedEmailId, setSelectedEmailId] = useState<number | null>(null);
  const [fullEmail, setFullEmail] = useState<any>(null); // Detail view data

  // Loading/Modal State
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // UI State
  const [showCompose, setShowCompose] = useState(false);
  const [composeData, setComposeData] = useState<ComposeData | null>(null);

  // Helper: Fetch emails for a specific folder
  const fetchEmails = useCallback(async (folderId: number | null, query: string = "") => {
    setLoadingEmails(true);
    try {
      // If searching, we might ignore folderId or keep it, depending on backend logic.
      // Our backend filters by BOTH if both are sent.
      const idToUse = folderId || (folders.length > 0 ? folders[0].id : undefined);
      
      // If we are searching, we usually want to search ALL folders or current folder.
      // For this simple version, let's search in the CURRENT folder.
      const data = await api.getEmails(idToUse, query);
      setEmails(data);
    } catch (error) {
      console.error("Error fetching emails:", error);
    } finally {
      setLoadingEmails(false);
    }
  }, [folders]);

  // 1. Initial Load (Folders only)
  useEffect(() => {
    if (isLoggedIn) {
      loadFolders();
    }
  }, [isLoggedIn]);

  // 2. Load Emails when Folder Selection Changes
  useEffect(() => {
    if (selectedFolderId) {
      setSelectedEmailId(null);
      setFullEmail(null);
      fetchEmails(selectedFolderId, "");
    }
  }, [selectedFolderId, fetchEmails]);

  // 3. Load Full Email Content when Email Selection Changes
  useEffect(() => {
    if (selectedEmailId) {
      api.getEmailDetail(selectedEmailId).then(data => {
        setFullEmail(data);
        
        // NEW: Mark as read if it isn't already
        if (!data.is_read) {
            api.markAsRead(selectedEmailId).then(() => {
                // Update local list state to reflect the change visually (remove bold)
                setEmails(prev => prev.map(e => 
                    e.id === selectedEmailId ? { ...e, is_read: true } : e
                ));
            });
        }
      }).catch(console.error);
    } else {
      setFullEmail(null);
    }
  }, [selectedEmailId]);

  const loadFolders = async () => {
    try {
      const list = await api.getFolders();
      setFolders(list);
      // Auto-select INBOX if nothing selected
      if (!selectedFolderId) {
        const inbox = list.find(f => f.name.toUpperCase() === "INBOX");
        if (inbox) setSelectedFolderId(inbox.id);
      }
    } catch (e) {
      console.error("Failed to load folders", e);
    }
  };

  const handleRefresh = async () => {
    setIsSyncing(true);
    try {
      await api.sync(); 
      await loadFolders();
      if (selectedFolderId) await fetchEmails(selectedFolderId);
      
      // Delayed fetch to catch background sync results
      setTimeout(() => {
        if (selectedFolderId) fetchEmails(selectedFolderId);
        setIsSyncing(false);
      }, 3000);
    } catch (e) {
      setIsSyncing(false);
    }
  };

  const handleComposeOpen = () => {
    setComposeData(null); // Clear data for new email
    setShowCompose(true);
  };

  const handleReply = (email: any) => {
    const replyBody = `\n\n\n--- Original Message ---\nFrom: ${email.sender}\nSent: ${new Date(email.date).toLocaleString()}\nSubject: ${email.subject}\n\n${email.body_text || ""}`;
    
    setComposeData({
      to: email.sender, // Reply to sender
      subject: email.subject.startsWith("Re:") ? email.subject : `Re: ${email.subject}`,
      body: replyBody
    });
    setShowCompose(true);
  };

  const handleForward = (email: any) => {
    const fwdBody = `\n\n\n--- Forwarded Message ---\nFrom: ${email.sender}\nSent: ${new Date(email.date).toLocaleString()}\nSubject: ${email.subject}\n\n${email.body_text || ""}`;

    setComposeData({
      to: "", // Forwarding requires new recipient
      subject: email.subject.startsWith("Fwd:") ? email.subject : `Fwd: ${email.subject}`,
      body: fwdBody
    });
    setShowCompose(true);
  };

  // Handle Search UI Action
  const handleSearch = (query: string) => {
    fetchEmails(selectedFolderId, query);
  };

  // Handle Delete UI Action
  const handleDelete = async (emailId: number) => {
      try {
          await api.deleteEmail(emailId);
          // Remove from local list immediately
          setEmails(prev => prev.filter(e => e.id !== emailId));
          // Close detail view
          setSelectedEmailId(null);
          setFullEmail(null);
      } catch (e) {
          alert("Failed to delete email");
      }
  };

  const handleMove = async (targetFolderId: number) => {
    if (!selectedEmailId) return;
    try {
        await api.moveEmail(selectedEmailId, targetFolderId);
        // Remove from current list
        setEmails(prev => prev.filter(e => e.id !== selectedEmailId));
        // Close view
        setSelectedEmailId(null);
        setFullEmail(null);
    } catch (e) {
        alert("Failed to move email");
    }
  };

  if (!isLoggedIn) {
    return <Login onLoginSuccess={() => setIsLoggedIn(true)} />;
  }

  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "sans-serif" }}>
      {/* 1. Sidebar */}
      <Sidebar 
        folders={folders}
        selectedFolderId={selectedFolderId}
        onSelectFolder={setSelectedFolderId}
        onRefresh={handleRefresh}
        onCompose={handleComposeOpen}
        onSearch={handleSearch}
      />

      {/* 2. Main Content Area (List + Detail) */}
      <div style={{ flex: 1, display: "flex", flexDirection: "row", overflow: "hidden" }}>
        
        {/* Email List Column */}
        <div style={{ 
          width: selectedEmailId ? "350px" : "100%", 
          flex: selectedEmailId ? "none" : 1, 
          borderRight: "1px solid #ddd", 
          display: "flex", 
          flexDirection: "column" 
        }}>
           {isSyncing && <div style={{background: "#fff3cd", padding: "5px", fontSize: "0.9em"}}>Syncing...</div>}
           
           <EmailList 
             emails={emails} 
             loading={loadingEmails && !isSyncing} 
             onEmailClick={setSelectedEmailId} 
             selectedEmailId={selectedEmailId} 
           />
        </div>

        {/* 3. Detail Column (Only visible if email selected) */}
        {selectedEmailId && fullEmail && (
          <div style={{ flex: 1, height: "100%", overflow: "hidden" }}>
            <EmailDetail 
              email={fullEmail}
              folders={folders} // <--- Pass folders
              onClose={() => setSelectedEmailId(null)} 
              onReply={() => handleReply(fullEmail)}
              onForward={() => handleForward(fullEmail)}
              onDelete={() => handleDelete(fullEmail.id)}
              onMove={handleMove} // <--- Pass handler
            />
          </div>
        )}
        
        {selectedEmailId && !fullEmail && (
           <div style={{ flex: 1, padding: "20px" }}>Loading content...</div>
        )}
      </div>

      {/* Compose Modal Popup */}
      {showCompose && (
        <ComposeModal 
            onClose={() => setShowCompose(false)} 
            initialData={composeData} // Pass the data
        />
      )}
    </div>
  );
}

export default App;
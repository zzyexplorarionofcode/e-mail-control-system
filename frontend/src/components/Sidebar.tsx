import { useState } from "react";
import { Folder } from "../types";

interface SidebarProps {
  folders: Folder[];
  selectedFolderId: number | null;
  onSelectFolder: (id: number) => void;
  onRefresh: () => void;
  onCompose: () => void;
  onSearch: (query: string) => void; // <--- New Prop
}

export default function Sidebar({ folders, selectedFolderId, onSelectFolder, onRefresh, onCompose, onSearch }: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchQuery);
  };

  return (
    <div style={{ width: "250px", borderRight: "1px solid #ccc", background: "#f5f5f5", display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "15px", borderBottom: "1px solid #ddd", display: "flex", flexDirection: "column", gap: "10px" }}>
        
        <button onClick={onCompose} style={{ width: "100%", padding: "10px", background: "#007acc", color: "white", border: "none", borderRadius: "4px", fontWeight: "bold", cursor: "pointer" }}>
          ✏️ Compose
        </button>

        <button onClick={onRefresh} style={{ width: "100%", padding: "8px", background: "white", border: "1px solid #ccc", borderRadius: "4px", cursor: "pointer" }}>
          🔄 Sync Mail
        </button>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} style={{ display: "flex" }}>
            <input 
                placeholder="Search..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ flex: 1, padding: "6px", border: "1px solid #ccc", borderRadius: "4px 0 0 4px", outline: "none" }}
            />
            <button type="submit" style={{ padding: "6px", background: "#ddd", border: "1px solid #ccc", borderLeft: "none", borderRadius: "0 4px 4px 0", cursor: "pointer" }}>
                🔍
            </button>
        </form>

      </div>
      
      {/* Folders ... */}
      <div style={{ overflowY: "auto", flex: 1 }}>
        {folders.map(f => (
          <div 
            key={f.id} 
            onClick={() => onSelectFolder(f.id)}
            style={{ 
              padding: "10px 15px", 
              cursor: "pointer", 
              background: selectedFolderId === f.id ? "#e0e0e0" : "transparent",
              fontWeight: selectedFolderId === f.id ? "bold" : "normal"
            }}
          >
            {f.name}
          </div>
        ))}
      </div>
    </div>
  );
}
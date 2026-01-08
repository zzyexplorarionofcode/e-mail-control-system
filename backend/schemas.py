from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

# --- Attachment Schema ---
class Attachment(BaseModel):
    id: int
    filename: str
    content_type: Optional[str]
    size: int

    class Config:
        from_attributes = True

# --- Folder Schema ---
class Folder(BaseModel):
    id: int
    name: str
    path: str
    class Config:
        from_attributes = True

# --- Email Schemas ---
class EmailSummary(BaseModel):
    id: int
    subject: Optional[str] = "(No Subject)"
    sender: str
    date: datetime
    is_read: bool
    has_attachments: bool
    folder_id: int
    preview: Optional[str] = None
    class Config:
        from_attributes = True

# Updated Detail View to include attachments
class EmailDetail(EmailSummary):
    recipient: str
    body_html: Optional[str]
    body_text: Optional[str]
    attachments: List[Attachment] = [] # <--- NEW FIELD
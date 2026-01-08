from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks, File, UploadFile, Form
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import or_
from sqlalchemy.orm import Session
from typing import List
from fastapi import BackgroundTasks, Request
from imap_service import ImapSyncService
from smtp_service import SmtpService
from pydantic import BaseModel
import os

import models, schemas
from database import SessionLocal, engine
# In oder to also be able to send emails, the class has to be changed.
"""class EmailSendRequest(BaseModel):
    to: str
    subject: str
    body: str"""


# Temporary Global Settings (In a real app, store this in DB or Keyring)
# USER SETTINGS STORAGE
USER_CREDENTIALS = {
    "email": None,
    "password": None,
    "host": "mail.routing.net",
    "smtp_host": "mail.routing.net",
    "smtp_port": 587
}

# Create DB Tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Python Email Client Backend")

# Allow the Frontend (running on port 1420 for Tauri or 3000 for React) to talk to us
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # For dev, allow all. In prod, strict this to ["http://localhost"]
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Dependency to get DB session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# --- ENDPOINTS ---

@app.get("/health")
def health_check():
    """Heartbeat for the Frontend to know Backend is ready"""
    return {"status": "ready"}

@app.get("/folders", response_model=List[schemas.Folder])
def get_folders(db: Session = Depends(get_db)):
    return db.query(models.Folder).all()

@app.get("/emails", response_model=List[schemas.EmailSummary])
def get_emails(
    folder_id: int = None, 
    search: str = None, # <--- New Param
    skip: int = 0, 
    limit: int = 50, 
    db: Session = Depends(get_db)
):
    query = db.query(models.Email)
    
    # 1. Filter by Folder (if provided)
    if folder_id:
        query = query.filter(models.Email.folder_id == folder_id)
    
    # 2. Filter by Search (Subject, Sender, or Body Text)
    if search:
        search_term = f"%{search}%"
        query = query.filter(or_(
            models.Email.subject.ilike(search_term),
            models.Email.sender.ilike(search_term),
            models.Email.body_text.ilike(search_term)
        ))
    
    return query.order_by(models.Email.date.desc()).offset(skip).limit(limit).all()

@app.get("/emails/{email_id}", response_model=schemas.EmailDetail)
def get_email_detail(email_id: int, db: Session = Depends(get_db)):
    email = db.query(models.Email).filter(models.Email.id == email_id).first()
    if not email:
        raise HTTPException(status_code=404, detail="Email not found")
    return email

@app.post("/settings/login")
def login(payload: dict):
    """
    Payload: { 
        "email": "...", 
        "password": "...", 
        "host": "imap...", 
        "smtp_host": "smtp...", 
        "smtp_port": 587 
    }
    """
    db = SessionLocal() 
    # Verify IMAP credentials first (we assume if IMAP works, password is good)
    service = ImapSyncService(db, payload['email'], payload['password'], payload.get('host', 'imap.gmail.com'))
    
    success = service.connect()
    service.close()
    db.close()

    if success:
        USER_CREDENTIALS["email"] = payload['email']
        USER_CREDENTIALS["password"] = payload['password']
        USER_CREDENTIALS["host"] = payload.get('host', 'imap.gmail.com')
        # Store SMTP settings
        USER_CREDENTIALS["smtp_host"] = payload.get('smtp_host', 'smtp.gmail.com')
        USER_CREDENTIALS["smtp_port"] = int(payload.get('smtp_port', 587))
        
        return {"status": "success", "message": "Logged in successfully"}
    else:
        raise HTTPException(status_code=401, detail="Invalid credentials or IMAP disabled")

def background_sync_task():
    """The function that runs in the background"""
    if not USER_CREDENTIALS["email"]:
        print("Skipping sync: No credentials")
        return

    db = SessionLocal()
    print("Starting background sync...")
    service = ImapSyncService(db, USER_CREDENTIALS["email"], USER_CREDENTIALS["password"], USER_CREDENTIALS["host"])
    
    if service.connect():
        # 1. Sync Folder Structure first
        service.sync_folders()
        
        # 2. Get all folders from DB
        folders = db.query(models.Folder).all()
        
        # 3. Loop through them and sync emails
        for folder in folders:
            # Skip "All Mail" in Gmail to avoid duplicates (optional but recommended)
            if "[Gmail]/All Mail" in folder.path:
                continue
                
            print(f"Syncing folder: {folder.name}...")
            # Sync recent 15 emails per folder
            service.sync_emails_in_folder(folder.path, limit=15)
        
        service.close()
    
    db.close()
    print("Sync finished.")

@app.post("/sync/refresh")
def refresh_mail(background_tasks: BackgroundTasks):
    """
    Frontend calls this to trigger a sync.
    Returns immediately, sync happens in background.
    """
    background_tasks.add_task(background_sync_task)
    return {"status": "accepted", "message": "Sync started in background"}

@app.post("/emails/send")
async def send_email(
    to: str = Form(...),
    subject: str = Form(...),
    body: str = Form(...),
    files: List[UploadFile] = File(None)
):
    if not USER_CREDENTIALS["email"]:
        raise HTTPException(status_code=401, detail="Not logged in")

    # 1. Send via SMTP
    smtp_service = SmtpService(
        USER_CREDENTIALS["email"], 
        USER_CREDENTIALS["password"],
        smtp_server=USER_CREDENTIALS["smtp_host"],
        smtp_port=USER_CREDENTIALS["smtp_port"]
    )
    
    # Process files...
    attachment_data = []
    if files:
        for file in files:
            content = await file.read()
            attachment_data.append((file.filename, content))
    
    # Send returns (success, RESULT) - result is either error message OR raw bytes
    success, result = smtp_service.send_email(to, subject, body, attachment_data)
    
    if not success:
        raise HTTPException(status_code=500, detail=result)
    
    # 2. If sent successfully, save copy to IMAP "Sent" folder
    try:
        raw_bytes = result # In case of success, result is bytes
        
        # We need a new IMAP connection just for this action
        db = SessionLocal()
        imap_service = ImapSyncService(
            db, 
            USER_CREDENTIALS["email"], 
            USER_CREDENTIALS["password"], 
            USER_CREDENTIALS["host"]
        )
        
        if imap_service.connect():
            imap_service.append_email(raw_bytes)
            imap_service.close()
        db.close()
        
    except Exception as e:
        print(f"Warning: Email sent but failed to save to Sent folder: {e}")
        # We do NOT raise an error here, because the email WAS sent. 
        # We just log the warning.

    return {"status": "success", "message": "Email sent"}

@app.get("/attachments/{attachment_id}")
def download_attachment(attachment_id: int, db: Session = Depends(get_db)):
    att = db.query(models.Attachment).filter(models.Attachment.id == attachment_id).first()
    if not att or not os.path.exists(att.file_path):
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        path=att.file_path, 
        filename=att.filename, 
        media_type=att.content_type
    )

@app.delete("/emails/{email_id}")
def delete_email(email_id: int, db: Session = Depends(get_db)):
    # 1. Get email from DB to find its IMAP UID and Folder
    email_obj = db.query(models.Email).filter(models.Email.id == email_id).first()
    if not email_obj:
        raise HTTPException(status_code=404, detail="Email not found")
    
    folder = db.query(models.Folder).filter(models.Folder.id == email_obj.folder_id).first()
    
    # 2. Connect to IMAP and Delete
    if USER_CREDENTIALS["email"]:
        service = ImapSyncService(
            db, 
            USER_CREDENTIALS["email"], 
            USER_CREDENTIALS["password"], 
            USER_CREDENTIALS["host"]
        )
        if service.connect():
            service.delete_email(folder.path, str(email_obj.imap_uid))
            service.close()
    
    # 3. Delete from Local DB
    # We must delete attachments first due to foreign keys (or let cascade handle it if configured, but manual is safer)
    db.query(models.Attachment).filter(models.Attachment.email_id == email_id).delete()
    db.delete(email_obj)
    db.commit()
    
    return {"status": "success", "message": "Email deleted"}

# ... imports ...

# Mark as Read Endpoint
@app.put("/emails/{email_id}/read")
def mark_email_read(email_id: int, db: Session = Depends(get_db)):
    email_obj = db.query(models.Email).filter(models.Email.id == email_id).first()
    if not email_obj: raise HTTPException(status_code=404)
    
    # 1. Update Local DB immediately (Optimistic UI)
    email_obj.is_read = True
    db.commit()
    
    # 2. Update IMAP
    if USER_CREDENTIALS["email"]:
        folder = db.query(models.Folder).filter(models.Folder.id == email_obj.folder_id).first()
        service = ImapSyncService(db, USER_CREDENTIALS["email"], USER_CREDENTIALS["password"], USER_CREDENTIALS["host"])
        if service.connect():
            service.mark_as_read(folder.path, str(email_obj.imap_uid))
            service.close()
            
    return {"status": "success"}

# Move Email Endpoint
class MoveEmailRequest(BaseModel):
    target_folder_id: int

@app.post("/emails/{email_id}/move")
def move_email(email_id: int, payload: MoveEmailRequest, db: Session = Depends(get_db)):
    email_obj = db.query(models.Email).filter(models.Email.id == email_id).first()
    if not email_obj: raise HTTPException(status_code=404)

    src_folder = db.query(models.Folder).filter(models.Folder.id == email_obj.folder_id).first()
    target_folder = db.query(models.Folder).filter(models.Folder.id == payload.target_folder_id).first()
    
    if not target_folder: raise HTTPException(status_code=404, detail="Target folder not found")

    # 1. Perform IMAP Move
    if USER_CREDENTIALS["email"]:
        service = ImapSyncService(db, USER_CREDENTIALS["email"], USER_CREDENTIALS["password"], USER_CREDENTIALS["host"])
        if service.connect():
            success, msg = service.move_email(src_folder.path, target_folder.path, str(email_obj.imap_uid))
            service.close()
            if not success:
                raise HTTPException(status_code=500, detail=msg)
    
    # 2. Update Local DB
    # We simply update the folder_id. 
    # Note: Technically the UID changes on the server after a move, 
    # but for V1 we just move it locally. The next Sync will fix the UIDs.
    email_obj.folder_id = target_folder.id
    db.commit()

    return {"status": "success"}

if __name__ == "__main__":
    import uvicorn
    # 127.0.0.1 is safer than 0.0.0.0 for local apps
    uvicorn.run(app, host="127.0.0.1", port=8000)
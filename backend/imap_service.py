import imaplib
import email
from email.header import decode_header
import datetime
from datetime import timezone
from sqlalchemy.orm import Session
from bs4 import BeautifulSoup
import models
import os
import uuid # For safe filenames
import sys

if getattr(sys, 'frozen', False):
    base_dir = os.path.join(os.environ['LOCALAPPDATA'], 'MailClient')
else:
    base_dir = os.path.dirname(os.path.abspath(__file__))

ATTACHMENT_DIR = os.path.join(base_dir, "storage_attachments")

if not os.path.exists(ATTACHMENT_DIR):
    os.makedirs(ATTACHMENT_DIR)

    
class ImapSyncService:
    def __init__(self, db: Session, email_user: str, email_pass: str, imap_server: str = "imap.gmail.com"):
        self.db = db
        self.email_user = email_user
        self.email_pass = email_pass
        self.imap_server = imap_server
        self.mail = None

    def connect(self):
        try:
            self.mail = imaplib.IMAP4_SSL(self.imap_server)
            self.mail.login(self.email_user, self.email_pass)
            return True
        except Exception as e:
            print(f"Connection failed: {e}")
            return False

    def close(self):
        if self.mail:
            try:
                self.mail.close()
            except: pass
            self.mail.logout()

    def sanitize_html(self, html_content: str) -> str:
        if not html_content: return ""
        soup = BeautifulSoup(html_content, "html.parser")
        for tag in soup(["script", "iframe", "object", "embed", "link", "style"]):
            tag.decompose()
        for tag in soup.find_all(True):
            attrs = dict(tag.attrs)
            for attr_name, attr_value in attrs.items():
                if attr_name.lower().startswith("on") or "javascript:" in str(attr_value).lower():
                    del tag.attrs[attr_name]
        return str(soup)

    def _decode_str(self, header_value) -> str:
        if not header_value: return ""
        decoded_list = decode_header(header_value)
        text_parts = []
        for bytes_content, charset in decoded_list:
            if isinstance(bytes_content, bytes):
                try:
                    text_parts.append(bytes_content.decode(charset or "utf-8"))
                except:
                    text_parts.append(bytes_content.decode("utf-8", errors="ignore"))
            else:
                text_parts.append(str(bytes_content))
        return "".join(text_parts)

    def sync_folders(self):
        """Fetches folder list from server and updates DB."""
        if not self.mail:
            print("Sync Error: Not connected.")
            return

        status, folders = self.mail.list()
        if status != "OK":
            return

        # 1. Setup Tracking
        existing_folders = self.db.query(models.Folder).all()
        existing_paths = {f.path for f in existing_folders}
        seen_in_this_run = set()

        for folder_bytes in folders:
            if not folder_bytes: continue
            
            folder_str = folder_bytes.decode("utf-8")
            
            # --- CORRECTED PARSING LOGIC ---
            path = ""
            if '"' in folder_str:
                # Split by quote. 
                # Case A: ... "/" Trash   -> [..., '/', ' Trash'] (Last part has text)
                # Case B: ... "/" "Trash" -> [..., '/', ' ', 'Trash', ''] (Last part empty)
                parts = folder_str.split('"')
                
                # Check the last part first
                if parts[-1].strip(): 
                    path = parts[-1].strip() # Case A
                elif len(parts) >= 2 and parts[-2].strip():
                    path = parts[-2].strip() # Case B
                else:
                    continue # Couldn't parse
            else:
                # No quotes at all: (\Flags) / Trash
                path = folder_str.split(' ')[-1].strip()

            # Remove potential leftover quotes (just in case)
            path = path.replace('"', '').strip()

            # --- Filtering ---
            # Extract simple name (everything after the last /)
            name = path.split('/')[-1]

            if name == "" or path == "/":
                continue
            
            if path in seen_in_this_run:
                continue
            seen_in_this_run.add(path)

            # --- Save to DB ---
            if path not in existing_paths:
                parent_path = None
                if "/" in path:
                    parent_path = path.rsplit('/', 1)[0]
                
                print(f"Adding Folder: {name} (Path: {path})") # Success Confirmation
                new_folder = models.Folder(name=name, path=path, parent_path=parent_path)
                self.db.add(new_folder)
                existing_paths.add(path)
        
        try:
            self.db.commit()
        except Exception as e:
            print(f"Error saving folders: {e}")
            self.db.rollback()

    def sync_emails_in_folder(self, folder_path: str, limit: int = 20):
        if not self.mail: return

        # Handle folder names with spaces
        status, _ = self.mail.select(f'"{folder_path}"' if " " in folder_path else folder_path, readonly=True)
        if status != "OK": return

        status, messages = self.mail.uid('search', None, "ALL")
        if status != "OK": return

        uids = messages[0].split()
        uids_to_fetch = uids[-limit:]

        folder_obj = self.db.query(models.Folder).filter_by(path=folder_path).first()
        if not folder_obj: return

        for uid_bytes in uids_to_fetch:
            uid_str = uid_bytes.decode('utf-8')
            exists = self.db.query(models.Email).filter_by(imap_uid=uid_str, folder_id=folder_obj.id).first()
            if exists: continue

            print(f"Downloading email UID: {uid_str}")
            res, msg_data = self.mail.uid('fetch', uid_bytes, '(RFC822)')
            raw_email = msg_data[0][1]
            msg = email.message_from_bytes(raw_email)

            subject = self._decode_str(msg["Subject"])
            sender = self._decode_str(msg["From"])
            to = self._decode_str(msg["To"])
            msg_id = msg["Message-ID"]

            date_tuple = email.utils.parsedate_tz(msg["Date"])
            if date_tuple:
                local_date = datetime.datetime.fromtimestamp(email.utils.mktime_tz(date_tuple))
            else:
                local_date = datetime.datetime.now()

            # --- CONTENT PARSING ---
            body_text = ""
            body_html = ""
            attachments_found = []

            for part in msg.walk():
                content_type = part.get_content_type()
                content_disposition = str(part.get("Content-Disposition"))

                # 1. Attachment Detection
                if "attachment" in content_disposition:
                    filename = part.get_filename()
                    if filename:
                        filename = self._decode_str(filename)
                        payload = part.get_payload(decode=True)
                        if payload:
                            # Save to disk
                            # Generate unique filename to avoid collisions
                            safe_name = f"{uuid.uuid4()}_{filename}"
                            file_path = os.path.join(ATTACHMENT_DIR, safe_name)
                            
                            with open(file_path, "wb") as f:
                                f.write(payload)
                            
                            attachments_found.append({
                                "filename": filename,
                                "file_path": file_path,
                                "content_type": content_type,
                                "size": len(payload)
                            })
                    continue

                # 2. Body Detection
                try:
                    payload = part.get_payload(decode=True)
                    if not payload: continue
                    text_content = payload.decode(errors="ignore")
                    
                    if content_type == "text/plain" and "attachment" not in content_disposition:
                        body_text += text_content
                    elif content_type == "text/html" and "attachment" not in content_disposition:
                        body_html += text_content
                except: pass
            
            # Fallback for non-multipart
            if not body_text and not body_html and not msg.is_multipart():
                 # ... (Simple payload handling) ...
                 pass

            # Save Email
            new_email = models.Email(
                message_id=msg_id,
                imap_uid=uid_str,
                subject=subject,
                sender=sender,
                recipient=to,
                date=local_date,
                body_text=body_text,
                body_html=self.sanitize_html(body_html) if body_html else "",
                has_attachments=len(attachments_found) > 0,
                folder_id=folder_obj.id
            )
            self.db.add(new_email)
            self.db.commit() # Commit to get the email ID

            # Save Attachments
            for att in attachments_found:
                db_att = models.Attachment(
                    email_id=new_email.id,
                    filename=att["filename"],
                    content_type=att["content_type"],
                    file_path=att["file_path"],
                    size=att["size"]
                )
                self.db.add(db_att)
            
            self.db.commit()
    
    def delete_email(self, folder_path: str, imap_uid: str):
        """
        Marks an email as \Deleted on the server.
        Note: Some servers require EXPUNGE to actually remove it.
        """
        if not self.mail:
            return False, "Not connected"

        try:
            # Select folder (Read-Write mode)
            self.mail.select(f'"{folder_path}"' if " " in folder_path else folder_path)
            
            # Send command
            # UID STORE <uid> +FLAGS (\Deleted)
            self.mail.uid('STORE', imap_uid, '+FLAGS', '(\\Deleted)')
            
            # Permanently remove deleted items (Expunge)
            self.mail.expunge()
            
            return True, "Deleted"
        except Exception as e:
            print(f"Delete error: {e}")
            return False, str(e)
        
    def mark_as_read(self, folder_path: str, imap_uid: str):
        if not self.mail: return False
        try:
            self.mail.select(f'"{folder_path}"' if " " in folder_path else folder_path)
            # Add the \Seen flag
            self.mail.uid('STORE', imap_uid, '+FLAGS', '(\\Seen)')
            return True
        except Exception as e:
            print(f"Mark read error: {e}")
            return False

    def move_email(self, src_folder_path: str, target_folder_path: str, imap_uid: str):
        if not self.mail: return False, "Not connected"
        try:
            self.mail.select(f'"{src_folder_path}"' if " " in src_folder_path else src_folder_path)
            
            # 1. COPY to destination
            result = self.mail.uid('COPY', imap_uid, f'"{target_folder_path}"' if " " in target_folder_path else target_folder_path)
            if result[0] != 'OK':
                return False, "Copy failed"
            
            # 2. Mark as Deleted in source (Standard Move behavior)
            self.mail.uid('STORE', imap_uid, '+FLAGS', '(\\Deleted)')
            self.mail.expunge()
            
            return True, "Moved"
        except Exception as e:
            print(f"Move error: {e}")
            return False, str(e)
        
    def get_sent_folder(self):
        """Try to guess the 'Sent' folder name."""
        # Common names for Sent folder
        candidates = ["Sent", "Sent Items", "[Gmail]/Sent Mail", "Gesendet", "Sent Messages"]
        
        # Check against DB first
        for name in candidates:
            folder = self.db.query(models.Folder).filter(models.Folder.path.ilike(name)).first()
            if folder:
                return folder.path
        
        # Fallback: check if any path contains "Sent"
        folder = self.db.query(models.Folder).filter(models.Folder.path.ilike("%Sent%")).first()
        if folder:
            return folder.path
            
        return "Sent" # Default fallback

    def append_email(self, raw_email_bytes: bytes):
        """Uploads a sent email to the Sent folder."""
        if not self.mail: return False
        
        sent_folder = self.get_sent_folder()
        print(f"Saving sent email to: {sent_folder}")
        
        try:
            # IMAP append command: append(mailbox, flags, date_time, message)
            # We set the \Seen flag because we wrote it ourselves.
            self.mail.append(
                f'"{sent_folder}"' if " " in sent_folder else sent_folder, 
                '(\\Seen)', 
                imaplib.Time2Internaldate(datetime.datetime.now(timezone.utc)), # Make it UTC aware
                raw_email_bytes
            )
            return True
        except Exception as e:
            print(f"Append Error: {e}")
            return False
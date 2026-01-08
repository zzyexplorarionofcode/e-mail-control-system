from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from database import Base
import datetime

class Email(Base):
    __tablename__ = "emails"

    id = Column(Integer, primary_key=True, index=True)
    message_id = Column(String, index=True)
    imap_uid = Column(Integer)
    subject = Column(String, index=True)
    sender = Column(String, index=True)
    recipient = Column(String)
    date = Column(DateTime, default=datetime.datetime.utcnow)
    body_text = Column(Text)
    body_html = Column(Text)
    has_attachments = Column(Boolean, default=False)
    is_read = Column(Boolean, default=False)
    
    folder_id = Column(Integer, ForeignKey("folders.id"))
    folder = relationship("Folder", back_populates="emails")
    
    # NEW RELATIONSHIP
    attachments = relationship("Attachment", back_populates="email")

class Folder(Base):
    __tablename__ = "folders"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    path = Column(String, unique=True)
    parent_path = Column(String, nullable=True)
    emails = relationship("Email", back_populates="folder")

# NEW TABLE
class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    email_id = Column(Integer, ForeignKey("emails.id"))
    filename = Column(String)
    content_type = Column(String)
    file_path = Column(String) # Where it is stored on disk
    size = Column(Integer)

    email = relationship("Email", back_populates="attachments")
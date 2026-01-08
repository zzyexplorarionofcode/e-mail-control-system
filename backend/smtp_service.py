import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders
import os

class SmtpService:
    def __init__(self, email_user: str, email_pass: str, smtp_server: str = "smtp.gmail.com", smtp_port: int = 587):
        self.email_user = email_user
        self.email_pass = email_pass
        self.smtp_server = smtp_server
        self.smtp_port = smtp_port

    # Updated signature to accept a list of file objects
    def send_email(self, to_email: str, subject: str, body: str, attachments: list = None):
        try:
            # 1. Handle Multiple Recipients
            # Replace semicolons with commas, then split into a clean list
            # Input: "user1@test.com; user2@test.com" -> ["user1@test.com", "user2@test.com"]
            recipient_list = [addr.strip() for addr in to_email.replace(";", ",").split(",") if addr.strip()]
            # The MIME header expects a comma-separated string
            display_to = ", ".join(recipient_list)

            msg = MIMEMultipart()
            msg["From"] = self.email_user
            msg["To"] = display_to
            msg["Subject"] = subject

            msg.attach(MIMEText(body, "plain"))

            # --- Attachment Logic ---
            if attachments:
                for file_data in attachments:
                    # file_data is a tuple: (filename, binary_content)
                    filename, content = file_data
                    
                    part = MIMEBase("application", "octet-stream")
                    part.set_payload(content)
                    
                    # Encode to base64 (standard for email)
                    encoders.encode_base64(part)
                    
                    part.add_header(
                        "Content-Disposition",
                        f"attachment; filename= {filename}",
                    )
                    msg.attach(part)

            # Connect & Send
            server = smtplib.SMTP(self.smtp_server, self.smtp_port)
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(self.email_user, self.email_pass)
            text = msg.as_string()
            server.sendmail(self.email_user, recipient_list, text)
            server.quit()
            
            return True, msg.as_bytes() 
        except Exception as e:
            print(f"SMTP Error: {e}")
            return False, str(e)
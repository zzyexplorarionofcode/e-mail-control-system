from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
import sys

# 1. Determine the AppData path
if getattr(sys, 'frozen', False):
    # If running as a compiled .exe
    app_data_dir = os.path.join(os.environ['LOCALAPPDATA'], 'MailClient')
else:
    # If running in development
    app_data_dir = os.path.dirname(os.path.abspath(__file__))

# 2. Ensure the directory exists
if not os.path.exists(app_data_dir):
    os.makedirs(app_data_dir)

# 3. Set the DB path
db_path = os.path.join(app_data_dir, "local_mail.db")
SQLALCHEMY_DATABASE_URL = f"sqlite:///{db_path}"

# 4. Connect
engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()
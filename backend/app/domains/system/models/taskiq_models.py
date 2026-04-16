from datetime import datetime
from typing import Any

from sqlalchemy import Column, JSON
from sqlmodel import Field, SQLModel, create_engine, Session, select

class TaskDeadLetter(SQLModel, table=True):
    """
    [STABILITY] Persistent Dead Letter Queue for TaskIQ.
    
    Stores tasks that have failed all retry attempts.
    """
    __tablename__ = "task_dead_letter"

    id: int | None = Field(default=None, primary_key=True)
    task_id: str = Field(index=True)
    task_name: str = Field(index=True)
    args: dict[str, Any] = Field(sa_column=Column(JSON))
    kwargs: dict[str, Any] = Field(sa_column=Column(JSON))
    exception: str
    traceback: str | None = None
    failed_at: datetime = Field(default_factory=datetime.utcnow)
    retries_exhausted: bool = Field(default=True)

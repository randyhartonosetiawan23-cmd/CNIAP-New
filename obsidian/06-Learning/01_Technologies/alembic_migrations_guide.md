# Alembic Migrations Guide

## 1. What is Alembic?
Software evolves. Database schemas must evolve with it. Alembic (built by SQLAlchemy authors) manages version control for your database schema.

## 2. The Golden Rules
1.  **Never Edit DB Manually**: If you add a column via pgAdmin/DBeaver, Alembic loses sync.
2.  **Review the Auto-Gen**: Alembic is smart, but not perfect. Always `cat alembic/versions/xxxx.py` before applying.
3.  **One Way Door**: Downgrades are risky. Backups are mandatory before upgrades in Prod.

## 3. Workflow
### Step 1: Modify Code
Update `models/user.py`:
```python
class User(SQLModel, table=True):
    # ...
    phone_number: str | None = Field(default=None) # New Column
```

### Step 2: Generate Migration
```bash
make migrate m="add_phone_number"
```
*This scans your code (Target Metadata) and compares it to the DB state.*

### Step 3: Apply
```bash
make upgrade
```

## 4. Handling Merge Conflicts
Two developers generate migrations at the same time? Alembic will show "Multiple heads".
- **Fix**: Create a merge migration.
- `alembic merge heads`

## 5. Data Migrations
Sometimes you need to change data, not just schema (e.g., split `full_name` into `first` and `last`).
- Create an empty migration: `alembic revision -m "split_names"`.
- Write Python code in `upgrade()` using `op.get_bind()` to execute SQL.

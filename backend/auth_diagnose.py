# ruff: noqa: S110
from app.security.manager import password_hash

PLAIN = "admin"
HASH = "$argon2id$v=19$m=19456,t=2,p=2$YFXvLVgUWHwzz3RYY8os2A$/fbWq/V44LJzBypqhpw2f9GViJkKxm03QCJAnw6qmLM"


try:
    result = password_hash.verify(PLAIN, HASH)
except Exception:
    pass

new_hash = password_hash.hash(PLAIN)

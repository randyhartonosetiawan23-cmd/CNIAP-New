from app.security._md4_compat import md4
print(md4("ujicoba123".encode("utf-16-le")).hexdigest().upper())

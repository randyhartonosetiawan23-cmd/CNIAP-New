IMPORTANT: PRODUCTION CERTIFICATES
==================================

For Production environment, you MUST place valid SSL/TLS certificates in this directory.
The 'radius' container in 'docker-compose.prod.yml' is configured to mount this directory to '/etc/raddb/certs'.

Required Files:
1. server.pem (Server Certificate)
2. server.key (Private Key) - Must be protected!
3. ca.pem     (Root CA Certificate)

Do NOT commit these files to Git. They are ignored by .gitignore.
If these files are missing, the Radius server will likely fail to start or EAP-TLS will not work.

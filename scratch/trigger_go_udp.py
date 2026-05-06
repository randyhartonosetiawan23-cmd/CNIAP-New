import socket
import struct
import hashlib
import time
import sys

def create_radius_packet(code, identifier, length, authenticator, attributes):
    return struct.pack("!BBH", code, identifier, length) + authenticator + attributes

def send_accounting(session_id, username, status_type):
    # RADIUS Accounting Request (Code 4)
    code = 4
    identifier = int(time.time()) % 256
    
    # Attributes: 
    # User-Name (1)
    # Acct-Status-Type (40)
    # Acct-Session-Id (44)
    # NAS-IP-Address (4)
    # Framed-IP-Address (8)
    
    attrs = b""
    attrs += b"\x01" + bytes([len(username)+2]) + username.encode()
    attrs += b"\x28\x06" + struct.pack("!I", status_type)
    attrs += b"\x2c" + bytes([len(session_id)+2]) + session_id.encode()
    attrs += b"\x04\x06" + socket.inet_aton("20.10.10.26")
    
    length = 20 + len(attrs)
    
    # In Accounting-Request, Request Authenticator is MD5(Code + ID + Length + 16 zero octets + Attrs + Secret)
    secret = b"testing123"
    m = hashlib.md5()
    m.update(struct.pack("!BBH", code, identifier, length))
    m.update(b"\x00" * 16)
    m.update(attrs)
    m.update(secret)
    authenticator = m.digest()
    
    packet = create_radius_packet(code, identifier, length, authenticator, attrs)
    
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.sendto(packet, ("go_engine", 1813))
    print(f"Sent {status_type} for {username} session {session_id}")

if __name__ == "__main__":
    # Trigger 2 sessions
    send_accounting("session-A", "Ujicoba", 1) # Start
    time.sleep(1)
    send_accounting("session-B", "Ujicoba", 1) # Start

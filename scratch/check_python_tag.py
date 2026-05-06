import requests
import sys

def check_python_tag(tag):
    url = f"https://hub.docker.com/v2/repositories/library/python/tags/{tag}"
    response = requests.get(url)
    if response.status_code == 200:
        print(f"Tag {tag} EXISTS")
    else:
        print(f"Tag {tag} NOT FOUND (Status: {response.status_code})")

if __name__ == "__main__":
    check_python_tag("3.14.4-slim-bookworm")
    check_python_tag("3.14.3-slim-bookworm")
    check_python_tag("3.14.2-slim-bookworm")

import re

SQL_PATTERNS = [
    r"(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE)\b)",
    r"(--)|(;)|(/\*)|(\*/)",
    r"(\bOR\b|\bAND\b).*?=",
    r"'.*?(OR|AND).*?'",
]
_SQL_REGEX = re.compile("|".join(SQL_PATTERNS), re.IGNORECASE)

PATH_TRAVERSAL_PATTERNS = [
    r"\.\./",
    r"\.\.\\",
    r"%2e%2e/",
    r"%2e%2e\\",
]
_PATH_REGEX = re.compile("|".join(PATH_TRAVERSAL_PATTERNS), re.IGNORECASE)

COMMAND_INJECTION_PATTERNS = [
    r"[;&|`$]",
    r"\$\(",
    r"\$\{",
]
_CMD_REGEX = re.compile("|".join(COMMAND_INJECTION_PATTERNS))

def test(name, regex, value):
    match = regex.search(value)
    print(f"{name} [{value}]: {'MATCH' if match else 'FAIL'}")

test("SQL", _SQL_REGEX, "DROP TABLE users")
test("SQL", _SQL_REGEX, "admin' --")
test("PATH", _PATH_REGEX, "../../etc/passwd")
test("CMD", _CMD_REGEX, "; rm -rf /")
test("CMD", _CMD_REGEX, "$(whoami)")
test("CMD", _CMD_REGEX, "`id`")

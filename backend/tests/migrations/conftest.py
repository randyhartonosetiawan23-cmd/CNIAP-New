# conftest.py for migration tests
#
# Migration tests are pure mock-based tests that do not need a database
# connection or any application fixtures. They import and execute the
# migration module directly with alembic.op patched via unittest.mock.
#
# No fixtures are defined here; the presence of this file is intentional
# so that pytest discovers the tests/ package without pulling in the root
# conftest.py when running this directory in isolation with --noconftest.

import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import dotenv_values

test_env = dotenv_values(
    Path(__file__).resolve().parent.parent.parent / '.env.test.local'
)
test_database_url = test_env.get('DATABASE_URL_UNPOOLED')
test_branch = test_env.get('NEON_BRANCH')

if (
    not test_database_url
    or not test_branch
    or test_branch.lower() in {'main', 'production'}
):
    raise ImproperlyConfigured(
        'Set .env.test.local to an isolated PostgreSQL branch before running tests.'
    )

os.environ['DATABASE_URL'] = test_database_url
os.environ.setdefault('DJANGO_SECRET_KEY', 'test-only-secret-key-for-tests-32')

from .settings import *

DATABASES['default']['CONN_MAX_AGE'] = 0

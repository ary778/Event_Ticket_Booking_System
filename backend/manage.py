#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import sys
from pathlib import Path


def main():
    """Run administrative tasks."""
    project_root = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(project_root))
    is_test_command = len(sys.argv) > 1 and sys.argv[1] == 'test'
    settings_module = (
        'config.test_settings' if is_test_command else 'config.settings'
    )
    if is_test_command and len(sys.argv) == 2:
        sys.argv.append('tests')
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', settings_module)
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()

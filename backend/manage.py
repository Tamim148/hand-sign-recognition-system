#!/usr/bin/env python
"""Django's command-line utility for OpenSign backend tasks."""
import os
import sys


def main() -> None:
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Activate backend/.venv or run via uv."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()

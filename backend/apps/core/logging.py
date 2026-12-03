"""Logging filter that redacts sensitive fields before messages hit stdout/Sentry."""
import logging
import re

SENSITIVE_PATTERN = re.compile(
    r"(?i)(password|passwd|secret|token|authorization|cookie|api_key|set-cookie)"
    r"(\s*[:=]\s*)([^\s,;'\"]+)"
)


class SensitiveDataRedactionFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = SENSITIVE_PATTERN.sub(r"\1\2[REDACTED]", record.msg)
        if record.args:
            if isinstance(record.args, dict):
                record.args = {
                    k: "[REDACTED]"
                    if any(s in k.lower() for s in ("pass", "secret", "token", "cookie", "key"))
                    else v
                    for k, v in record.args.items()
                }
            elif isinstance(record.args, tuple):
                record.args = tuple(
                    SENSITIVE_PATTERN.sub(r"\1\2[REDACTED]", a) if isinstance(a, str) else a
                    for a in record.args
                )
        return True

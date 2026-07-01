import asyncio
import logging
import socket
import re
import smtplib
from typing import Dict, Any

try:
    import dns.resolver
    _DNS_AVAILABLE = True
except ModuleNotFoundError:
    dns = None  # type: ignore
    _DNS_AVAILABLE = False

try:
    import httpx
    _HTTPX_AVAILABLE = True
except ModuleNotFoundError:
    httpx = None  # type: ignore
    _HTTPX_AVAILABLE = False

logger = logging.getLogger(__name__)

# Test probe credentials (optional)
TEST_EMAIL = ""
TEST_EMAIL_APP_PASSWORD = ""
SMTP_HOST_TEST = "smtp.gmail.com"
SMTP_PORT_TEST = 587


def _resolve_mx(domain: str) -> str:
    """Return primary MX hostname for a domain."""
    if not _DNS_AVAILABLE:
        return ""
    try:
        answers = dns.resolver.resolve(domain, "MX")
        best = min(answers, key=lambda r: r.preference)
        return str(best.exchange).rstrip(".")
    except Exception as e:
        logger.debug(f"[Verify] MX lookup failed for {domain}: {e}")
        return ""


async def verify_email_smtp(email: str, from_email: str = "verify@jobseeker.local") -> Dict[str, Any]:
    """
    SMTP RCPT TO verification.
    Returns status: verified / invalid / risky / unknown.
    """
    email = email.lower().strip()
    if not re.match(r'^[\w.+-]+@[\w-]+\.[\w.-]+$', email):
        return {"email": email, "status": "invalid", "method": "format_check", "reason": "bad_format"}

    domain = email.split("@")[1]
    mx_host = _resolve_mx(domain)
    if not mx_host:
        return {"email": email, "status": "unknown", "method": "smtp_rcpt", "reason": "no_mx_record"}

    try:
        # Use sync smtplib in executor because it is blocking
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, _smtp_handshake, mx_host, email, from_email)
        return result
    except Exception as e:
        logger.warning(f"[Verify] SMTP exception for {email}: {e}")
        return {"email": email, "status": "risky", "method": "smtp_rcpt", "reason": f"exception: {e}"}


def _smtp_handshake(mx_host: str, email: str, from_email: str) -> Dict[str, Any]:
    try:
        with smtplib.SMTP(mx_host, timeout=15) as server:
            server.ehlo()
            # Do not starttls to avoid complications with self-signed certs
            # Some servers require it; if so we degrade gracefully
            server.mail(from_email)
            code, message = server.rcpt(email)
            text = (message or b"").decode("utf-8", errors="ignore").lower()
            if code == 250:
                return {"email": email, "status": "verified", "method": "smtp_rcpt", "reason": "rcpt_accepted"}
            if code == 550 or "does not exist" in text or "invalid" in text:
                return {"email": email, "status": "invalid", "method": "smtp_rcpt", "reason": text}
            if code in (451, 452, 421) or "greylist" in text or "try again" in text:
                return {"email": email, "status": "risky", "method": "smtp_rcpt", "reason": f"greylist/{code}: {text}"}
            return {"email": email, "status": "risky", "method": "smtp_rcpt", "reason": f"code_{code}: {text}"}
    except Exception as e:
        return {"email": email, "status": "unknown", "method": "smtp_rcpt", "reason": str(e)}


async def send_test_probe(test_email: str, target_email: str, smtp_host: str = SMTP_HOST_TEST,
                          smtp_port: int = SMTP_PORT_TEST, password: str = "") -> Dict[str, Any]:
    """
    Send a minimal test email from test@gmail.com to target_email.
    Monitor for bounces (not implemented here; requires IMAP check in email-service).
    This should be used sparingly to protect test account reputation.
    """
    if not password:
        return {"email": target_email, "status": "unknown", "method": "test_probe", "reason": "no_test_password"}

    try:
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            _send_probe_sync,
            smtp_host, smtp_port, test_email, password, target_email,
        )
        return {
            "email": target_email,
            "status": "risky",  # We assume risky because we can't confirm delivery without IMAP bounce check
            "method": "test_probe",
            "reason": "probe_sent_wait_for_bounce",
        }
    except Exception as e:
        logger.warning(f"[Verify] test probe failed for {target_email}: {e}")
        return {"email": target_email, "status": "unknown", "method": "test_probe", "reason": str(e)}


def _send_probe_sync(host: str, port: int, from_email: str, password: str, to_email: str):
    import smtplib
    import ssl
    context = ssl.create_default_context()
    with smtplib.SMTP(host, port) as server:
        server.starttls(context=context)
        server.login(from_email, password)
        msg = f"""Subject: Probe\r\nFrom: {from_email}\r\nTo: {to_email}\r\n\r\n"""
        server.sendmail(from_email, [to_email], msg)


async def verify_contact(contact: Dict[str, Any], fallback_to_probe: bool = False,
                         test_email: str = "", test_password: str = "") -> Dict[str, Any]:
    """
    Verify a single contact candidate.
    Returns the contact enriched with verification fields.
    """
    email = contact.get("email", "")
    if not email:
        contact["emailStatus"] = "invalid"
        contact["verificationMethod"] = "none"
        return contact

    result = await verify_email_smtp(email)
    contact["emailStatus"] = result["status"]
    contact["verificationMethod"] = result["method"]
    contact["verificationReason"] = result.get("reason", "")

    if result["status"] in ("unknown", "risky") and fallback_to_probe and test_email and test_password:
        probe = await send_test_probe(test_email, email, password=test_password)
        # Keep the more informative status if test_probe is unknown
        if probe["status"] != "unknown":
            contact["emailStatus"] = probe["status"]
            contact["verificationMethod"] = probe["method"]
            contact["verificationReason"] = probe.get("reason", "")

    return contact

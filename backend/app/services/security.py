"""SSRF and DNS rebinding protection for outbound HTTP proxy requests."""

from dataclasses import dataclass
import ipaddress
import socket
from urllib.parse import urlparse, urlunparse


class SSRFError(ValueError):
    """Raised when a target URL or resolved IP violates SSRF policy."""


_BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "ip6-localhost",
        "ip6-loopback",
        "metadata.google.internal",
        "metadata",
    }
)

_EXTRA_BLOCKED_NETWORKS = (
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),  # Carrier-grade NAT
    ipaddress.ip_network("169.254.0.0/16"),  # Link-local / Cloud metadata
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("198.18.0.0/15"),  # Benchmarking
)


def is_ip_blocked(ip_str: str) -> bool:
    """Return True if an IP address is private, loopback, link-local, or otherwise unsafe."""
    try:
        ip = ipaddress.ip_address(ip_str.split("%", 1)[0])
    except ValueError:
        return True

    # Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            return is_ip_blocked(str(ip.ipv4_mapped))
        if ip.sixtofour is not None and is_ip_blocked(str(ip.sixtofour)):
            return True
        if ip.teredo is not None:
            for teredo_ip in ip.teredo:
                if is_ip_blocked(str(teredo_ip)):
                    return True

    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or not ip.is_global
    ):
        return True

    if isinstance(ip, ipaddress.IPv4Address):
        for net in _EXTRA_BLOCKED_NETWORKS:
            if ip in net:
                return True

    return False


@dataclass(frozen=True)
class ValidatedTarget:
    """Validated and DNS-pinned target connection details."""

    original_url: str
    scheme: str
    hostname: str
    port: int
    pinned_ip: str
    pinned_url: str
    host_header: str


def _validate_hostname_syntax(hostname: str) -> None:
    lowered = hostname.lower().rstrip(".")
    if not lowered:
        raise SSRFError("URL must include a valid hostname.")
    if lowered in _BLOCKED_HOSTNAMES or lowered.endswith(".localhost") or lowered.endswith(".local") or lowered.endswith(".internal"):
        raise SSRFError(f"Blocked internal hostname: {hostname}")


def resolve_and_validate_url(url: str) -> ValidatedTarget:
    """Validate URL scheme/host, resolve DNS once, verify all IPs, and return a pinned target."""
    parsed = urlparse(url.strip())
    scheme = parsed.scheme.lower()
    if scheme not in ("http", "https"):
        raise SSRFError(f"Unsupported URL scheme '{parsed.scheme}'. Only http and https are allowed.")

    if parsed.username or parsed.password:
        raise SSRFError("URLs containing embedded credentials are not allowed.")

    hostname = parsed.hostname
    if not hostname:
        raise SSRFError("URL must include a valid hostname.")

    _validate_hostname_syntax(hostname)

    try:
        port = parsed.port
    except ValueError as exc:
        raise SSRFError("Invalid port in URL.") from exc

    if port is None:
        port = 443 if scheme == "https" else 80
    elif not (1 <= port <= 65535):
        raise SSRFError("Port must be between 1 and 65535.")

    # Direct IP literal check before DNS resolution
    try:
        ip_literal = ipaddress.ip_address(hostname)
        resolved_ips = [str(ip_literal)]
    except ValueError:
        try:
            addr_info = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise SSRFError(f"DNS resolution failed for '{hostname}': {exc}") from exc

        resolved_ips = []
        for _family, _socktype, _proto, _canonname, sockaddr in addr_info:
            ip_str = sockaddr[0]
            if ip_str not in resolved_ips:
                resolved_ips.append(ip_str)

    if not resolved_ips:
        raise SSRFError(f"DNS resolution returned no addresses for '{hostname}'.")

    # Every resolved IP must be safe; reject mixed public/private DNS responses
    for ip_str in resolved_ips:
        if is_ip_blocked(ip_str):
            raise SSRFError(
                f"Blocked request to '{hostname}' (resolved to restricted IP {ip_str})."
            )

    # Prefer IPv4 if available for broad transport compatibility
    pinned_ip = next(
        (ip for ip in resolved_ips if ":" not in ip),
        resolved_ips[0],
    )

    ip_netloc_host = f"[{pinned_ip}]" if ":" in pinned_ip else pinned_ip
    default_port = 443 if scheme == "https" else 80
    pinned_netloc = ip_netloc_host if port == default_port else f"{ip_netloc_host}:{port}"
    pinned_url = urlunparse(
        (scheme, pinned_netloc, parsed.path or "/", parsed.params, parsed.query, "")
    )

    host_header_host = f"[{hostname}]" if ":" in hostname else hostname
    host_header = host_header_host if port == default_port else f"{host_header_host}:{port}"

    return ValidatedTarget(
        original_url=url,
        scheme=scheme,
        hostname=hostname,
        port=port,
        pinned_ip=pinned_ip,
        pinned_url=pinned_url,
        host_header=host_header,
    )

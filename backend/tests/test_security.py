"""Unit tests for SSRF and DNS rebinding protections."""

import socket

import pytest

from app.services.security import SSRFError, is_ip_blocked, resolve_and_validate_url


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1",
        "127.255.255.254",
        "10.0.0.1",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.0.1",
        "169.254.169.254",
        "100.64.0.1",
        "0.0.0.0",
        "224.0.0.1",
        "::1",
        "::",
        "fc00::1",
        "fe80::1",
        "::ffff:127.0.0.1",
        "::ffff:169.254.169.254",
        "::ffff:10.0.0.5",
        "not-an-ip",
    ],
)
def test_blocked_ips(ip: str):
    assert is_ip_blocked(ip) is True


@pytest.mark.parametrize("ip", ["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111"])
def test_public_ips_allowed(ip: str):
    assert is_ip_blocked(ip) is False


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc/passwd",
        "ftp://example.com/resource",
        "gopher://127.0.0.1:6379/_INFO",
        "http://user:pass@93.184.216.34/",
        "http://localhost/admin",
        "http://sub.localhost:8080/health",
        "http://printer.local/status",
        "http://metadata.google.internal/computeMetadata/v1/",
        "http://127.0.0.1:8000/api/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://[::1]:8000/",
        "http://[::ffff:127.0.0.1]/",
        "https://",
    ],
)
def test_resolve_and_validate_rejects_unsafe_urls(url: str):
    with pytest.raises(SSRFError):
        resolve_and_validate_url(url)


def test_dns_rebinding_mixed_ips_rejected(monkeypatch: pytest.MonkeyPatch):
    def fake_getaddrinfo(_host, _port, type=None):
        return [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443)),
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443)),
        ]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    with pytest.raises(SSRFError, match="restricted IP"):
        resolve_and_validate_url("https://rebind.example.com/secret")


def test_valid_public_domain_pins_ip_and_preserves_host(monkeypatch: pytest.MonkeyPatch):
    def fake_getaddrinfo(_host, _port, type=None):
        return [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443)),
        ]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    target = resolve_and_validate_url("https://example.com:8443/v1/items?a=1")
    assert target.pinned_ip == "93.184.216.34"
    assert target.pinned_url == "https://93.184.216.34:8443/v1/items?a=1"
    assert target.host_header == "example.com:8443"
